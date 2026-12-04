import { DetailSkeleton, ListSkeleton } from "../components/Loading";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Dialog, ErrorText, Field, PageHeader } from "../components/ui";
import { Icon } from "../components/icons";
import { errorMessage } from "../lib/errors";
import { DeleteRecord } from "../components/DeleteRecord";

const empty = { name: "", organization: "", role: "", phone: "", email: "", notes: "" };

export function ContactsPage() {
  const contacts = useQuery(api.contacts.list);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  if (!contacts) return <ListSkeleton />;
  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const shown = contacts.filter((c) => !q.trim() || norm(`${c.name} ${c.organization} ${c.role} ${c.phone}`).includes(norm(q.trim())));
  const plural = (n: number, s: string) => `${n} ${s}${n > 1 ? "s" : ""}`;
  return (
    <>
      <PageHeader eyebrow={`Carnet · ${contacts.length} personne${contacts.length > 1 ? "s" : ""}`} title="Contacts"
        actions={<button className="btn btn-primary" onClick={() => setAdding(true)}><Icon name="plus" className="size-4" />Nouveau contact</button>} />
      <div className="max-w-md"><label htmlFor="c-q" className="sr-only">Rechercher</label><input id="c-q" type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher : nom, organisation, téléphone" /></div>
      <ul className="card mt-4 divide-y divide-line overflow-hidden" data-tour="contacts-list">
        {shown.map((c) => (
          <li key={c._id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 sm:px-4">
            <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-[#e3f1ee] text-[13px] font-bold text-deep">{c.name.split(/\s+/).map((w) => w[0]).filter((x) => /\p{L}/u.test(x ?? "")).slice(0, 2).join("").toUpperCase()}</span>
            <div className="min-w-0">
              <Link to={`/contacts/${c._id}`} className="font-semibold hover:underline">{c.name}</Link>
              <p className="truncate text-[13.5px] text-muted">{[c.role, c.organization].filter(Boolean).join(" · ") || "—"}</p>
              <p className="text-[12.5px] text-muted sm:hidden">{[c.dealCount && plural(c.dealCount, "affaire"), c.ownedCount && plural(c.ownedCount, "bien"), c.referredCount && `${c.referredCount} apporté${c.referredCount > 1 ? "s" : ""}`].filter(Boolean).join(" · ")}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-[13px] text-muted sm:inline">{[c.dealCount && plural(c.dealCount, "affaire"), c.ownedCount && plural(c.ownedCount, "bien")].filter(Boolean).join(" · ")}</span>
              {c.phone && <a className="btn-icon border border-line" href={`tel:${c.phone}`} aria-label={`Appeler ${c.name} (${c.phone})`} title={c.phone}><Icon name="phone" className="size-[18px]" /></a>}
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className="px-4 py-6 text-center text-muted">Aucun contact.</li>}
      </ul>
      <NewContact open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

function NewContact({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useMutation(api.contacts.create);
  const navigate = useNavigate();
  const [f, setF] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    try { const id = await create(f); setF(empty); onClose(); navigate(`/contacts/${id}`); } catch (err) { setError(errorMessage(err)); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Nouveau contact">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <ContactFields f={f} setF={setF} />
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Annuler</button><button className="btn btn-primary">Créer</button></div>
      </form>
    </Dialog>
  );
}

function ContactFields({ f, setF }: { f: typeof empty; setF: (f: typeof empty) => void }) {
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <Field label="Nom" htmlFor="cf-name"><input id="cf-name" className="input" value={f.name} onChange={set("name")} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Organisation" htmlFor="cf-org"><input id="cf-org" className="input" value={f.organization} onChange={set("organization")} /></Field>
        <Field label="Fonction" htmlFor="cf-role"><input id="cf-role" className="input" value={f.role} onChange={set("role")} /></Field>
        <Field label="Téléphone" htmlFor="cf-phone"><input id="cf-phone" className="input" inputMode="tel" value={f.phone} onChange={set("phone")} /></Field>
        <Field label="E-mail" htmlFor="cf-email"><input id="cf-email" type="email" className="input" value={f.email} onChange={set("email")} /></Field>
      </div>
      <Field label="Notes" htmlFor="cf-notes"><textarea id="cf-notes" className="input min-h-20 py-2" value={f.notes} onChange={set("notes")} /></Field>
    </>
  );
}

export function ContactPage() {
  const { id } = useParams();
  const data = useQuery(api.contacts.get, { id: id as Id<"contacts"> });
  const update = useMutation(api.contacts.update);
  const [f, setF] = useState(empty);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (data) { const c = data.contact; setF({ name: c.name, organization: c.organization, role: c.role, phone: c.phone, email: c.email, notes: c.notes }); } }, [data?.contact._id, data?.contact.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  if (data === undefined) return <DetailSkeleton />;
  if (data === null) return <p>Contact introuvable. <Link to="/contacts" className="link">Retour</Link></p>;
  const submit = async (e: FormEvent) => { e.preventDefault(); setError(null); setMsg(null); try { await update({ id: data.contact._id, ...f }); setMsg("Enregistré."); } catch (err) { setError(errorMessage(err)); } };
  const place = (p: { city: string; area: string }) => [p.area, p.city].filter(Boolean).join(", ");
  return (
    <>
      <PageHeader back={{ to: "/contacts", label: "Contacts" }} eyebrow={[data.contact.role, data.contact.organization].filter(Boolean).join(" · ") || "Contact"} title={data.contact.name}
        actions={data.contact.phone ? <><a className="btn" href={`tel:${data.contact.phone}`}><Icon name="phone" className="size-4" />Appeler</a><a className="btn" href={`https://wa.me/${data.contact.phone.replace(/\D/g, "").replace(/^(?=7)/, "221")}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" className="size-4" />WhatsApp</a></> : undefined} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <section className="card p-4 sm:p-5"><h2 className="section-title">Affaires</h2>
            {data.deals.length ? <ul className="mt-2 space-y-2">{data.deals.map((d) => <li key={d._id}><Link className="link" to={`/affaires/${d._id}`}>{d.title}</Link></li>)}</ul> : <p className="mt-2 text-muted">Aucune.</p>}
          </section>
          <section className="card p-4 sm:p-5"><h2 className="section-title">Biens dont il est propriétaire</h2>
            {data.owned.length ? <ul className="mt-2 space-y-2">{data.owned.map((p) => <li key={p._id}><Link className="link" to={`/biens/${p._id}`}>{p.title || "Bien"}</Link> <span className="block text-[13px] text-muted">{place(p)}</span></li>)}</ul> : <p className="mt-2 text-muted">Aucun.</p>}
          </section>
          <section className="card p-4 sm:p-5"><h2 className="section-title">Biens qu’il a apportés</h2>
            {data.referred.length ? <ul className="mt-2 space-y-2">{data.referred.map((p) => <li key={p._id}><Link className="link" to={`/biens/${p._id}`}>{p.title || "Bien"}</Link> <span className="block text-[13px] text-muted">{place(p)}</span></li>)}</ul> : <p className="mt-2 text-muted">Aucun.</p>}
          </section>
        </div>
        <form onSubmit={submit} className="card space-y-3 p-4 sm:p-5" noValidate>
          <h2 className="section-title">Coordonnées</h2>
          <ContactFields f={f} setF={(x) => { setF(x); setMsg(null); }} />
          
          <div className="flex items-center gap-3"><button className="btn btn-primary">Enregistrer</button>{msg && <span role="status" className="text-sm text-muted">{msg}</span>}</div>
          <ErrorText>{error}</ErrorText>
        </form>
      </div>
      <div className="mt-5 lg:ml-auto lg:w-[380px]"><DeleteRecord target={{ kind: "contact", id: data.contact._id }} /></div>
    </>
  );
}
