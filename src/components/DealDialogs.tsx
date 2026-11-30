import { useMutation, useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { errorMessage } from "../lib/errors";
import { addDays, todayKey } from "../lib/dates";
import { CategorySelect } from "./CategorySelect";
import { Dialog, ErrorText, Field } from "./ui";

export function NewDealDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const cats = useQuery(api.categories.list, {}) ?? [];
  const members = useQuery(api.workspace.members) ?? [];
  const me = useQuery(api.workspace.me);
  const create = useMutation(api.deals.create);
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [typeId, setTypeId] = useState<Id<"categories"> | null>(null);
  const [newType, setNewType] = useState<string | null>(null);
  const [assignee, setAssignee] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const types = cats.filter((c) => c.list === "dealType");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const id = await create({ title, typeId: newType ? undefined : (typeId ?? undefined), newTypeName: newType ?? undefined, assignedTo: (assignee || me?.userId) as Id<"users"> | undefined });
      onClose();
      setTitle(""); setTypeId(null); setNewType(null);
      navigate(`/affaires/${id}`);
    } catch (err) { setError(errorMessage(err)); }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Nouvelle affaire">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Titre" htmlFor="nd-title"><input id="nd-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></Field>
        <Field label="Type" htmlFor="nd-type" hint={newType ? `Sera créé : « ${newType} »` : undefined}>
          <CategorySelect id="nd-type" categories={types} value={typeId} allowEmpty emptyLabel="Sans type" onChange={(v) => { setTypeId(v); setNewType(null); }} onCreate={(n) => setNewType(n)} />
        </Field>
        <Field label="Responsable de la prochaine action" htmlFor="nd-who">
          <select id="nd-who" className="input" value={assignee || me?.userId || ""} onChange={(e) => setAssignee(e.target.value)}>
            {members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}
          </select>
        </Field>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Annuler</button><button type="submit" className="btn btn-primary">Créer l’affaire</button></div>
      </form>
    </Dialog>
  );
}

const KINDS = [["call", "Appel"], ["meeting", "Rendez-vous"], ["whatsapp", "WhatsApp"], ["email", "E-mail"], ["other", "Autre"]] as const;
export const KIND_LABEL: Record<string, string> = Object.fromEntries(KINDS);

/**
 * "Noter un échange": the summary, then (while the stage stays open) the next action and its date, required.
 * This is the app's core rule: no interaction is saved without a dated next step.
 */
export function LogInteractionDialog({ open, onClose, dealId, dealTitle, currentStageId }: { open: boolean; onClose: () => void; dealId: Id<"deals">; dealTitle: string; currentStageId: Id<"categories"> }) {
  const cats = useQuery(api.categories.list, {}) ?? [];
  const log = useMutation(api.deals.logInteraction);
  const today = todayKey();
  const [date, setDate] = useState(today);
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("call");
  const [summary, setSummary] = useState("");
  const [stageId, setStageId] = useState<Id<"categories">>(currentStageId);
  const [nextAction, setNextAction] = useState("");
  const [nextDate, setNextDate] = useState(addDays(today, 7));
  const [error, setError] = useState<string | null>(null);
  const stages = cats.filter((c) => c.list === "dealStage");
  const stage = stages.find((s) => s._id === stageId);
  const needsNext = (stage?.flag ?? "open") === "open";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!summary.trim()) return setError("Résumez l’échange en une ligne.");
    if (needsNext && (!nextAction.trim() || !nextDate)) return setError("Indiquez la prochaine action et sa date.");
    try {
      await log({ dealId, date, kind, summary, stageId, ...(needsNext ? { nextAction, nextActionDate: nextDate } : {}) });
      setSummary(""); setNextAction("");
      onClose();
    } catch (err) { setError(errorMessage(err)); }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Noter un échange">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-muted">{dealTitle}</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" htmlFor="li-date"><input id="li-date" type="date" className="input" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Type d’échange" htmlFor="li-kind">
            <select id="li-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </Field>
        </div>
        <Field label="Résumé en une ligne" htmlFor="li-sum"><input id="li-sum" className="input" value={summary} onChange={(e) => setSummary(e.target.value)} autoFocus /></Field>
        <Field label="Étape après cet échange" htmlFor="li-stage">
          <select id="li-stage" className="input" value={stageId} onChange={(e) => setStageId(e.target.value as Id<"categories">)}>{stages.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
        </Field>
        {needsNext ? (
          <fieldset className="rounded-lg border border-line p-3">
            <legend className="px-1 text-sm font-semibold">Prochaine action (obligatoire)</legend>
            <div className="space-y-3">
              <Field label="Quoi" htmlFor="li-next"><input id="li-next" className="input" value={nextAction} onChange={(e) => setNextAction(e.target.value)} placeholder="Ex. : relancer pour le MOU" /></Field>
              <Field label="Quand" htmlFor="li-nextdate"><input id="li-nextdate" type="date" className="input" min={today} value={nextDate} onChange={(e) => setNextDate(e.target.value)} /></Field>
            </div>
          </fieldset>
        ) : <p className="text-sm text-muted">Étape fermée : pas de prochaine action à prévoir.</p>}
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Annuler</button><button type="submit" className="btn btn-primary">Enregistrer</button></div>
      </form>
    </Dialog>
  );
}
