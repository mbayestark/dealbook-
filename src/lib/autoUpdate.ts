import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

const CHECK_EVERY_MS = 5 * 60 * 1000;

/** True while the person is typing or has a form open: a reload then would lose what they wrote. */
function isEditing(): boolean {
  if (document.querySelector("dialog[open]")) return true;
  const el = document.activeElement;
  return !!el && el.matches("input, textarea, select, [contenteditable='true']");
}

/**
 * Reloads the app after a new version is deployed, without the person doing anything.
 * Checks /version.json every 5 minutes and whenever the app comes back to the screen.
 * The reload waits for a safe moment: the next change of page, or coming back to the app
 * while nothing is being edited. It never reloads in the middle of typing.
 */
export function useAutoUpdate() {
  const location = useLocation();
  const stale = useRef(false);

  useEffect(() => {
    if (import.meta.env.DEV || __BUILD_ID__ === "demo") return;
    const check = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const { id } = (await res.json()) as { id?: string };
        if (id && id !== __BUILD_ID__) stale.current = true;
      } catch { /* offline: try again later */ }
    };
    const onVisible = async () => {
      if (document.visibilityState !== "visible") return;
      await check();
      if (stale.current && !isEditing()) window.location.reload();
    };
    void check();
    const timer = setInterval(() => void check(), CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  // Changing page is a natural moment: nothing is half-typed on the page being left.
  useEffect(() => { if (stale.current) window.location.reload(); }, [location.pathname]);
}
