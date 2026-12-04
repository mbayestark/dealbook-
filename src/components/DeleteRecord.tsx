import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { errorMessage } from "../lib/errors";
import { Dialog, ErrorText } from "./ui";

type Target = { kind: "deal"; id: Id<"deals"> } | { kind: "contact"; id: Id<"contacts"> } | { kind: "property"; id: Id<"properties"> };

const NOUN = { deal: "cette affaire", contact: "ce contact", property: "ce bien" } as const;
const BACK = { deal: "/pipeline", contact: "/contacts", property: "/biens" } as const;
const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "Supprimer …" at the bottom of a record page: says what goes with it and what stays, then asks to confirm. */
export function DeleteRecord({ target }: { target: Target }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn w-full text-late hover:border-late/40" onClick={() => setOpen(true)}>Supprimer {NOUN[target.kind]}</button>
      {open && <Confirm target={target} onClose={() => setOpen(false)} />}
    </>
  );
}

function Confirm({ target, onClose }: { target: Target; onClose: () => void }) {
  const impact = useQuery(api.removal.impact, { kind: target.kind, id: target.id });
  const removeDeal = useMutation(api.removal.deal);
  const removeContact = useMutation(api.removal.contact);
  const removeProperty = useMutation(api.removal.property);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true); setError(null);
    try {
      if (target.kind === "deal") await removeDeal({ id: target.id });
      else if (target.kind === "contact") await removeContact({ id: target.id });
      else await removeProperty({ id: target.id });
      navigate(BACK[target.kind], { replace: true });
    } catch (e) { setError(errorMessage(e)); setBusy(false); }
  };

  // What goes with the record, and what stays (only unlinked from it).
  const list = (xs: (string | 0 | false)[]) => xs.filter(Boolean).join(", ");
  let goes = "";
  let stays = "";
  if (impact?.kind === "deal") {
    goes = list([impact.interactions && n(impact.interactions, "échange noté", "échanges notés"), impact.documents && n(impact.documents, "document", "documents")]);
    stays = list([impact.contacts && n(impact.contacts, "contact", "contacts"), impact.properties && n(impact.properties, "bien proposé", "biens proposés")]);
  } else if (impact?.kind === "property") {
    goes = list([impact.photos && n(impact.photos, "photo", "photos"), impact.documents && n(impact.documents, "document", "documents")]);
    stays = list([impact.deals && n(impact.deals, "affaire liée", "affaires liées")]);
  } else if (impact?.kind === "contact") {
    stays = list([impact.deals && n(impact.deals, "affaire", "affaires"), impact.properties && n(impact.properties, "bien", "biens")]);
  }

  return (
    <Dialog open onClose={onClose} title={`Supprimer ${NOUN[target.kind]} ?`}>
      {impact === undefined ? <p className="text-muted" role="status">Chargement…</p> : (
        <div className="grid gap-4">
          <p className="font-semibold">{impact.title || "Sans titre"}</p>
          <ul className="list-disc space-y-1 pl-5 text-[15px]">
            {goes && <li>Supprimés aussi : {goes}.</li>}
            {stays && <li>Restent, sans {NOUN[target.kind]} : {stays}.</li>}
            <li>La suppression est définitive.</li>
          </ul>
          <ErrorText>{error}</ErrorText>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="btn" onClick={onClose}>Annuler</button>
            <button type="button" className="btn border-transparent bg-late text-white hover:bg-[#8f1c13]" disabled={busy} onClick={() => void confirm()}>{busy ? "Suppression…" : "Supprimer définitivement"}</button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
