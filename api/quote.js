import { priceCart } from '../lib/order-core.js';
import { databaseReady, productOverrides, couponRules } from '../lib/db.js';
import { logServerError } from '../lib/safe-log.js';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
export async function POST(request) {
  if (Number(request.headers.get('content-length') || 0) > 12000) return Response.json({ error: 'Bag is too large.' }, { status: 413, headers });
  try {
    const body = await request.text();
    if (body.length > 12000) return Response.json({ error: 'Bag is too large.' }, { status: 413, headers });
    const input = JSON.parse(body);
    let options = {};
    if (databaseReady()) {
      const [products, coupons] = await Promise.all([productOverrides(), couponRules()]);
      options = { productOverrides: products, coupons };
    }
    const { items, ...quote } = priceCart(input, options);
    return Response.json(quote, { headers });
  } catch (error) {
    const clientError = error instanceof SyntaxError || /^(Invalid|Choose|Your bag|This coupon)/.test(error.message || '');
    if (!clientError) logServerError('Quote failed', error);
    return Response.json({ error: clientError ? (error instanceof SyntaxError ? 'Invalid bag.' : error.message) : 'Pricing is temporarily unavailable.' }, { status: clientError ? 400 : 503, headers });
  }
}
