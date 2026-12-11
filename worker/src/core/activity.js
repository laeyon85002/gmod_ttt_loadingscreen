// Shapes the playtime answer: total, last day seen, minutes per day for 28 days.
import { dayWindow } from "./time.js";

export const HISTORY_DAYS = 28;

/**
 * today: "YYYY-MM-DD" (Berlin); player: { total_minutes, last_seen } or null;
 * rows: [{ day, minutes }] -> { totalMinutes, lastSeen, days: number[28], oldest first }.
 */
export function buildActivity({ today, player, rows }) {
  const window = dayWindow(today, HISTORY_DAYS);
  const index = new Map(window.map((d, i) => [d, i]));
  const days = new Array(HISTORY_DAYS).fill(0);
  for (const r of rows) {
    const i = index.get(r.day);
    if (i !== undefined) days[i] = Number(r.minutes) || 0;
  }
  return {
    totalMinutes: Number(player?.total_minutes) || 0,
    lastSeen: player?.last_seen || null,
    days,
  };
}

/** First day of the history window, for the database query. */
export function historyStart(today) {
  return dayWindow(today, HISTORY_DAYS)[0];
}
