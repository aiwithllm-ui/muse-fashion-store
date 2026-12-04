import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminCookie, sameOrigin, validAdminKey, validAdminSession } from '../api/admin-auth.js';
import { POST as signIn } from '../api/admin-session.js';

test('admin session is signed, expires, and requires the configured key', () => {
  const previous = process.env.MUSE_ADMIN_KEY;
  process.env.MUSE_ADMIN_KEY = '8a21ce7180e46e7ffba382e914690286f7936bd279e2b197e1378af4e88e1545';
  try {
    const now = Date.now();
    const cookie = createAdminCookie(now).split(';')[0];
    const request = new Request('https://muse.example/api/admin', { headers: { cookie } });
    assert.equal(validAdminKey(process.env.MUSE_ADMIN_KEY), true);
    assert.equal(validAdminKey('wrong'), false);
    assert.equal(validAdminSession(request, now), true);
    assert.equal(validAdminSession(request, now + 4 * 60 * 60 * 1000), false);
    const tampered = new Request(request.url, { headers: { cookie: cookie.replace(/.$/, 'X') } });
    assert.equal(validAdminSession(tampered, now), false);
  } finally {
    if (previous === undefined) delete process.env.MUSE_ADMIN_KEY;
    else process.env.MUSE_ADMIN_KEY = previous;
  }
});

test('admin changes require the exact browser origin', () => {
  assert.equal(sameOrigin(new Request('https://muse.example/api/admin', { headers: { origin: 'https://muse.example', 'sec-fetch-site': 'same-origin' } })), true);
  assert.equal(sameOrigin(new Request('https://muse.example/api/admin', { headers: { origin: 'https://other.example' } })), false);
  assert.equal(sameOrigin(new Request('https://muse.example/api/admin')), false);
});

test('admin sign in issues a private cookie only for a same-origin valid key', async () => {
  const previous = process.env.MUSE_ADMIN_KEY;
  process.env.MUSE_ADMIN_KEY = '8a21ce7180e46e7ffba382e914690286f7936bd279e2b197e1378af4e88e1545';
  try {
    const makeRequest = (origin, key) => new Request('https://muse.example/api/admin-session', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ key }) });
    const rejected = await signIn(makeRequest('https://other.example', process.env.MUSE_ADMIN_KEY));
    assert.equal(rejected.status, 403);
    const wrong = await signIn(makeRequest('https://muse.example', 'wrong'));
    assert.equal(wrong.status, 401);
    const accepted = await signIn(makeRequest('https://muse.example', process.env.MUSE_ADMIN_KEY));
    assert.equal(accepted.status, 200);
    assert.match(accepted.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
    assert.doesNotMatch(await accepted.text(), /8a21ce/);
  } finally {
    if (previous === undefined) delete process.env.MUSE_ADMIN_KEY;
    else process.env.MUSE_ADMIN_KEY = previous;
  }
});
