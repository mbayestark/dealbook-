// French (fr-SN) formatting used by the app and, later, the emails.
const NBSP = " ";
const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** 12500000 → "12.500.000 FCFA" (points as thousands separators, the owner's preference). */
export function formatFCFA(amount: number): string {
  const digits = String(Math.abs(Math.round(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${amount < 0 ? "-" : ""}${digits}${NBSP}FCFA`;
}

/** "2026-11-28" → "28 nov." (adds the year when it differs from `currentYear`) */
export function formatDay(day: string, currentYear?: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]}${currentYear !== undefined && y !== currentYear ? ` ${y}` : ""}`;
}

/** "2026-11-30" → "lundi 30 novembre" */
export function formatLongDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[wd]} ${d} ${MONTHS[m - 1]}`;
}

/** Relative wording for a past timestamp: "aujourd'hui", "hier", "il y a 5 jours". */
export function formatAgo(ms: number, now: number): string {
  const days = Math.floor((now - ms) / 86400000);
  if (days <= 0) return "aujourd’hui";
  if (days === 1) return "hier";
  return `il y a ${days}${NBSP}jours`;
}

const dayNumber = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / 86400000;

export type DueTone = "late" | "today" | "soon" | "none";
/** When the next action is due, in words (shown next to the date, never colour alone). */
export function dueLabel(day: string | null | undefined, today: string): { text: string; tone: DueTone } {
  if (!day) return { text: "Sans date", tone: "none" };
  const diff = dayNumber(day) - dayNumber(today);
  if (diff < 0) return { text: diff === -1 ? "En retard d’1 j" : `En retard de ${-diff} j`, tone: "late" };
  if (diff === 0) return { text: "Aujourd’hui", tone: "today" };
  if (diff === 1) return { text: "Demain", tone: "soon" };
  return { text: `Dans ${diff} jours`, tone: "soon" };
}

/** ISO 8601 week number of a "YYYY-MM-DD" day. */
export function isoWeek(day: string): number {
  const n = dayNumber(day);
  const weekday = (new Date(n * 86400000).getUTCDay() + 6) % 7; // Monday = 0
  const thursday = n - weekday + 3;
  const yearStart = Date.UTC(new Date(thursday * 86400000).getUTCFullYear(), 0, 1) / 86400000;
  return Math.floor((thursday - yearStart) / 7) + 1;
}

/** "2026-12-01" → "Déc" (for stacked date blocks). */
export function monthShort(day: string): string {
  const m = MONTHS_SHORT[+day.slice(5, 7) - 1].replace(".", "");
  return m.charAt(0).toUpperCase() + m.slice(1);
}
