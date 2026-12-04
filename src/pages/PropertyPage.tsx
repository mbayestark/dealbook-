import { DetailSkeleton } from "../components/Loading";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { AmountInput, groupDigits } from "../components/AmountInput";
import { AuthedImage } from "../components/AuthedImage";
import { CategorySelect } from "../components/CategorySelect";
import { ContactPicker, contactArgs, type PickedContact } from "../components/ContactPicker";
import { DocumentsCard } from "../components/DocumentsCard";
import { ErrorText, Field, PageHeader } from "../components/ui";
import { formatAgo, formatFCFA } from "../../shared/format";
import { errorMessage, useErrorGuard } from "../lib/errors";
import { parseAmount, resizeImage } from "../lib/images";
import { NEEDS_CAPACITY, propertyLabel } from "./PropertiesPage";
import { DeleteRecord } from "../components/DeleteRecord";

export const LINK_STATE: Record<string, string> = { suggested: "Suggéré", shortlisted: "Retenu", rejected: "Écarté" };

export function PropertyPage() {
  const { id } = useParams();
  const data = useQuery(api.properties.get, { id: id as Id<"properties"> });
  const cats = useQuery(api.categories.list, {});
  if (data === undefined || !cats) return <DetailSkeleton />;
  if (data === null) return <p>Bien introuvable. <Link to="/biens" className="link">Retour</Link></p>;
  const p = data.property;
  const type = cats.find((c) => c._id === p.typeId);
  return (
    <>
      <PageHeader back={{ to: "/biens", label: "Biens" }} eyebrow={[type?.name, [p.area, p.city].filter(Boolean).join(", ")].filter(Boolean).join(" · ")} title={propertyLabel({ ...p, typeName: type?.name ?? "" })} />
      <p className="-mt-3 mb-5 text-[13px] text-muted">Ajouté par {data.createdByName} · modifié par {data.updatedByName} {formatAgo(p.updatedAt, Date.now())}{p.askingPrice !== undefined && <> · {formatFCFA(p.askingPrice)}</>}</p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Photos propertyId={p._id} photos={data.photos} />
          <DocumentsCard target={{ kind: "property", id: p._id }} />
          <LinkedDeals propertyId={p._id} deals={data.deals} />
        </div>
        <div className="space-y-5">
          <PropertyForm property={p} cats={cats} owner={data.owner} referrer={data.referrer} />
          <DeleteRecord target={{ kind: "property", id: p._id }} />
        </div>
      </div>
    </>
  );
}

function PropertyForm({ property: p, cats, owner, referrer }: { property: Doc<"properties">; cats: Doc<"categories">[]; owner: Doc<"contacts"> | null; referrer: Doc<"contacts"> | null }) {
  const update = useMutation(api.properties.update);
  const init = () => ({
    title: p.title, region: p.region, city: p.city, area: p.area, address: p.address, notes: p.notes,
    askingPrice: p.askingPrice !== undefined ? groupDigits(String(p.askingPrice)) : "", surface: p.surface !== undefined ? groupDigits(String(p.surface)) : "", rooms: p.rooms?.toString() ?? "", capacity: p.capacity?.toString() ?? "",
  });
  const [f, setF] = useState(init);
  const [own, setOwn] = useState<PickedContact>(owner ? { id: owner._id, name: owner.name } : null);
  const [ref, setRef] = useState<PickedContact>(referrer ? { id: referrer._id, name: referrer.name } : null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setF(init()); setOwn(owner ? { id: owner._id, name: owner.name } : null); setRef(referrer ? { id: referrer._id, name: referrer.name } : null); }, [p._id, p.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const types = cats.filter((c) => c.list === "propertyType");
  const statuses = cats.filter((c) => c.list === "propertyStatus");
  const typeKey = types.find((t) => t._id === p.typeId)?.key;
  const set = (k: keyof ReturnType<typeof init>) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setMsg(null); };
  const run = async (patch: Record<string, unknown>) => { setError(null); try { await update({ id: p._id, ...patch }); } catch (e) { setError(errorMessage(e)); } };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    try {
      await update({
        id: p._id, title: f.title, region: f.region, city: f.city, area: f.area, address: f.address, notes: f.notes,
        askingPrice: parseAmount(f.askingPrice), surface: parseAmount(f.surface), rooms: parseAmount(f.rooms), capacity: parseAmount(f.capacity),
        ...(contactArgs(own, "owner") as object), ...(contactArgs(ref, "referrer") as object),
      });
      setMsg("Enregistré.");
    } catch (err) { setError(errorMessage(err)); }
  };
  return (
    <section className="card space-y-4 p-4 sm:p-5" aria-labelledby="h-prop">
      <h2 id="h-prop" className="section-title">Informations</h2>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type" htmlFor="p-type"><CategorySelect id="p-type" categories={types} value={p.typeId} onChange={(v) => v && run({ typeId: v })} onCreate={(n) => run({ newTypeName: n })} /></Field>
        <Field label="Statut" htmlFor="p-status"><select id="p-status" className="input" value={p.statusId} onChange={(e) => void run({ statusId: e.target.value })}>{statuses.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></Field>
      </div>
      <form onSubmit={save} className="space-y-4" noValidate>
        <Field label="Intitulé (facultatif)" htmlFor="p-title" hint="Ex. : Terrain 2 ha route de Rufisque"><input id="p-title" className="input" value={f.title} onChange={set("title")} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Région" htmlFor="p-region"><input id="p-region" className="input" value={f.region} onChange={set("region")} /></Field>
          <Field label="Ville" htmlFor="p-city"><input id="p-city" className="input" value={f.city} onChange={set("city")} /></Field>
          <Field label="Quartier ou zone" htmlFor="p-area"><input id="p-area" className="input" value={f.area} onChange={set("area")} /></Field>
          <Field label="Adresse" htmlFor="p-address"><input id="p-address" className="input" value={f.address} onChange={set("address")} /></Field>
          <Field label="Prix demandé (FCFA)" htmlFor="p-price"><AmountInput id="p-price" value={f.askingPrice} onChange={(v) => { setF({ ...f, askingPrice: v }); setMsg(null); }} /></Field>
          <Field label="Surface (m²)" htmlFor="p-surface"><AmountInput id="p-surface" value={f.surface} onChange={(v) => { setF({ ...f, surface: v }); setMsg(null); }} /></Field>
          <Field label="Pièces" htmlFor="p-rooms"><input id="p-rooms" className="input" inputMode="numeric" value={f.rooms} onChange={set("rooms")} /></Field>
          <Field label="Capacité (personnes)" htmlFor="p-cap"><input id="p-cap" className="input" inputMode="numeric" value={f.capacity} onChange={set("capacity")} /></Field>
        </div>
        {typeKey && NEEDS_CAPACITY.has(typeKey) && (!f.rooms || !f.capacity) && <p className="rounded-xl bg-[#fdf3e1] px-3 py-2.5 text-[14px] text-amber">Renseignez pièces et capacité : sans elles, ce bien n’apparaîtra pas dans une recherche par capacité.</p>}
        <ContactPicker id="p-owner" label="Propriétaire" value={own} onChange={setOwn} />
        <ContactPicker id="p-ref" label="Apporté par" value={ref} onChange={setRef} />
        <Field label="Notes" htmlFor="p-notes"><textarea id="p-notes" className="input min-h-24 py-2" value={f.notes} onChange={set("notes")} /></Field>
        <div className="flex items-center gap-3"><button className="btn btn-primary">Enregistrer</button>{msg && <span role="status" className="text-sm text-muted">{msg}</span>}</div>
      </form>
      {owner?.phone && <p className="text-sm">Propriétaire : <a className="link" href={`tel:${owner.phone}`}>{owner.phone}</a> · <Link className="link" to={`/contacts/${owner._id}`}>fiche contact</Link></p>}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

function Photos({ propertyId, photos }: { propertyId: Id<"properties">; photos: { _id: Id<"photos">; caption: string }[] }) {
  const generateUploadUrl = useMutation(api.documents.generateUploadUrl);
  const addPhoto = useMutation(api.properties.addPhoto);
  const updatePhoto = useMutation(api.properties.updatePhoto);
  const removePhoto = useMutation(api.properties.removePhoto);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { error, setError, guard } = useErrorGuard();
  const [current, setCurrent] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const shown = photos[Math.min(current, photos.length - 1)];

  const upload = async (files: FileList) => {
    setError(null);
    const problems: string[] = [];
    let n = 0;
    for (const file of Array.from(files)) {
      setBusy(`Envoi de la photo ${++n} sur ${files.length}…`);
      try {
        const blob = await resizeImage(file);
        const res = await fetch(await generateUploadUrl(), { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
        if (!res.ok) throw new Error("L’envoi a échoué, vérifiez la connexion");
        const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
        const r = await addPhoto({ propertyId, storageId });
        if (!r.ok) problems.push(`${file.name} : ${r.error}`);
      } catch (e) { problems.push(`${file.name} : ${e instanceof Error ? e.message : errorMessage(e)}`); }
    }
    setBusy(null);
    if (problems.length) setError(problems.join(" · "));
  };

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="h-photos">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="h-photos" className="section-title">Photos <span className="font-sans tracking-normal text-muted">({photos.length})</span></h2>
        <button className="btn btn-sm" disabled={!!busy} onClick={() => input.current?.click()}>+ Ajouter des photos</button>
        <input ref={input} type="file" accept="image/*" multiple className="sr-only" aria-label="Ajouter des photos" onChange={(e) => { if (e.target.files?.length) void upload(e.target.files); e.target.value = ""; }} />
      </div>
      {busy && <p role="status" className="mt-2 text-sm text-muted">{busy}</p>}
      {photos.length === 0 ? <p className="mt-3 text-muted">Aucune photo. Sur téléphone, « Ajouter » propose l’appareil photo ou la galerie.</p> : shown && (
        <div className="mt-3">
          <AuthedImage id={shown._id} alt={shown.caption || "Photo du bien"} className="max-h-[60vh] w-full rounded-xl bg-paper object-contain" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label htmlFor="ph-caption" className="sr-only">Légende</label>
            <input id="ph-caption" key={shown._id} className="input flex-1 basis-48" placeholder="Légende" defaultValue={shown.caption} onBlur={(e) => e.target.value !== shown.caption && guard(updatePhoto({ id: shown._id, caption: e.target.value }))} />
            {current > 0 && <button className="btn btn-sm" onClick={() => guard(updatePhoto({ id: shown._id, move: "first" }), () => setCurrent(0))}>Mettre en couverture</button>}
            {confirm ? <>
              <button className="btn btn-sm text-late" onClick={() => guard(removePhoto({ id: shown._id }), () => { setConfirm(false); setCurrent(Math.max(0, current - 1)); })}>Confirmer la suppression</button>
              <button className="btn btn-sm" onClick={() => setConfirm(false)}>Annuler</button>
            </> : <button className="btn btn-sm" onClick={() => setConfirm(true)}>Supprimer</button>}
          </div>
          {photos.length > 1 && (
            <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Miniatures">
              {photos.map((ph, i) => (
                <li key={ph._id}><button className={`block overflow-hidden rounded-lg border-2 ${i === current ? "" : "border-transparent"}`} style={i === current ? { borderColor: "var(--accent)" } : undefined} onClick={() => { setCurrent(i); setConfirm(false); }} aria-label={`Photo ${i + 1}${i === 0 ? " (couverture)" : ""}`} aria-current={i === current}>
                  <AuthedImage id={ph._id} alt="" className="size-16 object-cover" />
                </button></li>
              ))}
            </ul>
          )}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

function LinkedDeals({ propertyId, deals }: { propertyId: Id<"properties">; deals: { linkId: Id<"dealProperties">; state: string; dealId: Id<"deals">; title: string }[] }) {
  const all = useQuery(api.deals.list);
  const link = useMutation(api.properties.linkToDeal);
  const unlink = useMutation(api.properties.unlinkFromDeal);
  const [pick, setPick] = useState("");
  const { error, guard } = useErrorGuard();
  const available = (all ?? []).filter((d) => !deals.some((x) => x.dealId === d._id));
  return (
    <section className="card p-4 sm:p-5" aria-labelledby="h-pdeals">
      <h2 id="h-pdeals" className="section-title">Affaires liées</h2>
      {deals.length === 0 ? <p className="mt-2 text-muted">Ce bien n’est proposé pour aucune affaire.</p> : (
        <ul className="mt-2 divide-y divide-line">
          {deals.map((d) => (
            <li key={d.linkId} className="flex flex-wrap items-center gap-2 py-2">
              <Link to={`/affaires/${d.dealId}`} className="link flex-1 basis-48">{d.title}</Link>
              <label className="sr-only" htmlFor={`ls-${d.linkId}`}>État pour {d.title}</label>
              <select id={`ls-${d.linkId}`} className="input w-auto" value={d.state} onChange={(e) => guard(link({ dealId: d.dealId, propertyId, state: e.target.value as "shortlisted" }))}>
                {Object.entries(LINK_STATE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <button className="btn btn-sm" onClick={() => guard(unlink({ linkId: d.linkId }))} aria-label={`Retirer le lien avec ${d.title}`}>Retirer</button>
            </li>
          ))}
        </ul>
      )}
      {available.length > 0 && (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (pick) guard(link({ dealId: pick as Id<"deals">, propertyId, state: "shortlisted" }), () => setPick("")); }}>
          <label htmlFor="pd-pick" className="sr-only">Proposer pour une affaire</label>
          <select id="pd-pick" className="input" value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Proposer pour une affaire…</option>{available.map((d) => <option key={d._id} value={d._id}>{d.title}</option>)}</select>
          <button className="btn" disabled={!pick}>Lier</button>
        </form>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
