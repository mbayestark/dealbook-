import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export type Member = { userId: Id<"users">; workspaceId: Id<"workspaces">; role: Doc<"memberships">["role"]; membership: Doc<"memberships"> };

/** The signed-in user's membership, or an error. Every business function starts here. */
export async function requireMember(ctx: QueryCtx | MutationCtx): Promise<Member> {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError("Non connecté");
  const membership = await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", userId)).first();
  if (!membership) throw new ConvexError("Aucun espace de travail pour ce compte");
  return { userId, workspaceId: membership.workspaceId, role: membership.role, membership };
}

export async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<Member> {
  const m = await requireMember(ctx);
  if (m.role !== "admin") throw new ConvexError("Réservé à l’administrateur de l’espace");
  return m;
}

/** Loads a document and checks it belongs to the caller's workspace. Same error whether missing or foreign. */
export async function getOwned<T extends "deals" | "contacts" | "categories" | "interactions" | "invites" | "dealContacts" | "properties" | "dealProperties">(
  ctx: QueryCtx | MutationCtx,
  member: Member,
  _table: T,
  id: Id<T>,
): Promise<Doc<T>> {
  const doc = (await ctx.db.get(id)) as (Doc<T> & { workspaceId: Id<"workspaces"> }) | null;
  if (!doc || doc.workspaceId !== member.workspaceId) throw new ConvexError("Introuvable");
  return doc;
}

/** Display names for everyone who ever worked in the workspace, for history ("créé par", "noté par"). */
export async function memberNames(ctx: QueryCtx, workspaceId: Id<"workspaces">): Promise<Map<Id<"users">, string>> {
  const [current, former] = await Promise.all([
    ctx.db.query("memberships").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).collect(),
    ctx.db.query("formerMembers").withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId)).collect(),
  ]);
  return new Map<Id<"users">, string>([
    ...former.map((f) => [f.userId, `${f.displayName} (ancien membre)`] as const),
    ...current.map((r) => [r.userId, r.displayName] as const),
  ]);
}
