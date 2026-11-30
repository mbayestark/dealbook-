import { BoardSkeleton } from "../components/Loading";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { NewDealDialog } from "../components/DealDialogs";
import { Icon } from "../components/icons";
import { formatDay, formatFCFA } from "../../shared/format";
import { errorMessage } from "../lib/errors";

/** Board by stage. Drag a card to change stage (mouse); the select on each card does the same on phones and keyboards. */
export function PipelinePage() {
  const deals = useQuery(api.deals.list);
  const cats = useQuery(api.categories.list, {});
  const update = useMutation(api.deals.update);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!deals || !cats) return <BoardSkeleton />;
  const stages = cats.filter((c) => c.list === "dealStage");
  const move = async (dealId: string, stageId: string) => {
    setError(null);
    try { await update({ id: dealId as Id<"deals">, stageId: stageId as Id<"categories"> }); } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Pipeline</h1>
        <button className="btn btn-primary" onClick={() => setNewOpen(true)}><Icon name="plus" className="size-4" />Nouvelle affaire</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-medium text-red-800">{error}</p>}
      <div data-tour="pipeline-board" className="-mx-4 mt-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
        {stages.map((s) => {
          const cards = deals.filter((d) => d.stageId === s._id);
          return (
            <section key={s._id} aria-labelledby={`col-${s._id}`}
              onDragOver={(e) => { e.preventDefault(); setOver(s._id); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); if (dragging) void move(dragging, s._id); setDragging(null); }}
              className={`relative flex w-72 shrink-0 flex-col rounded-2xl border bg-white/60 ${over === s._id ? "border-2" : "border-line"}`} style={over === s._id ? { borderColor: "var(--accent)" } : undefined}>
              <h2 id={`col-${s._id}`} className="flex items-center gap-2 border-b border-line px-3 py-2 text-sm font-bold">
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: s.color }} />{s.name}
                <span className="ml-auto text-muted">{cards.length}</span>
              </h2>
              <ul className="flex flex-col gap-2 p-2">
                {cards.map((d) => (
                  <li key={d._id} draggable onDragStart={() => setDragging(d._id)} onDragEnd={() => setDragging(null)} className="card cursor-grab p-3 active:cursor-grabbing">
                    <Link to={`/affaires/${d._id}`} className="block font-semibold leading-snug hover:underline">{d.title}</Link>
                    <p className="mt-1 text-xs text-muted">
                      {d.nextActionDate ? `${formatDay(d.nextActionDate)} · ` : "Pas de date · "}{d.assigneeName}
                      {d.estimatedValue !== null && <> · {formatFCFA(d.estimatedValue)}</>}
                    </p>
                    <label className="sr-only" htmlFor={`st-${d._id}`}>Étape de {d.title}</label>
                    <select id={`st-${d._id}`} className="mt-2 min-h-9 w-full rounded-md border border-line bg-white px-2 text-xs" value={d.stageId} onChange={(e) => void move(d._id, e.target.value)}>
                      {stages.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
                    </select>
                  </li>
                ))}
                {cards.length === 0 && <li className="px-1 py-2 text-sm text-muted">Aucune affaire</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <NewDealDialog open={newOpen} onClose={() => setNewOpen(false)} />
    </>
  );
}
