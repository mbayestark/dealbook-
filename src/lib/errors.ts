import { ConvexError } from "convex/values";
import { useCallback, useState } from "react";

/** User-facing message for a failed mutation. Server rules throw ConvexError("message en français"). */
export function errorMessage(e: unknown): string {
  if (e instanceof ConvexError && typeof e.data === "string") return e.data;
  return "Une erreur est survenue. Réessayez.";
}

/**
 * For fire-and-forget mutations (a select change, a "Retirer" button): `guard(promise, onDone?)` shows the
 * error instead of failing silently. Render `error` with <ErrorText>.
 */
export function useErrorGuard() {
  const [error, setError] = useState<string | null>(null);
  const guard = useCallback(<T,>(p: Promise<T>, onDone?: (v: T) => void) => {
    setError(null);
    p.then((v) => onDone?.(v), (e: unknown) => setError(errorMessage(e)));
  }, []);
  return { error, setError, guard };
}
