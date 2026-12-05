import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { database } from './db.js';

const scrypt = promisify(scryptCallback);
const COOKIE = '__Host-muse_session';
const SESSION_SECONDS = 4 * 60 * 60;

export function adminConfigured() {
  return typeof process.env.MUSE_ADMIN_KEY === 'string' && process.env.MUSE_ADMIN_KEY.length >= 32 && Boolean(process.env.DATABASE_URL);
}

export function validAdminKey(supplied) {
  if (!adminConfigured() || typeof supplied !== 'string' || supplied.length > 512) return false;
  const expected = Buffer.from(process.env.MUSE_ADMIN_KEY);
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  return origin === new URL(request.url).origin && (!fetchSite || fetchSite === 'same-origin');
}

export function accountFields(input) {
  const name = String(input?.name || '').trim();
  const email = String(input?.email || '').trim().toLowerCase();
  const password = input?.password;
  if (name.length < 2 || name.length > 80) throw new Error('Enter your name (2–80 characters).');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) throw new Error('Use a password with 12–128 characters.');
  return { name, email, password };
}

export async function passwordRecord(password, salt = randomBytes(16).toString('hex')) {
  const hash = await scrypt(password, Buffer.from(salt, 'hex'), 64, { N: 16384, r: 8, p: 1, maxmem: 32 * 1024 * 1024 });
  return { salt, hash: hash.toString('hex') };
}

export async function passwordMatches(password, salt, expectedHash) {
  if (typeof password !== 'string' || password.length > 128 || !/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(expectedHash || '')) return false;
  const { hash } = await passwordRecord(password, salt);
  return timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(expectedHash, 'hex'));
}

export const tokenHash = token => createHash('sha256').update(token).digest('hex');
export const newSessionToken = () => randomBytes(32).toString('base64url');
export const createAdminCookie = token => `${COOKIE}=${token}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Strict`;
export const clearAdminCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;

export function sessionToken(request) {
  const value = request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-muse_session=([^;]+)/)?.[1];
  return /^[A-Za-z0-9_-]{43}$/.test(value || '') ? value : null;
}

export async function adminForRequest(request, sql = database()) {
  const token = sessionToken(request);
  if (!token) return null;
  const rows = await sql`SELECT u.id, u.name, u.email, u.role
    FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash(token)} AND s.expires_at > now() AND u.status = 'approved'
    LIMIT 1`;
  return rows[0] || null;
}

export async function issueSession(sql, userId) {
  const token = newSessionToken();
  await sql`INSERT INTO admin_sessions (token_hash, user_id, expires_at)
    VALUES (${tokenHash(token)}, ${userId}, now() + interval '4 hours')`;
  return createAdminCookie(token);
}

export function authBucket(request, kind, identity = '') {
  const ip = (request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown').split(',')[0].trim().slice(0, 80);
  return createHash('sha256').update(`${process.env.MUSE_ADMIN_KEY}:${kind}:${ip}:${identity}`).digest('hex');
}

export async function underRateLimit(sql, bucket, maximum, seconds) {
  const rows = await sql`INSERT INTO admin_auth_limits (bucket, attempts, window_start)
    VALUES (${bucket}, 1, now())
    ON CONFLICT (bucket) DO UPDATE SET
      attempts = CASE WHEN admin_auth_limits.window_start < now() - (${seconds} * interval '1 second') THEN 1 ELSE admin_auth_limits.attempts + 1 END,
      window_start = CASE WHEN admin_auth_limits.window_start < now() - (${seconds} * interval '1 second') THEN now() ELSE admin_auth_limits.window_start END
    RETURNING attempts`;
  return rows[0].attempts <= maximum;
}
