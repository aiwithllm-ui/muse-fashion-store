import { database } from '../lib/db.js';
import { adminConfigured, adminForRequest, sameOrigin } from '../lib/admin-auth.js';
import { logServerError } from '../lib/safe-log.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status = 200) => Response.json(body, { status, headers });

async function ownerAccess(request) {
  if (!adminConfigured()) return { denied: respond({ error: 'Admin setup is incomplete.' }, 503) };
  const sql = database();
  const admin = await adminForRequest(request, sql);
  if (!admin) return { denied: respond({ error: 'Sign in to continue.' }, 401) };
  if (admin.role !== 'owner') return { denied: respond({ error: 'Only the owner can manage access.' }, 403) };
  return { sql, admin };
}

export async function GET(request) {
  try {
    const { sql, denied } = await ownerAccess(request);
    if (denied) return denied;
    const users = await sql`SELECT id, name, email, role, status, created_at, reviewed_at
      FROM admin_users ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, created_at DESC LIMIT 200`;
    return respond({ users });
  } catch (error) { logServerError('Admin users lookup failed', error); return respond({ error: 'Could not load access requests.' }, 503); }
}

export async function POST(request) {
  if (!sameOrigin(request)) return respond({ error: 'Request origin is not allowed.' }, 403);
  if (Number(request.headers.get('content-length') || 0) > 1000) return respond({ error: 'Request is too large.' }, 413);
  try {
    const { sql, admin, denied } = await ownerAccess(request);
    if (denied) return denied;
    const raw = await request.text();
    if (raw.length > 1000) return respond({ error: 'Request is too large.' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return respond({ error: 'Invalid request.' }, 400); }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body?.id || '') || !['approved', 'denied', 'revoked'].includes(body?.status)) return respond({ error: 'Invalid access decision.' }, 400);
    const rows = await sql`UPDATE admin_users SET status = ${body.status}, reviewed_at = now(), reviewed_by = ${admin.id}
      WHERE id = ${body.id} AND role = 'staff' RETURNING id, name, email, role, status, created_at, reviewed_at`;
    if (!rows.length) return respond({ error: 'Access request not found.' }, 404);
    if (body.status !== 'approved') await sql`DELETE FROM admin_sessions WHERE user_id = ${body.id}`;
    return respond({ user: rows[0] });
  } catch (error) { logServerError('Admin access decision failed', error); return respond({ error: 'Could not update access.' }, 503); }
}
