import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../../convex/_generated/api";
import { formatDay } from "../../shared/format";
import type { DigestSettings } from "../../shared/digest";
import { errorMessage } from "../lib/errors";
import { ErrorText, Field } from "./ui";

const LOG: Record<string, string> = { sent: "envoyé", empty: "rien à signaler, pas d’envoi", failed: "échec de l’envoi", sending: "en cours" };

export function DigestSettingsCard() {
  const data = useQuery(api.digest.mySettings);
  const save = useMutation(api.digest.updateMySettings);
  const test = useAction(api.digest.sendTest);
  const [f, setF] = useState<DigestSettings | null>(null);
  const [stale, setStale] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (data && !f) { setF(data.settings); setStale(data.settings.staleDays?.toString() ?? ""); } }, [data, f]);
  if (!data || !f) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setMsg(null);
    try { await save({ ...f, staleDays: stale.trim() ? Number(stale) : null }); setMsg("Enregistré."); } catch (err) { setError(errorMessage(err)); }
  };
  const sendTest = async () => {
    setError(null); setMsg(null);
    try {
      const r = await test();
      setMsg(r.status === "sent" ? `E-mail de test envoyé à ${r.to}.` : r.status === "not_configured" ? "L’envoi d’e-mails n’est pas configuré." : "L’envoi a échoué.");
    } catch (err) { setError(errorMessage(err)); }
  };
  const sec = (k: keyof DigestSettings["sections"], label: string) => (
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5" checked={f.sections[k]} onChange={(e) => setF({ ...f, sections: { ...f.sections, [k]: e.target.checked } })} />{label}</label>
  );
  return (
    <section className="card p-4 sm:p-5" aria-labelledby="h-digest">
      <div data-tour="digest">
        <h2 id="h-digest" className="section-title mb-1">Mon résumé quotidien</h2>
        <p className="mb-4 text-sm text-muted">Un e-mail avec vos actions du jour, en retard et à relancer. Aucun e-mail les jours sans rien à signaler.</p>
      </div>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <label className="flex min-h-11 items-center gap-2 font-medium"><input type="checkbox" className="size-5" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />Recevoir le résumé</label>
        <fieldset disabled={!f.enabled} className="grid gap-4 disabled:opacity-60 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Heure d’envoi (heure de Dakar)" htmlFor="dg-time"><input id="dg-time" type="time" step={900} className="input" value={f.sendTime} onChange={(e) => setF({ ...f, sendTime: e.target.value })} /></Field>
          <Field label="Jours" htmlFor="dg-days"><select id="dg-days" className="input" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value as DigestSettings["days"] })}><option value="every">Tous les jours</option><option value="weekdays">Du lundi au vendredi</option></select></Field>
          <Field label="Adresse e-mail" htmlFor="dg-email" hint={f.email ? undefined : `Par défaut : ${data.accountEmail}`}><input id="dg-email" type="email" className="input" placeholder={data.accountEmail} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Seuil « à relancer » (jours)" htmlFor="dg-stale" hint={`Vide = celui de l’espace (${data.workspaceStaleDays} j)`}><input id="dg-stale" type="number" min={1} max={365} className="input" value={stale} onChange={(e) => setStale(e.target.value)} /></Field>
          <fieldset className="sm:col-span-2 lg:col-span-4"><legend className="label">Sections</legend><div className="flex flex-wrap gap-x-6">{sec("overdue", "En retard")}{sec("due", "Aujourd’hui")}{sec("stale", "À relancer")}</div></fieldset>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-primary">Enregistrer</button>
          <button type="button" className="btn" onClick={() => void sendTest()}>M’envoyer un résumé test</button>
          {msg && <span role="status" className="text-sm text-muted">{msg}</span>}
        </div>
        {data.lastLog && <p className="text-sm text-muted">Dernier résumé : {formatDay(data.lastLog.day)} · {LOG[data.lastLog.status]}{data.lastLog.error ? ` (${data.lastLog.error})` : ""}</p>}
        <ErrorText>{error}</ErrorText>
      </form>
    </section>
  );
}
