// Emails go out through Resend's REST API. RESEND_API_KEY and MAIL_FROM are deployment environment variables
// (synced from the Cloudflare Pages project by scripts/deploy.mjs); without them nothing is sent and the caller
// gets "not_configured" so the admin can copy the link instead.

export type SendResult = { status: "sent" } | { status: "not_configured" } | { status: "failed"; error: string };

export async function sendEmail(msg: { to: string; subject: string; html: string; text: string }): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) return { status: "not_configured" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
    });
    if (res.ok) return { status: "sent" };
    const body = await res.text();
    return { status: "failed", error: `Resend ${res.status}: ${body.slice(0, 300)}` };
  } catch (e) {
    return { status: "failed", error: e instanceof Error ? e.message : String(e) };
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function inviteEmail(p: { appName: string; inviterName: string; inviteeName: string; link: string; accent: string }) {
  const subject = `${p.inviterName} vous invite sur ${p.appName}`;
  const text = `Bonjour ${p.inviteeName},

${p.inviterName} vous invite à rejoindre ${p.appName}, l’outil de suivi des affaires.

Créez votre mot de passe avec ce lien (valable 7 jours) :
${p.link}

Si vous n’attendiez pas cette invitation, ignorez ce message.`;
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f7f5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#17221d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #dde4e0;border-radius:12px" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px">
<p style="margin:0 0 8px;font-size:20px;font-weight:700">${esc(p.appName)}</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5">Bonjour ${esc(p.inviteeName)},<br><br>${esc(p.inviterName)} vous invite à rejoindre <strong>${esc(p.appName)}</strong>, l’outil de suivi des affaires.</p>
<p style="margin:24px 0"><a href="${esc(p.link)}" style="display:inline-block;background:${esc(p.accent)};color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">Créer mon mot de passe</a></p>
<p style="margin:0;font-size:13px;color:#55635c;line-height:1.5">Ce lien est valable 7 jours et ne sert qu’une fois. Si le bouton ne fonctionne pas, copiez cette adresse :<br><span style="word-break:break-all">${esc(p.link)}</span></p>
<p style="margin:16px 0 0;font-size:13px;color:#55635c">Si vous n’attendiez pas cette invitation, ignorez ce message.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html };
}

export function resetCodeEmail(p: { code: string; accent: string }) {
  const subject = `Votre code Dealbook : ${p.code}`;
  const text = `Bonjour,

Voici votre code pour choisir un nouveau mot de passe sur Dealbook :

${p.code}

Il est valable 15 minutes. Si vous n’avez rien demandé, ignorez ce message : votre mot de passe actuel reste valable.`;
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#f6f7f5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#17221d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #dde4e0;border-radius:12px" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px">
<p style="margin:0 0 8px;font-size:20px;font-weight:700">Dealbook</p>
<p style="margin:0 0 16px;font-size:16px;line-height:1.5">Bonjour,<br><br>Voici votre code pour choisir un nouveau mot de passe :</p>
<p style="margin:20px 0;font-size:32px;font-weight:700;letter-spacing:6px;color:${esc(p.accent)};font-family:ui-monospace,Menlo,monospace">${esc(p.code)}</p>
<p style="margin:0;font-size:13px;color:#55635c;line-height:1.5">Il est valable 15 minutes. Si vous n’avez rien demandé, ignorez ce message : votre mot de passe actuel reste valable.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html };
}
