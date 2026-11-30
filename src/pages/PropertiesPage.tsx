import { CardsSkeleton } from "../components/Loading";
import { useMutation, useQuery } from "convex/react";
import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AmountInput } from "../components/AmountInput";
import { AuthedImage } from "../components/AuthedImage";
import { Icon } from "../components/icons";
import { CategorySelect } from "../components/CategorySelect";
import { ContactPicker, contactArgs, type PickedContact } from "../components/ContactPicker";
import { Dialog, ErrorText, Field, Pill } from "../components/ui";
import { formatFCFA } from "../../shared/format";
import { errorMessage } from "../lib/errors";
import { parseAmount } from "../lib/images";

/** Default property types for which capacity and rooms matter (plan: "asks for both when building, hotel or villa"). */
export const NEEDS_CAPACITY = new Set(["building", "hotel", "villa"]);

export function propertyLabel(p: { title: string; typeName: string; city: string; area: string }) {
  return p.title || [p.typeName, p.area || p.city].filter(Boolean).join(" · ");
}

export function PropertiesPage() {
  const props = useQuery(api.properties.list);
  const cats = useQuery(api.categories.list, {});
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minCap, setMinCap] = useState("");
  const [adding, setAdding] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = [type, status, maxPrice, minCap].filter(Boolean).length;
  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

  const filtered = useMemo(() => (props ?? []).filter((p) => {
    const text = norm(`${p.title} ${p.region} ${p.city} ${p.area} ${p.address} ${p.ownerName ?? ""} ${p.typeName}`);
    const max = parseAmount(maxPrice), cap = parseAmount(minCap);
    return (!q.trim() || text.includes(norm(q.trim())))
      && (!type || p.typeId === type) && (!status || p.statusId === status)
      && (max === null || (p.askingPrice !== undefined && p.askingPrice <= max))
      && (cap === null || (p.capacity !== undefined && p.capacity >= cap));
  }), [props, q, type, status, maxPrice, minCap]);

  if (!props || !cats) return <CardsSkeleton />;
  const types = cats.filter((c) => c.list === "propertyType");
  const statuses = cats.filter((c) => c.list === "propertyStatus");
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Biens</h1>
        <button className="btn btn-primary" data-tour="add-property" onClick={() => setAdding(true)}><Icon name="plus" className="size-4" />Ajouter un bien</button>
      </div>
      <div className="mt-4 flex gap-2">
        <div className="flex-1">
          <label htmlFor="pf-q" className="sr-only">Rechercher un bien</label>
          <input id="pf-q" type="search" className="input" placeholder="Rechercher : lieu, propriétaire…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn md:hidden" aria-expanded={showFilters} aria-controls="pf-filters" onClick={() => setShowFilters(!showFilters)}>
          <Icon name="filter" className="size-4" />Filtres{activeFilters ? ` (${activeFilters})` : ""}
        </button>
      </div>
      <div id="pf-filters" className={`mt-3 grid-cols-2 gap-3 md:grid md:grid-cols-4 ${showFilters ? "grid" : "hidden"}`}>
        <Field label="Type" htmlFor="pf-type"><select id="pf-type" className="input" value={type} onChange={(e) => setType(e.target.value)}><option value="">Tous</option>{types.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</select></Field>
        <Field label="Statut" htmlFor="pf-status"><select id="pf-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Tous</option>{statuses.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</select></Field>
        <Field label="Prix max (FCFA)" htmlFor="pf-price"><AmountInput id="pf-price" value={maxPrice} onChange={setMaxPrice} /></Field>
        <Field label="Capacité min (pers.)" htmlFor="pf-cap"><input id="pf-cap" className="input" inputMode="numeric" value={minCap} onChange={(e) => setMinCap(e.target.value)} /></Field>
      </div>
      <p className="mt-3 text-sm text-muted" aria-live="polite">{filtered.length} bien{filtered.length > 1 ? "s" : ""}{filtered.length !== props.length ? ` sur ${props.length}` : ""}</p>
      {props.length === 0 ? <p className="card mt-3 px-4 py-6 text-muted">Aucun bien pour l’instant. Ajoutez le premier dès que vous en entendez parler.</p> : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <li key={p._id} className="card overflow-hidden">
              <Link to={`/biens/${p._id}`} className="block hover:bg-paper">
                {p.coverPhotoId ? <AuthedImage id={p.coverPhotoId} alt="" className="aspect-[16/10] w-full object-cover" /> : <div className="grid aspect-[16/10] place-items-center bg-paper text-sm text-muted">Pas de photo</div>}
                <div className="space-y-1.5 p-3">
                  <p className="font-semibold">{propertyLabel(p)}</p>
                  <div className="flex flex-wrap gap-1.5"><Pill color={p.typeColor}>{p.typeName}</Pill><Pill color={p.statusColor}>{p.statusName}</Pill></div>
                  <p className="text-sm text-muted">
                    {[p.area, p.city].filter(Boolean).join(", ") || "Lieu non précisé"}
                    {p.askingPrice !== undefined && <> · {formatFCFA(p.askingPrice)}</>}
                    {p.capacity !== undefined && <> · {p.capacity} pers.</>}
                    {p.ownerName && <> · {p.ownerName}</>}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <QuickAddProperty open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

/** The "under 30 seconds" form: type, place, owner, price (+ rooms and capacity for buildings, hotels, villas). */
function QuickAddProperty({ open, onClose }: { open: boolean; onClose: () => void }) {
  const cats = useQuery(api.categories.list, {}) ?? [];
  const create = useMutation(api.properties.create);
  const navigate = useNavigate();
  const [typeId, setTypeId] = useState<Id<"categories"> | null>(null);
  const [newType, setNewType] = useState<string | null>(null);
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [owner, setOwner] = useState<PickedContact>(null);
  const [price, setPrice] = useState("");
  const [rooms, setRooms] = useState("");
  const [capacity, setCapacity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const types = cats.filter((c) => c.list === "propertyType");
  const chosen = types.find((t) => t._id === typeId);
  const askCapacity = !!chosen?.key && NEEDS_CAPACITY.has(chosen.key);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    if (!typeId && !newType) return setError("Choisissez le type de bien.");
    try {
      const id = await create({
        ...(newType ? { newTypeName: newType } : { typeId: typeId! }),
        city, area, askingPrice: parseAmount(price), rooms: parseAmount(rooms), capacity: parseAmount(capacity),
        ...(contactArgs(owner, "owner") as object),
      });
      onClose();
      setTypeId(null); setNewType(null); setCity(""); setArea(""); setOwner(null); setPrice(""); setRooms(""); setCapacity("");
      navigate(`/biens/${id}`);
    } catch (err) { setError(errorMessage(err)); }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Nouveau bien">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Type" htmlFor="qa-type" hint={newType ? `Sera créé : « ${newType} »` : undefined}>
          <CategorySelect id="qa-type" categories={types} value={typeId} allowEmpty emptyLabel="Choisir…" onChange={(v) => { setTypeId(v); setNewType(null); }} onCreate={setNewType} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Ville" htmlFor="qa-city"><input id="qa-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} /></Field>
          <Field label="Quartier ou zone" htmlFor="qa-area"><input id="qa-area" className="input" value={area} onChange={(e) => setArea(e.target.value)} /></Field>
        </div>
        <ContactPicker id="qa-owner" label="Propriétaire" value={owner} onChange={setOwner} />
        <Field label="Prix demandé (FCFA)" htmlFor="qa-price"><AmountInput id="qa-price" value={price} onChange={setPrice} /></Field>
        {askCapacity && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Pièces" htmlFor="qa-rooms"><input id="qa-rooms" className="input" inputMode="numeric" value={rooms} onChange={(e) => setRooms(e.target.value)} /></Field>
            <Field label="Capacité (personnes)" htmlFor="qa-cap"><input id="qa-cap" className="input" inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} /></Field>
          </div>
        )}
        {askCapacity && <p className="text-xs text-muted">Pièces et capacité permettent de retrouver ce bien pour une demande (ex. : logement pour 20 personnes).</p>}
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Annuler</button><button className="btn btn-primary">Enregistrer</button></div>
      </form>
    </Dialog>
  );
}
