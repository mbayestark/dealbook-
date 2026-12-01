import { TodaySkeleton } from "../components/Loading";
import { useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AuthedImage } from "../components/AuthedImage";
import { LogInteractionDialog, NewDealDialog } from "../components/DealDialogs";
import { DealRow, type DealListItem } from "../components/DealRow";
import { Icon } from "../components/icons";
import { Empty, PageHeader, SectionHead } from "../components/ui";
import { dueLabel, formatAgo, formatDay, formatFCFA, formatLongDay } from "../../shared/format";
import { actionBucket, isStale } from "../../shared/rules";
import { addDays, todayKey } from "../lib/dates";
import { propertyLabel } from "./PropertiesPage";

const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Aujourd'hui: the most urgent action first, then overdue, today, this week, and deals to chase. */
export function TodayPage() {
  const me = useQuery(api.workspace.me);
  const deals = useQuery(api.deals.list);
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [newOpen, setNewOpen] = useState(false);
  const [logFor, setLogFor] = useState<DealListItem | null>(null);
  const now = Date.now();
  const today = todayKey();
  const staleDays = me && "workspace" in me && me.workspace ? me.workspace.staleDays : 14;

  const groups = useMemo(() => {
    const mine = (deals ?? []).filter((d) => scope === "all" || d.assignedTo === me?.userId);
    const byDate = (a: DealListItem, b: DealListItem) => (a.nextActionDate ?? "").localeCompare(b.nextActionDate ?? "");
    const overdue = mine.filter((d) => actionBucket(d, now) === "overdue").sort(byDate);
    const dueToday = mine.filter((d) => actionBucket(d, now) === "today");
    const weekEnd = addDays(today, 7);
    const week = mine.filter((d) => actionBucket(d, now) === "upcoming" && d.nextActionDate! <= weekEnd).sort(byDate);
    const shown = new Set([...overdue, ...dueToday, ...week].map((d) => d._id));
    const stale = mine.filter((d) => !shown.has(d._id) && isStale(d, now, staleDays)).sort((a, b) => a.lastTouchedAt - b.lastTouchedAt);
    return { overdue, dueToday, week, stale };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deals, scope, me, staleDays, today]);

  if (deals === undefined || !me) return <TodaySkeleton />;
  const firstName = (me.member?.displayName ?? "").split(/\s+/)[0];
  const featured = groups.overdue[0] ?? groups.dueToday[0] ?? null;
  const skip = (list: DealListItem[]) => list.filter((d) => d._id !== featured?._id);
  const row = (d: DealListItem, note?: string) => <DealRow key={d._id} deal={d} today={today} showAssignee={scope === "all"} onLog={() => setLogFor(d)} note={note} />;
  const nothing = groups.overdue.length + groups.dueToday.length + groups.week.length + groups.stale.length === 0;
  const tiles = [
    ["en-retard", "En retard", groups.overdue.length, "alert", "late", "à rattraper"],
    ["aujourdhui", "Aujourd’hui", groups.dueToday.length, "calendar", "today", "prévues ce jour"],
    ["a-relancer", "À relancer", groups.stale.length, "clock", "stale", "sans nouvelles"],
  ] as const;

  return (
    <>
      <PageHeader eyebrow={capFirst(formatLongDay(today))} title={`Bonjour, ${firstName}.`}
        actions={<>
          <div role="group" aria-label="Afficher" className="inline-flex rounded-xl border border-line bg-white p-1">
            {(["mine", "all"] as const).map((s) => (
              <button key={s} aria-pressed={scope === s} onClick={() => setScope(s)} className={`min-h-9 rounded-lg px-3 text-[13.5px] font-semibold ${scope === s ? "bg-deep text-white" : "text-muted hover:text-ink"}`}>
                {s === "mine" ? "Mes actions" : "Tout le monde"}
              </button>
            ))}
          </div>
          <button className="btn btn-primary hidden lg:inline-flex" data-tour="new-deal" onClick={() => setNewOpen(true)}><Icon name="plus" className="size-4" />Nouvelle affaire</button>
        </>} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          {featured && <Featured deal={featured} today={today} showAssignee={scope === "all"} onLog={() => setLogFor(featured)} />}

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3" data-tour="today-stats">
            {tiles.map(([id, label, n, icon, tone, sub]) => (
              <a key={id} href={`#${id}`} className="card flex flex-col gap-1.5 p-3 transition-colors hover:border-[#c5d1ca] sm:p-4">
                <span className="flex items-center justify-between gap-2">
                  <span className={`font-display text-[28px] leading-none font-extrabold ${n === 0 ? "text-[#9aa7a0]" : tone === "late" ? "text-late" : tone === "stale" ? "text-amber" : "text-deep"}`}>{n}</span>
                  <Icon name={icon} className={`size-5 shrink-0 ${n === 0 ? "text-[#9aa7a0]" : tone === "late" ? "text-late" : tone === "stale" ? "text-amber" : "text-[var(--accent)]"}`} />
                </span>
                <span className="text-[13px] leading-tight font-semibold">{label}</span>
                <span className="hidden text-[12.5px] leading-tight text-muted sm:block">{sub}</span>
              </a>
            ))}
          </div>

          {nothing ? (
            <Empty title="Tout est à jour.">Aucune action en retard, rien pour aujourd’hui ni cette semaine, rien à relancer.</Empty>
          ) : (
            <>
              <Section id="en-retard" title="En retard" items={skip(groups.overdue).map((d) => row(d))} />
              <Section id="aujourdhui" title="Aujourd’hui" items={skip(groups.dueToday).map((d) => row(d))} />
              <Section id="semaine" title="Cette semaine" items={groups.week.map((d) => row(d))} link={{ to: "/pipeline", label: "Pipeline" }} />
              <Section id="a-relancer" title="À relancer" note={`Sans prochaine date, ou sans activité depuis ${staleDays} jours ou plus.`}
                items={groups.stale.map((d) => row(d, `touchée ${formatAgo(d.lastTouchedAt, now)}`))} />
            </>
          )}
        </div>
        <SideColumn deals={deals} />
      </div>

      <NewDealDialog open={newOpen} onClose={() => setNewOpen(false)} />
      {logFor && <LogInteractionDialog open onClose={() => setLogFor(null)} dealId={logFor._id as Id<"deals">} dealTitle={logFor.title} currentStageId={logFor.stageId} />}
    </>
  );
}

/** The most urgent action, in a dark card. */
function Featured({ deal, today, showAssignee, onLog }: { deal: DealListItem; today: string; showAssignee: boolean; onLog: () => void }) {
  const due = dueLabel(deal.nextActionDate, today);
  return (
    <section aria-labelledby="h-featured" className="card-dark grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:p-5">
      <div className="flex items-stretch gap-3.5">
        <p className="mono w-[4.25rem] leading-relaxed text-white/80">{deal.nextActionDate ? formatDay(deal.nextActionDate) : "—"}<br /><span className="font-semibold text-amber-light">{due.tone === "late" ? `+${due.text.match(/\d+/)?.[0]}\u00a0j` : due.tone === "today" ? "Auj." : due.tone === "soon" ? "Bientôt" : ""}</span></p>
        <span aria-hidden="true" className="w-[3px] rounded-full bg-amber-light" />
      </div>
      <div className="min-w-0">
        <p id="h-featured" className="text-[10.5px] font-bold tracking-[0.14em] text-amber-light uppercase">À faire en priorité · {due.text}{showAssignee && ` · ${deal.assigneeName}`}</p>
        <Link to={`/affaires/${deal._id}`} className="mt-1 line-clamp-2 font-display text-[16.5px] leading-snug font-bold text-white hover:underline">{deal.title}</Link>
        <p className="mt-1 line-clamp-2 text-[13.5px] text-white/80">{deal.nextAction ? <>→ {deal.nextAction}</> : "Aucune prochaine action"} · {deal.stageName}</p>
      </div>
      <button data-tour="log" onClick={onLog} className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-full border-[1.5px] border-white/40 px-4 text-[13.5px] font-semibold text-white hover:bg-white/10 sm:col-span-1">
        <Icon name="chat" className="size-4" />Noter un échange
      </button>
    </section>
  );
}

function Section({ id, title, note, items, link }: { id: string; title: string; note?: string; items: React.ReactNode[]; link?: { to: string; label: string } }) {
  if (items.length === 0) return null;
  return (
    <section id={id} className="scroll-mt-24" aria-labelledby={`h-${id}`}>
      <SectionHead id={`h-${id}`} title={title} count={items.length} link={link} />
      {note && <p className="-mt-1 mb-2.5 text-[13px] text-muted">{note}</p>}
      <ul className="card overflow-hidden">{items}</ul>
    </section>
  );
}

/** Right column on a computer (below the lists on a phone): open pipeline value and recent properties. */
function SideColumn({ deals }: { deals: DealListItem[] }) {
  const props = useQuery(api.properties.list);
  const open = deals.filter((d) => (d.stageFlag ?? "open") === "open");
  const total = open.reduce((s, d) => s + (d.estimatedValue ?? 0), 0);
  const valued = open.filter((d) => d.estimatedValue !== null).length;
  return (
    <aside className="space-y-4" aria-label="Résumé">
      <Link to="/pipeline" className="card-dark block p-5 transition-opacity hover:opacity-95">
        <p className="text-[11px] font-bold tracking-[0.12em] text-amber-light uppercase">Pipeline ouvert</p>
        <p className="mt-2 font-display text-[22px] leading-tight font-extrabold">{formatFCFA(total)}</p>
        <p className="mt-1 text-[13px] text-white/80">{open.length} affaire{open.length > 1 ? "s" : ""} ouverte{open.length > 1 ? "s" : ""}{valued < open.length ? ` · ${valued} avec un montant` : ""}</p>
      </Link>
      <section className="card p-4" aria-labelledby="h-recent">
        <SectionHead id="h-recent" title="Biens récents" link={{ to: "/biens", label: "Biens" }} />
        {props === undefined ? <div className="skeleton h-24 w-full" /> : props.length === 0 ? <p className="text-[13.5px] text-muted">Aucun bien pour l’instant.</p> : (
          <ul className="space-y-1">
            {props.slice(0, 3).map((p) => (
              <li key={p._id}>
                <Link to={`/biens/${p._id}`} className="-mx-2 flex items-center gap-3 rounded-xl p-2 hover:bg-paper">
                  {p.coverPhotoId ? <AuthedImage id={p.coverPhotoId} alt="" className="h-11 w-14 shrink-0 rounded-lg object-cover" /> : <span aria-hidden="true" className="grid h-11 w-14 shrink-0 place-items-center rounded-lg bg-paper text-muted"><Icon name="building" className="size-5" /></span>}
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold">{propertyLabel(p)}</span>
                    <span className="block truncate text-[12.5px] text-muted">{[p.area || p.city, p.askingPrice !== undefined ? formatFCFA(p.askingPrice) : null].filter(Boolean).join(" · ") || p.typeName}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}
