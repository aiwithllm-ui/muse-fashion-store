import { database, databaseReady } from '../lib/db.js';
import { adminConfigured, adminForRequest } from '../lib/admin-auth.js';
import { analyticsPeriod, dailySeries } from '../lib/analytics.js';
import { logServerError } from '../lib/safe-log.js';

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const respond = (body, status = 200) => Response.json(body, { status, headers });

export async function GET(request) {
  if (!databaseReady() || !adminConfigured()) return respond({ error: 'Admin service is not configured.' }, 503);
  try {
    const admin = await adminForRequest(request);
    if (!admin) return respond({ error: 'Sign in to view analytics.' }, 401);
    const { days, start, previousStart, end } = analyticsPeriod(new URL(request.url).searchParams.get('days'));
    const sql = database();
    const [summary, trend, statuses, products, coupons] = await Promise.all([
      sql`SELECT
        count(*) FILTER (WHERE created_at >= ${start})::integer AS orders,
        coalesce(sum((data->>'total')::numeric) FILTER (WHERE created_at >= ${start}), 0)::integer AS value,
        coalesce(sum((data->>'total')::numeric) FILTER (WHERE created_at >= ${start} AND status IN ('approved','fulfilled')), 0)::integer AS approved_value,
        count(*) FILTER (WHERE created_at < ${start})::integer AS previous_orders,
        coalesce(sum((data->>'total')::numeric) FILTER (WHERE created_at < ${start}), 0)::integer AS previous_value
        FROM orders WHERE created_at >= ${previousStart} AND created_at < ${end}`,
      sql`SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
        count(*)::integer AS orders,
        coalesce(sum((data->>'total')::numeric), 0)::integer AS value
        FROM orders WHERE created_at >= ${start} AND created_at < ${end}
        GROUP BY day ORDER BY day`,
      sql`SELECT status, count(*)::integer AS count
        FROM orders WHERE created_at >= ${start} AND created_at < ${end}
        GROUP BY status`,
      sql`SELECT item->>'id' AS id,
        sum((item->>'qty')::integer)::integer AS units,
        sum((item->>'qty')::integer * (item->>'unitPrice')::numeric)::integer AS value
        FROM orders CROSS JOIN LATERAL jsonb_array_elements(data->'items') AS item
        WHERE created_at >= ${start} AND created_at < ${end} AND status <> 'declined'
        GROUP BY item->>'id' ORDER BY units DESC, value DESC LIMIT 5`,
      sql`SELECT coalesce(nullif(data->'coupon'->>'code', ''), 'No coupon') AS code,
        count(*)::integer AS orders,
        coalesce(sum((data->>'discount')::numeric), 0)::integer AS savings
        FROM orders WHERE created_at >= ${start} AND created_at < ${end}
        GROUP BY code ORDER BY orders DESC, code LIMIT 5`
    ]);
    return respond({ days, start: start.toISOString(), end: end.toISOString(),
      summary: summary[0], trend: dailySeries(start, days, trend), statuses, products, coupons });
  } catch (error) {
    logServerError('Admin analytics failed', error);
    return respond({ error: 'Could not load analytics.' }, 503);
  }
}
