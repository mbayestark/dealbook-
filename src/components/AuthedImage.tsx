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
