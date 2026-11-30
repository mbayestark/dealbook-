import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getOwned, requireAdmin, requireMember } from "./lib/access";

/** Who am I: null when signed out, { member: null } when signed in without a workspace. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    const membership = await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", userId)).first();
    if (!membership) return { userId, email: user?.email ?? "", member: null };
    const workspace = (await ctx.db.get(membership.workspaceId))!;
    return {
      userId,
      email: user?.email ?? "",
      member: { role: membership.role, displayName: membership.displayName, tourDone: membership.tourCompletedAt !== undefined },
      workspace: { name: workspace.name, accentColor: workspace.accentColor, staleDays: workspace.staleDays },
    };
  },
});

export const members = query({
  args: {},
  handler: async (ctx) => {
    const m = await requireMember(ctx);
    const rows = await ctx.db.query("memberships").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    return Promise.all(rows.map(async (r) => ({ userId: r.userId, displayName: r.displayName, role: r.role, email: (await ctx.db.get(r.userId))?.email ?? "" })));
  },
});

export const updateSettings = mutation({
  args: { name: v.optional(v.string()), accentColor: v.optional(v.string()), staleDays: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const m = await requireAdmin(ctx);
    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) {
      if (!args.name.trim()) throw new ConvexError("Le nom de l’espace ne peut pas être vide");
      patch.name = args.name.trim();
    }
    if (args.accentColor !== undefined) {
      if (!/^#[0-9a-fA-F]{6}$/.test(args.accentColor)) throw new ConvexError("Couleur invalide");
      patch.accentColor = args.accentColor;
    }
    if (args.staleDays !== undefined) {
      if (!Number.isInteger(args.staleDays) || args.staleDays < 1 || args.staleDays > 365) throw new ConvexError("Le seuil doit être entre 1 et 365 jours");
      patch.staleDays = args.staleDays;
    }
    await ctx.db.patch(m.workspaceId, patch);
  },
});

/** The guided tour was finished or skipped: don't show it again (Paramètres can replay it). */
export const completeTour = mutation({
  args: {},
  handler: async (ctx) => {
    const m = await requireMember(ctx);
    if (m.membership.tourCompletedAt === undefined) await ctx.db.patch(m.membership._id, { tourCompletedAt: Date.now() });
  },
});

export const updateMyName = mutation({
  args: { displayName: v.string() },
  handler: async (ctx, { displayName }) => {
    const m = await requireMember(ctx);
    if (!displayName.trim()) throw new ConvexError("Le nom ne peut pas être vide");
    await ctx.db.patch(m.membership._id, { displayName: displayName.trim() });
  },
});

export const invites = query({
  args: {},
  handler: async (ctx) => {
    const m = await requireAdmin(ctx);
    const rows = await ctx.db.query("invites").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    return rows.filter((r) => r.acceptedAt === undefined).map((r) => ({ _id: r._id, email: r.email, displayName: r.displayName, role: r.role, createdAt: r.createdAt, emailStatus: r.emailStatus ?? null, emailSentAt: r.emailSentAt ?? null, expired: r.expiresAt !== undefined && r.expiresAt < Date.now() }));
  },
});

export const revokeInvite = mutation({
  args: { inviteId: v.id("invites") },
  handler: async (ctx, { inviteId }) => {
    const m = await requireAdmin(ctx);
    const inv = await getOwned(ctx, m, "invites", inviteId);
    if (inv.acceptedAt !== undefined) throw new ConvexError("Invitation déjà acceptée");
    await ctx.db.delete(inviteId);
  },
});
