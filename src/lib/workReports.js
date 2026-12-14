/** Biweekly Friday cycle helpers for work reports. */

export function isoWeekNumber(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}

/** Friday of an even ISO week. */
export function isEvenWeekFriday(date = new Date()) {
  const day = date.getDay(); // 5 = Friday
  if (day !== 5) return false;
  return isoWeekNumber(date) % 2 === 0;
}

/** Cycle key for the most recent even-week Friday on or before `date`. */
export function currentReportCycleKey(date = new Date()) {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  // Walk back to Friday
  while (d.getDay() !== 5) d.setDate(d.getDate() - 1);
  // Walk back to even ISO week Friday
  while (isoWeekNumber(d) % 2 !== 0) d.setDate(d.getDate() - 7);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function shouldShowReportReminder({ now = new Date(), lastReportAt, ackCycleKey }) {
  const cycle = currentReportCycleKey(now);
  if (ackCycleKey === cycle) return { show: false, cycleKey: cycle };
  // Only from that Friday onward
  const [y, m, d] = cycle.split("-").map(Number);
  const cycleDate = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (now < cycleDate) return { show: false, cycleKey: cycle };
  if (lastReportAt && new Date(lastReportAt) >= cycleDate) {
    return { show: false, cycleKey: cycle };
  }
  return { show: true, cycleKey: cycle };
}

export function defaultPeriodFrom(lastReportAt, now = new Date()) {
  if (lastReportAt) {
    const d = new Date(lastReportAt);
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  }
  const d = new Date(now);
  d.setDate(d.getDate() - 14);
  return d.toISOString().slice(0, 10);
}
