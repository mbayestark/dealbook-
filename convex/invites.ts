import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { inviteEmail, sendEmail } from "./lib/email";
import { INVITE_TTL_MS, randomToken, sha256Hex } from "./lib/tokens";
import { normalizeEmail } from "../shared/rules";
import { role } from "./schema";

type InviteResult = { link: string; emailStatus: "sent" | "failed" | "not_configured"; emailError?: string };

function siteUrl(): string {
  const url = process.env.SITE_URL;
  if (!url) throw new ConvexError("SITE_URL n’est pas configuré sur le serveur");
  return url.replace(/\/+$/, "");
}

/** Checks the caller is admin; returns what the email needs. */
export const adminContext = internalQuery({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const m = await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", userId)).first();
    if (!m || m.role !== "admin") throw new ConvexError("Réservé à l’administrateur de l’espace");
    const ws = (await ctx.db.get(m.workspaceId))!;
    return { workspaceId: m.workspaceId, inviterName: m.displayName, appName: ws.name, accent: ws.accentColor };
  },
});

export const insertInvite = internalMutation({
  args: { userId: v.id("users"), workspaceId: v.id("workspaces"), email: v.string(), displayName: v.string(), role, tokenHash: v.string(), expiresAt: v.number() },
  handler: async (ctx, a) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) throw new ConvexError("Adresse e-mail invalide");
    if (!a.displayName.trim()) throw new ConvexError("Indiquez un nom");
    if (await ctx.db.query("users").withIndex("email", (q) => q.eq("email", a.email)).first()) throw new ConvexError("Cette adresse a déjà un compte");
    const pending = await ctx.db.query("invites").withIndex("by_email", (q) => q.eq("email", a.email)).filter((q) => q.eq(q.field("acceptedAt"), undefined)).first();
    if (pending) throw new ConvexError("Cette adresse est déjà invitée : utilisez « Renvoyer »");
    return ctx.db.insert("invites", { workspaceId: a.workspaceId, email: a.email, displayName: a.displayName.trim(), role: a.role, invitedBy: a.userId, createdAt: Date.now(), tokenHash: a.tokenHash, expiresAt: a.expiresAt });
  },
});

export const renewToken = internalMutation({
  args: { inviteId: v.id("invites"), workspaceId: v.id("workspaces"), tokenHash: v.string(), expiresAt: v.number() },
  handler: async (ctx, a) => {
    const inv = await ctx.db.get(a.inviteId);
    if (!inv || inv.workspaceId !== a.workspaceId) throw new ConvexError("Introuvable");
    if (inv.acceptedAt !== undefined) throw new ConvexError("Invitation déjà acceptée");
    await ctx.db.patch(a.inviteId, { tokenHash: a.tokenHash, expiresAt: a.expiresAt });
    return { email: inv.email, displayName: inv.displayName };
  },
});

export const recordEmail = internalMutation({
  args: { inviteId: v.id("invites"), status: v.union(v.literal("sent"), v.literal("failed"), v.literal("not_configured")), error: v.optional(v.string()) },
  handler: async (ctx, a) => {
    await ctx.db.patch(a.inviteId, { emailStatus: a.status, emailError: a.error, emailSentAt: a.status === "sent" ? Date.now() : undefined });
  },
});

async function mailInvite(ctx: { runMutation: Function }, inviteId: Id<"invites">, info: { email: string; displayName: string }, admin: { inviterName: string; appName: string; accent: string }, token: string): Promise<InviteResult> {
  const link = `${siteUrl()}/invitation?token=${encodeURIComponent(token)}&email=${encodeURIComponent(info.email)}`;
  const mail = inviteEmail({ appName: admin.appName, inviterName: admin.inviterName, inviteeName: info.displayName, link, accent: admin.accent });
  const r = await sendEmail({ to: info.email, ...mail });
  await ctx.runMutation(internal.invites.recordEmail, { inviteId, status: r.status, error: r.status === "failed" ? r.error : undefined });
  // The link is also returned to the admin, once, so it can be shared another way if the email fails.
  return { link, emailStatus: r.status, ...(r.status === "failed" ? { emailError: "L’e-mail n’a pas pu être envoyé." } : {}) };
}

/** Paramètres → Personnes → Inviter: creates the invitation and emails a personal link. */
export const create = action({
  args: { email: v.string(), displayName: v.string(), role },
  handler: async (ctx, a): Promise<InviteResult> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Non connecté");
    const admin = await ctx.runQuery(internal.invites.adminContext, { userId });
    const token = randomToken();
    const email = normalizeEmail(a.email);
    const inviteId: Id<"invites"> = await ctx.runMutation(internal.invites.insertInvite, {
      userId, workspaceId: admin.workspaceId, email, displayName: a.displayName, role: a.role, tokenHash: await sha256Hex(token), expiresAt: Date.now() + INVITE_TTL_MS,
    });
    return mailInvite(ctx, inviteId, { email, displayName: a.displayName.trim() }, admin, token);
  },
});

/** New link (the old one stops working), new 7 days, new email. */
export const resend = action({
  args: { inviteId: v.id("invites") },
  handler: async (ctx, { inviteId }): Promise<InviteResult> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Non connecté");
    const admin = await ctx.runQuery(internal.invites.adminContext, { userId });
    const token = randomToken();
    const info = await ctx.runMutation(internal.invites.renewToken, { inviteId, workspaceId: admin.workspaceId, tokenHash: await sha256Hex(token), expiresAt: Date.now() + INVITE_TTL_MS });
    return mailInvite(ctx, inviteId, info, admin, token);
  },
});
