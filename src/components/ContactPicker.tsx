import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

export type PickedContact = { id: Id<"contacts">; name: string } | { create: { name: string; phone: string } } | null;

/** Search an existing contact or create one on the spot (name + phone), for owner / referred-by fields. */
export function ContactPicker({ id, label, value, onChange }: { id: string; label: string; value: PickedContact; onChange: (v: PickedContact) => void }) {
  const [q, setQ] = useState("");
  const [phone, setPhone] = useState("");
  const [creating, setCreating] = useState(false);
  const results = useQuery(api.contacts.search, q.trim() && !creating ? { q } : "skip");
  if (value) {
    const name = "id" in value ? value.name : value.create.name;
    return (
      <div>
        <span className="label">{label}</span>
        <div className="flex items-center gap-2"><span className="input flex items-center">{name}{"create" in value && <span className="ml-2 text-xs text-muted">(nouveau)</span>}</span><button type="button" className="btn btn-sm" onClick={() => onChange(null)} aria-label={`Changer : ${label}`}>Changer</button></div>
      </div>
    );
  }
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="input" value={q} onChange={(e) => { setQ(e.target.value); setCreating(false); }} placeholder="Nom ou téléphone" autoComplete="off" />
      {q.trim() && !creating && (
        <ul className="mt-1 rounded-lg border border-line bg-white">
          {(results ?? []).map((r) => <li key={r._id}><button type="button" className="min-h-11 w-full px-3 text-left hover:bg-paper" onClick={() => { onChange({ id: r._id, name: r.name }); setQ(""); }}>{r.name}{r.organization && <span className="text-muted"> · {r.organization}</span>}</button></li>)}
          <li><button type="button" className="link min-h-11 w-full px-3 text-left" onClick={() => setCreating(true)}>+ Nouveau contact « {q.trim()} »</button></li>
        </ul>
      )}
      {creating && (
        <div className="mt-2 flex gap-2">
          <label htmlFor={`${id}-phone`} className="sr-only">Téléphone</label>
          <input id={`${id}-phone`} className="input" inputMode="tel" placeholder="Téléphone (facultatif)" value={phone} onChange={(e) => setPhone(e.target.value)} autoFocus />
          <button type="button" className="btn btn-primary" onClick={() => { onChange({ create: { name: q.trim(), phone } }); setQ(""); setPhone(""); setCreating(false); }}>OK</button>
        </div>
      )}
    </div>
  );
}

/** Turns a picker value into the mutation fields `<prefix>ContactId` / `new<Prefix>`. */
export function contactArgs(v: PickedContact, field: "owner" | "referrer") {
  const idKey = field === "owner" ? "ownerContactId" : "referredByContactId";
  const newKey = field === "owner" ? "newOwner" : "newReferrer";
  if (!v) return { [idKey]: null };
  return "id" in v ? { [idKey]: v.id } : { [newKey]: v.create };
}
