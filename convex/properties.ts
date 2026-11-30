import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getOwned, requireMember, type Member } from "./lib/access";
import { createCategory } from "./categories";

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
const linkState = v.union(v.literal("suggested"), v.literal("shortlisted"), v.literal("rejected"));
const optNum = v.optional(v.union(v.number(), v.null()));
const newContact = v.optional(v.object({ name: v.string(), phone: v.string() }));

async function assertList(ctx: QueryCtx, m: Member, id: Id<"categories">, list: Doc<"categories">["list"]) {
  const c = await getOwned(ctx, m, "categories", id);
  if (c.list !== list) throw new ConvexError("Catégorie incorrecte");
}

function checkNum(n: number | null | undefined, label: string) {
  if (n !== undefined && n !== null && (!Number.isFinite(n) || n < 0)) throw new ConvexError(`${label} invalide`);
}

async function resolveContact(ctx: MutationCtx, m: Member, id: Id<"contacts"> | null | undefined, created?: { name: string; phone: string }) {
  if (created) {
    if (!created.name.trim()) throw new ConvexError("Indiquez le nom du contact");
    return ctx.db.insert("contacts", { workspaceId: m.workspaceId, name: created.name.trim(), organization: "", role: "", phone: created.phone.trim(), email: "", notes: "", createdBy: m.userId, updatedBy: m.userId, updatedAt: Date.now() });
  }
  if (id) await getOwned(ctx, m, "contacts", id);
  return id ?? undefined;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const m = await requireMember(ctx);
    const [props, cats, contacts] = await Promise.all([
      ctx.db.query("properties").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect(),
      ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId)).collect(),
      ctx.db.query("contacts").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect(),
    ]);
    const cat = new Map(cats.map((c) => [c._id, c]));
    const contact = new Map(contacts.map((c) => [c._id, c]));
    return Promise.all(
      props.sort((a, b) => b.updatedAt - a.updatedAt).map(async (p) => {
        const firstPhoto = (await ctx.db.query("photos").withIndex("by_property", (q) => q.eq("propertyId", p._id)).collect()).sort((a, b) => a.order - b.order)[0];
        return {
          ...p,
          typeName: cat.get(p.typeId)?.name ?? "?",
          typeColor: cat.get(p.typeId)?.color ?? "#64748b",
          statusName: cat.get(p.statusId)?.name ?? "?",
          statusColor: cat.get(p.statusId)?.color ?? "#64748b",
          ownerName: p.ownerContactId ? (contact.get(p.ownerContactId)?.name ?? null) : null,
          coverPhotoId: firstPhoto?._id ?? null,
        };
      }),
    );
  },
});

export const get = query({
  args: { id: v.id("properties") },
  handler: async (ctx, { id }) => {
    const m = await requireMember(ctx);
    const p = await ctx.db.get(id);
    if (!p || p.workspaceId !== m.workspaceId) return null;
    const members = await ctx.db.query("memberships").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    const names = new Map(members.map((x) => [x.userId, x.displayName]));
    const photos = (await ctx.db.query("photos").withIndex("by_property", (q) => q.eq("propertyId", id)).collect()).sort((a, b) => a.order - b.order);
    const links = await ctx.db.query("dealProperties").withIndex("by_property", (q) => q.eq("propertyId", id)).collect();
    const deals = (await Promise.all(links.map(async (l) => ({ link: l, deal: await ctx.db.get(l.dealId) })))).filter((x) => x.deal);
    return {
      property: p,
      owner: p.ownerContactId ? await ctx.db.get(p.ownerContactId) : null,
      referrer: p.referredByContactId ? await ctx.db.get(p.referredByContactId) : null,
      createdByName: names.get(p.createdBy) ?? "?",
      updatedByName: names.get(p.updatedBy) ?? "?",
      photos: photos.map((ph) => ({ _id: ph._id, caption: ph.caption })),
      deals: deals.map((x) => ({ linkId: x.link._id, state: x.link.state, dealId: x.deal!._id, title: x.deal!.title })),
    };
  },
});

const fields = {
  title: v.optional(v.string()),
  typeId: v.optional(v.id("categories")),
  newTypeName: v.optional(v.string()),
  statusId: v.optional(v.id("categories")),
  region: v.optional(v.string()),
  city: v.optional(v.string()),
  area: v.optional(v.string()),
  address: v.optional(v.string()),
  ownerContactId: v.optional(v.union(v.id("contacts"), v.null())),
  newOwner: newContact,
  referredByContactId: v.optional(v.union(v.id("contacts"), v.null())),
  newReferrer: newContact,
  askingPrice: optNum,
  surface: optNum,
  rooms: optNum,
  capacity: optNum,
  notes: v.optional(v.string()),
};

/** Quick entry (the "under 30 seconds" form) and full creation share this mutation. */
export const create = mutation({
  args: fields,
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    let typeId = a.typeId;
    if (a.newTypeName) typeId = await createCategory(ctx, m, "propertyType", a.newTypeName);
    if (!typeId) throw new ConvexError("Choisissez le type de bien");
    await assertList(ctx, m, typeId, "propertyType");
    let statusId = a.statusId;
    if (statusId) await assertList(ctx, m, statusId, "propertyStatus");
    else {
      const statuses = (await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId).eq("list", "propertyStatus")).collect()).filter((c) => !c.archived).sort((x, y) => x.order - y.order);
      if (!statuses[0]) throw new ConvexError("Aucun statut de bien : ajoutez-en un dans Paramètres");
      statusId = statuses[0]._id;
    }
    for (const [n, l] of [[a.askingPrice, "Prix"], [a.surface, "Surface"], [a.rooms, "Nombre de pièces"], [a.capacity, "Capacité"]] as const) checkNum(n, l);
    const now = Date.now();
    return ctx.db.insert("properties", {
      workspaceId: m.workspaceId,
      typeId,
      statusId,
      title: a.title?.trim() ?? "",
      region: a.region?.trim() ?? "",
      city: a.city?.trim() ?? "",
      area: a.area?.trim() ?? "",
      address: a.address?.trim() ?? "",
      ownerContactId: await resolveContact(ctx, m, a.ownerContactId, a.newOwner),
      referredByContactId: await resolveContact(ctx, m, a.referredByContactId, a.newReferrer),
      askingPrice: a.askingPrice ?? undefined,
      surface: a.surface ?? undefined,
      rooms: a.rooms ?? undefined,
      capacity: a.capacity ?? undefined,
      notes: a.notes ?? "",
      createdBy: m.userId,
      updatedBy: m.userId,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: { id: v.id("properties"), ...fields },
  handler: async (ctx, { id, ...a }) => {
    const m = await requireMember(ctx);
    await getOwned(ctx, m, "properties", id);
    const patch: Partial<Doc<"properties">> = { updatedBy: m.userId, updatedAt: Date.now() };
    if (a.newTypeName) patch.typeId = await createCategory(ctx, m, "propertyType", a.newTypeName);
    else if (a.typeId) { await assertList(ctx, m, a.typeId, "propertyType"); patch.typeId = a.typeId; }
    if (a.statusId) { await assertList(ctx, m, a.statusId, "propertyStatus"); patch.statusId = a.statusId; }
    for (const k of ["title", "region", "city", "area", "address"] as const) if (a[k] !== undefined) patch[k] = a[k]!.trim();
    if (a.notes !== undefined) patch.notes = a.notes;
    for (const [k, l] of [["askingPrice", "Prix"], ["surface", "Surface"], ["rooms", "Nombre de pièces"], ["capacity", "Capacité"]] as const) {
      if (a[k] !== undefined) { checkNum(a[k], l); patch[k] = a[k] ?? undefined; }
    }
    if (a.newOwner || a.ownerContactId !== undefined) patch.ownerContactId = await resolveContact(ctx, m, a.ownerContactId, a.newOwner);
    if (a.newReferrer || a.referredByContactId !== undefined) patch.referredByContactId = await resolveContact(ctx, m, a.referredByContactId, a.newReferrer);
    await ctx.db.patch(id, patch);
  },
});

// ---- Photos (resized in the browser to about 1 600 px before upload) ----

export const addPhoto = mutation({
  args: { propertyId: v.id("properties"), storageId: v.id("_storage"), caption: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    const meta = await ctx.db.system.get(a.storageId);
    const prop = await ctx.db.get(a.propertyId);
    const problem = !meta ? "Photo introuvable : recommencez" : !prop || prop.workspaceId !== m.workspaceId ? "Bien introuvable"
      : !PHOTO_TYPES.includes(meta.contentType ?? "") ? "Format de photo non accepté (JPEG, PNG, WebP)" : meta.size > MAX_PHOTO_BYTES ? "Photo trop lourde (10 Mo maximum)" : null;
    if (problem) {
      if (meta) await ctx.storage.delete(a.storageId);
      return { ok: false as const, error: problem };
    }
    const existing = await ctx.db.query("photos").withIndex("by_property", (q) => q.eq("propertyId", a.propertyId)).collect();
    await ctx.db.insert("photos", { workspaceId: m.workspaceId, propertyId: a.propertyId, storageId: a.storageId, caption: a.caption?.trim() ?? "", order: existing.reduce((x, p) => Math.max(x, p.order), -1) + 1, uploadedBy: m.userId, uploadedAt: Date.now() });
    await ctx.db.patch(a.propertyId, { updatedBy: m.userId, updatedAt: Date.now() });
    return { ok: true as const };
  },
});

export const updatePhoto = mutation({
  args: { id: v.id("photos"), caption: v.optional(v.string()), move: v.optional(v.union(v.literal("first"), v.literal("earlier"), v.literal("later"))) },
  handler: async (ctx, { id, caption, move }) => {
    const m = await requireMember(ctx);
    const photo = await ctx.db.get(id);
    if (!photo || photo.workspaceId !== m.workspaceId) throw new ConvexError("Introuvable");
    if (caption !== undefined) await ctx.db.patch(id, { caption: caption.trim() });
    if (move) {
      const all = (await ctx.db.query("photos").withIndex("by_property", (q) => q.eq("propertyId", photo.propertyId)).collect()).sort((a, b) => a.order - b.order);
      const ids = all.map((p) => p._id);
      const i = ids.indexOf(id);
      const j = move === "first" ? 0 : move === "earlier" ? Math.max(0, i - 1) : Math.min(ids.length - 1, i + 1);
      ids.splice(i, 1);
      ids.splice(j, 0, id);
      for (const [k, pid] of ids.entries()) await ctx.db.patch(pid, { order: k });
    }
  },
});

export const removePhoto = mutation({
  args: { id: v.id("photos") },
  handler: async (ctx, { id }) => {
    const m = await requireMember(ctx);
    const photo = await ctx.db.get(id);
    if (!photo || photo.workspaceId !== m.workspaceId) throw new ConvexError("Introuvable");
    await ctx.storage.delete(photo.storageId);
    await ctx.db.delete(id);
  },
});

// ---- Links between deals and properties (suggested / shortlisted / rejected) ----

export const linkToDeal = mutation({
  args: { dealId: v.id("deals"), propertyId: v.id("properties"), state: linkState },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    await getOwned(ctx, m, "deals", a.dealId);
    await getOwned(ctx, m, "properties", a.propertyId);
    const existing = (await ctx.db.query("dealProperties").withIndex("by_deal", (q) => q.eq("dealId", a.dealId)).collect()).find((l) => l.propertyId === a.propertyId);
    if (existing) await ctx.db.patch(existing._id, { state: a.state, updatedBy: m.userId, updatedAt: Date.now() });
    else await ctx.db.insert("dealProperties", { workspaceId: m.workspaceId, dealId: a.dealId, propertyId: a.propertyId, state: a.state, updatedBy: m.userId, updatedAt: Date.now() });
    await ctx.db.patch(a.dealId, { updatedBy: m.userId, lastTouchedAt: Date.now() });
  },
});

export const unlinkFromDeal = mutation({
  args: { linkId: v.id("dealProperties") },
  handler: async (ctx, { linkId }) => {
    const m = await requireMember(ctx);
    await getOwned(ctx, m, "dealProperties", linkId);
    await ctx.db.delete(linkId);
  },
});

export const forDeal = query({
  args: { dealId: v.id("deals") },
  handler: async (ctx, { dealId }) => {
    const m = await requireMember(ctx);
    const deal = await ctx.db.get(dealId);
    if (!deal || deal.workspaceId !== m.workspaceId) return [];
    const links = await ctx.db.query("dealProperties").withIndex("by_deal", (q) => q.eq("dealId", dealId)).collect();
    const out = [];
    for (const l of links) {
      const p = await ctx.db.get(l.propertyId);
      if (!p) continue;
      const type = await ctx.db.get(p.typeId);
      out.push({ linkId: l._id, state: l.state, propertyId: p._id, title: p.title, typeName: type?.name ?? "?", city: p.city, area: p.area, askingPrice: p.askingPrice ?? null });
    }
    return out;
  },
});
