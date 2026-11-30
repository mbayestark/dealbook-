import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireMember } from "./lib/access";

// Phase 2 needs contacts only to link them to deals. The Contacts screen arrives with phase 3.
export const list = query({
  args: {},
  handler: async (ctx) => {
    const m = await requireMember(ctx);
    const rows = await ctx.db.query("contacts").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    return rows.map((c) => ({ _id: c._id, name: c.name, organization: c.organization, role: c.role })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  },
});

export const search = query({
  args: { q: v.string() },
  handler: async (ctx, { q }) => {
    const m = await requireMember(ctx);
    const needle = q.trim().toLocaleLowerCase("fr");
    const rows = await ctx.db.query("contacts").withIndex("by_workspace", (x) => x.eq("workspaceId", m.workspaceId)).collect();
    return rows.filter((c) => !needle || `${c.name} ${c.organization}`.toLocaleLowerCase("fr").includes(needle)).slice(0, 20).map((c) => ({ _id: c._id, name: c.name, organization: c.organization }));
  },
});
