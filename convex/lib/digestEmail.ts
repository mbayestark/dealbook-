import { formatAgo, formatDay, formatLongDay } from "../../shared/format";

type Item = { id: string; title: string; nextAction: string | null; nextActionDate: string | null; lastTouchedAt: number };
export type DigestContent = {
  appName: string; accent: string; name: string; day: string; staleDays: number;
  due: Item[]; overdue: (Item & { daysLate: number })[]; stale: Item[];
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const plural = (n: number, s: string) => `${n} ${s}${n > 1 ? "s" : ""}`;

function shell(appName: string, body: string) {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f7f5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#17221d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:600px;background:#ffffff;border:1px solid #dde4e0;border-radius:12px" cellpadding="0" cellspacing="0">
<tr><td style="padding:24px">${body}</td></tr></table>
<p style="font-size:12px;color:#55635c;margin:12px 0 0">${esc(appName)} · Vous pouvez modifier ou couper ces e-mails dans Paramètres.</p>
</td></tr></table></body></html>`;
}

/** Daily digest: overdue, due today, then à relancer. Each item links to its deal. */
export function digestEmail(c: DigestContent, site: string, test = false) {
  const n = c.due.length + c.overdue.length;
  const subject = `${test ? "[Test] " : ""}${n ? `${plural(n, "action")} aujourd’hui` : "Rien de prévu aujourd’hui"}${c.stale.length ? ` · ${c.stale.length} à relancer` : ""} — ${c.appName}`;
  const link = (i: Item) => `${site}/affaires/${i.id}`;
  const section = (title: string, items: string[], colour: string) => items.length
    ? `<h2 style="font-size:16px;margin:20px 0 8px;color:${colour}">${title}</h2><ul style="margin:0;padding-left:18px;font-size:15px;line-height:1.5">${items.join("")}</ul>` : "";
  const li = (i: Item, extra: string) => `<li style="margin:0 0 8px"><a href="${esc(link(i))}" style="color:#17221d;font-weight:600">${esc(i.title)}</a><br><span style="color:#55635c">${extra}</span></li>`;
  const html = shell(c.appName, `
<p style="margin:0;font-size:20px;font-weight:700">Bonjour ${esc(c.name)},</p>
<p style="margin:6px 0 0;color:#55635c">${esc(formatLongDay(c.day))}${test ? " · e-mail de test" : ""}</p>
${section(`En retard (${c.overdue.length})`, c.overdue.map((i) => li(i, `→ ${esc(i.nextAction ?? "")} · prévu le ${esc(formatDay(i.nextActionDate!))}, ${plural(i.daysLate, "jour")} de retard`)), "#8c1717")}
${section(`Aujourd’hui (${c.due.length})`, c.due.map((i) => li(i, `→ ${esc(i.nextAction ?? "")}`)), "#17221d")}
${section(`À relancer (${c.stale.length})`, c.stale.map((i) => li(i, i.nextActionDate ? `Sans activité depuis ${c.staleDays} jours ou plus · touchée ${esc(formatAgo(i.lastTouchedAt, Date.now()))}` : "Aucune prochaine action datée")), "#8a5300")}
${n + c.stale.length === 0 ? `<p style="margin:20px 0 0">Rien à signaler.</p>` : ""}
<p style="margin:24px 0 0"><a href="${esc(site)}/" style="display:inline-block;background:${esc(c.accent)};color:#fff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px">Ouvrir ${esc(c.appName)}</a></p>`);
  const lines = (title: string, items: string[]) => (items.length ? `${title}\n${items.join("\n")}\n\n` : "");
  const text = `Bonjour ${c.name},\n${formatLongDay(c.day)}\n\n`
    + lines(`EN RETARD (${c.overdue.length})`, c.overdue.map((i) => `- ${i.title} → ${i.nextAction ?? ""} (${plural(i.daysLate, "jour")} de retard) ${link(i)}`))
    + lines(`AUJOURD’HUI (${c.due.length})`, c.due.map((i) => `- ${i.title} → ${i.nextAction ?? ""} ${link(i)}`))
    + lines(`À RELANCER (${c.stale.length})`, c.stale.map((i) => `- ${i.title} ${link(i)}`))
    + (n + c.stale.length === 0 ? "Rien à signaler.\n\n" : "")
    + `${site}/`;
  return { subject, html, text };
}

export function reminderEmail(r: { appName: string; accent: string; name: string; title: string; nextAction: string; nextActionDate: string | null; dealId: string }, site: string) {
  const link = `${site}/affaires/${r.dealId}`;
  const subject = `Rappel : ${r.nextAction || r.title}`;
  const html = shell(r.appName, `
<p style="margin:0;font-size:18px;font-weight:700">Rappel</p>
<p style="margin:12px 0 0;font-size:16px">${esc(r.nextAction)}</p>
<p style="margin:6px 0 0;color:#55635c">${esc(r.title)}${r.nextActionDate ? ` · prévu le ${esc(formatDay(r.nextActionDate))}` : ""}</p>
<p style="margin:20px 0 0"><a href="${esc(link)}" style="display:inline-block;background:${esc(r.accent)};color:#fff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px">Ouvrir l’affaire</a></p>`);
  const text = `Rappel pour ${r.name}\n\n${r.nextAction}\n${r.title}${r.nextActionDate ? ` · prévu le ${formatDay(r.nextActionDate)}` : ""}\n\n${link}`;
  return { subject, html, text };
}
