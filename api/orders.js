import { get, put } from '@vercel/blob';
import { createOrder, publicOrder } from '../lib/order-core.js';
import { database, databaseReady, productOverrides, couponRules } from '../lib/db.js';
import { logServerError } from '../lib/safe-log.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status = 200) => Response.json(body, { status, headers });

export async function POST(request) {
  if (Number(request.headers.get('content-length') || 0) > 16000) return respond({ error: 'Order is too large.' }, 413);
  let input;
  try {
    const body = await request.text();
    if (body.length > 16000) return respond({ error: 'Order is too large.' }, 413);
    input = JSON.parse(body);
  } catch (error) {
    return respond({ error: error instanceof SyntaxError ? 'Invalid order data.' : error.message }, 400);
  }
  let options = {};
  try {
    if (databaseReady()) {
      const [products, coupons] = await Promise.all([productOverrides(), couponRules()]);
      options = { productOverrides: products, coupons };
    }
  } catch (error) {
    logServerError('Order catalog lookup failed', error);
    return respond({ error: 'Store data is temporarily unavailable. Please try again.' }, 503);
  }
  let order;
  try { order = createOrder(input, options); }
  catch (error) { return respond({ error: error.message }, 400); }
  try {
    if (databaseReady()) {
      const sql = database();
      await sql`WITH placed AS (
        INSERT INTO orders (id, data, status, created_at)
        VALUES (${order.id}, ${JSON.stringify(order)}::jsonb, 'pending', ${order.date}::timestamptz)
        RETURNING id
      )
      INSERT INTO order_events (order_id, previous_status, status, note)
      SELECT id, NULL, 'pending', 'Order placed' FROM placed`;
    } else {
      await put(`orders/${order.id}.json`, JSON.stringify(order), { access: 'private', contentType: 'application/json', addRandomSuffix: false });
    }
    return respond({ order: publicOrder(order) }, 201);
  } catch (error) {
    logServerError('Order storage failed', error);
    return respond({ error: 'Order storage is temporarily unavailable. Please try again.' }, 503);
  }
}

export async function GET(request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!/^MF-(?:[A-F0-9]{20}|[A-F0-9]{32})$/.test(id || '')) return respond({ error: 'Invalid order ID.' }, 400);
  try {
    if (databaseReady()) {
      const sql = database();
      const rows = await sql`SELECT data, status FROM orders WHERE id = ${id}`;
      if (rows.length) return respond({ order: publicOrder({ ...rows[0].data, status: rows[0].status }) });
    }
    const result = await get(`orders/${id}.json`, { access: 'private' });
    if (!result || result.statusCode !== 200) return respond({ error: 'Order not found.' }, 404);
    const order = JSON.parse(await new Response(result.stream).text());
    return respond({ order: publicOrder(order) });
  } catch (error) {
    logServerError('Order retrieval failed', error);
    return respond({ error: 'Order lookup is temporarily unavailable.' }, 503);
  }
}
