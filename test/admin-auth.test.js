import test from 'node:test';
import assert from 'node:assert/strict';
import { accountFields, adminForRequest, createAdminCookie, newSessionToken, passwordMatches, passwordRecord, sameOrigin, sessionToken, tokenHash, validAdminKey } from '../api/admin-auth.js';
import { POST as signIn } from '../api/admin-session.js';
import { POST as signUp } from '../api/admin-signup.js';

test('passwords are salted and verified without storing plaintext', async () => {
  const first = await passwordRecord('A secure long password 123');
  const second = await passwordRecord('A secure long password 123');
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
  assert.equal(await passwordMatches('A secure long password 123', first.salt, first.hash), true);
  assert.equal(await passwordMatches('wrong password 123', first.salt, first.hash), false);
  assert.equal(await passwordMatches('A secure long password 123', first.salt, 'broken'), false);
});

test('account requests require a valid email and a 12 character password', () => {
  assert.deepEqual(accountFields({ name: 'Store Admin', email: 'ADMIN@Example.com ', password: 'long password here' }), { name: 'Store Admin', email: 'admin@example.com', password: 'long password here' });
  assert.throws(() => accountFields({ name: 'A', email: 'bad', password: 'short' }));
  assert.throws(() => accountFields({ name: 'Store Admin', email: 'admin@example.com', password: 'short' }));
});

test('sessions use opaque secure cookies and resolve only approved users', async () => {
  const token = newSessionToken();
  const cookie = createAdminCookie(token);
  assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/);
  assert.doesNotMatch(cookie, /MUSE_ADMIN_KEY/);
  const request = new Request('https://muse.example/api/admin', { headers: { cookie } });
  assert.equal(sessionToken(request), token);
  const user = { id: 'owner-id', role: 'owner', email: 'owner@example.com' };
  let checkedHash;
  const found = await adminForRequest(request, async (_query, hash) => { checkedHash = hash; return [user]; });
  assert.deepEqual(found, user);
  assert.equal(checkedHash, tokenHash(token));
  assert.equal(await adminForRequest(new Request(request.url), async () => { throw new Error('Should not query'); }), null);
});

test('bootstrap key requires server configuration and exact matching', () => {
  const previousKey = process.env.MUSE_ADMIN_KEY;
  const previousDb = process.env.DATABASE_URL;
  process.env.MUSE_ADMIN_KEY = '8a21ce7180e46e7ffba382e914690286f7936bd279e2b197e1378af4e88e1545';
  process.env.DATABASE_URL = 'postgresql://example';
  try {
    assert.equal(validAdminKey(process.env.MUSE_ADMIN_KEY), true);
    assert.equal(validAdminKey('wrong'), false);
  } finally {
    if (previousKey === undefined) delete process.env.MUSE_ADMIN_KEY; else process.env.MUSE_ADMIN_KEY = previousKey;
    if (previousDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previousDb;
  }
});

test('account mutations require the exact browser origin', async () => {
  assert.equal(sameOrigin(new Request('https://muse.example/api/admin', { headers: { origin: 'https://muse.example', 'sec-fetch-site': 'same-origin' } })), true);
  assert.equal(sameOrigin(new Request('https://muse.example/api/admin', { headers: { origin: 'https://other.example' } })), false);
  assert.equal((await signIn(new Request('https://muse.example/api/admin-session', { method: 'POST', headers: { origin: 'https://other.example' } }))).status, 403);
  assert.equal((await signUp(new Request('https://muse.example/api/admin-signup', { method: 'POST', headers: { origin: 'https://other.example' } }))).status, 403);
});
