import { randomUUID } from 'node:crypto';
import { get, list, put } from '@vercel/blob';
import { database, databaseReady, productOverrides, categoryOverrides, couponRules } from '../lib/db.js';
import { adminConfigured, adminForRequest, sameOrigin } from '../lib/admin-auth.js';
import { logServerError } from '../lib/safe-log.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status = 200) => Response.json(body, { status, headers });
const text = (value, label, max = 120) => {
  if (typeof value !== 'string' || value.trim().length < 2 || value.trim().length > max) throw new Error(`Enter a valid ${label}.`);
  return value.trim();
};
const optional = (value, max = 1200) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const integer = (value, label, min, max) => {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(`Enter a valid ${label}.`);
  return value;
};
async function checkRequest(request) {
  if (!databaseReady() || !adminConfigured()) return respond({ error: 'Admin setup is incomplete. Configure DATABASE_URL and MUSE_ADMIN_KEY.' }, 503);
  if (request.method !== 'GET' && !sameOrigin(request)) return respond({ error: 'Request origin is not allowed.' }, 403);
  try {
    const admin = await adminForRequest(request);
    return admin || respond({ error: 'Your admin session has expired. Sign in again.' }, 401);
  } catch (error) {
    logServerError('Admin session lookup failed', error);
    return respond({ error: 'Admin service is temporarily unavailable.' }, 503);
  }
}
function imageUrl(value) {
  if (typeof value !== 'string' || value.length > 600) throw new Error('Enter a valid image URL.');
  if (/^https:\/\/images\.unsplash\.com\//.test(value) || /^\/api\/media\?path=media%2F[a-f0-9-]+\.(jpg|png|webp)$/i.test(value) || /^assets\/[a-z0-9/_-]+\.(jpg|png|webp|svg)$/.test(value) || /^photo-[a-z0-9-]+$/.test(value)) return value;
  throw new Error('Upload an image or use a valid Unsplash image URL.');
}
function verifiedImageType(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((byte, index) => bytes[index] === byte)) return 'image/png';
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP') return 'image/webp';
  return null;
}
export function validateProduct(body) {
  const id = text(body.id, 'product ID', 60).toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('Product ID must use lowercase letters, numbers, and hyphens.');
  const name = text(body.name, 'product name', 100);
  const category = text(body.category, 'category', 60);
  const type = text(body.type, 'product type', 60);
  const description = text(body.description, 'description', 1200);
  const price = integer(body.price, 'price', 1, 1000000);
  const oldPrice = body.oldPrice == null || body.oldPrice === '' ? null : integer(body.oldPrice, 'original price', price + 1, 1000000);
  if (!Array.isArray(body.sizes) || body.sizes.length < 1 || body.sizes.length > 10) throw new Error('Add 1 to 10 sizes.');
  const sizes = [...new Set(body.sizes.map(size => {
    if (typeof size !== 'string' || size.trim().length < 1 || size.trim().length > 20) throw new Error('Enter a valid size.');
    return size.trim();
  }))];
  if (!Array.isArray(body.colors) || body.colors.length < 1 || body.colors.length > 8 || body.colors.some(color => typeof color !== 'string' || !/^#[a-fA-F0-9]{6}$/.test(color))) throw new Error('Add 1 to 8 valid colours.');
  if (!Array.isArray(body.images) || body.images.length !== body.colors.length) throw new Error('Add one product photo per colour.');
  const images = body.images.map(imageUrl);
  const badge = optional(body.badge, 20);
  if (!['', 'New', 'Bestseller'].includes(badge)) throw new Error('Choose a valid badge.');
  return { id, name, category, type, description, price, oldPrice, sizes, colors: body.colors, images, image: images[0], badge, active: body.active !== false };
}
export function validateCategory(body) {
  const slug = text(body.slug, 'category slug', 60);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Category slug must use lowercase letters and hyphens.');
  return { slug, name: text(body.name, 'category name', 60), description: optional(body.description, 300), image: imageUrl(body.image), active: body.active !== false };
}
export function validateCoupon(body) {
  const code = text(body.code, 'coupon code', 20).toUpperCase();
  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) throw new Error('Coupon code must use letters, numbers, hyphens, or underscores.');
  if (!['percent', 'fixed'].includes(body.kind)) throw new Error('Choose a valid coupon type.');
  const value = integer(body.value, 'discount value', 1, body.kind === 'percent' ? 100 : 100000);
  const minSubtotal = integer(body.minSubtotal ?? 0, 'minimum spend', 0, 1000000);
  const expiry = body.expiresAt ? new Date(body.expiresAt) : null;
  if (expiry && (Number.isNaN(expiry.getTime()) || expiry.getTime() <= Date.now())) throw new Error('Choose a future expiry date.');
  const expiresAt = expiry?.toISOString() || null;
  return { code, kind: body.kind, value, minSubtotal, expiresAt, active: body.active !== false };
}
async function readBody(request) {
  if (Number(request.headers.get('content-length') || 0) > 20000) throw new Error('Request is too large.');
  const raw = await request.text();
  if (raw.length > 20000) throw new Error('Request is too large.');
  return JSON.parse(raw);
}
export async function GET(request) {
  const admin = await checkRequest(request); if (admin instanceof Response) return admin;
  try {
    const sql = database();
    const params = new URL(request.url).searchParams;
    const page = Math.min(10000, Math.max(0, Number.parseInt(params.get('page') || '0', 10) || 0));
    const status = ['all', 'pending', 'approved', 'declined', 'fulfilled'].includes(params.get('status')) ? params.get('status') : 'all';
    const search = (params.get('search') || '').trim().slice(0, 100);
    const pattern = `%${search}%`;
    const [orders, counts, recent, products, categories, coupons, events] = await Promise.all([
      sql`SELECT id, data, status, created_at FROM orders
          WHERE (${status} = 'all' OR status = ${status})
          AND (id ILIKE ${pattern} OR data->'customer'->>'firstName' ILIKE ${pattern} OR data->'customer'->>'lastName' ILIKE ${pattern} OR data->'customer'->>'email' ILIKE ${pattern})
          ORDER BY created_at DESC LIMIT 50 OFFSET ${page * 50}`,
      sql`SELECT count(*)::integer AS total,
          count(*) FILTER (WHERE status = 'pending')::integer AS pending,
          count(*) FILTER (WHERE status = 'approved')::integer AS approved,
          coalesce(sum((data->>'total')::numeric), 0)::integer AS value,
          count(*) FILTER (WHERE (${status} = 'all' OR status = ${status})
            AND (id ILIKE ${pattern} OR data->'customer'->>'firstName' ILIKE ${pattern} OR data->'customer'->>'lastName' ILIKE ${pattern} OR data->'customer'->>'email' ILIKE ${pattern}))::integer AS filtered
          FROM orders`,
      sql`SELECT id, data, status FROM orders ORDER BY created_at DESC LIMIT 6`,
      productOverrides(sql), categoryOverrides(sql), couponRules(sql),
      sql`SELECT id, order_id, previous_status, status, note, created_at FROM order_events ORDER BY created_at DESC LIMIT 100`
    ]);
    return respond({ orders: orders.map(row => ({ ...row.data, status: row.status })), recent: recent.map(row => ({ ...row.data, status: row.status })), metrics: counts[0], page, products, categories, coupons, events, admin: { name: admin.name, email: admin.email, role: admin.role }, databaseReady: true });
  } catch (error) { logServerError('Admin dashboard failed', error); return respond({ error: 'Could not load admin data.' }, 503); }
}
export async function POST(request) {
  const admin = await checkRequest(request); if (admin instanceof Response) return admin;
  const action = new URL(request.url).searchParams.get('action');
  try {
    if (action === 'upload') {
      if (Number(request.headers.get('content-length') || 0) > 3500000) return respond({ error: 'Image must be under 3 MB.' }, 413);
      const form = await request.formData();
      const file = form.get('file');
      if (!file || typeof file.arrayBuffer !== 'function' || file.size < 1 || file.size > 3000000) throw new Error('Choose an image under 3 MB.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      const detectedType = verifiedImageType(bytes);
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[detectedType];
      if (!extension || file.type !== detectedType) throw new Error('Upload a valid JPG, PNG, or WebP image.');
      const path = `media/${randomUUID()}.${extension}`;
      await put(path, bytes, { access: 'private', contentType: detectedType, addRandomSuffix: false });
      return respond({ url: `/api/media?path=${encodeURIComponent(path)}` }, 201);
    }
    const body = await readBody(request);
    const sql = database();
    if (action === 'product') {
      const product = validateProduct(body);
      await sql`INSERT INTO product_overrides (id, data, active) VALUES (${product.id}, ${JSON.stringify(product)}::jsonb, ${product.active}) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, active = EXCLUDED.active, updated_at = now()`;
      return respond({ product });
    }
    if (action === 'category') {
      const category = validateCategory(body);
      await sql`INSERT INTO categories (slug, data, active) VALUES (${category.slug}, ${JSON.stringify(category)}::jsonb, ${category.active}) ON CONFLICT (slug) DO UPDATE SET data = EXCLUDED.data, active = EXCLUDED.active, updated_at = now()`;
      return respond({ category });
    }
    if (action === 'coupon') {
      const coupon = validateCoupon(body);
      await sql`INSERT INTO coupons (code, data, active) VALUES (${coupon.code}, ${JSON.stringify(coupon)}::jsonb, ${coupon.active}) ON CONFLICT (code) DO UPDATE SET data = EXCLUDED.data, active = EXCLUDED.active, updated_at = now()`;
      return respond({ coupon });
    }
    if (action === 'status') {
      const id = text(body.id, 'order ID', 35);
      if (!/^MF-(?:[A-F0-9]{20}|[A-F0-9]{32})$/.test(id)) throw new Error('Invalid order ID.');
      if (!['pending', 'approved', 'declined', 'fulfilled'].includes(body.status)) throw new Error('Invalid order status.');
      const note = optional(body.note, 300);
      const changed = await sql`WITH updated AS (
        UPDATE orders SET status = ${body.status} WHERE id = ${id}
        RETURNING id, status
      )
      INSERT INTO order_events (order_id, previous_status, status, note)
      SELECT updated.id, (SELECT status FROM order_events WHERE order_id = ${id} ORDER BY id DESC LIMIT 1), updated.status, ${note}
      FROM updated RETURNING order_id`;
      if (!changed.length) return respond({ error: 'Order not found.' }, 404);
      return respond({ id, status: body.status });
    }
    if (action === 'import-orders') {
      let cursor = typeof body.cursor === 'string' && body.cursor.length < 2000 ? body.cursor : undefined;
      let scanned = 0;
      let imported = 0;
      const page = await list({ prefix: 'orders/', limit: 100, cursor });
      for (const blob of page.blobs) {
        scanned++;
        if (!/^orders\/MF-(?:[A-F0-9]{20}|[A-F0-9]{32})\.json$/.test(blob.pathname)) continue;
        const result = await get(blob.pathname, { access: 'private' });
        if (!result || result.statusCode !== 200) continue;
        const order = JSON.parse(await new Response(result.stream).text());
        const rows = await sql`INSERT INTO orders (id, data, status, created_at) VALUES (${order.id}, ${JSON.stringify(order)}::jsonb, 'pending', ${order.date}::timestamptz) ON CONFLICT (id) DO NOTHING RETURNING id`;
        imported += rows.length;
      }
      cursor = page.hasMore ? page.cursor : undefined;
      return respond({ imported, scanned, nextCursor: cursor || null });
    }
    return respond({ error: 'Unknown admin action.' }, 404);
  } catch (error) {
    if (error instanceof SyntaxError || error.message?.startsWith('Enter ') || /^(Invalid|Choose|Add |Image|Request|Upload|Coupon|Product|Category)/.test(error.message || '')) return respond({ error: error.message }, 400);
    logServerError('Admin action failed', error);
    return respond({ error: 'Could not save the change.' }, 503);
  }
}
