import { BoardSkeleton } from "../components/Loading";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { NewDealDialog } from "../components/DealDialogs";
import { Icon } from "../components/icons";
import { formatFCFA } from "../../shared/format";
import { DuePill, PageHeader } from "../components/ui";
import { todayKey } from "../lib/dates";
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
  const today = todayKey();
  const stages = cats.filter((c) => c.list === "dealStage");
  const move = async (dealId: string, stageId: string) => {
    setError(null);
    try { await update({ id: dealId as Id<"deals">, stageId: stageId as Id<"categories"> }); } catch (e) { setError(errorMessage(e)); }
  };

  return (
    <>
      <PageHeader eyebrow={`${deals.length} affaire${deals.length > 1 ? "s" : ""} · par étape`} title="Pipeline"
        actions={<button className="btn btn-primary hidden lg:inline-flex" onClick={() => setNewOpen(true)}><Icon name="plus" className="size-4" />Nouvelle affaire</button>} />
      {error && <p role="alert" className="mt-2 text-sm font-medium text-late">{error}</p>}
      <div data-tour="pipeline-board" className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        {stages.map((s) => {
          const cards = deals.filter((d) => d.stageId === s._id);
          return (
            <section key={s._id} aria-labelledby={`col-${s._id}`}
              onDragOver={(e) => { e.preventDefault(); setOver(s._id); }} onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); if (dragging) void move(dragging, s._id); setDragging(null); }}
              className={`relative flex w-[17.5rem] shrink-0 flex-col rounded-[18px] border bg-[#e9eeeb]/70 ${over === s._id ? "border-2" : "border-transparent"}`} style={over === s._id ? { borderColor: "var(--accent)" } : undefined}>
              <h2 id={`col-${s._id}`} className="flex min-h-12 items-center gap-2 px-3.5 pt-1 font-display text-[12.5px] font-bold tracking-[0.06em] text-deep uppercase">
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} /><span className="truncate">{s.name}</span>
                <span className="ml-auto rounded-full bg-white px-2 py-0.5 font-sans text-[12px] tracking-normal text-muted">{cards.length}</span>
              </h2>
              <ul className="flex flex-col gap-2 px-2 pb-2">
                {cards.map((d) => (
                  <li key={d._id} draggable onDragStart={() => setDragging(d._id)} onDragEnd={() => setDragging(null)} className="card cursor-grab p-3.5 active:cursor-grabbing">
                    {d.typeName && <p className="mb-1 truncate text-[10.5px] font-bold tracking-[0.1em] text-amber uppercase">{d.typeName}</p>}
                    <Link to={`/affaires/${d._id}`} className="line-clamp-3 block leading-snug font-semibold hover:underline">{d.title}</Link>
                    {d.estimatedValue !== null && <p className="mt-1.5 font-display text-[14px] font-bold text-deep">{formatFCFA(d.estimatedValue)}</p>}
                    {(s.flag ?? "open") === "open" && <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted"><DuePill day={d.nextActionDate} today={today} /><span>{d.assigneeName}</span></div>}
                    <label className="sr-only" htmlFor={`st-${d._id}`}>Étape de {d.title}</label>
                    <select id={`st-${d._id}`} className="input mt-3 min-h-10 text-[14px]" value={d.stageId} onChange={(e) => void move(d._id, e.target.value)}>
                      {stages.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}
                    </select>
                  </li>
                ))}
                {cards.length === 0 && <li className="rounded-xl border border-dashed border-[#c9d3cd] px-3 py-4 text-center text-[13px] text-muted">Aucune affaire</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <NewDealDialog open={newOpen} onClose={() => setNewOpen(false)} />
    </>
  );
}
