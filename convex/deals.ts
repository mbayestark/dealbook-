import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getOwned, requireMember, type Member } from "./lib/access";
import { createCategory } from "./categories";
import { interactionKind } from "./schema";
import { dayKey, isValidDayKey } from "../shared/rules";

const priority = v.union(v.literal("high"), v.literal("normal"), v.literal("low"));
const waitingOn = v.union(v.literal("us"), v.literal("them"));

async function namesByUser(ctx: QueryCtx, workspaceId: Id<"workspaces">) {
  const rows = await ctx.db.query("memberships").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).collect();
  return new Map(rows.map((r) => [r.userId, r.displayName]));
}

async function assertMember(ctx: QueryCtx, m: Member, userId: Id<"users">) {
  const mem = await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", userId)).first();
  if (!mem || mem.workspaceId !== m.workspaceId) throw new ConvexError("Personne inconnue dans cet espace");
}

async function assertCategory(ctx: QueryCtx, m: Member, id: Id<"categories">, list: Doc<"categories">["list"]) {
  const c = await getOwned(ctx, m, "categories", id);
  if (c.list !== list) throw new ConvexError("Catégorie incorrecte");
  return c;
}

/** All deals of the workspace with what the lists and the board need. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const m = await requireMember(ctx);
    const [deals, cats, names] = await Promise.all([
      ctx.db.query("deals").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect(),
      ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId)).collect(),
      namesByUser(ctx, m.workspaceId),
    ]);
    const cat = new Map(cats.map((c) => [c._id, c]));
    return Promise.all(
      deals.map(async (d) => {
        const links = await ctx.db.query("dealContacts").withIndex("by_deal", (q) => q.eq("dealId", d._id)).collect();
        const contacts = (await Promise.all(links.map((l) => ctx.db.get(l.contactId)))).filter((c): c is Doc<"contacts"> => !!c);
        const stage = cat.get(d.stageId);
        return {
          _id: d._id,
          title: d.title,
          priority: d.priority,
          estimatedValue: d.estimatedValue ?? null,
          nextAction: d.nextAction ?? null,
          nextActionDate: d.nextActionDate ?? null,
          waitingOn: d.waitingOn,
          lastTouchedAt: d.lastTouchedAt,
          stageId: d.stageId,
          stageName: stage?.name ?? "?",
          stageColor: stage?.color ?? "#64748b",
          stageFlag: stage?.flag ?? "open",
          typeName: d.typeId ? (cat.get(d.typeId)?.name ?? null) : null,
          assignedTo: d.assignedTo,
          assigneeName: names.get(d.assignedTo) ?? "?",
          contactNames: contacts.map((c) => c.name),
        };
      }),
    );
  },
});

export const get = query({
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => {
    const m = await requireMember(ctx);
    const deal = await ctx.db.get(id);
    if (!deal || deal.workspaceId !== m.workspaceId) return null;
    const names = await namesByUser(ctx, m.workspaceId);
    const interactions = (await ctx.db.query("interactions").withIndex("by_deal", (q) => q.eq("dealId", id)).collect())
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
      .map((i) => ({ ...i, authorName: names.get(i.authorId) ?? "?" }));
    const links = await ctx.db.query("dealContacts").withIndex("by_deal", (q) => q.eq("dealId", id)).collect();
    const contacts = (await Promise.all(links.map(async (l) => ({ linkId: l._id, contact: await ctx.db.get(l.contactId) })))).filter((x) => x.contact);
    return {
      deal,
      createdByName: names.get(deal.createdBy) ?? "?",
      updatedByName: names.get(deal.updatedBy) ?? "?",
      assigneeName: names.get(deal.assignedTo) ?? "?",
      interactions,
      contacts: contacts.map((x) => ({ linkId: x.linkId, ...x.contact! })),
    };
  },
});

async function firstOpenStage(ctx: MutationCtx, m: Member): Promise<Id<"categories">> {
  const stages = await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId).eq("list", "dealStage")).collect();
  const open = stages.filter((s) => !s.archived && s.flag === "open").sort((a, b) => a.order - b.order)[0];
  if (!open) throw new ConvexError("Aucune étape ouverte : ajoutez-en une dans Paramètres");
  return open._id;
}

export const create = mutation({
  args: { title: v.string(), typeId: v.optional(v.id("categories")), newTypeName: v.optional(v.string()), assignedTo: v.optional(v.id("users")) },
  handler: async (ctx, args) => {
    const m = await requireMember(ctx);
    const title = args.title.trim();
    if (!title) throw new ConvexError("Donnez un titre à l’affaire");
    let typeId = args.typeId;
    if (args.newTypeName) typeId = await createCategory(ctx, m, "dealType", args.newTypeName);
    else if (typeId) await assertCategory(ctx, m, typeId, "dealType");
    const assignedTo = args.assignedTo ?? m.userId;
    await assertMember(ctx, m, assignedTo);
    return ctx.db.insert("deals", {
      workspaceId: m.workspaceId,
      title,
      typeId,
      stageId: await firstOpenStage(ctx, m),
      priority: "normal",
      waitingOn: "us",
      notes: "",
      criteria: { propertyTypeIds: [], zones: [] },
      assignedTo,
      lastTouchedAt: Date.now(),
      createdBy: m.userId,
      updatedBy: m.userId,
    });
  },
});

export const update = mutation({
  args: {
    id: v.id("deals"),
    title: v.optional(v.string()),
    typeId: v.optional(v.union(v.id("categories"), v.null())),
    newTypeName: v.optional(v.string()),
    stageId: v.optional(v.id("categories")),
    newStageName: v.optional(v.string()),
    priority: v.optional(priority),
    estimatedValue: v.optional(v.union(v.number(), v.null())),
    assignedTo: v.optional(v.id("users")),
    waitingOn: v.optional(waitingOn),
    notes: v.optional(v.string()),
    zones: v.optional(v.array(v.string())),
  },
  handler: async (ctx, { id, ...a }) => {
    const m = await requireMember(ctx);
    const deal = await getOwned(ctx, m, "deals", id);
    const patch: Partial<Doc<"deals">> = { updatedBy: m.userId, lastTouchedAt: Date.now() };
    if (a.title !== undefined) {
      if (!a.title.trim()) throw new ConvexError("Le titre ne peut pas être vide");
      patch.title = a.title.trim();
    }
    if (a.newTypeName) patch.typeId = await createCategory(ctx, m, "dealType", a.newTypeName);
    else if (a.typeId !== undefined) {
      if (a.typeId) await assertCategory(ctx, m, a.typeId, "dealType");
      patch.typeId = a.typeId ?? undefined;
    }
    if (a.newStageName) patch.stageId = await createCategory(ctx, m, "dealStage", a.newStageName, "open");
    else if (a.stageId) {
      await assertCategory(ctx, m, a.stageId, "dealStage");
      patch.stageId = a.stageId;
    }
    if (a.priority) patch.priority = a.priority;
    if (a.estimatedValue !== undefined) {
      if (a.estimatedValue !== null && (!Number.isFinite(a.estimatedValue) || a.estimatedValue < 0)) throw new ConvexError("Montant invalide");
      patch.estimatedValue = a.estimatedValue ?? undefined;
    }
    if (a.assignedTo) {
      await assertMember(ctx, m, a.assignedTo);
      patch.assignedTo = a.assignedTo;
    }
    if (a.waitingOn) patch.waitingOn = a.waitingOn;
    if (a.notes !== undefined) patch.notes = a.notes;
    if (a.zones) patch.criteria = { ...deal.criteria, zones: a.zones.map((z) => z.trim()).filter(Boolean) };
    await ctx.db.patch(id, patch);
  },
});

export const setNextAction = mutation({
  args: { id: v.id("deals"), nextAction: v.string(), nextActionDate: v.string(), assignedTo: v.optional(v.id("users")), reminderAt: v.optional(v.union(v.number(), v.null())) },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    await getOwned(ctx, m, "deals", a.id);
    if (!a.nextAction.trim()) throw new ConvexError("Décrivez la prochaine action");
    if (!isValidDayKey(a.nextActionDate)) throw new ConvexError("Date invalide");
    if (a.assignedTo) await assertMember(ctx, m, a.assignedTo);
    if (a.reminderAt && a.reminderAt < Date.now() - 60_000) throw new ConvexError("Le rappel doit être dans le futur");
    await ctx.db.patch(a.id, {
      nextAction: a.nextAction.trim(),
      nextActionDate: a.nextActionDate,
      reminderAt: a.reminderAt ?? undefined,
      reminderSentAt: undefined,
      ...(a.assignedTo ? { assignedTo: a.assignedTo } : {}),
      updatedBy: m.userId,
      lastTouchedAt: Date.now(),
    });
  },
});

/**
 * Logs an interaction. The rule behind the app: while the deal's stage is open, saving requires the next action
 * and its date, so a deal never leaves an interaction without a dated next step.
 */
export const logInteraction = mutation({
  args: {
    dealId: v.id("deals"),
    date: v.string(),
    kind: interactionKind,
    summary: v.string(),
    nextAction: v.optional(v.string()),
    nextActionDate: v.optional(v.string()),
    stageId: v.optional(v.id("categories")),
  },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    const deal = await getOwned(ctx, m, "deals", a.dealId);
    if (!a.summary.trim()) throw new ConvexError("Résumez l’échange en une ligne");
    if (!isValidDayKey(a.date)) throw new ConvexError("Date de l’échange invalide");
    if (a.date > dayKey(Date.now())) throw new ConvexError("L’échange ne peut pas être dans le futur");
    const stage = await assertCategory(ctx, m, a.stageId ?? deal.stageId, "dealStage");
    const patch: Partial<Doc<"deals">> = { stageId: stage._id, updatedBy: m.userId, lastTouchedAt: Date.now() };
    if (stage.flag === "open") {
      if (!a.nextAction?.trim() || !a.nextActionDate) throw new ConvexError("Indiquez la prochaine action et sa date");
      if (!isValidDayKey(a.nextActionDate)) throw new ConvexError("Date de prochaine action invalide");
      patch.nextAction = a.nextAction.trim();
      patch.nextActionDate = a.nextActionDate;
    } else {
      patch.nextAction = undefined;
      patch.nextActionDate = undefined;
    }
    // A new next action replaces the old one's reminder.
    patch.reminderAt = undefined;
    patch.reminderSentAt = undefined;
    await ctx.db.insert("interactions", { workspaceId: m.workspaceId, dealId: a.dealId, date: a.date, kind: a.kind, summary: a.summary.trim(), authorId: m.userId, createdAt: Date.now() });
    await ctx.db.patch(a.dealId, patch);
  },
});

export const linkContact = mutation({
  args: { dealId: v.id("deals"), contactId: v.optional(v.id("contacts")), newContact: v.optional(v.object({ name: v.string(), organization: v.string(), role: v.string(), phone: v.string(), email: v.string() })) },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    await getOwned(ctx, m, "deals", a.dealId);
    let contactId = a.contactId;
    if (a.newContact) {
      if (!a.newContact.name.trim()) throw new ConvexError("Indiquez le nom du contact");
      contactId = await ctx.db.insert("contacts", { workspaceId: m.workspaceId, ...a.newContact, name: a.newContact.name.trim(), notes: "", createdBy: m.userId, updatedBy: m.userId, updatedAt: Date.now() });
    }
    if (!contactId) throw new ConvexError("Choisissez un contact");
    await getOwned(ctx, m, "contacts", contactId);
    const existing = await ctx.db.query("dealContacts").withIndex("by_deal", (q) => q.eq("dealId", a.dealId)).collect();
    if (!existing.some((l) => l.contactId === contactId)) await ctx.db.insert("dealContacts", { workspaceId: m.workspaceId, dealId: a.dealId, contactId });
    await ctx.db.patch(a.dealId, { updatedBy: m.userId, lastTouchedAt: Date.now() });
  },
});

export const unlinkContact = mutation({
  args: { linkId: v.id("dealContacts") },
  handler: async (ctx, { linkId }) => {
    const m = await requireMember(ctx);
    const link = await getOwned(ctx, m, "dealContacts", linkId);
    await ctx.db.delete(linkId);
    await ctx.db.patch(link.dealId, { updatedBy: m.userId, lastTouchedAt: Date.now() });
  },
});
