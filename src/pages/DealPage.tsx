import { useMutation, useQuery } from "convex/react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { CategorySelect } from "../components/CategorySelect";
import { DealPropertiesCard } from "../components/DealPropertiesCard";
import { DocumentsCard } from "../components/DocumentsCard";
import { KIND_LABEL, LogInteractionDialog } from "../components/DealDialogs";
import { Icon } from "../components/icons";
import { ErrorText, Field, Pill } from "../components/ui";
import { formatAgo, formatDay } from "../../shared/format";
import { dayKey, isStale } from "../../shared/rules";
import { parseLocalDateTime, toLocalDateTime } from "../../shared/digest";
import { errorMessage } from "../lib/errors";
import { todayKey } from "../lib/dates";

export function DealPage() {
  const { id } = useParams();
  const data = useQuery(api.deals.get, { id: id as Id<"deals"> });
  const cats = useQuery(api.categories.list, {});
  const members = useQuery(api.workspace.members);
  const me = useQuery(api.workspace.me);
  const [logOpen, setLogOpen] = useState(false);
  if (data === undefined || !cats || !members || !me) return <p className="text-muted">Chargement…</p>;
  if (data === null) return <p>Affaire introuvable. <Link to="/" className="link">Retour</Link></p>;
  const { deal } = data;
  const stage = cats.find((c) => c._id === deal.stageId);
  const staleDays = "workspace" in me && me.workspace ? me.workspace.staleDays : 14;
  const stale = isStale({ stageFlag: stage?.flag ?? "open", nextActionDate: deal.nextActionDate, lastTouchedAt: deal.lastTouchedAt }, Date.now(), staleDays);

  return (
    <>
      <Link to="/pipeline" className="link inline-flex min-h-9 items-center gap-1 text-sm"><Icon name="back" className="size-4" />Pipeline</Link>
      <TitleEditor deal={deal} />
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
        {stage && <Pill color={stage.color}>{stage.name}</Pill>}
        {stale && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">À relancer</span>}
        <span>Créée par {data.createdByName} · modifiée par {data.updatedByName} {formatAgo(deal.lastTouchedAt, Date.now())}</span>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <NextActionCard deal={deal} members={members} stageOpen={(stage?.flag ?? "open") === "open"} onLog={() => setLogOpen(true)} assigneeName={data.assigneeName} />
          <section className="card p-5" aria-labelledby="h-timeline">
            <div className="flex items-center justify-between gap-2">
              <h2 id="h-timeline" className="section-title">Historique des échanges</h2>
              <button className="btn btn-sm" onClick={() => setLogOpen(true)}><Icon name="chat" className="size-4" />Noter</button>
            </div>
            {data.interactions.length === 0 ? <p className="mt-3 text-muted">Aucun échange noté.</p> : (
              <ol className="mt-3 space-y-3">
                {data.interactions.map((i) => (
                  <li key={i._id} className="border-l-2 pl-3" style={{ borderColor: "var(--accent)" }}>
                    <p className="text-xs font-medium text-muted">{formatDay(i.date)} · {KIND_LABEL[i.kind]} · {i.authorName}</p>
                    <p>{i.summary}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <DocumentsCard target={{ kind: "deal", id: deal._id }} />
          <DealPropertiesCard dealId={deal._id} />
          <NotesCard deal={deal} />
        </div>
        <div className="space-y-5">
          <DetailsCard deal={deal} cats={cats} members={members} />
          <ContactsCard dealId={deal._id} contacts={data.contacts} />
        </div>
      </div>
      <LogInteractionDialog open={logOpen} onClose={() => setLogOpen(false)} dealId={deal._id} dealTitle={deal.title} currentStageId={deal.stageId} />
    </>
  );
}

function TitleEditor({ deal }: { deal: Doc<"deals"> }) {
  const update = useMutation(api.deals.update);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(deal.title);
  useEffect(() => setTitle(deal.title), [deal.title]);
  if (!editing) return (
    <div className="mt-1 flex items-start gap-1">
      <h1 className="text-xl font-bold leading-tight tracking-tight sm:text-2xl">{deal.title}</h1>
      <button className="btn-icon -mt-1" onClick={() => setEditing(true)} aria-label="Renommer l’affaire" title="Renommer"><Icon name="edit" className="size-[18px]" /></button>
    </div>
  );
  return (
    <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); await update({ id: deal._id, title }); setEditing(false); }}>
      <label htmlFor="deal-title" className="sr-only">Titre</label>
      <input id="deal-title" className="input text-lg font-semibold" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      <button className="btn btn-primary">OK</button><button type="button" className="btn" onClick={() => setEditing(false)}>Annuler</button>
    </form>
  );
}

type Members = { userId: Id<"users">; displayName: string }[];

function NextActionCard({ deal, members, stageOpen, onLog, assigneeName }: { deal: Doc<"deals">; members: Members; stageOpen: boolean; onLog: () => void; assigneeName: string }) {
  const set = useMutation(api.deals.setNextAction);
  const [editing, setEditing] = useState(false);
  const [what, setWhat] = useState(deal.nextAction ?? "");
  const [when, setWhen] = useState(deal.nextActionDate ?? todayKey());
  const [who, setWho] = useState<string>(deal.assignedTo);
  const [remind, setRemind] = useState(deal.reminderAt && !deal.reminderSentAt ? toLocalDateTime(deal.reminderAt) : "");
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    const reminderAt = remind ? parseLocalDateTime(remind) : null;
    if (remind && reminderAt === null) return setError("Date du rappel invalide.");
    try { await set({ id: deal._id, nextAction: what, nextActionDate: when, assignedTo: who as Id<"users">, reminderAt }); setEditing(false); } catch (err) { setError(errorMessage(err)); }
  };
  return (
    <section className="card p-5" aria-labelledby="h-next">
      <h2 id="h-next" className="section-title">Prochaine action</h2>
      {!stageOpen ? <p className="mt-2 text-muted">Étape fermée : aucune action prévue.</p> : editing ? (
        <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
          <Field label="Quoi" htmlFor="na-what"><input id="na-what" className="input" value={what} onChange={(e) => setWhat(e.target.value)} autoFocus /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Quand" htmlFor="na-when"><input id="na-when" type="date" className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
            <Field label="Qui" htmlFor="na-who"><select id="na-who" className="input" value={who} onChange={(e) => setWho(e.target.value)}>{members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}</select></Field>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 basis-56"><Field label="Rappel par e-mail (facultatif, heure de Dakar)" htmlFor="na-remind" hint="Envoyé à la personne responsable, à 15 minutes près."><input id="na-remind" type="datetime-local" className="input" value={remind} onChange={(e) => setRemind(e.target.value)} /></Field></div>
            {!remind && <button type="button" className="btn btn-sm mb-6" onClick={() => setRemind(`${when}T08:00`)}>Le jour J à 8 h</button>}
            {remind && <button type="button" className="btn btn-sm mb-6" onClick={() => setRemind("")}>Sans rappel</button>}
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="flex gap-2"><button className="btn btn-primary">Enregistrer</button><button type="button" className="btn" onClick={() => setEditing(false)}>Annuler</button></div>
        </form>
      ) : (
        <>
          {deal.nextAction ? (
            <>
              <p className="mt-2 text-lg">{deal.nextAction} <span className="text-muted">· {deal.nextActionDate ? formatDay(deal.nextActionDate) : "sans date"} · {assigneeName}</span></p>
              {deal.reminderAt && <p className="text-sm text-muted">{deal.reminderSentAt ? "Rappel envoyé" : `Rappel par e-mail le ${formatDay(dayKey(deal.reminderAt))} à ${toLocalDateTime(deal.reminderAt).slice(11)}`}</p>}
            </>
          ) : <p className="mt-2 font-medium text-amber-900">Aucune prochaine action : cette affaire apparaît dans « À relancer ».</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={onLog}>Noter un échange</button>
            <button className="btn" onClick={() => { setWhat(deal.nextAction ?? ""); setWhen(deal.nextActionDate ?? todayKey()); setWho(deal.assignedTo); setRemind(deal.reminderAt && !deal.reminderSentAt ? toLocalDateTime(deal.reminderAt) : ""); setEditing(true); }}>{deal.nextAction ? "Modifier" : "Définir la prochaine action"}</button>
          </div>
        </>
      )}
    </section>
  );
}

function DetailsCard({ deal, cats, members }: { deal: Doc<"deals">; cats: Doc<"categories">[]; members: Members }) {
  const update = useMutation(api.deals.update);
  const [error, setError] = useState<string | null>(null);
  const fmt = (n: number | undefined) => (n === undefined ? "" : n.toLocaleString("fr-FR").replace(/\u202f/g, " "));
  const [value, setValue] = useState(fmt(deal.estimatedValue));
  const [zones, setZones] = useState(deal.criteria.zones.join(", "));
  useEffect(() => { setValue(fmt(deal.estimatedValue)); setZones(deal.criteria.zones.join(", ")); }, [deal.estimatedValue, deal.criteria.zones]);
  const run = async (patch: Parameters<typeof update>[0]) => { setError(null); try { await update(patch); } catch (e) { setError(errorMessage(e)); } };
  const types = cats.filter((c) => c.list === "dealType");
  const stages = cats.filter((c) => c.list === "dealStage");
  return (
    <section className="card space-y-4 p-5" aria-labelledby="h-details">
      <h2 id="h-details" className="section-title">Détails</h2>
      <Field label="Étape" htmlFor="d-stage"><CategorySelect id="d-stage" categories={stages} value={deal.stageId} onChange={(v) => v && run({ id: deal._id, stageId: v })} onCreate={(n) => run({ id: deal._id, newStageName: n })} /></Field>
      <Field label="Type" htmlFor="d-type"><CategorySelect id="d-type" categories={types} value={deal.typeId ?? null} allowEmpty emptyLabel="Sans type" onChange={(v) => run({ id: deal._id, typeId: v })} onCreate={(n) => run({ id: deal._id, newTypeName: n })} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priorité" htmlFor="d-prio">
          <select id="d-prio" className="input" value={deal.priority} onChange={(e) => run({ id: deal._id, priority: e.target.value as Doc<"deals">["priority"] })}>
            <option value="high">Haute</option><option value="normal">Normale</option><option value="low">Basse</option>
          </select>
        </Field>
        <Field label="En attente de" htmlFor="d-wait">
          <select id="d-wait" className="input" value={deal.waitingOn} onChange={(e) => run({ id: deal._id, waitingOn: e.target.value as "us" | "them" })}>
            <option value="us">Nous</option><option value="them">L’autre partie</option>
          </select>
        </Field>
      </div>
      <Field label="Responsable" htmlFor="d-who">
        <select id="d-who" className="input" value={deal.assignedTo} onChange={(e) => run({ id: deal._id, assignedTo: e.target.value as Id<"users"> })}>{members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}</select>
      </Field>
      <Field label="Valeur estimée (FCFA)" htmlFor="d-value">
        <input id="d-value" className="input" inputMode="numeric" value={value} onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); setValue(d ? fmt(Number(d)) : ""); }}
          onBlur={() => { const d = value.replace(/\D/g, ""); const n = d ? Number(d) : null; if (n !== (deal.estimatedValue ?? null)) void run({ id: deal._id, estimatedValue: n }); }} />
      </Field>
      <Field label="Zones recherchées" htmlFor="d-zones" hint="Séparées par des virgules. Servira à proposer des biens (phase suivante).">
        <input id="d-zones" className="input" value={zones} onChange={(e) => setZones(e.target.value)}
          onBlur={() => { const z = zones.split(",").map((s) => s.trim()).filter(Boolean); if (z.join("|") !== deal.criteria.zones.join("|")) void run({ id: deal._id, zones: z }); }} />
      </Field>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

function NotesCard({ deal }: { deal: Doc<"deals"> }) {
  const update = useMutation(api.deals.update);
  const [notes, setNotes] = useState(deal.notes);
  const [saved, setSaved] = useState(false);
  useEffect(() => setNotes(deal.notes), [deal.notes]);
  return (
    <section className="card p-5">
      <form onSubmit={async (e) => { e.preventDefault(); await update({ id: deal._id, notes }); setSaved(true); }}>
        <label htmlFor="d-notes" className="section-title">Notes</label>
        <textarea id="d-notes" className="input mt-2 min-h-28 py-2" value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} />
        <div className="mt-2 flex items-center gap-3"><button className="btn" disabled={notes === deal.notes}>Enregistrer la note</button>{saved && <span role="status" className="text-sm text-muted">Enregistré.</span>}</div>
      </form>
    </section>
  );
}

function ContactsCard({ dealId, contacts }: { dealId: Id<"deals">; contacts: (Doc<"contacts"> & { linkId: Id<"dealContacts"> })[] }) {
  const link = useMutation(api.deals.linkContact);
  const unlink = useMutation(api.deals.unlinkContact);
  const [q, setQ] = useState("");
  const results = useQuery(api.contacts.search, q.trim() ? { q } : "skip");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (f: () => Promise<unknown>) => { setError(null); try { await f(); setQ(""); setAdding(false); } catch (e) { setError(errorMessage(e)); } };
  return (
    <section className="card p-5" aria-labelledby="h-contacts">
      <h2 id="h-contacts" className="section-title">Contacts</h2>
      {contacts.length === 0 ? <p className="mt-2 text-muted">Aucun contact lié.</p> : (
        <ul className="mt-2 divide-y divide-line">
          {contacts.map((c) => (
            <li key={c._id} className="flex items-start justify-between gap-2 py-2">
              <div><Link to={`/contacts/${c._id}`} className="font-semibold hover:underline">{c.name}</Link><p className="text-sm text-muted">{[c.role, c.organization, c.phone].filter(Boolean).join(" · ")}</p></div>
              <span className="flex shrink-0">
                {c.phone && <a className="btn-icon" href={`tel:${c.phone}`} aria-label={`Appeler ${c.name}`} title="Appeler"><Icon name="phone" className="size-[18px]" /></a>}
                <button className="btn-icon" onClick={() => run(() => unlink({ linkId: c.linkId }))} aria-label={`Retirer ${c.name}`} title="Retirer"><Icon name="x" className="size-[18px]" /></button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <div className="mt-3 space-y-2">
          <label htmlFor="c-q" className="label">Chercher ou créer un contact</label>
          <input id="c-q" className="input" value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Nom ou organisation" />
          {q.trim() && (
            <ul className="rounded-lg border border-line">
              {(results ?? []).map((r) => (
                <li key={r._id}><button className="w-full px-3 py-2 text-left hover:bg-paper" onClick={() => run(() => link({ dealId, contactId: r._id }))}>{r.name}{r.organization && <span className="text-muted"> · {r.organization}</span>}</button></li>
              ))}
              <li><button className="link w-full px-3 py-2 text-left" onClick={() => run(() => link({ dealId, newContact: { name: q.trim(), organization: "", role: "", phone: "", email: "" } }))}>+ Créer « {q.trim()} »</button></li>
            </ul>
          )}
          <button className="btn btn-sm" onClick={() => setAdding(false)}>Annuler</button>
        </div>
      ) : <button className="btn btn-sm mt-3" onClick={() => setAdding(true)}><Icon name="plus" className="size-4" />Lier un contact</button>}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
