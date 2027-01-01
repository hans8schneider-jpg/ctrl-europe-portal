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

export function cycleStartDate(cycleKey = currentReportCycleKey()) {
  const [y, m, d] = cycleKey.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/** True if author already sent a report in the current biweekly cycle. */
export function hasReportForCurrentCycle(reports, now = new Date()) {
  const cycleStart = cycleStartDate(currentReportCycleKey(now));
  return (reports || []).some((r) => {
    const created = new Date(r.created_at);
    return Number.isFinite(created.getTime()) && created >= cycleStart;
  });
}

export function latestCycleReport(reports, now = new Date()) {
  const cycleStart = cycleStartDate(currentReportCycleKey(now));
  return (reports || []).find((r) => {
    const created = new Date(r.created_at);
    return Number.isFinite(created.getTime()) && created >= cycleStart;
  }) || null;
}

export function defaultPeriodFrom(lastReportAt, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  if (lastReportAt) {
    const d = new Date(lastReportAt);
    d.setDate(d.getDate() + 1);
    const from = d.toISOString().slice(0, 10);
    // Avoid inverted range when last report was today / in the future relative to "to"
    if (from > today) return today;
    return from;
  }
  const d = new Date(now);
  d.setDate(d.getDate() - 14);
  return d.toISOString().slice(0, 10);
}

export function formatCycleDateCs(cycleKey = currentReportCycleKey()) {
  const start = cycleStartDate(cycleKey);
  return start.toLocaleDateString("cs-CZ", {
    weekday: "long",
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
}

/** Next even-week Friday strictly after the current cycle start. */
export function nextReportCycleKey(now = new Date()) {
  const start = cycleStartDate(currentReportCycleKey(now));
  const d = new Date(start);
  d.setDate(d.getDate() + 14);
  // After ISO week 53, week 1 is also odd. The next cycle starts in week 2.
  if (!isEvenWeekFriday(d)) d.setDate(d.getDate() + 7);
  return currentReportCycleKey(d);
}

/** Even-week Friday immediately before `cycleKey`. */
export function previousReportCycleKey(cycleKey = currentReportCycleKey()) {
  const start = cycleStartDate(cycleKey);
  const d = new Date(start);
  d.setDate(d.getDate() - 1);
  return currentReportCycleKey(d);
}

/** Oldest first, ending with the current cycle. */
export function recentReportCycleKeys(count = 8, now = new Date()) {
  const keys = [];
  let key = currentReportCycleKey(now);
  for (let i = 0; i < count; i += 1) {
    keys.push(key);
    const prev = previousReportCycleKey(key);
    if (prev === key) break;
    key = prev;
  }
  return keys.reverse();
}

export function cycleKeyForReport(createdAt) {
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return null;
  return currentReportCycleKey(date);
}

/** Editable until the next cycle starts. Older reports are view-only. */
export function reportIsEditable(createdAt, now = new Date()) {
  const key = cycleKeyForReport(createdAt);
  return Boolean(key) && key === currentReportCycleKey(now);
}

export function formatCycleShort(cycleKey = currentReportCycleKey()) {
  return cycleStartDate(cycleKey).toLocaleDateString("cs-CZ", {
    day: "numeric",
    month: "numeric",
  });
}

function formatIsoDayCs(iso) {
  if (!iso) return "";
  const date = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric" });
}

/** "30. 11. 2026 – 14. 12. 2026" for a report's period_from / period_to. */
export function formatPeriodCs(from, to) {
  return `${formatIsoDayCs(from)} – ${formatIsoDayCs(to)}`;
}
