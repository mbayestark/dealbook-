import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { formatFCFA } from "../../shared/format";
import { LINK_STATE } from "../pages/PropertyPage";
import { Icon } from "./icons";
import { propertyLabel } from "../pages/PropertiesPage";
import { useErrorGuard } from "../lib/errors";
import { ErrorText } from "./ui";

/** Properties proposed for a deal (shortlisted / rejected; automatic suggestions arrive with matching). */
export function DealPropertiesCard({ dealId }: { dealId: Id<"deals"> }) {
  const linked = useQuery(api.properties.forDeal, { dealId });
  const all = useQuery(api.properties.list);
  const link = useMutation(api.properties.linkToDeal);
  const unlink = useMutation(api.properties.unlinkFromDeal);
  const [pick, setPick] = useState("");
  const { error, guard } = useErrorGuard();
  if (!linked || !all) return null;
  const available = all.filter((p) => !linked.some((l) => l.propertyId === p._id));
  return (
    <section className="card p-4 sm:p-5" aria-labelledby="h-dprops">
      <h2 id="h-dprops" className="section-title">Biens proposés</h2>
      {linked.length === 0 ? <p className="mt-2 text-muted">Aucun bien lié.</p> : (
        <ul className="mt-2 divide-y divide-line">
          {linked.map((l) => (
            <li key={l.linkId} className="flex items-center gap-2 py-2">
              <div className="min-w-0 flex-1">
                <Link to={`/biens/${l.propertyId}`} className="link">{propertyLabel(l)}</Link>
                <p className="text-xs text-muted">{[l.area, l.city].filter(Boolean).join(", ")}{l.askingPrice !== null && ` · ${formatFCFA(l.askingPrice)}`}</p>
              </div>
              <label className="sr-only" htmlFor={`dl-${l.linkId}`}>État de {propertyLabel(l)}</label>
              <select id={`dl-${l.linkId}`} className="input w-auto" value={l.state} onChange={(e) => guard(link({ dealId, propertyId: l.propertyId, state: e.target.value as "shortlisted" }))}>
                {Object.entries(LINK_STATE).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
              <button className="btn-icon" onClick={() => guard(unlink({ linkId: l.linkId }))} aria-label={`Retirer ${propertyLabel(l)}`} title="Retirer"><Icon name="x" className="size-[18px]" /></button>
            </li>
          ))}
        </ul>
      )}
      {available.length > 0 && (
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (pick) guard(link({ dealId, propertyId: pick as Id<"properties">, state: "shortlisted" }), () => setPick("")); }}>
          <label htmlFor="dp-pick" className="sr-only">Proposer un bien</label>
          <select id="dp-pick" className="input" value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Proposer un bien…</option>{available.map((p) => <option key={p._id} value={p._id}>{propertyLabel(p)}</option>)}</select>
          <button className="btn" disabled={!pick}>Lier</button>
        </form>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
