import { get, put } from '@vercel/blob';
import { createOrder, publicOrder } from './order-core.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status = 200) => Response.json(body, { status, headers });

export async function POST(request) {
  if (Number(request.headers.get('content-length') || 0) > 16000) return respond({ error: 'Order is too large.' }, 413);
  let order;
  try {
    const body = await request.text();
    if (body.length > 16000) return respond({ error: 'Order is too large.' }, 413);
    order = createOrder(JSON.parse(body));
  } catch (error) {
    return respond({ error: error instanceof SyntaxError ? 'Invalid order data.' : error.message }, 400);
  }
  try {
    await put(`orders/${order.id}.json`, JSON.stringify(order), {
      access: 'private',
      contentType: 'application/json',
      addRandomSuffix: false
    });
    return respond({ order: publicOrder(order) }, 201);
  } catch (error) {
    console.error('Order storage failed', error);
    return respond({ error: 'Order storage is temporarily unavailable. Please try again.' }, 503);
  }
}

export async function GET(request) {
  const id = new URL(request.url).searchParams.get('id');
  if (!/^MF-[A-F0-9]{20}$/.test(id || '')) return respond({ error: 'Invalid order ID.' }, 400);
  try {
    const result = await get(`orders/${id}.json`, { access: 'private' });
    if (!result || result.statusCode !== 200) return respond({ error: 'Order not found.' }, 404);
    const order = JSON.parse(await new Response(result.stream).text());
    return respond({ order: publicOrder(order) });
  } catch (error) {
    console.error('Order retrieval failed', error);
    return respond({ error: 'Order lookup is temporarily unavailable.' }, 503);
  }
}
