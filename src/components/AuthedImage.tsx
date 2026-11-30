import { useAuthToken } from "@convex-dev/auth/react";
import { useEffect, useState } from "react";

const SITE = (import.meta.env.VITE_CONVEX_SITE_URL as string | undefined) ?? "";
const cache = new Map<string, Promise<string>>();

/** Shows a stored photo through the authenticated route (object URL, cached for the session). */
export function AuthedImage({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const token = useAuthToken();
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (import.meta.env.VITE_DEMO) { setSrc(demoPhoto(id)); return; } // local design demo only
    if (!token) return;
    let live = true;
    if (!cache.has(id)) {
      cache.set(id, fetch(`${SITE}/document?id=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((b) => URL.createObjectURL(b))
        .catch((e) => { cache.delete(id); throw e; }));
    }
    cache.get(id)!.then((u) => live && setSrc(u), () => live && setFailed(true));
    return () => { live = false; };
  }, [id, token]);
  if (failed) return <div className={`grid place-items-center bg-paper text-xs text-muted ${className ?? ""}`}>Photo indisponible</div>;
  return src ? <img src={src} alt={alt} className={className} /> : <div className={`animate-pulse bg-paper ${className ?? ""}`} aria-label="Chargement de la photo" />;
}

/** Placeholder picture for the local design demo (npm run demo). */
function demoPhoto(id: string): string {
  const hue = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='800' height='600'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='hsl(${hue},45%,62%)'/><stop offset='1' stop-color='hsl(${(hue + 40) % 360},40%,38%)'/></linearGradient></defs><rect width='800' height='600' fill='url(#g)'/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
