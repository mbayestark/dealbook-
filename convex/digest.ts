import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, query, action, type QueryCtx } from "./_generated/server";
import { requireAdmin, requireMember } from "./lib/access";
import { sendEmail } from "./lib/email";
import { digestEmail, reminderEmail, type DigestContent } from "./lib/digestEmail";
import { DEFAULT_DIGEST, digestDue, isValidTime, type DigestSettings } from "../shared/digest";
import { actionBucket, dayKey, daysOverdue, isStale } from "../shared/rules";

// Daily digest and one-off reminders (phase 4). A cron (convex/crons.ts) calls `run` every 15 minutes.

async function settingsFor(ctx: QueryCtx, userId: Id<"users">): Promise<DigestSettings> {
  const row = await ctx.db.query("digestSettings").withIndex("by_user", (q) => q.eq("userId", userId)).first();
  return row ? { enabled: row.enabled, sendTime: row.sendTime, days: row.days, email: row.email, sections: row.sections, staleDays: row.staleDays } : DEFAULT_DIGEST;
}

export const mySettings = query({
  args: {},
  handler: async (ctx) => {
    const m = await requireMember(ctx);
    const user = await ctx.db.get(m.userId);
    const ws = (await ctx.db.get(m.workspaceId))!;
    const today = dayKey(Date.now());
    const lastLog = (await ctx.db.query("digestLog").withIndex("by_user_day", (q) => q.eq("userId", m.userId)).order("desc").first()) ?? null;
    return { settings: await settingsFor(ctx, m.userId), accountEmail: user?.email ?? "", workspaceStaleDays: ws.staleDays, today, lastLog: lastLog && { day: lastLog.day, status: lastLog.status, error: lastLog.error ?? null } };
  },
});

export const updateMySettings = mutation({
  args: {
    enabled: v.boolean(), sendTime: v.string(), days: v.union(v.literal("every"), v.literal("weekdays")), email: v.string(),
    sections: v.object({ due: v.boolean(), overdue: v.boolean(), stale: v.boolean() }), staleDays: v.union(v.number(), v.null()),
  },
  handler: async (ctx, a) => {
    const m = await requireMember(ctx);
    if (!isValidTime(a.sendTime)) throw new ConvexError("Heure invalide (HH:MM)");
    const email = a.email.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ConvexError("Adresse e-mail invalide");
    if (a.staleDays !== null && (!Number.isInteger(a.staleDays) || a.staleDays < 1 || a.staleDays > 365)) throw new ConvexError("Le seuil doit être entre 1 et 365 jours");
    const row = await ctx.db.query("digestSettings").withIndex("by_user", (q) => q.eq("userId", m.userId)).first();
    const value = { ...a, email };
    if (row) await ctx.db.patch(row._id, value);
    else await ctx.db.insert("digestSettings", { userId: m.userId, ...value });
  },
});

/** Admin: each person's morning email (address actually used, settings, last send) to check deliveries without the dashboards. */
export const overview = query({
  args: {},
  handler: async (ctx) => {
    const m = await requireAdmin(ctx);
    const rows = await ctx.db.query("memberships").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect();
    return Promise.all(rows.map(async (r) => {
      const s = await settingsFor(ctx, r.userId);
      const accountEmail = (await ctx.db.get(r.userId))?.email ?? "";
      const last = await ctx.db.query("digestLog").withIndex("by_user_day", (q) => q.eq("userId", r.userId)).order("desc").first();
      return {
        userId: r.userId, displayName: r.displayName, accountEmail, to: s.email || accountEmail,
        enabled: s.enabled, sendTime: s.sendTime, days: s.days,
        last: last ? { day: last.day, status: last.status, error: last.error ?? null, at: last.at } : null,
      };
    }));
  },
});

/** What one person's digest would say right now: their own actions (assigned to them). */
export const contentFor = internalQuery({
  args: { userId: v.id("users"), now: v.number() },
  handler: async (ctx, { userId, now }): Promise<(DigestContent & { to: string; settings: DigestSettings }) | null> => {
    const m = await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", userId)).first();
    if (!m) return null;
    const user = await ctx.db.get(userId);
    const ws = (await ctx.db.get(m.workspaceId))!;
    const s = await settingsFor(ctx, userId);
    const threshold = s.staleDays ?? ws.staleDays;
    const cats = new Map((await ctx.db.query("categories").withIndex("by_workspace_list", (q) => q.eq("workspaceId", m.workspaceId)).collect()).map((c) => [c._id, c]));
    const deals = (await ctx.db.query("deals").withIndex("by_workspace", (q) => q.eq("workspaceId", m.workspaceId)).collect()).filter((d) => d.assignedTo === userId);
    const view = (d: Doc<"deals">) => ({ id: d._id, title: d.title, nextAction: d.nextAction ?? null, nextActionDate: d.nextActionDate ?? null, lastTouchedAt: d.lastTouchedAt });
    const withFlag = deals.map((d) => ({ d, r: { stageFlag: cats.get(d.stageId)?.flag ?? "open", nextActionDate: d.nextActionDate, lastTouchedAt: d.lastTouchedAt } }));
    const overdue = s.sections.overdue ? withFlag.filter((x) => actionBucket(x.r, now) === "overdue").sort((a, b) => (a.d.nextActionDate ?? "").localeCompare(b.d.nextActionDate ?? "")).map((x) => ({ ...view(x.d), daysLate: daysOverdue(x.d.nextActionDate!, now) })) : [];
    const due = s.sections.due ? withFlag.filter((x) => actionBucket(x.r, now) === "today").map((x) => view(x.d)) : [];
    const shown = new Set([...overdue, ...due].map((x) => x.id));
    const stale = s.sections.stale ? withFlag.filter((x) => !shown.has(x.d._id) && isStale(x.r, now, threshold)).sort((a, b) => a.d.lastTouchedAt - b.d.lastTouchedAt).map((x) => view(x.d)) : [];
    return { to: s.email || user?.email || "", settings: s, appName: ws.name, accent: ws.accentColor, name: m.displayName, day: dayKey(now), due, overdue, stale, staleDays: threshold };
  },
});

/** Everyone whose digest is due now. */
/** A "sending" row older than this means the run crashed mid-send: the next run may take it over. */
const STUCK_MS = 15 * 60 * 1000;
/** A reminder that still cannot be sent after this long is dropped rather than sent late. */
const REMINDER_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export const dueUsers = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const day = dayKey(now);
    const out: Id<"users">[] = [];
    for (const m of await ctx.db.query("memberships").collect()) {
      const logged = await ctx.db.query("digestLog").withIndex("by_user_day", (q) => q.eq("userId", m.userId).eq("day", day)).first();
      const done = !!logged && !(logged.status === "sending" && now - logged.at >= STUCK_MS);
      if (digestDue(await settingsFor(ctx, m.userId), now, done)) out.push(m.userId);
    }
    return out;
  },
});

/** Claims today's digest for a person; false if already claimed (a concurrent run or a retry). */
export const claim = internalMutation({
  args: { userId: v.id("users"), day: v.string() },
  handler: async (ctx, { userId, day }) => {
    const row = await ctx.db.query("digestLog").withIndex("by_user_day", (q) => q.eq("userId", userId).eq("day", day)).first();
    if (row) {
      if (row.status !== "sending" || Date.now() - row.at < STUCK_MS) return false;
      await ctx.db.patch(row._id, { at: Date.now() });
      return true;
    }
    await ctx.db.insert("digestLog", { userId, day, status: "sending", at: Date.now() });
    return true;
  },
});

export const finish = internalMutation({
  args: { userId: v.id("users"), day: v.string(), status: v.union(v.literal("sent"), v.literal("empty"), v.literal("failed")), error: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const row = await ctx.db.query("digestLog").withIndex("by_user_day", (q) => q.eq("userId", a.userId).eq("day", a.day)).first();
    if (row) await ctx.db.patch(row._id, { status: a.status, error: a.error, at: Date.now() });
  },
});

export const dueReminders = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const rows = await ctx.db.query("deals").withIndex("by_reminder", (q) => q.gt("reminderAt", now - REMINDER_MAX_AGE_MS).lte("reminderAt", now)).collect();
    const out = [];
    for (const d of rows.filter((x) => x.reminderSentAt === undefined)) {
      const m = await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", d.assignedTo)).first();
      const user = await ctx.db.get(d.assignedTo);
      const ws = await ctx.db.get(d.workspaceId);
      if (!m || !user?.email || !ws) continue;
      const s = await settingsFor(ctx, d.assignedTo);
      out.push({ dealId: d._id, reminderAt: d.reminderAt!, to: s.email || user.email, name: m.displayName, appName: ws.name, accent: ws.accentColor, title: d.title, nextAction: d.nextAction ?? "", nextActionDate: d.nextActionDate ?? null });
    }
    return out;
  },
});

/** Marks a reminder sent, only if it is still the same reminder (the next action may have changed meanwhile). */
export const claimReminder = internalMutation({
  args: { dealId: v.id("deals"), reminderAt: v.number() },
  handler: async (ctx, { dealId, reminderAt }) => {
    const d = await ctx.db.get(dealId);
    if (!d || d.reminderAt !== reminderAt || d.reminderSentAt !== undefined) return false;
    await ctx.db.patch(dealId, { reminderSentAt: Date.now() });
    return true;
  },
});

/** Undoes claimReminder after a failed send, so the next run tries again (only if it is still the same reminder). */
export const releaseReminder = internalMutation({
  args: { dealId: v.id("deals"), reminderAt: v.number() },
  handler: async (ctx, { dealId, reminderAt }) => {
    const d = await ctx.db.get(dealId);
    if (d && d.reminderAt === reminderAt) await ctx.db.patch(dealId, { reminderSentAt: undefined });
  },
});

function siteUrl() {
  return (process.env.SITE_URL ?? "").replace(/\/+$/, "");
}

/** The cron: sends due digests (nothing on a day with nothing to report) and due reminders. */
export const run = internalAction({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const day = dayKey(now);
    for (const userId of await ctx.runQuery(internal.digest.dueUsers, { now })) {
      if (!(await ctx.runMutation(internal.digest.claim, { userId, day }))) continue;
      // One person's error must not block the others, nor leave their row stuck in "sending".
      try {
        const c = await ctx.runQuery(internal.digest.contentFor, { userId, now });
        if (!c || !c.to) { await ctx.runMutation(internal.digest.finish, { userId, day, status: "failed", error: "Aucune adresse e-mail" }); continue; }
        if (c.due.length + c.overdue.length + c.stale.length === 0) { await ctx.runMutation(internal.digest.finish, { userId, day, status: "empty" }); continue; }
        const r = await sendEmail({ to: c.to, ...digestEmail(c, siteUrl()) });
        await ctx.runMutation(internal.digest.finish, { userId, day, status: r.status === "sent" ? "sent" : "failed", error: r.status === "failed" ? r.error : r.status === "not_configured" ? "E-mail non configuré" : undefined });
      } catch (e) {
        await ctx.runMutation(internal.digest.finish, { userId, day, status: "failed", error: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
      }
    }
    for (const rem of await ctx.runQuery(internal.digest.dueReminders, { now })) {
      if (!(await ctx.runMutation(internal.digest.claimReminder, { dealId: rem.dealId, reminderAt: rem.reminderAt }))) continue;
      const r = await sendEmail({ to: rem.to, ...reminderEmail(rem, siteUrl()) });
      if (r.status !== "sent") await ctx.runMutation(internal.digest.releaseReminder, { dealId: rem.dealId, reminderAt: rem.reminderAt });
    }
  },
});

/** "M'envoyer un résumé test": today's digest for the caller, now, even if empty. Not logged. */
export const sendTest = action({
  args: {},
  handler: async (ctx): Promise<{ status: "sent" | "failed" | "not_configured"; to: string }> => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new ConvexError("Non connecté");
    const c = await ctx.runQuery(internal.digest.contentFor, { userId, now: Date.now() });
    if (!c || !c.to) throw new ConvexError("Aucune adresse e-mail pour ce compte");
    const r = await sendEmail({ to: c.to, ...digestEmail(c, siteUrl(), true) });
    return { status: r.status, to: c.to };
  },
});
