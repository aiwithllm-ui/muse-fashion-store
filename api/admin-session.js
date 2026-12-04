import { adminConfigured, clearAdminCookie, createAdminCookie, sameOrigin, validAdminKey } from './admin-auth.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status, cookie) => Response.json(body, { status, headers: { ...headers, ...(cookie ? { 'Set-Cookie': cookie } : {}) } });

export async function POST(request) {
  if (!sameOrigin(request)) return respond({ error: 'Request origin is not allowed.' }, 403);
  if (!adminConfigured()) return respond({ error: 'Admin setup is incomplete.' }, 503);
  if (Number(request.headers.get('content-length') || 0) > 600) return respond({ error: 'Invalid access key.' }, 400);
  let key;
  try {
    const raw = await request.text();
    if (raw.length > 600) throw new Error('Too large');
    key = JSON.parse(raw).key;
  } catch { return respond({ error: 'Invalid access key.' }, 400); }
  if (!validAdminKey(key)) return respond({ error: 'Invalid access key.' }, 401);
  return respond({ ok: true }, 200, createAdminCookie());
}

export async function DELETE(request) {
  if (!sameOrigin(request)) return respond({ error: 'Request origin is not allowed.' }, 403);
  return respond({ ok: true }, 200, clearAdminCookie());
}
