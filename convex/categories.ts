import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { getOwned, requireAdmin, requireMember, type Member } from "./lib/access";
import { categoryList, stageFlag } from "./schema";

const PALETTE = ["#2563eb", "#7c3aed", "#0d9488", "#c2410c", "#a16207", "#be185d", "#475569"];

export const list = query({
  args: { includeArchived: v.optional(v.boolean()) },
  handler: async (ctx, { includeArchived }) => {
    const m = await requireMember(ctx);
    const all = await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    return all.filter((c) => includeArchived || !c.archived).sort((a, b) => a.list.localeCompare(b.list) || a.order - b.order);
  },
});

/** Shared by Paramètres and "Créer cette catégorie" on a deal's Type or Étape field. */
export async function createCategory(ctx: MutationCtx, m: Member, list: Doc<"categories">["list"], name: string, flag?: Doc<"categories">["flag"]): Promise<Id<"categories">> {
  const clean = name.trim();
  if (!clean) throw new ConvexError("Le nom ne peut pas être vide");
  const siblings = await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId).eq("list", list)).collect();
  const same = siblings.find((c) => c.name.toLocaleLowerCase("fr") === clean.toLocaleLowerCase("fr"));
  if (same) {
    if (same.archived) await ctx.db.patch(same._id, { archived: false });
    return same._id;
  }
  return ctx.db.insert("categories", {
    workspaceId: m.workspaceId,
    list,
    name: clean,
    color: PALETTE[siblings.length % PALETTE.length],
    order: siblings.reduce((max, c) => Math.max(max, c.order), -1) + 1,
    archived: false,
    flag: list === "dealStage" ? (flag ?? "open") : undefined,
  });
}

export const create = mutation({
  args: { list: categoryList, name: v.string(), flag: v.optional(stageFlag) },
  handler: async (ctx, { list, name, flag }) => createCategory(ctx, await requireMember(ctx), list, name, flag),
});

export const update = mutation({
  args: { id: v.id("categories"), name: v.optional(v.string()), color: v.optional(v.string()), flag: v.optional(stageFlag), archived: v.optional(v.boolean()) },
  handler: async (ctx, { id, ...patch }) => {
    const m = await requireAdmin(ctx);
    const cat = await getOwned(ctx, m, "categories", id);
    if (patch.name !== undefined && !patch.name.trim()) throw new ConvexError("Le nom ne peut pas être vide");
    if (patch.color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(patch.color)) throw new ConvexError("Couleur invalide");
    if (patch.flag !== undefined && cat.list !== "dealStage") throw new ConvexError("Seules les étapes ont un comportement");
    if (patch.archived === true && cat.list === "dealStage") {
      const active = await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId).eq("list", "dealStage")).collect();
      if (active.filter((c) => !c.archived && c._id !== id && c.flag === "open").length === 0) throw new ConvexError("Il faut garder au moins une étape ouverte");
    }
    await ctx.db.patch(id, { ...patch, ...(patch.name !== undefined ? { name: patch.name.trim() } : {}) });
  },
});

export const reorder = mutation({
  args: { list: categoryList, ids: v.array(v.id("categories")) },
  handler: async (ctx, { list, ids }) => {
    const m = await requireAdmin(ctx);
    for (const [i, id] of ids.entries()) {
      const cat = await getOwned(ctx, m, "categories", id);
      if (cat.list !== list) throw new ConvexError("Liste incohérente");
      await ctx.db.patch(id, { order: i });
    }
  },
});

/** Delete only when nothing uses the entry; otherwise archive it. */
export const remove = mutation({
  args: { id: v.id("categories") },
  handler: async (ctx, { id }) => {
    const m = await requireAdmin(ctx);
    const cat = await getOwned(ctx, m, "categories", id);
    const deals = await ctx.db.query("deals").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    const props = await ctx.db.query("properties").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    const used = deals.some((d) => d.typeId === id || d.stageId === id || d.criteria.propertyTypeIds.includes(id)) || props.some((p) => p.typeId === id || p.statusId === id);
    if (used) throw new ConvexError("Catégorie utilisée : archivez-la plutôt");
    if (cat.list === "dealStage" && cat.flag === "open") {
      const others = await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId).eq("list", "dealStage")).collect();
      if (others.filter((c) => !c.archived && c._id !== id && c.flag === "open").length === 0) throw new ConvexError("Il faut garder au moins une étape ouverte");
    }
    await ctx.db.delete(id);
  },
});
