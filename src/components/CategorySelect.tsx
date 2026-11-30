import { useState } from "react";
import type { Doc, Id } from "../../convex/_generated/dataModel";

const CREATE = "__create__";

/** A category <select> with "Créer cette catégorie…" so nobody needs a trip to Paramètres. */
export function CategorySelect({ id, categories, value, onChange, onCreate, allowEmpty, emptyLabel = "—" }: {
  id: string;
  categories: Doc<"categories">[];
  value: Id<"categories"> | null | undefined;
  onChange: (id: Id<"categories"> | null) => void;
  onCreate: (name: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  if (creating) {
    return (
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onCreate(name.trim()); setCreating(false); setName(""); } }}>
        <input id={id} className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle catégorie" aria-label="Nom de la nouvelle catégorie" />
        <button type="submit" className="btn btn-primary">Créer</button>
        <button type="button" className="btn" onClick={() => setCreating(false)}>Annuler</button>
      </form>
    );
  }
  return (
    <select id={id} className="input" value={value ?? ""} onChange={(e) => (e.target.value === CREATE ? setCreating(true) : onChange((e.target.value || null) as Id<"categories"> | null))}>
      {allowEmpty && <option value="">{emptyLabel}</option>}
      {categories.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
      <option value={CREATE}>+ Créer cette catégorie…</option>
    </select>
  );
}
