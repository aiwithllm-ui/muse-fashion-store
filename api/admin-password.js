import { database } from '../lib/db.js';
import { adminConfigured, adminForRequest, authBucket, issueSession, passwordMatches, passwordRecord, sameOrigin, underRateLimit } from '../lib/admin-auth.js';
import { logServerError } from '../lib/safe-log.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status, cookie) => Response.json(body, { status, headers: { ...headers, ...(cookie ? { 'Set-Cookie': cookie } : {}) } });

export async function POST(request) {
  if (!sameOrigin(request)) return respond({ error: 'Request origin is not allowed.' }, 403);
  if (!adminConfigured()) return respond({ error: 'Admin setup is incomplete.' }, 503);
  if (Number(request.headers.get('content-length') || 0) > 1000) return respond({ error: 'Request is too large.' }, 413);
  try {
    const sql = database();
    const admin = await adminForRequest(request, sql);
    if (!admin) return respond({ error: 'Sign in to continue.' }, 401);
    if (!await underRateLimit(sql, authBucket(request, 'password', admin.id), 6, 3600)) return respond({ error: 'Too many attempts. Try again later.' }, 429);
    const raw = await request.text();
    if (raw.length > 1000) return respond({ error: 'Request is too large.' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return respond({ error: 'Invalid request.' }, 400); }
    if (typeof body.currentPassword !== 'string' || typeof body.newPassword !== 'string' || body.newPassword.length < 12 || body.newPassword.length > 128 || body.currentPassword === body.newPassword) return respond({ error: 'Choose a different password with 12–128 characters.' }, 400);
    const [user] = await sql`SELECT password_salt, password_hash FROM admin_users WHERE id = ${admin.id} AND status = 'approved'`;
    if (!user || !await passwordMatches(body.currentPassword, user.password_salt, user.password_hash)) return respond({ error: 'Current password is incorrect.' }, 401);
    const { salt, hash } = await passwordRecord(body.newPassword);
    await sql`WITH changed AS (
      UPDATE admin_users SET password_salt = ${salt}, password_hash = ${hash} WHERE id = ${admin.id}
      RETURNING id
    ) DELETE FROM admin_sessions WHERE user_id IN (SELECT id FROM changed)`;
    const cookie = await issueSession(sql, admin.id);
    return respond({ ok: true }, 200, cookie);
  } catch (error) { logServerError('Admin password update failed', error); return respond({ error: 'Could not update password.' }, 503); }
}
