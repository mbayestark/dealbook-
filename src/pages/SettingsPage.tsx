import { ListSkeleton } from "../components/Loading";
import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { DigestSettingsCard } from "../components/DigestSettingsCard";
import { Dialog, ErrorText, Field, PageHeader } from "../components/ui";
import { errorMessage } from "../lib/errors";
import { formatDay } from "../../shared/format";

const LISTS = [
  ["dealType", "Types d’affaires"],
  ["dealStage", "Étapes"],
  ["propertyType", "Types de biens"],
  ["propertyStatus", "Statuts de biens"],
] as const;
const FLAGS = [["open", "Ouverte"], ["won", "Gagnée"], ["lost", "Perdue"], ["dormant", "En sommeil"]] as const;

export function SettingsPage() {
  const me = useQuery(api.workspace.me);
  if (!me || !("workspace" in me) || !me.workspace || !me.member) return <ListSkeleton />;
  const admin = me.member.role === "admin";
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader eyebrow="Compte" title="Paramètres" />
      <MyProfile name={me.member.displayName} email={me.email} />
      <DigestSettingsCard />
      {admin && <WorkspaceSettings ws={me.workspace} />}
      {admin && <People />}
      {admin && <MorningEmails />}
      <Categories admin={admin} />
      {admin && <SeedImport />}
      {!admin && <p className="text-sm text-muted">Les autres réglages sont réservés à l’administrateur de l’espace.</p>}
    </div>
  );
}

function Card({ title, id, children }: { title: string; id: string; children: React.ReactNode }) {
  return <section className="card p-4 sm:p-5" aria-labelledby={id}><h2 id={id} className="section-title mb-3">{title}</h2>{children}</section>;
}

function MyProfile({ name, email }: { name: string; email: string }) {
  const save = useMutation(api.workspace.updateMyName);
  const [v, setV] = useState(name);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Card title="Mon profil" id="h-me">
      <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); try { await save({ displayName: v }); setMsg("Enregistré."); } catch (err) { setMsg(errorMessage(err)); } }}>
        <div className="min-w-64 flex-1"><Field label="Nom affiché" htmlFor="me-name" hint={email}><input id="me-name" className="input" value={v} onChange={(e) => setV(e.target.value)} /></Field></div>
        <button className="btn btn-primary">Enregistrer</button>
        <Link to="/?visite=1" className="btn">Revoir la visite guidée</Link>
        {msg && <span role="status" className="text-sm text-muted">{msg}</span>}
      </form>
    </Card>
  );
}

function WorkspaceSettings({ ws }: { ws: { name: string; accentColor: string; staleDays: number } }) {
  const save = useMutation(api.workspace.updateSettings);
  const [f, setF] = useState(ws);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setF(ws), [ws]);
  const submit = async (e: FormEvent) => { e.preventDefault(); setMsg(null); try { await save(f); setMsg("Enregistré."); } catch (err) { setMsg(errorMessage(err)); } };
  return (
    <Card title="Espace de travail" id="h-ws">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3" noValidate>
        <Field label="Nom de l’application" htmlFor="ws-name"><input id="ws-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Couleur principale" htmlFor="ws-color"><input id="ws-color" type="color" className="input h-11 p-1" value={f.accentColor} onChange={(e) => setF({ ...f, accentColor: e.target.value })} /></Field>
        <Field label="Seuil « à relancer » (jours)" htmlFor="ws-stale"><input id="ws-stale" type="number" min={1} max={365} className="input" value={f.staleDays} onChange={(e) => setF({ ...f, staleDays: Number(e.target.value) })} /></Field>
        <div className="flex items-center gap-3 sm:col-span-3"><button className="btn btn-primary">Enregistrer</button>{msg && <span role="status" className="text-sm text-muted">{msg}</span>}</div>
      </form>
    </Card>
  );
}

type MemberRow = { userId: Id<"users">; displayName: string; email: string; role: "admin" | "member" };

/** Confirms removing someone: who takes over their deals, and what happens to their account. */
function RemoveMember({ member, others, defaultHeir, onClose }: { member: MemberRow; others: MemberRow[]; defaultHeir?: Id<"users">; onClose: () => void }) {
  const remove = useMutation(api.workspace.removeMember);
  const deals = useQuery(api.deals.list);
  const [heir, setHeir] = useState<string>(defaultHeir ?? others[0]?.userId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const count = deals?.filter((d) => d.assignedTo === member.userId).length;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(null); setBusy(true);
    try { await remove({ userId: member.userId, reassignTo: heir as Id<"users"> }); onClose(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} title={`Retirer ${member.displayName}`}>
      <form onSubmit={submit} className="grid gap-4">
        <ul className="list-disc space-y-1 pl-5 text-[15px]">
          <li>{member.displayName} est déconnecté immédiatement, sur tous ses appareils, et son compte est supprimé.</li>
          <li>Son nom reste sur l’historique (échanges notés, documents), avec la mention « ancien membre ».</li>
          <li>Vous pourrez l’inviter de nouveau plus tard.</li>
        </ul>
        <Field label={count === undefined ? "Ses affaires passent à" : `Ses affaires (${count}) passent à`} htmlFor="rm-heir">
          <select id="rm-heir" className="input" value={heir} onChange={(e) => setHeir(e.target.value)}>
            {others.map((o) => <option key={o.userId} value={o.userId}>{o.displayName}</option>)}
          </select>
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button className="btn border-transparent bg-late text-white hover:bg-[#8f1c13]" disabled={busy || !heir}>{busy ? "Retrait…" : `Retirer ${member.displayName}`}</button>
        </div>
      </form>
    </Dialog>
  );
}

function People() {
  const members = useQuery(api.workspace.members) ?? [];
  const me = useQuery(api.workspace.me);
  const [removing, setRemoving] = useState<MemberRow | null>(null);
  const invites = useQuery(api.workspace.invites) ?? [];
  const createInvite = useAction(api.invites.create);
  const resend = useAction(api.invites.resend);
  const revoke = useMutation(api.workspace.revokeInvite);
  const [f, setF] = useState({ email: "", displayName: "", role: "member" as "member" | "admin" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ email: string; link: string; emailStatus: "sent" | "failed" | "not_configured" } | null>(null);
  const [copied, setCopied] = useState(false);
  const run = async (email: string, f2: () => Promise<{ link: string; emailStatus: "sent" | "failed" | "not_configured" }>) => {
    setError(null); setResult(null); setCopied(false); setBusy(true);
    try { const r = await f2(); setResult({ email, ...r }); return true; } catch (err) { setError(errorMessage(err)); return false; } finally { setBusy(false); }
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(f.email.trim().toLowerCase(), () => createInvite(f))) setF({ email: "", displayName: "", role: "member" });
  };
  const STATUS: Record<string, string> = { sent: "e-mail envoyé", failed: "échec de l’envoi", not_configured: "e-mail non configuré" };
  return (
    <Card title="Personnes" id="h-people">
      <ul className="divide-y divide-line">
        {members.map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><strong>{m.displayName}</strong> <span className="break-all text-muted">· {m.email}</span></span>
            <span className="flex items-center gap-2">
              <span className="text-sm text-muted">{m.role === "admin" ? "Administrateur" : "Membre"}</span>
              {me?.userId !== m.userId && <button className="btn btn-sm" onClick={() => setRemoving(m)} aria-label={`Retirer ${m.displayName} de l’espace`}>Retirer</button>}
            </span>
          </li>
        ))}
        {invites.map((i) => (
          <li key={i._id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><strong>{i.displayName}</strong> <span className="text-muted">· {i.email} · invitation en attente{i.emailStatus ? ` (${STATUS[i.emailStatus]})` : ""}{i.expired ? " · lien expiré" : ""}</span></span>
            <span className="flex gap-2">
              <button className="btn btn-sm" disabled={busy} onClick={() => void run(i.email, () => resend({ inviteId: i._id }))}>Renvoyer</button>
              <button className="btn btn-sm" onClick={() => { setError(null); void revoke({ inviteId: i._id }).catch((err: unknown) => setError(errorMessage(err))); }}>Annuler l’invitation</button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end" noValidate>
        <Field label="Nom" htmlFor="inv-name"><input id="inv-name" className="input" value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
        <Field label="E-mail" htmlFor="inv-email"><input id="inv-email" type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Rôle" htmlFor="inv-role"><select id="inv-role" className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as "member" | "admin" })}><option value="member">Membre</option><option value="admin">Administrateur</option></select></Field>
        <button className="btn btn-primary" disabled={busy}>{busy ? "Envoi…" : "Inviter"}</button>
      </form>
      <p className="mt-2 text-sm text-muted">La personne reçoit un e-mail avec un lien personnel, valable 7 jours, pour créer son mot de passe. « Renvoyer » envoie un nouveau lien et désactive l’ancien.</p>
      {result && (
        <div role="status" className={`mt-3 rounded-lg px-3 py-2 text-sm ${result.emailStatus === "sent" ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`}>
          {result.emailStatus === "sent" ? <p className="font-medium">Invitation envoyée à {result.email}.</p> : (
            <>
              <p className="font-medium">{result.emailStatus === "failed" ? "L’e-mail n’a pas pu partir." : "L’envoi d’e-mails n’est pas encore configuré."} Transmettez ce lien à {result.email} (par WhatsApp par exemple) :</p>
              <div className="mt-2 flex gap-2">
                <input readOnly aria-label="Lien d’invitation" className="input min-h-9 font-mono text-xs" value={result.link} onFocus={(e) => e.target.select()} />
                <button className="btn btn-sm" onClick={() => void navigator.clipboard.writeText(result.link).then(() => setCopied(true))}>{copied ? "Copié" : "Copier"}</button>
              </div>
            </>
          )}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
      {removing && <RemoveMember member={removing} others={members.filter((m) => m.userId !== removing.userId)} defaultHeir={me?.userId} onClose={() => setRemoving(null)} />}
    </Card>
  );
}

function Categories({ admin }: { admin: boolean }) {
  const all = useQuery(api.categories.list, { includeArchived: true });
  if (!all) return null;
  return (
    <Card title="Catégories" id="h-cats">
      <p className="mb-4 text-sm text-muted">Chaque liste se modifie ici : ajouter, renommer, réordonner, changer la couleur, archiver. Une catégorie utilisée ne peut pas être supprimée, seulement archivée.</p>
      <div className="grid gap-6 lg:grid-cols-2">{LISTS.map(([list, label]) => <CategoryList key={list} list={list} label={label} items={all.filter((c) => c.list === list)} admin={admin} />)}</div>
    </Card>
  );
}

function CategoryList({ list, label, items, admin }: { list: Doc<"categories">["list"]; label: string; items: Doc<"categories">[]; admin: boolean }) {
  const create = useMutation(api.categories.create);
  const update = useMutation(api.categories.update);
  const reorder = useMutation(api.categories.reorder);
  const remove = useMutation(api.categories.remove);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const run = async (f: () => Promise<unknown>) => { setError(null); try { await f(); } catch (e) { setError(errorMessage(e)); } };
  const active = items.filter((c) => !c.archived);
  const archived = items.filter((c) => c.archived);
  const move = (i: number, d: -1 | 1) => { const ids = active.map((c) => c._id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; void run(() => reorder({ list, ids })); };
  return (
    <div>
      <h3 className="mb-2 font-semibold">{label}</h3>
      <ul className="divide-y divide-line rounded-lg border border-line">
        {active.map((c, i) => (
          <li key={c._id} className="flex flex-wrap items-center gap-2 px-2 py-1.5">
            {admin ? <>
              <input aria-label={`Couleur de ${c.name}`} type="color" className="size-9 shrink-0 cursor-pointer rounded border border-line" defaultValue={c.color} onBlur={(e) => e.target.value !== c.color && void run(() => update({ id: c._id, color: e.target.value }))} />
              <input aria-label={`Nom de ${c.name}`} className="input flex-1 basis-32" defaultValue={c.name} onBlur={(e) => e.target.value.trim() !== c.name && void run(() => update({ id: c._id, name: e.target.value }))} />
              {list === "dealStage" && (
                <select aria-label={`Comportement de ${c.name}`} className="input w-auto" value={c.flag ?? "open"} onChange={(e) => void run(() => update({ id: c._id, flag: e.target.value as NonNullable<Doc<"categories">["flag"]> }))}>
                  {FLAGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              )}
              <button className="btn btn-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Monter ${c.name}`}>↑</button>
              <button className="btn btn-sm" disabled={i === active.length - 1} onClick={() => move(i, 1)} aria-label={`Descendre ${c.name}`}>↓</button>
              <button className="btn btn-sm" onClick={() => void run(() => update({ id: c._id, archived: true }))}>Archiver</button>
              <button className="btn btn-sm text-late" onClick={() => void run(() => remove({ id: c._id as Id<"categories"> }))}>Supprimer</button>
            </> : <span className="flex items-center gap-2 py-1"><span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: c.color }} />{c.name}{list === "dealStage" && <span className="text-xs text-muted">({FLAGS.find((f) => f[0] === c.flag)?.[1]})</span>}</span>}
          </li>
        ))}
      </ul>
      {admin && archived.length > 0 && (
        <p className="mt-2 text-sm text-muted">Archivées : {archived.map((c, i) => <span key={c._id}>{i > 0 && ", "}{c.name} <button className="link" onClick={() => void run(() => update({ id: c._id, archived: false }))}>restaurer</button></span>)}</p>
      )}
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void run(async () => { await create({ list, name }); setName(""); }); }}>
        <label htmlFor={`new-${list}`} className="sr-only">Nouvelle entrée : {label}</label>
        <input id={`new-${list}`} className="input" placeholder="Nouvelle entrée" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn btn-sm">Ajouter</button>
      </form>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

function SeedImport() {
  const importSeed = useMutation(api.seed.importSeed);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const onFile = async (file: File) => {
    setError(null); setResult(null);
    try {
      const data = JSON.parse(await file.text());
      const r = await importSeed({ data });
      setResult(`${r.dealsCreated} affaire(s) créée(s), ${r.dealsUpdated} mise(s) à jour · ${r.contactsCreated} contact(s) créé(s), ${r.contactsUpdated} mis à jour · ${r.links} lien(s).${r.ownerFound ? "" : " Le propriétaire n’a pas encore de compte : les affaires vous sont attribuées pour l’instant."}`);
    } catch (e) { setError(e instanceof SyntaxError ? "Fichier illisible (JSON attendu)." : errorMessage(e)); }
  };
  return (
    <Card title="Données initiales" id="h-seed">
      <p className="text-sm text-muted">Importez le fichier du portefeuille (JSON). Il n’est pas stocké dans le code. Relancer l’import met à jour sans créer de doublons, et ne touche pas aux étapes ni aux prochaines actions déjà saisies.</p>
      <label htmlFor="seed-file" className="label mt-3">Fichier</label>
      <input id="seed-file" type="file" accept="application/json,.json" className="input pt-2" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
      {result && <p role="status" className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-900">{result}</p>}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

const SEND_STATUS: Record<string, [string, string]> = {
  sent: ["Envoyé", "bg-[#e3f1ee] text-deep"],
  empty: ["Rien à signaler, pas d’e-mail", "bg-paper text-[#34423b]"],
  failed: ["Échec", "bg-[#fdecea] text-late"],
  sending: ["Bloqué pendant l’envoi", "bg-[#fdecea] text-late"],
};

/** Admin: who gets the morning email, at which address, and how the last send went. */
function MorningEmails() {
  const rows = useQuery(api.digest.overview);
  return (
    <Card title="Résumés du matin" id="h-morning">
      {!rows ? <div className="skeleton h-16 w-full" /> : (
        <ul className="divide-y divide-line">
          {rows.map((r) => {
            const st = r.last && SEND_STATUS[r.last.status];
            return (
              <li key={r.userId} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>{r.displayName}</strong>
                  <span className="text-[13px] text-muted">{r.enabled ? `${r.sendTime.replace(":", " h ")} · ${r.days === "every" ? "tous les jours" : "en semaine"}` : "Résumé désactivé"}</span>
                </div>
                <p className="text-[13.5px] text-muted">Envoyé à <span className="break-all">{r.to}</span>{r.to !== r.accountEmail && <> (adresse choisie dans ses réglages ; compte : <span className="break-all">{r.accountEmail}</span>)</>}</p>
                {r.last && st ? (
                  <p className="flex flex-wrap items-center gap-2 text-[13.5px]">
                    <span className="text-muted">Dernier : {formatDay(r.last.day)} à {new Date(r.last.at).toISOString().slice(11, 16).replace(":", " h ")}</span>
                    <span className={`rounded-full px-2.5 py-1 text-[12px] leading-none font-bold ${st[1]}`}>{st[0]}</span>
                    {r.last.error && <span className="text-late">{r.last.error}</span>}
                  </p>
                ) : <p className="text-[13.5px] text-muted">Aucun envoi pour l’instant.</p>}
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-[13px] text-muted">« Envoyé » veut dire que le service d’e-mail l’a accepté. S’il n’est pas arrivé, regardez dans les indésirables ou l’onglet Promotions, et ajoutez l’expéditeur à vos contacts.</p>
    </Card>
  );
}
