import type { FunctionReturnType } from "convex/server";
import { Link } from "react-router-dom";
import type { api } from "../../convex/_generated/api";
import { dueLabel } from "../../shared/format";
import { Icon } from "./icons";
import { DateBlock, DuePill } from "./ui";

export type DealListItem = FunctionReturnType<typeof api.deals.list>[number];

/** One deal in a list: date block, title, next step, relative due pill, quick "log" button. */
export function DealRow({ deal, today, showAssignee, onLog, note, tourTarget }: { deal: DealListItem; today: string; showAssignee: boolean; onLog?: () => void; note?: string; tourTarget?: boolean }) {
  const tone = dueLabel(deal.nextActionDate, today).tone;
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-t border-line px-3 py-3 first:border-t-0 sm:px-4">
      <DateBlock day={deal.nextActionDate} tone={tone} />
      <div className="min-w-0">
        <Link to={`/affaires/${deal._id}`} className="line-clamp-2 leading-snug font-semibold hover:underline">{deal.title}</Link>
        <p className="mt-0.5 line-clamp-2 text-[13.5px] text-muted">
          {deal.nextAction ? <>→ {deal.nextAction}</> : "Aucune prochaine action"}
          <> · {deal.stageName}</>
          {showAssignee && <> · {deal.assigneeName}</>}
          {deal.waitingOn === "them" && <> · on attend l’autre partie</>}
          {note && <> · {note}</>}
        </p>
        <div className="mt-1.5 sm:hidden"><DuePill day={deal.nextActionDate} today={today} /></div>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden sm:inline-flex"><DuePill day={deal.nextActionDate} today={today} /></span>
        {onLog && (
          <button className="btn-icon border border-line" data-tour={tourTarget ? "log" : undefined} onClick={onLog} aria-label={`Noter un échange : ${deal.title}`} title="Noter un échange">
            <Icon name="chat" className="size-[18px]" />
          </button>
        )}
      </div>
    </li>
  );
}
