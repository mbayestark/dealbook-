import { useEffect, useRef, useState } from "react";

/** 250000000 → "250.000.000" (points every three digits, as typed). */
export const groupDigits = (digits: string) => digits.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/**
 * Amount field that shows thousands separators while you type and keeps the cursor after the same digit.
 * `value` / `onChange` carry the formatted text; read the number with parseAmount().
 */
export function AmountInput({ id, value, onChange, onBlur, className = "input", ariaDescribedBy }: {
  id: string; value: string; onChange: (formatted: string) => void; onBlur?: () => void; className?: string; ariaDescribedBy?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const [shown, setShown] = useState(groupDigits(value.replace(/\D/g, "")));
  useEffect(() => { setShown(groupDigits(value.replace(/\D/g, ""))); }, [value]);
  useEffect(() => {
    if (caret.current === null || !ref.current) return;
    // Put the cursor back after the same number of digits as before formatting.
    let digits = caret.current, pos = 0;
    while (pos < shown.length && digits > 0) { if (/\d/.test(shown[pos])) digits--; pos++; }
    ref.current.setSelectionRange(pos, pos);
    caret.current = null;
  }, [shown]);
  return (
    <input ref={ref} id={id} className={className} inputMode="numeric" autoComplete="off" value={shown} aria-describedby={ariaDescribedBy}
      onChange={(e) => {
        const raw = e.target.value;
        const sel = e.target.selectionStart ?? raw.length;
        caret.current = raw.slice(0, sel).replace(/\D/g, "").length;
        const formatted = groupDigits(raw.replace(/\D/g, ""));
        setShown(formatted);
        onChange(formatted);
      }}
      onBlur={onBlur} />
  );
}
