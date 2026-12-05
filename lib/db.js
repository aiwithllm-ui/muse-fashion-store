import { neon } from '@neondatabase/serverless';

export const databaseReady = () => Boolean(process.env.DATABASE_URL);
export function database() {
  if (!databaseReady()) throw new Error('DATABASE_URL is not configured.');
  return neon(process.env.DATABASE_URL);
}
export async function productOverrides(sql = database()) {
  const rows = await sql`SELECT id, data, active FROM product_overrides ORDER BY created_at DESC`;
  return rows.map(row => ({ ...row.data, id: row.id, active: row.active }));
}
export async function categoryOverrides(sql = database()) {
  const rows = await sql`SELECT slug, data, active FROM categories ORDER BY created_at ASC`;
  return rows.map(row => ({ ...row.data, slug: row.slug, active: row.active }));
}
export async function couponRules(sql = database()) {
  const rows = await sql`SELECT code, data, active FROM coupons ORDER BY created_at DESC`;
  return rows.map(row => ({ ...row.data, code: row.code, active: row.active }));
}
