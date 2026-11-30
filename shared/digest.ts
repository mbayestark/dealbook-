// When a person's daily digest is due. Africa/Dakar is UTC+0 all year, so clock times are UTC.

export type DigestSettings = {
  enabled: boolean;
  sendTime: string; // "HH:MM", Africa/Dakar
  days: "every" | "weekdays";
  email: string; // empty = account email
  sections: { due: boolean; overdue: boolean; stale: boolean };
  staleDays: number | null; // null = the workspace threshold
};

export const DEFAULT_DIGEST: DigestSettings = {
  enabled: true,
  sendTime: "07:30",
  days: "every",
  email: "",
  sections: { due: true, overdue: true, stale: true },
  staleDays: null,
};

export function isValidTime(t: string): boolean {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  return !!m;
}

export function minutesOfDay(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Due when the digest is on, today is a sending day, the chosen time has passed, and today's digest
 * has not been handled yet (sent, empty or failed — one attempt per day, failures are logged, not retried).
 */
export function digestDue(s: DigestSettings, now: number, alreadyHandledToday: boolean): boolean {
  if (!s.enabled || alreadyHandledToday) return false;
  const d = new Date(now);
  const weekday = d.getUTCDay(); // 0 = Sunday
  if (s.days === "weekdays" && (weekday === 0 || weekday === 6)) return false;
  return d.getUTCHours() * 60 + d.getUTCMinutes() >= minutesOfDay(s.sendTime);
}

/** "2026-12-02T08:00" from a datetime-local input → epoch ms, read as Africa/Dakar (UTC). */
export function parseLocalDateTime(v: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const ms = Date.parse(`${v}:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

export function toLocalDateTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 16);
}
