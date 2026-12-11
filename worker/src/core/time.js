// Calendar days in Europe/Berlin without relying on time zone data.
// EU rule (since 1996): summer time from the last Sunday of March, 01:00 UTC,
// to the last Sunday of October, 01:00 UTC. Pure arithmetic on epoch milliseconds.

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

function lastSundayUtc(year, monthIndex) {
  const lastDay = Date.UTC(year, monthIndex + 1, 0);
  const weekday = new Date(lastDay).getUTCDay(); // 0 = Sunday
  return lastDay - weekday * DAY;
}

function berlinOffset(ms) {
  const year = new Date(ms).getUTCFullYear();
  const start = lastSundayUtc(year, 2) + HOUR;
  const end = lastSundayUtc(year, 9) + HOUR;
  return ms >= start && ms < end ? 2 * HOUR : HOUR;
}

function formatUtcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Epoch milliseconds -> "YYYY-MM-DD" as the calendar shows it in Berlin. */
export function berlinDay(ms) {
  return formatUtcDay(ms + berlinOffset(ms));
}

/** "YYYY-MM-DD" shifted by whole days. */
export function addDays(day, delta) {
  return formatUtcDay(Date.parse(day + "T00:00:00Z") + delta * DAY);
}

/** The last `count` days ending with `today`, oldest first. */
export function dayWindow(today, count = 28) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) out.push(addDays(today, -i));
  return out;
}
