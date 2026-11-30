import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { DEFAULT_CATEGORIES, DEFAULT_WORKSPACE } from "../defaults";
import { normalizeEmail } from "../../shared/rules";
import { sha256Hex } from "./tokens";

/** Creates the default category lists for a workspace. Skips entries whose key already exists (safe to re-run). */
export async function ensureDefaultCategories(ctx: MutationCtx, workspaceId: Id<"workspaces">) {
  for (const [list, entries] of Object.entries(DEFAULT_CATEGORIES) as [keyof typeof DEFAULT_CATEGORIES, (typeof DEFAULT_CATEGORIES)["dealType"]][]) {
    const existing = await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", workspaceId).eq("list", list)).collect();
    let order = existing.reduce((max, c) => Math.max(max, c.order), -1) + 1;
    for (const e of entries) {
      if (existing.some((c) => c.key === e.key)) continue;
      await ctx.db.insert("categories", { workspaceId, list, name: e.name, color: e.color, order: order++, archived: false, flag: e.flag, key: e.key });
    }
  }
}

/**
 * Closed signup. Called by Convex Auth when a new account is created (convex/auth.ts).
 * - An invited email joins the invite's workspace with the invite's role, if the sign-up carries the link's token
 *   (invitations made before emails existed have no token and match on the address alone).
 * - BOOTSTRAP_ADMIN_EMAIL (a deployment environment variable) may create the first workspace, once, as admin.
 * - Anyone else is refused, and the account creation is rolled back.
 */
export async function createUserForSignup(ctx: MutationCtx, rawEmail: string | undefined, now: number, inviteToken?: string): Promise<Id<"users">> {
  if (!rawEmail) throw new ConvexError("Adresse e-mail requise");
  const email = normalizeEmail(rawEmail);
  const invite = await ctx.db.query("invites").withIndex("by_email", (q) => q.eq("email", email)).filter((q) => q.eq(q.field("acceptedAt"), undefined)).first();

  if (invite) {
    // Invitations sent by email carry a token: only the person holding the link can claim the address.
    if (invite.tokenHash !== undefined) {
      if (!inviteToken || (await sha256Hex(inviteToken)) !== invite.tokenHash) throw new ConvexError("Lien d’invitation invalide : utilisez le dernier lien reçu par e-mail");
      if (invite.expiresAt !== undefined && invite.expiresAt < now) throw new ConvexError("Lien d’invitation expiré : demandez un nouveau lien");
    }
    const userId = await ctx.db.insert("users", { email, name: invite.displayName });
    await ctx.db.insert("memberships", { workspaceId: invite.workspaceId, userId, role: invite.role, displayName: invite.displayName });
    await ctx.db.patch(invite._id, { acceptedAt: now });
    return userId;
  }

  const bootstrap = process.env.BOOTSTRAP_ADMIN_EMAIL ? normalizeEmail(process.env.BOOTSTRAP_ADMIN_EMAIL) : "";
  const anyWorkspace = await ctx.db.query("workspaces").first();
  if (bootstrap && email === bootstrap && !anyWorkspace) {
    const userId = await ctx.db.insert("users", { email, name: "Administrateur" });
    const workspaceId = await ctx.db.insert("workspaces", { ...DEFAULT_WORKSPACE, createdAt: now });
    await ctx.db.insert("memberships", { workspaceId, userId, role: "admin", displayName: "Administrateur" });
    await ensureDefaultCategories(ctx, workspaceId);
    return userId;
  }

  throw new ConvexError("Aucune invitation pour cette adresse");
}
