import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { dueLabel, monthShort, type DueTone } from "../../shared/format";
import { Icon } from "./icons";

/** Native <dialog>: focus trap, Escape and backdrop come from the browser. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dlg-title" className="m-auto w-[min(560px,calc(100vw-24px))] rounded-[20px] p-0 text-ink shadow-2xl">
      {open && (
        <>
          <div className="flex items-center justify-between border-b border-line py-3 pr-3 pl-5">
            <h2 id="dlg-title" className="font-display text-lg font-bold text-deep">{title}</h2>
            <button type="button" onClick={onClose} className="btn-icon" aria-label="Fermer"><Icon name="x" /></button>
          </div>
          <div className="p-5">{children}</div>
        </>
      )}
    </dialog>
  );
}

/** Colored pill with the stage or type name as text (never color alone). */
export function Pill({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] leading-none font-semibold whitespace-nowrap" style={{ borderColor: `${color}55`, background: `${color}14`, color: "var(--color-ink)" }}>
      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: color }} />
      {children}
    </span>
  );
}

export function ErrorText({ children }: { children?: string | null }) {
  return children ? <p role="alert" className="mt-2 text-sm font-medium text-late">{children}</p> : null;
}

export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">{label}</label>
      {children}
      {hint && <p className="mt-1.5 text-[13px] text-muted">{hint}</p>}
    </div>
  );
}

/** Page header: optional back link, small amber line above, big title, actions on the right. */
export function PageHeader({ eyebrow, title, back, actions, children }: { eyebrow?: ReactNode; title: ReactNode; back?: { to: string; label: string }; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-5">
      {back && <Link to={back.to} className="link -ml-1 mb-1 inline-flex min-h-9 items-center gap-1 px-1 text-[14px]"><Icon name="back" className="size-4" />{back.label}</Link>}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1 className="page-title mt-1">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

/** Section heading: uppercase title, a hairline running to the right, optional count and link. */
export function SectionHead({ id, title, count, link, action }: { id?: string; title: ReactNode; count?: number; link?: { to: string; label: string }; action?: ReactNode }) {
  return (
    <div className="mb-3 flex min-h-9 items-center gap-3">
      <h2 id={id} className="section-title shrink-0">{title}{count !== undefined && <span className="ml-1.5 font-sans font-semibold tracking-normal text-muted">({count})</span>}</h2>
      <span aria-hidden="true" className="h-px flex-1 bg-line" />
      {link && <Link to={link.to} className="link shrink-0 text-[13px]">{link.label} →</Link>}
      {action}
    </div>
  );
}

/** Stacked date block: "DÉC / 1". */
export function DateBlock({ day, tone = "none" }: { day: string | null | undefined; tone?: DueTone }) {
  const bg = tone === "late" ? "bg-[#fdecea] text-late" : tone === "today" ? "text-white" : "bg-paper text-ink";
  return (
    <span aria-hidden="true" className={`flex size-12 shrink-0 flex-col items-center justify-center rounded-xl leading-none ${bg}`} style={tone === "today" ? { background: "var(--accent)" } : undefined}>
      {day ? <><span className="text-[10px] font-bold tracking-[0.08em] uppercase opacity-80">{monthShort(day)}</span><span className="mt-0.5 font-display text-[18px] font-bold">{Number(day.slice(8, 10))}</span></>
        : <span className="text-[18px] font-bold opacity-60">–</span>}
    </span>
  );
}

const TONE_CLASS: Record<DueTone, string> = { late: "bg-[#fdecea] text-late", today: "bg-[#e3f1ee] text-deep", soon: "bg-paper text-[#34423b]", none: "bg-[#fdf3e1] text-amber" };
/** Relative due wording as a pill ("En retard de 4 j", "Aujourd'hui", "Dans 2 jours", "Sans date"). */
export function DuePill({ day, today }: { day: string | null | undefined; today: string }) {
  const { text, tone } = dueLabel(day, today);
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[12px] leading-none font-bold whitespace-nowrap ${TONE_CLASS[tone]}`}>{text}</span>;
}

/** Big empty-state message inside a card. */
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="card px-5 py-8 text-center"><p className="font-display text-[17px] font-bold text-deep">{title}</p>{children && <p className="mx-auto mt-1 max-w-md text-muted">{children}</p>}</div>;
}
