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
