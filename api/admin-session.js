import { database } from '../lib/db.js';
import { adminConfigured, authBucket, clearAdminCookie, issueSession, passwordMatches, sameOrigin, sessionToken, tokenHash, underRateLimit } from '../lib/admin-auth.js';
import { logServerError } from '../lib/safe-log.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status, cookie) => Response.json(body, { status, headers: { ...headers, ...(cookie ? { 'Set-Cookie': cookie } : {}) } });

export async function POST(request) {
  if (!sameOrigin(request)) return respond({ error: 'Request origin is not allowed.' }, 403);
  if (!adminConfigured()) return respond({ error: 'Admin setup is incomplete.' }, 503);
  if (Number(request.headers.get('content-length') || 0) > 1200) return respond({ error: 'Invalid sign in.' }, 400);
  let email, password;
  try {
    const raw = await request.text();
    if (raw.length > 1200) throw new Error('Too large');
    ({ email, password } = JSON.parse(raw));
    email = String(email || '').trim().toLowerCase();
    if (email.length > 254 || typeof password !== 'string' || password.length > 128) throw new Error('Invalid');
  } catch { return respond({ error: 'Invalid sign in.' }, 400); }
  try {
    const sql = database();
    const ipAllowed = await underRateLimit(sql, authBucket(request, 'login-ip'), 25, 900);
    const emailAllowed = await underRateLimit(sql, authBucket(request, 'login-email', email), 10, 900);
    if (!ipAllowed || !emailAllowed) return respond({ error: 'Too many sign-in attempts. Try again later.' }, 429);
    const users = await sql`SELECT id, name, email, role, status, password_salt, password_hash FROM admin_users WHERE email = ${email} LIMIT 1`;
    const user = users[0];
    if (!user || !await passwordMatches(password, user.password_salt, user.password_hash)) return respond({ error: 'Incorrect email or password.' }, 401);
    if (user.status === 'pending') return respond({ error: 'Your access request is awaiting owner approval.' }, 403);
    if (user.status !== 'approved') return respond({ error: 'This account does not have access.' }, 403);
    const cookie = await issueSession(sql, user.id);
    return respond({ ok: true, user: { name: user.name, email: user.email, role: user.role } }, 200, cookie);
  } catch (error) { logServerError('Admin sign in failed', error); return respond({ error: 'Sign in is temporarily unavailable.' }, 503); }
}

export async function DELETE(request) {
  if (!sameOrigin(request)) return respond({ error: 'Request origin is not allowed.' }, 403);
  try {
    const token = sessionToken(request);
    if (token && adminConfigured()) await database()`DELETE FROM admin_sessions WHERE token_hash = ${tokenHash(token)}`;
  } catch (error) { logServerError('Admin sign out failed', error); }
  return respond({ ok: true }, 200, clearAdminCookie());
}
