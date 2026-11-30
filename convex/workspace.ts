import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getOwned, requireAdmin, requireMember } from "./lib/access";
import { normalizeEmail } from "../shared/rules";
import { role } from "./schema";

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
      member: { role: membership.role, displayName: membership.displayName },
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
    return rows.filter((r) => r.acceptedAt === undefined).map((r) => ({ _id: r._id, email: r.email, displayName: r.displayName, role: r.role, createdAt: r.createdAt }));
  },
});

export const invite = mutation({
  args: { email: v.string(), displayName: v.string(), role },
  handler: async (ctx, args) => {
    const m = await requireAdmin(ctx);
    const email = normalizeEmail(args.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("Adresse e-mail invalide");
    if (!args.displayName.trim()) throw new ConvexError("Indiquez un nom");
    const existingUser = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).first();
    if (existingUser) throw new ConvexError("Cette adresse a déjà un compte");
    const pending = await ctx.db.query("invites").withIndex("by_email", (q) => q.eq("email", email)).filter((q) => q.eq(q.field("acceptedAt"), undefined)).first();
    if (pending) throw new ConvexError("Cette adresse est déjà invitée");
    await ctx.db.insert("invites", { workspaceId: m.workspaceId, email, displayName: args.displayName.trim(), role: args.role, invitedBy: m.userId, createdAt: Date.now() });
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
