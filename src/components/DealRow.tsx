import type { FunctionReturnType } from "convex/server";
import { Link } from "react-router-dom";
import type { api } from "../../convex/_generated/api";
import { formatDay } from "../../shared/format";
import { daysOverdue } from "../../shared/rules";
import { Icon } from "./icons";
import { Pill } from "./ui";

export type DealListItem = FunctionReturnType<typeof api.deals.list>[number];

/** Left badge: when the next action is due, in words (never colour alone). */
function DueBadge({ deal, now }: { deal: DealListItem; now: number }) {
  if (!deal.nextActionDate) return <span className="w-16 shrink-0 rounded-lg bg-amber-50 px-1 py-1.5 text-center text-[11px] font-semibold leading-tight text-amber-900">Sans<br />date</span>;
  const late = daysOverdue(deal.nextActionDate, now);
  if (late > 0) return <span className="w-16 shrink-0 rounded-lg bg-red-50 px-1 py-1.5 text-center text-[11px] font-semibold leading-tight text-red-800"><span className="block text-base">{late} j</span>de retard</span>;
  if (late === 0) return <span className="w-16 shrink-0 rounded-lg px-1 py-1.5 text-center text-[11px] font-semibold leading-tight" style={{ background: "color-mix(in srgb, var(--accent) 12%, white)", color: "var(--accent)" }}><span className="block text-base">Auj.</span>{formatDay(deal.nextActionDate)}</span>;
  return <span className="w-16 shrink-0 rounded-lg bg-paper px-1 py-1.5 text-center text-[11px] font-semibold leading-tight text-muted"><span className="block text-base text-ink">{formatDay(deal.nextActionDate).split(" ")[0]}</span>{formatDay(deal.nextActionDate).split(" ")[1]}</span>;
}

export function DealRow({ deal, now, showAssignee, onLog, note, tourTarget }: { deal: DealListItem; now: number; showAssignee: boolean; onLog?: () => void; note?: string; tourTarget?: boolean }) {
  return (
    <li className="flex items-center gap-3 border-t border-line px-3 py-3 first:border-t-0 sm:px-4">
      <DueBadge deal={deal} now={now} />
      <div className="min-w-0 flex-1">
        <Link to={`/affaires/${deal._id}`} className="line-clamp-2 font-semibold leading-snug hover:underline">{deal.title}</Link>
        <p className="mt-0.5 line-clamp-2 text-sm text-muted">
          {deal.nextAction ? <>→ {deal.nextAction}</> : "Aucune prochaine action"}
          {showAssignee && <> · {deal.assigneeName}</>}
          {deal.waitingOn === "them" && <> · on attend l’autre partie</>}
          {note && <> · {note}</>}
        </p>
        <div className="mt-1.5 sm:hidden"><Pill color={deal.stageColor}>{deal.stageName}</Pill></div>
      </div>
      <div className="hidden sm:block"><Pill color={deal.stageColor}>{deal.stageName}</Pill></div>
      {onLog && (
        <button className="btn btn-sm shrink-0" data-tour={tourTarget ? "log" : undefined} onClick={onLog} aria-label={`Noter un échange : ${deal.title}`}>
          <Icon name="chat" className="size-4" /><span className="hidden sm:inline">Noter un échange</span>
        </button>
      )}
    </li>
  );
}
