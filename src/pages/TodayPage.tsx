import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { LogInteractionDialog, NewDealDialog } from "../components/DealDialogs";
import { DealRow, type DealListItem } from "../components/DealRow";
import { formatAgo, formatLongDay } from "../../shared/format";
import { actionBucket, isStale } from "../../shared/rules";
import { todayKey } from "../lib/dates";

/** Aujourd'hui: actions due today and overdue, then stale deals. Defaults to the signed-in person's own actions. */
export function TodayPage() {
  const me = useQuery(api.workspace.me);
  const deals = useQuery(api.deals.list);
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [newOpen, setNewOpen] = useState(false);
  const [logFor, setLogFor] = useState<DealListItem | null>(null);
  const now = Date.now();
  const staleDays = me && "workspace" in me && me.workspace ? me.workspace.staleDays : 14;

  const groups = useMemo(() => {
    const mine = (deals ?? []).filter((d) => scope === "all" || d.assignedTo === me?.userId);
    const byDate = (a: DealListItem, b: DealListItem) => (a.nextActionDate ?? "").localeCompare(b.nextActionDate ?? "");
    const overdue = mine.filter((d) => actionBucket(d, now) === "overdue").sort(byDate);
    const today = mine.filter((d) => actionBucket(d, now) === "today");
    const shown = new Set([...overdue, ...today].map((d) => d._id));
    const stale = mine.filter((d) => !shown.has(d._id) && isStale(d, now, staleDays)).sort((a, b) => a.lastTouchedAt - b.lastTouchedAt);
    return { overdue, today, stale };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deals, scope, me, staleDays]);

  if (deals === undefined || !me) return <p className="text-muted">Chargement…</p>;
  const logBtn = (d: DealListItem) => <button className="btn btn-sm" onClick={() => setLogFor(d)} aria-label={`Noter un échange : ${d.title}`}>Noter un échange</button>;
  const total = groups.overdue.length + groups.today.length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold capitalize">{formatLongDay(todayKey())}</h1>
          <p className="text-muted">{total === 0 ? "Aucune action prévue aujourd’hui." : `${total} action${total > 1 ? "s" : ""} à faire, dont ${groups.overdue.length} en retard.`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="Afficher" className="flex rounded-lg border border-line bg-white p-0.5">
            {(["mine", "all"] as const).map((s) => (
              <button key={s} aria-pressed={scope === s} onClick={() => setScope(s)} className={`min-h-10 rounded-md px-3 text-sm font-semibold ${scope === s ? "text-white" : "text-muted"}`} style={scope === s ? { background: "var(--accent)" } : undefined}>
                {s === "mine" ? "Mes actions" : "Tout le monde"}
              </button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={() => setNewOpen(true)}>+ Nouvelle affaire</button>
        </div>
      </div>

      <Section title="En retard" count={groups.overdue.length} empty="Rien en retard.">
        {groups.overdue.map((d) => <DealRow key={d._id} deal={d} now={now} showAssignee={scope === "all"} action={logBtn(d)} />)}
      </Section>
      <Section title="Aujourd’hui" count={groups.today.length} empty="Rien de prévu aujourd’hui.">
        {groups.today.map((d) => <DealRow key={d._id} deal={d} now={now} showAssignee={scope === "all"} action={logBtn(d)} />)}
      </Section>
      <Section title="À relancer" count={groups.stale.length} empty="Aucune affaire en sommeil." note={`Affaires ouvertes sans prochaine date, ou sans activité depuis ${staleDays} jours ou plus.`}>
        {groups.stale.map((d) => (
          <DealRow key={d._id} deal={d} now={now} showAssignee={scope === "all"} action={<><span className="text-xs text-muted">Touchée {formatAgo(d.lastTouchedAt, now)}</span>{logBtn(d)}</>} />
        ))}
      </Section>

      <NewDealDialog open={newOpen} onClose={() => setNewOpen(false)} />
      {logFor && <LogInteractionDialog open onClose={() => setLogFor(null)} dealId={logFor._id as Id<"deals">} dealTitle={logFor.title} currentStageId={logFor.stageId} />}
    </>
  );
}

function Section({ title, count, empty, note, children }: { title: string; count: number; empty: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="mt-6" aria-labelledby={`h-${title}`}>
      <h2 id={`h-${title}`} className="mb-2 text-lg font-bold">{title} <span className="text-muted">({count})</span></h2>
      {note && <p className="mb-2 text-sm text-muted">{note}</p>}
      {count === 0 ? <p className="card px-4 py-3 text-muted">{empty}</p> : <ul className="card">{children}</ul>}
    </section>
  );
}
