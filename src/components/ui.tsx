import { useEffect, useRef, type ReactNode } from "react";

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
    <dialog ref={ref} onClose={onClose} aria-labelledby="dlg-title" className="m-auto w-[min(560px,calc(100vw-24px))] rounded-xl p-0 text-ink shadow-2xl">
      {open && (
        <>
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <h2 id="dlg-title" className="text-lg font-bold">{title}</h2>
            <button type="button" onClick={onClose} className="grid size-11 place-items-center rounded-lg text-2xl text-muted hover:bg-paper" aria-label="Fermer">×</button>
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
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap" style={{ borderColor: `${color}55`, background: `${color}14`, color: "var(--color-ink)" }}>
      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: color }} />
      {children}
    </span>
  );
}

export function ErrorText({ children }: { children?: string | null }) {
  return children ? <p role="alert" className="mt-2 text-sm font-medium text-red-800">{children}</p> : null;
}

export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
