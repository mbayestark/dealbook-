import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireMember, type Member } from "./lib/access";
import { MAX_DOCUMENT_BYTES, documentType } from "../shared/documents";

// Files uploaded into the app (contracts, land titles, scans), attached to a deal or a property.
// Downloads go through the authenticated route in convex/http.ts: no permanent public URLs.

export const target = v.union(v.object({ kind: v.literal("deal"), id: v.id("deals") }), v.object({ kind: v.literal("property"), id: v.id("properties") }));
type Target = { kind: "deal"; id: Id<"deals"> } | { kind: "property"; id: Id<"properties"> };

async function ownsTarget(ctx: QueryCtx, m: Member, t: Target): Promise<boolean> {
  const doc = await ctx.db.get(t.id);
  return !!doc && doc.workspaceId === m.workspaceId;
}

async function touch(ctx: MutationCtx, m: Member, t: Target) {
  if (t.kind === "deal") await ctx.db.patch(t.id, { updatedBy: m.userId, lastTouchedAt: Date.now() });
  else await ctx.db.patch(t.id, { updatedBy: m.userId, updatedAt: Date.now() });
}

/** Step 1 of an upload: a short-lived URL the browser POSTs the file to. Members only. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireMember(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

/**
 * Step 2: attach the uploaded file. Checks the real size and type; a refused file is deleted.
 * Refusals are returned, not thrown: throwing would roll back the transaction, delete included.
 */
export const attach = mutation({
  args: { target, storageId: v.id("_storage"), name: v.string() },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    const meta = await ctx.db.system.get(a.storageId);
    if (!meta) return { ok: false as const, error: "Fichier introuvable : recommencez l’envoi" };
    const type = documentType(a.name, meta.contentType);
    const problem = !(await ownsTarget(ctx, m, a.target)) ? "Fiche introuvable"
      : meta.size > MAX_DOCUMENT_BYTES ? "Fichier trop lourd (25 Mo maximum)"
      : !type ? "Type de fichier non accepté (PDF, images, Word, Excel, PowerPoint, texte)"
      : null;
    if (problem) {
      await ctx.storage.delete(a.storageId);
      return { ok: false as const, error: problem };
    }
    await ctx.db.insert("documents", {
      workspaceId: m.workspaceId,
      ...(a.target.kind === "deal" ? { dealId: a.target.id } : { propertyId: a.target.id }),
      storageId: a.storageId,
      name: a.name.trim().slice(0, 200) || "document",
      contentType: type!,
      size: meta.size,
      uploadedBy: m.userId,
      uploadedAt: Date.now(),
    });
    await touch(ctx, m, a.target);
    return { ok: true as const };
  },
});

export const list = query({
  args: { target },
  handler: async (ctx, { target: t }) => {
    const m = await requireMember(ctx);
    if (!(await ownsTarget(ctx, m, t))) return [];
    const docs = t.kind === "deal"
      ? await ctx.db.query("documents").withIndex("by_deal", (q) => q.eq("dealId", t.id)).collect()
      : await ctx.db.query("documents").withIndex("by_property", (q) => q.eq("propertyId", t.id)).collect();
    const members = await ctx.db.query("memberships").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    const names = new Map(members.map((x) => [x.userId, x.displayName]));
    return docs
      .sort((a, b) => b.uploadedAt - a.uploadedAt)
      .map((d) => ({ _id: d._id, name: d.name, contentType: d.contentType, size: d.size, uploadedAt: d.uploadedAt, uploadedByName: names.get(d.uploadedBy) ?? "?" }));
  },
});

export const remove = mutation({
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const m = await requireMember(ctx);
    const doc = await ctx.db.get(id);
    if (!doc || doc.workspaceId !== m.workspaceId) throw new ConvexError("Introuvable");
    await ctx.storage.delete(doc.storageId);
    await ctx.db.delete(id);
    if (doc.dealId) await touch(ctx, m, { kind: "deal", id: doc.dealId });
    if (doc.propertyId) await touch(ctx, m, { kind: "property", id: doc.propertyId });
  },
});

/** Used by the download route: the file (document or photo) only if the signed-in user belongs to its workspace. */
export const forDownload = internalQuery({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const m = await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", userId)).first();
    if (!m) return null;
    const docId = ctx.db.normalizeId("documents", id);
    if (docId) {
      const doc = await ctx.db.get(docId);
      if (!doc || doc.workspaceId !== m.workspaceId) return null;
      return { storageId: doc.storageId, name: doc.name, contentType: doc.contentType };
    }
    const photoId = ctx.db.normalizeId("photos", id);
    if (photoId) {
      const photo = await ctx.db.get(photoId);
      if (!photo || photo.workspaceId !== m.workspaceId) return null;
      const meta = await ctx.db.system.get(photo.storageId);
      return { storageId: photo.storageId, name: `photo-${photo._id}.jpg`, contentType: meta?.contentType ?? "image/jpeg" };
    }
    return null;
  },
});
