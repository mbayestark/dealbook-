import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import { requireAdmin } from "./lib/access";
import { createCategory } from "./categories";
import { ensureDefaultCategories } from "./lib/workspace";

// One-time import of the owner's real portfolio. The data file is NOT in the repo: the admin uploads it in
// Paramètres. Safe to run twice: every record carries a stable key and a re-run updates instead of duplicating.
// Rules (project plan, "Initial seed data"): deals start at the first open stage ("Idée") with no next action,
// assigned to the owner; titles are stored verbatim; no properties are seeded.

export const seedFile = v.object({
  version: v.literal(1),
  ownerEmail: v.string(),
  contacts: v.array(v.object({ key: v.string(), name: v.string(), organization: v.string(), role: v.string() })),
  deals: v.array(v.object({ key: v.string(), title: v.string(), type: v.string(), contactKeys: v.array(v.string()), zones: v.array(v.string()) })),
});

export const importSeed = mutation({
  args: { data: seedFile },
  handler: async (ctx, { data }) => {
    const m = await requireAdmin(ctx);
    await ensureDefaultCategories(ctx, m.workspaceId);

    // Owner = the member with that email; falls back to the admin running the import (and says so).
    const owner = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", data.ownerEmail.trim().toLowerCase())).first();
    const ownerMembership = owner ? await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", owner._id)).first() : null;
    const assignedTo = ownerMembership && ownerMembership.workspaceId === m.workspaceId ? ownerMembership.userId : m.userId;

    const stages = await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId).eq("list", "dealStage")).collect();
    const idea = stages.find((s) => s.key === "idea" && !s.archived) ?? stages.filter((s) => s.flag === "open" && !s.archived).sort((a, b) => a.order - b.order)[0];
    if (!idea) throw new ConvexError("Aucune étape ouverte");

    const counts = { contactsCreated: 0, contactsUpdated: 0, dealsCreated: 0, dealsUpdated: 0, links: 0, ownerFound: !!ownerMembership && ownerMembership.workspaceId === m.workspaceId };
    const contactIds = new Map<string, Id<"contacts">>();
    const deleted = async (kind: "deal" | "contact", seedKey: string) =>
      !!(await ctx.db.query("deletedSeeds").withIndex("by_workspace_kind_key", (q) => q.eq("workspaceId", m.workspaceId).eq("kind", kind).eq("seedKey", seedKey)).first());
    const deletedContacts = new Set<string>();
    for (const c of data.contacts) {
      if (await deleted("contact", c.key)) { deletedContacts.add(c.key); continue; } // deleted in the app: stays deleted
      const existing = await ctx.db.query("contacts").withIndex("by_workspace_seedKey", (q) => q.eq("workspaceId", m.workspaceId).eq("seedKey", c.key)).first();
      if (existing) {
        await ctx.db.patch(existing._id, { name: c.name, organization: c.organization, role: c.role, updatedBy: m.userId, updatedAt: Date.now() });
        contactIds.set(c.key, existing._id);
        counts.contactsUpdated++;
      } else {
        contactIds.set(c.key, await ctx.db.insert("contacts", { workspaceId: m.workspaceId, seedKey: c.key, name: c.name, organization: c.organization, role: c.role, phone: "", email: "", notes: "", createdBy: m.userId, updatedBy: m.userId, updatedAt: Date.now() }));
        counts.contactsCreated++;
      }
    }

    for (const d of data.deals) {
      if (await deleted("deal", d.key)) continue; // deleted in the app: stays deleted
      // An empty type means "not classified yet": the owner sets it in the app.
      const typeId = d.type.trim() ? await createCategory(ctx, m, "dealType", d.type) : undefined;
      const existing = await ctx.db.query("deals").withIndex("by_workspace_seedKey", (q) => q.eq("workspaceId", m.workspaceId).eq("seedKey", d.key)).first();
      let dealId: Id<"deals">;
      if (existing) {
        // A re-run refreshes title, type and zones but never resets the stage or next action the owner has set since.
        // A deal nobody has planned yet (no next action date) moves to the owner once the owner has an account.
        const reassign = counts.ownerFound && !existing.nextActionDate && existing.assignedTo !== assignedTo;
        await ctx.db.patch(existing._id, { title: d.title, ...(typeId ? { typeId } : {}), criteria: { ...existing.criteria, zones: d.zones }, updatedBy: m.userId, ...(reassign ? { assignedTo } : {}) });
        dealId = existing._id;
        counts.dealsUpdated++;
      } else {
        dealId = await ctx.db.insert("deals", {
          workspaceId: m.workspaceId, seedKey: d.key, title: d.title, typeId, stageId: idea._id, priority: "normal", waitingOn: "us", notes: "",
          criteria: { propertyTypeIds: [], zones: d.zones }, assignedTo, lastTouchedAt: Date.now(), createdBy: m.userId, updatedBy: m.userId,
        });
        counts.dealsCreated++;
      }
      const links = await ctx.db.query("dealContacts").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect();
      for (const key of d.contactKeys) {
        if (deletedContacts.has(key)) continue;
        const contactId = contactIds.get(key);
        if (!contactId) throw new ConvexError(`Contact inconnu dans le fichier : ${key}`);
        if (!links.some((l) => l.contactId === contactId)) {
          await ctx.db.insert("dealContacts", { workspaceId: m.workspaceId, dealId, contactId });
          counts.links++;
        }
      }
    }
    return counts;
  },
});
