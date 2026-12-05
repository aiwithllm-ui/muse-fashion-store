const DAY = 24 * 60 * 60 * 1000;
const indiaDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });

export function analyticsPeriod(value, now = new Date()) {
  const days = [7, 30, 90].includes(Number(value)) ? Number(value) : 30;
  const today = indiaDay.format(now);
  const todayStart = Date.parse(`${today}T00:00:00+05:30`);
  const start = new Date(todayStart - (days - 1) * DAY);
  return {
    days,
    start,
    previousStart: new Date(start.getTime() - days * DAY),
    end: new Date(todayStart + DAY)
  };
}

export function dailySeries(start, days, rows) {
  const byDay = new Map(rows.map(row => [row.day, row]));
  return Array.from({ length: days }, (_, index) => {
    const day = indiaDay.format(new Date(start.getTime() + index * DAY));
    const row = byDay.get(day);
    return { day, orders: Number(row?.orders || 0), value: Number(row?.value || 0) };
  });
}
