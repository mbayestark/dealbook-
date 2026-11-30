import { TodaySkeleton } from "../components/Loading";
import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { LogInteractionDialog, NewDealDialog } from "../components/DealDialogs";
import { DealRow, type DealListItem } from "../components/DealRow";
import { Icon } from "../components/icons";
import { formatAgo, formatLongDay } from "../../shared/format";
import { actionBucket, isStale } from "../../shared/rules";
import { todayKey } from "../lib/dates";

const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Aujourd'hui: actions overdue and due today, then deals to chase. Defaults to the signed-in person's own actions. */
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

  if (deals === undefined || !me) return <TodaySkeleton />;
  const total = groups.overdue.length + groups.today.length;
  const stats = [
    ["en-retard", "En retard", groups.overdue.length, "text-red-800"],
    ["aujourdhui", "Aujourd’hui", groups.today.length, ""],
    ["a-relancer", "À relancer", groups.stale.length, "text-amber-900"],
  ] as const;
  let firstRow = true; // the tour points at the first "Noter un échange" button
  const row = (d: DealListItem, note?: string) => { const tour = firstRow; firstRow = false; return <DealRow key={d._id} deal={d} now={now} showAssignee={scope === "all"} onLog={() => setLogFor(d)} note={note} tourTarget={tour} />; };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{capFirst(formatLongDay(todayKey()))}</h1>
          <p className="text-muted">{total === 0 ? "Aucune action prévue aujourd’hui." : `${total} action${total > 1 ? "s" : ""} à faire${groups.overdue.length ? `, dont ${groups.overdue.length} en retard` : ""}.`}</p>
        </div>
        <button className="btn btn-primary hidden sm:inline-flex" data-tour="new-deal" onClick={() => setNewOpen(true)}><Icon name="plus" className="size-4" />Nouvelle affaire</button>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-2 sm:w-96" data-tour="today-stats">
          {stats.map(([id, label, n, tone]) => (
            <a key={id} href={`#${id}`} className="card px-3 py-2 hover:bg-paper">
              <span className={`block text-2xl font-bold ${n ? tone : "text-muted"}`}>{n}</span>
              <span className="text-xs font-medium text-muted">{label}</span>
            </a>
          ))}
        </div>
        <div role="group" aria-label="Afficher" className="grid grid-cols-2 rounded-lg border border-line bg-white p-0.5 sm:flex">
          {(["mine", "all"] as const).map((s) => (
            <button key={s} aria-pressed={scope === s} onClick={() => setScope(s)} className={`min-h-10 rounded-md px-3 text-sm font-semibold ${scope === s ? "text-white" : "text-muted"}`} style={scope === s ? { background: "var(--accent)" } : undefined}>
              {s === "mine" ? "Mes actions" : "Tout le monde"}
            </button>
          ))}
        </div>
      </div>

      {total + groups.stale.length === 0 ? (
        <div className="card mt-6 px-5 py-8 text-center">
          <p className="text-lg font-semibold">Tout est à jour.</p>
          <p className="mt-1 text-muted">Aucune action en retard, rien pour aujourd’hui, rien à relancer.</p>
        </div>
      ) : (
        <>
          <Section id="en-retard" title="En retard" items={groups.overdue.map((d) => row(d))} />
          <Section id="aujourdhui" title="Aujourd’hui" items={groups.today.map((d) => row(d))} />
          <Section id="a-relancer" title="À relancer" note={`Sans prochaine date, ou sans activité depuis ${staleDays} jours ou plus.`}
            items={groups.stale.map((d) => row(d, `touchée ${formatAgo(d.lastTouchedAt, now)}`))} />
        </>
      )}

      {/* Phone: floating "new deal" button above the tab bar */}
      <button data-tour="new-deal" className="fixed right-4 bottom-20 z-20 grid size-14 place-items-center rounded-full text-white shadow-lg sm:hidden" style={{ background: "var(--accent)" }} onClick={() => setNewOpen(true)} aria-label="Nouvelle affaire">
        <Icon name="plus" className="size-7" />
      </button>

      <NewDealDialog open={newOpen} onClose={() => setNewOpen(false)} />
      {logFor && <LogInteractionDialog open onClose={() => setLogFor(null)} dealId={logFor._id as Id<"deals">} dealTitle={logFor.title} currentStageId={logFor.stageId} />}
    </>
  );
}

function Section({ id, title, note, items }: { id: string; title: string; note?: string; items: React.ReactNode[] }) {
  if (items.length === 0) return null;
  return (
    <section id={id} className="mt-6 scroll-mt-20" aria-labelledby={`h-${id}`}>
      <h2 id={`h-${id}`} className="section-title mb-2">{title} <span className="font-medium text-muted">({items.length})</span></h2>
      {note && <p className="mb-2 text-sm text-muted">{note}</p>}
      <ul className="card overflow-hidden">{items}</ul>
    </section>
  );
}
