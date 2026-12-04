import { DetailSkeleton } from "../components/Loading";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { AmountInput, groupDigits } from "../components/AmountInput";
import { CategorySelect } from "../components/CategorySelect";
import { DealPropertiesCard } from "../components/DealPropertiesCard";
import { DocumentsCard } from "../components/DocumentsCard";
import { KIND_LABEL, LogInteractionDialog } from "../components/DealDialogs";
import { Icon } from "../components/icons";
import { DuePill, ErrorText, Field } from "../components/ui";
import { formatAgo, formatDay, formatFCFA } from "../../shared/format";
import { dayKey, isStale } from "../../shared/rules";
import { parseLocalDateTime, toLocalDateTime } from "../../shared/digest";
import { errorMessage } from "../lib/errors";
import { todayKey } from "../lib/dates";
import { DeleteRecord } from "../components/DeleteRecord";

export function DealPage() {
  const { id } = useParams();
  const data = useQuery(api.deals.get, { id: id as Id<"deals"> });
  const cats = useQuery(api.categories.list, {});
  const members = useQuery(api.workspace.members);
  const me = useQuery(api.workspace.me);
  const [logOpen, setLogOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("apercu");
  if (data === undefined || !cats || !members || !me) return <DetailSkeleton />;
  if (data === null) return <p>Affaire introuvable. <Link to="/" className="link">Retour</Link></p>;
  const { deal } = data;
  const stage = cats.find((c) => c._id === deal.stageId);
  const staleDays = "workspace" in me && me.workspace ? me.workspace.staleDays : 14;
  const stale = isStale({ stageFlag: stage?.flag ?? "open", nextActionDate: deal.nextActionDate, lastTouchedAt: deal.lastTouchedAt }, Date.now(), staleDays);

  const type = cats.find((c) => c._id === deal.typeId);
  const show = (t: Tab) => (tab === t ? "" : "hidden lg:block");
  const facts: [string, string][] = [
    ["Montant", deal.estimatedValue != null ? formatFCFA(deal.estimatedValue) : "Non précisé"],
    ["Contact", data.contacts[0]?.name ?? "Aucun"],
    ["Responsable", data.assigneeName],
    ["Prochaine date", deal.nextActionDate ? formatDay(deal.nextActionDate) : "Sans date"],
  ];

  return (
    <>
      <Link to="/pipeline" className="link -ml-1 mb-2 inline-flex min-h-9 items-center gap-1 px-1 text-[14px]"><Icon name="back" className="size-4" />Pipeline</Link>
      <header className="card-dark p-4 sm:p-6">
        <p className="eyebrow text-amber-light">{[type?.name ?? "Sans type", stage?.name].filter(Boolean).join(" · ")}{stale && <span className="ml-2 rounded-full bg-amber-light px-2 py-0.5 tracking-normal text-[#3b2400] normal-case">À relancer</span>}</p>
        <TitleEditor deal={deal} />
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/15 pt-4 sm:grid-cols-4">
          {facts.map(([k, v], n) => (
            <div key={k} className={`min-w-0 ${n > 1 ? "hidden sm:block" : ""}`}>
              <dt className="text-[10.5px] font-bold tracking-[0.1em] text-white/70 uppercase">{k}</dt>
              <dd className="mt-0.5 truncate text-[14px] font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </header>
      <p className="mt-2 px-1 text-[12.5px] text-muted">Créée par {data.createdByName} · modifiée par {data.updatedByName} {formatAgo(deal.lastTouchedAt, Date.now())}</p>

      {/* Phone and tablet: tabs. Computer: everything, in two columns. */}
      <div role="group" aria-label="Sections de l’affaire" className="mt-4 grid grid-cols-4 gap-1.5 lg:hidden">
        {TABS.map(([t, label]) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}
            className={`min-h-10 min-w-0 rounded-full border-[1.5px] px-1 text-[12px] font-semibold min-[360px]:text-[13px] ${tab === t ? "border-deep bg-deep text-white" : "border-line bg-white text-ink"}`}>
            {t === "documents" ? <><span className="min-[360px]:hidden">Docs</span><span className="hidden min-[360px]:inline">Documents</span></> : label}{t === "echanges" && data.interactions.length > 0 && <span className={tab === t ? "text-white/70" : "text-muted"}> {data.interactions.length}</span>}
          </button>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-5 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <div className={show("apercu")}><NextActionCard deal={deal} members={members} stageOpen={(stage?.flag ?? "open") === "open"} onLog={() => setLogOpen(true)} assigneeName={data.assigneeName} /></div>
          <section className={`card p-4 sm:p-5 ${show("echanges")}`} aria-labelledby="h-timeline">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 id="h-timeline" className="section-title">Historique des échanges</h2>
              <button className="btn btn-sm" onClick={() => setLogOpen(true)}><Icon name="chat" className="size-4" />Noter</button>
            </div>
            {data.interactions.length === 0 ? <p className="text-muted">Aucun échange noté.</p> : (
              <ol className="space-y-4">
                {data.interactions.map((i) => (
                  <li key={i._id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
                    <span className="mono pt-0.5 text-muted">{formatDay(i.date)}</span>
                    <div className="border-l-2 pl-3" style={{ borderColor: "var(--accent)" }}>
                      <p className="text-[15px]">{i.summary}</p>
                      <p className="mt-0.5 text-[12.5px] text-muted">{KIND_LABEL[i.kind]} · {i.authorName}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <div className={show("documents")}><DocumentsCard target={{ kind: "deal", id: deal._id }} /></div>
          <div className={show("biens")}><DealPropertiesCard dealId={deal._id} /></div>
          <div className={show("apercu")}><NotesCard deal={deal} /></div>
        </div>
        <div className={`space-y-5 ${show("apercu")}`}>
          <ContactsCard dealId={deal._id} contacts={data.contacts} />
          <DetailsCard deal={deal} cats={cats} members={members} />
          <DeleteRecord target={{ kind: "deal", id: deal._id }} />
        </div>
      </div>
      <LogInteractionDialog open={logOpen} onClose={() => setLogOpen(false)} dealId={deal._id} dealTitle={deal.title} currentStageId={deal.stageId} />
    </>
  );
}

type Tab = "apercu" | "echanges" | "documents" | "biens";
const TABS: [Tab, string][] = [["apercu", "Aperçu"], ["echanges", "Échanges"], ["documents", "Documents"], ["biens", "Biens"]];

function TitleEditor({ deal }: { deal: Doc<"deals"> }) {
  const update = useMutation(api.deals.update);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(deal.title);
  useEffect(() => setTitle(deal.title), [deal.title]);
  if (!editing) return (
    <div className="mt-1.5 flex items-start gap-1">
      <h1 className="font-display text-[19px] leading-snug font-bold sm:text-[24px]">{deal.title}</h1>
      <button className="-mt-1.5 -mr-2 ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-white/80 hover:bg-white/10 hover:text-white" onClick={() => setEditing(true)} aria-label="Renommer l’affaire" title="Renommer"><Icon name="edit" className="size-[18px]" /></button>
    </div>
  );
  return (
    <form className="mt-2 flex flex-wrap gap-2 sm:flex-nowrap" onSubmit={async (e) => { e.preventDefault(); await update({ id: deal._id, title }); setEditing(false); }}>
      <label htmlFor="deal-title" className="sr-only">Titre</label>
      <input id="deal-title" className="input font-semibold" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      <button className="btn shrink-0 border-transparent bg-amber-light text-[#3b2400] hover:bg-[#f5c36f]">OK</button><button type="button" className="btn shrink-0 border-white/30 bg-transparent text-white hover:bg-white/10" onClick={() => setEditing(false)}>Annuler</button>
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
    <section className="card p-4 sm:p-5" aria-labelledby="h-next">
      <h2 id="h-next" className="section-title">Prochaine action</h2>
      {!stageOpen ? <p className="mt-2 text-muted">Étape fermée : aucune action prévue.</p> : editing ? (
        <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
          <Field label="Quoi" htmlFor="na-what"><input id="na-what" className="input" value={what} onChange={(e) => setWhat(e.target.value)} autoFocus /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Quand" htmlFor="na-when"><input id="na-when" type="date" className="input" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
            <Field label="Qui" htmlFor="na-who"><select id="na-who" className="input" value={who} onChange={(e) => setWho(e.target.value)}>{members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}</select></Field>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 basis-56"><Field label="Rappel par e-mail (facultatif, heure de Dakar)" htmlFor="na-remind" hint="Envoyé à la personne responsable, à 15 minutes près."><input id="na-remind" type="datetime-local" className="input" value={remind} onChange={(e) => setRemind(e.target.value)} /></Field></div>
            {!remind && <button type="button" className="btn mb-[26px]" onClick={() => setRemind(`${when}T08:00`)}>Le jour J à 8 h</button>}
            {remind && <button type="button" className="btn mb-[26px]" onClick={() => setRemind("")}>Sans rappel</button>}
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="grid grid-cols-2 gap-2 sm:flex"><button className="btn btn-dark">Enregistrer</button><button type="button" className="btn" onClick={() => setEditing(false)}>Annuler</button></div>
        </form>
      ) : (
        <>
          {deal.nextAction ? (
            <>
              <p className="mt-3 text-[17px] leading-snug font-semibold">{deal.nextAction}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px] text-muted"><DuePill day={deal.nextActionDate} today={todayKey()} /><span>{deal.nextActionDate ? formatDay(deal.nextActionDate) : "sans date"} · {assigneeName}</span></div>
              {deal.reminderAt && <p className="mt-2 text-[13px] text-muted">{deal.reminderSentAt ? "Rappel envoyé" : `Rappel par e-mail le ${formatDay(dayKey(deal.reminderAt))} à ${toLocalDateTime(deal.reminderAt).slice(11)}`}</p>}
            </>
          ) : <p className="mt-3 rounded-xl bg-[#fdf3e1] px-3 py-2.5 text-[14px] font-medium text-amber">Aucune prochaine action : cette affaire apparaît dans « À relancer ».</p>}
          <div className={`mt-4 grid gap-2 sm:flex ${deal.nextAction ? "grid-cols-2" : "grid-cols-1"}`}>
            <button className="btn btn-dark" onClick={onLog}><Icon name="chat" className="size-4" />Noter un échange</button>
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
  const fmt = (n: number | undefined) => (n === undefined ? "" : groupDigits(String(n)));
  const [value, setValue] = useState(fmt(deal.estimatedValue));
  const [zones, setZones] = useState(deal.criteria.zones.join(", "));
  useEffect(() => { setValue(fmt(deal.estimatedValue)); setZones(deal.criteria.zones.join(", ")); }, [deal.estimatedValue, deal.criteria.zones]);
  const run = async (patch: Parameters<typeof update>[0]) => { setError(null); try { await update(patch); } catch (e) { setError(errorMessage(e)); } };
  const types = cats.filter((c) => c.list === "dealType");
  const stages = cats.filter((c) => c.list === "dealStage");
  return (
    <section className="card space-y-4 p-4 sm:p-5" aria-labelledby="h-details">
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
        <AmountInput id="d-value" value={value} onChange={setValue}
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
    <section className="card p-4 sm:p-5">
      <form onSubmit={async (e) => { e.preventDefault(); await update({ id: deal._id, notes }); setSaved(true); }}>
        <label htmlFor="d-notes" className="section-title">Notes</label>
        <textarea id="d-notes" className="input mt-3 min-h-28" value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} />
        <div className="mt-3 flex items-center gap-3"><button className="btn" disabled={notes === deal.notes}>Enregistrer la note</button>{saved && <span role="status" className="text-sm text-muted">Enregistré.</span>}</div>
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
    <section className="card p-4 sm:p-5" aria-labelledby="h-contacts">
      <h2 id="h-contacts" className="section-title">Contacts</h2>
      {contacts.length === 0 ? <p className="mt-2 text-muted">Aucun contact lié.</p> : (
        <ul className="mt-2 divide-y divide-line">
          {contacts.map((c) => (
            <li key={c._id} className="flex items-start justify-between gap-2 py-2">
              <div><Link to={`/contacts/${c._id}`} className="font-semibold hover:underline">{c.name}</Link><p className="text-[13px] text-muted">{[c.role, c.organization, c.phone].filter(Boolean).join(" · ")}</p></div>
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
            <ul className="overflow-hidden rounded-xl border border-line">
              {(results ?? []).map((r) => (
                <li key={r._id}><button className="min-h-11 w-full px-3 py-2 text-left hover:bg-paper" onClick={() => run(() => link({ dealId, contactId: r._id }))}>{r.name}{r.organization && <span className="text-muted"> · {r.organization}</span>}</button></li>
              ))}
              <li><button className="link min-h-11 w-full px-3 py-2 text-left" onClick={() => run(() => link({ dealId, newContact: { name: q.trim(), organization: "", role: "", phone: "", email: "" } }))}>+ Créer « {q.trim()} »</button></li>
            </ul>
          )}
          <button className="btn btn-sm" onClick={() => setAdding(false)}>Annuler</button>
        </div>
      ) : <button className="btn btn-sm mt-3" onClick={() => setAdding(true)}><Icon name="plus" className="size-4" />Lier un contact</button>}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
