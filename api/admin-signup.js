import { randomUUID } from 'node:crypto';
import { database } from '../lib/db.js';
import { accountFields, adminConfigured, authBucket, passwordRecord, sameOrigin, underRateLimit, validAdminKey } from '../lib/admin-auth.js';
import { logServerError } from '../lib/safe-log.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status = 200) => Response.json(body, { status, headers });

export async function GET() {
  if (!adminConfigured()) return respond({ error: 'Admin setup is incomplete.' }, 503);
  try {
    const rows = await database()`SELECT EXISTS(SELECT 1 FROM admin_users WHERE role = 'owner') AS has_owner`;
    return respond({ needsOwner: !rows[0].has_owner });
  } catch (error) { logServerError('Admin setup check failed', error); return respond({ error: 'Admin service is unavailable.' }, 503); }
}

export async function POST(request) {
  if (!sameOrigin(request)) return respond({ error: 'Request origin is not allowed.' }, 403);
  if (!adminConfigured()) return respond({ error: 'Admin setup is incomplete.' }, 503);
  if (Number(request.headers.get('content-length') || 0) > 2500) return respond({ error: 'Request is too large.' }, 413);
  let body;
  try {
    const raw = await request.text();
    if (raw.length > 2500) return respond({ error: 'Request is too large.' }, 413);
    body = JSON.parse(raw);
  } catch { return respond({ error: 'Invalid request.' }, 400); }
  const ownerSetup = body?.action === 'owner-setup';
  if (body?.action !== 'request-access' && !ownerSetup) return respond({ error: 'Invalid request.' }, 400);
  let account;
  try { account = accountFields(body); }
  catch (error) { return respond({ error: error.message }, 400); }
  try {
    const sql = database();
    if (!await underRateLimit(sql, authBucket(request, ownerSetup ? 'owner-setup' : 'signup'), ownerSetup ? 8 : 5, 3600)) return respond({ error: 'Too many requests. Try again later.' }, 429);
    if (ownerSetup) {
      const [owner] = await sql`SELECT EXISTS(SELECT 1 FROM admin_users WHERE role = 'owner') AS exists`;
      if (owner.exists) return respond({ error: 'Owner account is already set up.' }, 409);
      if (!validAdminKey(body.setupKey)) return respond({ error: 'Invalid setup key.' }, 401);
    }
    const { salt, hash } = await passwordRecord(account.password);
    const id = randomUUID();
    const role = ownerSetup ? 'owner' : 'staff';
    const status = ownerSetup ? 'approved' : 'pending';
    const inserted = await sql`INSERT INTO admin_users (id, name, email, password_salt, password_hash, role, status)
      VALUES (${id}, ${account.name}, ${account.email}, ${salt}, ${hash}, ${role}, ${status})
      ON CONFLICT (email) DO NOTHING RETURNING id`;
    if (ownerSetup && !inserted.length) return respond({ error: 'This email is already registered.' }, 409);
    return respond(ownerSetup ? { ok: true, message: 'Owner account created. Sign in to continue.' } : { ok: true, message: 'Access request received. An owner must approve it before you can sign in.' }, ownerSetup ? 201 : 202);
  } catch (error) {
    if (ownerSetup && error?.code === '23505') return respond({ error: 'Owner account is already set up.' }, 409);
    logServerError('Admin signup failed', error);
    return respond({ error: 'Could not submit the request.' }, 503);
  }
}
