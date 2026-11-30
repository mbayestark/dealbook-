import { DetailSkeleton, ListSkeleton } from "../components/Loading";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Dialog, ErrorText, Field } from "../components/ui";
import { errorMessage } from "../lib/errors";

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Contacts</h1>
        <button className="btn btn-primary" onClick={() => setAdding(true)}>+ Nouveau contact</button>
      </div>
      <div className="mt-4 max-w-md"><Field label="Rechercher" htmlFor="c-q"><input id="c-q" type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, organisation, téléphone" /></Field></div>
      <ul className="card mt-4 divide-y divide-line" data-tour="contacts-list">
        {shown.map((c) => (
          <li key={c._id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
            <div className="min-w-0 flex-1 basis-56">
              <Link to={`/contacts/${c._id}`} className="font-semibold hover:underline">{c.name}</Link>
              <p className="text-sm text-muted">{[c.role, c.organization].filter(Boolean).join(" · ") || "—"}</p>
            </div>
            {c.phone && <a className="link text-sm" href={`tel:${c.phone}`}>{c.phone}</a>}
            <span className="text-sm text-muted">{[c.dealCount && plural(c.dealCount, "affaire"), c.ownedCount && plural(c.ownedCount, "bien"), c.referredCount && `${c.referredCount} apporté${c.referredCount > 1 ? "s" : ""}`].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
        {shown.length === 0 && <li className="px-4 py-3 text-muted">Aucun contact.</li>}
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
      <Link to="/contacts" className="link text-sm">← Contacts</Link>
      <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{data.contact.name}</h1>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section className="card p-5"><h2 className="section-title">Affaires</h2>
            {data.deals.length ? <ul className="mt-2 space-y-1">{data.deals.map((d) => <li key={d._id}><Link className="link" to={`/affaires/${d._id}`}>{d.title}</Link></li>)}</ul> : <p className="mt-2 text-muted">Aucune.</p>}
          </section>
          <section className="card p-5"><h2 className="section-title">Biens dont il est propriétaire</h2>
            {data.owned.length ? <ul className="mt-2 space-y-1">{data.owned.map((p) => <li key={p._id}><Link className="link" to={`/biens/${p._id}`}>{p.title || "Bien"}</Link> <span className="text-muted">{place(p)}</span></li>)}</ul> : <p className="mt-2 text-muted">Aucun.</p>}
          </section>
          <section className="card p-5"><h2 className="section-title">Biens qu’il a apportés</h2>
            {data.referred.length ? <ul className="mt-2 space-y-1">{data.referred.map((p) => <li key={p._id}><Link className="link" to={`/biens/${p._id}`}>{p.title || "Bien"}</Link> <span className="text-muted">{place(p)}</span></li>)}</ul> : <p className="mt-2 text-muted">Aucun.</p>}
          </section>
        </div>
        <form onSubmit={submit} className="card space-y-3 p-5" noValidate>
          <h2 className="section-title">Coordonnées</h2>
          <ContactFields f={f} setF={(x) => { setF(x); setMsg(null); }} />
          {f.phone && <p className="text-sm"><a className="link" href={`tel:${f.phone}`}>Appeler</a> · <a className="link" href={`https://wa.me/${f.phone.replace(/\D/g, "").replace(/^(?=7)/, "221")}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></p>}
          <div className="flex items-center gap-3"><button className="btn btn-primary">Enregistrer</button>{msg && <span role="status" className="text-sm text-muted">{msg}</span>}</div>
          <ErrorText>{error}</ErrorText>
        </form>
      </div>
    </>
  );
}
