import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internalQuery, mutation, query } from "./_generated/server";
import { requireMember } from "./lib/access";
import { MAX_DOCUMENT_BYTES, documentType } from "../shared/documents";

/** Step 1 of an upload: a short-lived URL the browser POSTs the file to. Members only. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireMember(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

/**
 * Step 2: attach the uploaded file to a deal. Checks the real size and type; a refused file is deleted.
 * Refusals are returned, not thrown: throwing would roll back the transaction, delete included.
 */
export const attachToDeal = mutation({
  args: { dealId: v.id("deals"), storageId: v.id("_storage"), name: v.string() },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    const meta = await ctx.db.system.get(a.storageId);
    if (!meta) return { ok: false as const, error: "Fichier introuvable : recommencez l’envoi" };
    const deal = await ctx.db.get(a.dealId);
    const type = documentType(a.name, meta.contentType);
    const problem = !deal || deal.workspaceId !== m.workspaceId ? "Affaire introuvable"
      : meta.size > MAX_DOCUMENT_BYTES ? "Fichier trop lourd (25 Mo maximum)"
      : !type ? "Type de fichier non accepté (PDF, images, Word, Excel, PowerPoint, texte)"
      : null;
    if (problem) {
      await ctx.storage.delete(a.storageId);
      return { ok: false as const, error: problem };
    }
    const name = a.name.trim().slice(0, 200) || "document";
    await ctx.db.insert("documents", { workspaceId: m.workspaceId, dealId: a.dealId, storageId: a.storageId, name, contentType: type!, size: meta.size, uploadedBy: m.userId, uploadedAt: Date.now() });
    await ctx.db.patch(a.dealId, { updatedBy: m.userId, lastTouchedAt: Date.now() });
    return { ok: true as const };
  },
});

export const listForDeal = query({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const m = await requireMember(ctx);
    const deal = await ctx.db.get(dealId);
    if (!deal || deal.workspaceId !== m.workspaceId) return [];
    const docs = await ctx.db.query("documents").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect();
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
    if (doc.dealId) await ctx.db.patch(doc.dealId, { updatedBy: m.userId, lastTouchedAt: Date.now() });
  },
});

/** Used by the download route: returns the file only if the signed-in user belongs to its workspace. */
export const forDownload = internalQuery({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const docId = ctx.db.normalizeId("documents", id);
    if (!docId) return null;
    const doc = await ctx.db.get(docId);
    const m = await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", userId)).first();
    if (!doc || !m || doc.workspaceId !== m.workspaceId) return null;
    return { storageId: doc.storageId, name: doc.name, contentType: doc.contentType };
  },
});

