import type { FunctionReturnType } from "convex/server";
import { Link } from "react-router-dom";
import type { api } from "../../convex/_generated/api";
import { formatDay } from "../../shared/format";
import { daysOverdue } from "../../shared/rules";
import { Pill } from "./ui";

export type DealListItem = FunctionReturnType<typeof api.deals.list>[number];

export function DealRow({ deal, now, showAssignee, action }: { deal: DealListItem; now: number; showAssignee: boolean; action?: React.ReactNode }) {
  const late = deal.nextActionDate ? daysOverdue(deal.nextActionDate, now) : 0;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-3 first:border-t-0">
      <div className="min-w-0 flex-1 basis-64">
        <Link to={`/affaires/${deal._id}`} className="font-semibold hover:underline">{deal.title}</Link>
        <p className="mt-0.5 text-sm text-muted">
          {deal.nextAction ? <>→ {deal.nextAction}</> : <span className="font-medium text-amber-800">Aucune prochaine action</span>}
          {deal.nextActionDate && <> · <span className={late > 0 ? "font-semibold text-red-800" : ""}>{formatDay(deal.nextActionDate)}{late > 0 ? ` (en retard de ${late} j)` : ""}</span></>}
          {showAssignee && <> · {deal.assigneeName}</>}
          {deal.waitingOn === "them" && <> · on attend l’autre partie</>}
        </p>
      </div>
      <Pill color={deal.stageColor}>{deal.stageName}</Pill>
      {action}
    </li>
  );
}
