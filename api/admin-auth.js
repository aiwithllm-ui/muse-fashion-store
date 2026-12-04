import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const COOKIE = '__Host-muse_admin';
const LIFETIME_MS = 4 * 60 * 60 * 1000;

export function adminConfigured() {
  return typeof process.env.MUSE_ADMIN_KEY === 'string' && process.env.MUSE_ADMIN_KEY.length >= 32;
}

export function validAdminKey(supplied) {
  if (!adminConfigured() || typeof supplied !== 'string' || supplied.length > 512) return false;
  const expected = Buffer.from(process.env.MUSE_ADMIN_KEY);
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function sign(value) {
  return createHmac('sha256', process.env.MUSE_ADMIN_KEY).update(value).digest('base64url');
}

export function createAdminCookie(now = Date.now()) {
  const body = `${now + LIFETIME_MS}.${randomBytes(16).toString('base64url')}`;
  return `${COOKIE}=${body}.${sign(body)}; Path=/; Max-Age=${LIFETIME_MS / 1000}; HttpOnly; Secure; SameSite=Strict`;
}

export function clearAdminCookie() {
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
}

export function validAdminSession(request, now = Date.now()) {
  if (!adminConfigured()) return false;
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-muse_admin=([^;]+)/)?.[1];
  if (!cookie || cookie.length > 200) return false;
  const match = cookie.match(/^(\d{13})\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return false;
  const expires = Number(match[1]);
  if (expires <= now || expires > now + LIFETIME_MS) return false;
  const actual = Buffer.from(match[3]);
  const expected = Buffer.from(sign(`${match[1]}.${match[2]}`));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  return origin === new URL(request.url).origin && (!fetchSite || fetchSite === 'same-origin');
}
