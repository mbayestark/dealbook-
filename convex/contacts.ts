import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getOwned, requireMember } from "./lib/access";

export const list = query({
  args: {},
  handler: async (ctx) => {
    const m = await requireMember(ctx);
    const [contacts, links, props] = await Promise.all([
      ctx.db.query("contacts").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect(),
      ctx.db.query("dealContacts").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect(),
      ctx.db.query("properties").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect(),
    ]);
    return contacts
      .map((c) => ({
        _id: c._id, name: c.name, organization: c.organization, role: c.role, phone: c.phone, email: c.email,
        dealCount: links.filter((l) => l.contactId === c._id).length,
        ownedCount: props.filter((p) => p.ownerContactId === c._id).length,
        referredCount: props.filter((p) => p.referredByContactId === c._id).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  },
});

export const search = query({
  args: { q: v.string() },
  handler: async (ctx, { q }) => {
    const m = await requireMember(ctx);
    const needle = q.trim().toLocaleLowerCase("fr");
    const rows = await ctx.db.query("contacts").withIndex("by_workspace", (x) => x.eq("workspaceId", m.workspaceId)).collect();
    return rows.filter((c) => !needle || `${c.name} ${c.organization} ${c.phone}`.toLocaleLowerCase("fr").includes(needle)).slice(0, 20).map((c) => ({ _id: c._id, name: c.name, organization: c.organization }));
  },
});

/** Each contact shows their deals, the properties they own and the ones they referred. */
export const get = query({
  args: { id: v.id("contacts") },
  handler: async (ctx, { id }) => {
    const m = await requireMember(ctx);
    const c = await ctx.db.get(id);
    if (!c || c.workspaceId !== m.workspaceId) return null;
    const links = await ctx.db.query("dealContacts").withIndex("by_contact", (q) => q.eq("contactId", id)).collect();
    const deals = (await Promise.all(links.map((l) => ctx.db.get(l.dealId)))).filter((d) => d !== null).map((d) => ({ _id: d!._id, title: d!.title }));
    const brief = (p: { _id: string; title: string; city: string; area: string }) => ({ _id: p._id, title: p.title, city: p.city, area: p.area });
    const owned = (await ctx.db.query("properties").withIndex("by_owner", (q) => q.eq("ownerContactId", id)).collect()).map(brief);
    const referred = (await ctx.db.query("properties").withIndex("by_referrer", (q) => q.eq("referredByContactId", id)).collect()).map(brief);
    return { contact: c, deals, owned, referred };
  },
});

const contactFields = { name: v.string(), organization: v.string(), role: v.string(), phone: v.string(), email: v.string(), notes: v.string() };

export const create = mutation({
  args: contactFields,
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    if (!a.name.trim()) throw new ConvexError("Indiquez le nom du contact");
    return ctx.db.insert("contacts", { workspaceId: m.workspaceId, ...a, name: a.name.trim(), createdBy: m.userId, updatedBy: m.userId, updatedAt: Date.now() });
  },
});

export const update = mutation({
  args: { id: v.id("contacts"), ...contactFields },
  handler: async (ctx, { id, ...a }) => {
    const m = await requireMember(ctx);
    await getOwned(ctx, m, "contacts", id);
    if (!a.name.trim()) throw new ConvexError("Indiquez le nom du contact");
    if (a.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email.trim())) throw new ConvexError("Adresse e-mail invalide");
    await ctx.db.patch(id, { ...a, name: a.name.trim(), email: a.email.trim(), phone: a.phone.trim(), updatedBy: m.userId, updatedAt: Date.now() });
  },
});
