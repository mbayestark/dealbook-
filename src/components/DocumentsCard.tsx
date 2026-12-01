import { useAuthToken } from "@convex-dev/auth/react";
import { useMutation, useQuery } from "convex/react";
import { useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { formatDay } from "../../shared/format";
import { ALLOWED_DOCUMENT_TYPES, DOCUMENT_ACCEPT, MAX_DOCUMENT_BYTES, documentType, formatBytes } from "../../shared/documents";
import { dayKey } from "../../shared/rules";
import { errorMessage } from "../lib/errors";
import { Icon } from "./icons";
import { ErrorText } from "./ui";

const SHORT: Record<string, string> = { PDF: "PDF", Image: "IMG", Word: "DOC", Excel: "XLS", PowerPoint: "PPT", Texte: "TXT" };
const SITE = (import.meta.env.VITE_CONVEX_SITE_URL as string | undefined) ?? "";

/** Opens a document through the authenticated route: the file never gets a permanent public URL. */
export function useOpenDocument() {
  const token = useAuthToken();
  return async (id: string, name: string, download = false) => {
    const res = await fetch(`${SITE}/document?id=${encodeURIComponent(id)}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) throw new Error("download");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    if (download) a.download = name; else { a.target = "_blank"; a.rel = "noopener"; }
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
}

type Target = { kind: "deal"; id: Id<"deals"> } | { kind: "property"; id: Id<"properties"> };

export function DocumentsCard({ target }: { target: Target }) {
  const docs = useQuery(api.documents.list, { target });
  const generateUploadUrl = useMutation(api.documents.generateUploadUrl);
  const attach = useMutation(api.documents.attach);
  const remove = useMutation(api.documents.remove);
  const open = useOpenDocument();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const upload = async (files: FileList) => {
    setError(null);
    const problems: string[] = [];
    for (const file of Array.from(files)) {
      if (!documentType(file.name, file.type)) { problems.push(`${file.name} : type non accepté`); continue; }
      if (file.size > MAX_DOCUMENT_BYTES) { problems.push(`${file.name} : plus de 25 Mo`); continue; }
      setBusy(`Envoi de ${file.name}…`);
      try {
        const url = await generateUploadUrl();
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
        if (!res.ok) throw new Error("upload");
        const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
        const r = await attach({ target, storageId, name: file.name });
        if (!r.ok) problems.push(`${file.name} : ${r.error}`);
      } catch (e) {
        problems.push(`${file.name} : ${e instanceof Error && e.message === "upload" ? "l’envoi a échoué, vérifiez la connexion" : errorMessage(e)}`);
      }
    }
    setBusy(null);
    if (problems.length) setError(problems.join(" · "));
  };

  return (
    <section className="card p-4 sm:p-5" aria-labelledby="h-docs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="h-docs" className="section-title">Documents {docs && docs.length > 0 && <span className="font-medium text-muted">({docs.length})</span>}</h2>
        <button className="btn btn-sm" disabled={!!busy} onClick={() => input.current?.click()}><Icon name="plus" className="size-4" />Ajouter</button>
        <input ref={input} type="file" multiple accept={DOCUMENT_ACCEPT} className="sr-only" aria-label="Ajouter des documents"
          onChange={(e) => { if (e.target.files?.length) void upload(e.target.files); e.target.value = ""; }} />
      </div>
      <p className="mt-0.5 text-xs text-muted">PDF, photos, Word, Excel, PowerPoint · 25 Mo max.</p>
      {busy && <p role="status" className="mt-2 text-sm text-muted">{busy}</p>}
      {docs === undefined ? null : docs.length === 0 ? <p className="mt-3 text-muted">Aucun document.</p> : (
        <ul className="mt-3 divide-y divide-line">
          {docs.map((d) => (
            <li key={d._id} className="flex items-center gap-3 py-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-paper text-[10px] font-bold text-muted" aria-hidden="true">{SHORT[ALLOWED_DOCUMENT_TYPES[d.contentType]] ?? "FIC"}</span>
              <div className="min-w-0 flex-1">
                <button className="link block max-w-full truncate text-left" onClick={() => void open(d._id, d.name).catch(() => setError("Impossible d’ouvrir le document."))}>{d.name}</button>
                <p className="truncate text-xs text-muted">{formatBytes(d.size)} · {formatDay(dayKey(d.uploadedAt))} · {d.uploadedByName}</p>
              </div>
              {confirm === d._id ? (
                <span className="flex shrink-0 gap-1">
                  <button className="btn btn-sm text-late" onClick={() => void remove({ id: d._id }).then(() => setConfirm(null), (e) => setError(errorMessage(e)))}>Supprimer</button>
                  <button className="btn-icon" onClick={() => setConfirm(null)} aria-label="Annuler"><Icon name="x" className="size-[18px]" /></button>
                </span>
              ) : (
                <span className="flex shrink-0">
                  <button className="btn-icon" onClick={() => void open(d._id, d.name, true).catch(() => setError("Téléchargement impossible."))} aria-label={`Télécharger ${d.name}`} title="Télécharger"><Icon name="download" className="size-[18px]" /></button>
                  <button className="btn-icon" onClick={() => setConfirm(d._id)} aria-label={`Supprimer ${d.name}`} title="Supprimer"><Icon name="trash" className="size-[18px]" /></button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
