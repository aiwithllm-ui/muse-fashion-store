import { databaseReady, database, productOverrides, categoryOverrides } from '../lib/db.js';
import { logServerError } from '../lib/safe-log.js';
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
export async function GET() {
  if (!databaseReady()) return Response.json({ products: [], categories: [], databaseReady: false }, { headers });
  try {
    const sql = database();
    const [products, categories] = await Promise.all([productOverrides(sql), categoryOverrides(sql)]);
    return Response.json({ products, categories, databaseReady: true }, { headers });
  } catch (error) {
    logServerError('Catalog lookup failed', error);
    return Response.json({ error: 'Catalog temporarily unavailable.' }, { status: 503, headers });
  }
}
