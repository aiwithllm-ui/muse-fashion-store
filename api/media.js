import { get } from '@vercel/blob';

export async function GET(request) {
  const path = new URL(request.url).searchParams.get('path') || '';
  if (!/^media\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(path)) return new Response('Not found', { status: 404 });
  try {
    const result = await get(path, { access: 'private' });
    if (!result || result.statusCode !== 200) return new Response('Not found', { status: 404 });
    const type = path.endsWith('.png') ? 'image/png' : path.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    return new Response(result.stream, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return new Response('Image unavailable', { status: 503 }); }
}
