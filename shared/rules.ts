// Business rules shared by the Convex backend and the React app. Pure functions, unit-tested in shared/rules.test.ts.

export type StageFlag = "open" | "won" | "lost" | "dormant";

/** Africa/Dakar is UTC+0 all year (no daylight saving), so a day key is the UTC date. */
export const APP_TIMEZONE = "Africa/Dakar";

export function dayKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

const DAY = 24 * 60 * 60 * 1000;

export function daysBetween(fromMs: number, toMs: number): number {
  return Math.floor((toMs - fromMs) / DAY);
}

export type DealForRules = {
  stageFlag: StageFlag;
  nextActionDate?: string | null; // "YYYY-MM-DD"
  lastTouchedAt: number;
};

/**
 * A deal is stale when its stage is open and either it has no next action date
 * (the rule behind the whole app) or nobody has touched it for `thresholdDays` or more.
 * Won, lost and dormant deals are never stale.
 */
export function isStale(deal: DealForRules, now: number, thresholdDays: number): boolean {
  if (deal.stageFlag !== "open") return false;
  if (!deal.nextActionDate) return true;
  return daysBetween(deal.lastTouchedAt, now) >= thresholdDays;
}

export type TodayBucket = "overdue" | "today" | "upcoming" | "none";

/** Where a deal's next action falls relative to today. Only open stages appear in Aujourd'hui. */
export function actionBucket(deal: DealForRules, now: number): TodayBucket {
  if (deal.stageFlag !== "open" || !deal.nextActionDate) return "none";
  const today = dayKey(now);
  if (deal.nextActionDate < today) return "overdue";
  if (deal.nextActionDate === today) return "today";
  return "upcoming";
}

export function daysOverdue(nextActionDate: string, now: number): number {
  return daysBetween(Date.parse(`${nextActionDate}T00:00:00Z`), Date.parse(`${dayKey(now)}T00:00:00Z`));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidDayKey(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
}
