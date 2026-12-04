import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getOwned, requireMember, type Member } from "./lib/access";

// Deleting deals, contacts and properties. Any member may delete (a small, trusted team); the app always shows
// what goes with the record first (`impact`) and asks for confirmation. Cannot be undone.
// What goes and what stays:
// - deal: its history, documents (files too), links to contacts and properties. Contacts and properties stay.
// - property: its photos and documents (files too), links to deals. Deals stay.
// - contact: links to deals; properties keep existing without that owner / referrer. Deals stay.

const kind = v.union(v.literal("deal"), v.literal("contact"), v.literal("property"));

async function owned(ctx: QueryCtx, m: Member, k: "deal" | "contact" | "property", id: string) {
  const table = k === "deal" ? "deals" : k === "contact" ? "contacts" : "properties";
  const nid = ctx.db.normalizeId(table, id);
  const doc = nid ? await ctx.db.get(nid) : null;
  if (!doc || doc.workspaceId !== m.workspaceId) throw new ConvexError("Introuvable");
  return doc;
}

const docsOf = (ctx: QueryCtx, k: "deal" | "property", id: Id<"deals"> | Id<"properties">) =>
  k === "deal"
    ? ctx.db.query("documents").withIndex("by_deal", (q) => q.eq("dealId", id as Id<"deals">)).collect()
    : ctx.db.query("documents").withIndex("by_property", (q) => q.eq("propertyId", id as Id<"properties">)).collect();

/** What deleting this record takes with it, for the confirmation dialog. */
export const impact = query({
  args: { kind, id: v.string() },
  handler: async (ctx, { kind: k, id }) => {
    const m = await requireMember(ctx);
    const doc = await owned(ctx, m, k, id);
    if (k === "deal") {
      const dealId = doc._id as Id<"deals">;
      return {
        kind: "deal" as const,
        title: (doc as { title: string }).title,
        interactions: (await ctx.db.query("interactions").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect()).length,
        documents: (await docsOf(ctx, "deal", dealId)).length,
        contacts: (await ctx.db.query("dealContacts").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect()).length,
        properties: (await ctx.db.query("dealProperties").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect()).length,
      };
    }
    if (k === "property") {
      const propertyId = doc._id as Id<"properties">;
      return {
        kind: "property" as const,
        title: (doc as { title: string }).title,
        photos: (await ctx.db.query("photos").withIndex("by_property", (q) => q.eq("propertyId", propertyId)).collect()).length,
        documents: (await docsOf(ctx, "property", propertyId)).length,
        deals: (await ctx.db.query("dealProperties").withIndex("by_property", (q) => q.eq("propertyId", propertyId)).collect()).length,
      };
    }
    const contactId = doc._id as Id<"contacts">;
    const owned_ = await ctx.db.query("properties").withIndex("by_owner", (q) => q.eq("ownerContactId", contactId)).collect();
    const referred = await ctx.db.query("properties").withIndex("by_referrer", (q) => q.eq("referredByContactId", contactId)).collect();
    return {
      kind: "contact" as const,
      title: (doc as { name: string }).name,
      deals: (await ctx.db.query("dealContacts").withIndex("by_contact", (q) => q.eq("contactId", contactId)).collect()).length,
      properties: new Set([...owned_, ...referred].map((p) => p._id)).size,
    };
  },
});

async function removeDocuments(ctx: MutationCtx, k: "deal" | "property", id: Id<"deals"> | Id<"properties">) {
  for (const d of await docsOf(ctx, k, id)) { await ctx.storage.delete(d.storageId); await ctx.db.delete(d._id); }
}

async function rememberSeed(ctx: MutationCtx, m: Member, k: "deal" | "contact", seedKey: string | undefined) {
  if (seedKey) await ctx.db.insert("deletedSeeds", { workspaceId: m.workspaceId, kind: k, seedKey });
}

export const deal = mutation({
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => {
    const m = await requireMember(ctx);
    const d = await getOwned(ctx, m, "deals", id);
    for (const r of await ctx.db.query("interactions").withIndex("by_deal", (q) => q.eq("dealId", id)).collect()) await ctx.db.delete(r._id);
    for (const r of await ctx.db.query("dealContacts").withIndex("by_deal", (q) => q.eq("dealId", id)).collect()) await ctx.db.delete(r._id);
    for (const r of await ctx.db.query("dealProperties").withIndex("by_deal", (q) => q.eq("dealId", id)).collect()) await ctx.db.delete(r._id);
    await removeDocuments(ctx, "deal", id);
    await rememberSeed(ctx, m, "deal", d.seedKey);
    await ctx.db.delete(id);
  },
});

export const property = mutation({
  args: { id: v.id("properties") },
  handler: async (ctx, { id }) => {
    const m = await requireMember(ctx);
    await getOwned(ctx, m, "properties", id);
    for (const p of await ctx.db.query("photos").withIndex("by_property", (q) => q.eq("propertyId", id)).collect()) { await ctx.storage.delete(p.storageId); await ctx.db.delete(p._id); }
    for (const r of await ctx.db.query("dealProperties").withIndex("by_property", (q) => q.eq("propertyId", id)).collect()) await ctx.db.delete(r._id);
    await removeDocuments(ctx, "property", id);
    await ctx.db.delete(id);
  },
});

export const contact = mutation({
  args: { id: v.id("contacts") },
  handler: async (ctx, { id }) => {
    const m = await requireMember(ctx);
    const c = await getOwned(ctx, m, "contacts", id);
    for (const r of await ctx.db.query("dealContacts").withIndex("by_contact", (q) => q.eq("contactId", id)).collect()) await ctx.db.delete(r._id);
    for (const p of await ctx.db.query("properties").withIndex("by_owner", (q) => q.eq("ownerContactId", id)).collect()) await ctx.db.patch(p._id, { ownerContactId: undefined });
    for (const p of await ctx.db.query("properties").withIndex("by_referrer", (q) => q.eq("referredByContactId", id)).collect()) await ctx.db.patch(p._id, { referredByContactId: undefined });
    await rememberSeed(ctx, m, "contact", c.seedKey);
    await ctx.db.delete(id);
  },
});
