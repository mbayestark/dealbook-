import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// Every business table carries workspaceId; every function scopes reads and writes to the caller's workspace
// (convex/lib/access.ts). Properties, photos and digest settings arrive in later phases.

export const categoryList = v.union(v.literal("dealType"), v.literal("dealStage"), v.literal("propertyType"), v.literal("propertyStatus"));
export const stageFlag = v.union(v.literal("open"), v.literal("won"), v.literal("lost"), v.literal("dormant"));
export const role = v.union(v.literal("admin"), v.literal("member"));
export const interactionKind = v.union(v.literal("call"), v.literal("meeting"), v.literal("whatsapp"), v.literal("email"), v.literal("other"));

export default defineSchema({
  ...authTables,

  workspaces: defineTable({
    name: v.string(),
    accentColor: v.string(),
    staleDays: v.number(),
    createdAt: v.number(),
  }),

  memberships: defineTable({
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    role,
    displayName: v.string(),
    tourCompletedAt: v.optional(v.number()), // guided tour finished or skipped
  })
    .index("by_user", ["userId"])
    .index("by_workspace", ["workspaceId"]),

  // Seed keys of deals and contacts deleted in the app: a re-run of the seed import must not bring them back.
  deletedSeeds: defineTable({
    workspaceId: v.id("workspaces"),
    kind: v.union(v.literal("deal"), v.literal("contact")),
    seedKey: v.string(),
  }).index("by_workspace_kind_key", ["workspaceId", "kind", "seedKey"]),

  // People removed from the workspace: their account is deleted, their name stays on the history they wrote.
  formerMembers: defineTable({
    workspaceId: v.id("workspaces"),
    userId: v.id("users"),
    displayName: v.string(),
    email: v.string(),
    removedAt: v.number(),
    removedBy: v.id("users"),
  }).index("by_workspace", ["workspaceId"]),

  invites: defineTable({
    workspaceId: v.id("workspaces"),
    email: v.string(), // normalized
    displayName: v.string(),
    role,
    invitedBy: v.id("users"),
    createdAt: v.number(),
    acceptedAt: v.optional(v.number()),
    // The link's secret token is never stored: only its SHA-256. A new link (Renvoyer) replaces the hash.
    tokenHash: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    emailStatus: v.optional(v.union(v.literal("sent"), v.literal("failed"), v.literal("not_configured"))),
    emailError: v.optional(v.string()),
    emailSentAt: v.optional(v.number()),
  })
    .index("by_email", ["email"])
    .index("by_workspace", ["workspaceId"]),

  categories: defineTable({
    workspaceId: v.id("workspaces"),
    list: categoryList,
    name: v.string(),
    color: v.string(),
    order: v.number(),
    archived: v.boolean(),
    flag: v.optional(stageFlag), // deal stages only
    key: v.optional(v.string()), // stable key of a default entry
  }).index("by_workspace_list", ["workspaceId", "list"]),

  deals: defineTable({
    workspaceId: v.id("workspaces"),
    seedKey: v.optional(v.string()),
    title: v.string(),
    typeId: v.optional(v.id("categories")),
    stageId: v.id("categories"),
    priority: v.union(v.literal("high"), v.literal("normal"), v.literal("low")),
    estimatedValue: v.optional(v.number()), // FCFA
    nextAction: v.optional(v.string()),
    nextActionDate: v.optional(v.string()), // "YYYY-MM-DD", Africa/Dakar
    assignedTo: v.id("users"),
    waitingOn: v.union(v.literal("us"), v.literal("them")),
    notes: v.string(),
    criteria: v.object({
      propertyTypeIds: v.array(v.id("categories")),
      zones: v.array(v.string()),
      budgetMin: v.optional(v.number()),
      budgetMax: v.optional(v.number()),
      minSurface: v.optional(v.number()),
      minRooms: v.optional(v.number()),
      minCapacity: v.optional(v.number()),
    }),
    lastTouchedAt: v.number(),
    // One-off email reminder for the next action (phase 4). Cleared when the next action changes.
    reminderAt: v.optional(v.number()),
    reminderSentAt: v.optional(v.number()),
    createdBy: v.id("users"),
    updatedBy: v.id("users"),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_seedKey", ["workspaceId", "seedKey"])
    .index("by_reminder", ["reminderAt"]),

  interactions: defineTable({
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    date: v.string(), // "YYYY-MM-DD"
    kind: interactionKind,
    summary: v.string(),
    authorId: v.id("users"),
    createdAt: v.number(),
  }).index("by_deal", ["dealId"]),

  contacts: defineTable({
    workspaceId: v.id("workspaces"),
    seedKey: v.optional(v.string()),
    name: v.string(),
    organization: v.string(),
    role: v.string(),
    phone: v.string(),
    email: v.string(),
    notes: v.string(),
    createdBy: v.id("users"),
    updatedBy: v.id("users"),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_seedKey", ["workspaceId", "seedKey"]),

  // Per-person daily digest preferences (phase 4). No row = defaults (shared/digest.ts).
  digestSettings: defineTable({
    userId: v.id("users"),
    enabled: v.boolean(),
    sendTime: v.string(),
    days: v.union(v.literal("every"), v.literal("weekdays")),
    email: v.string(),
    sections: v.object({ due: v.boolean(), overdue: v.boolean(), stale: v.boolean() }),
    staleDays: v.union(v.number(), v.null()),
  }).index("by_user", ["userId"]),

  // One row per person per day: the digest was sent, had nothing to report, or failed. Prevents double sends.
  digestLog: defineTable({
    userId: v.id("users"),
    day: v.string(),
    status: v.union(v.literal("sending"), v.literal("sent"), v.literal("empty"), v.literal("failed")),
    error: v.optional(v.string()),
    at: v.number(),
  }).index("by_user_day", ["userId", "day"]),

  properties: defineTable({
    workspaceId: v.id("workspaces"),
    typeId: v.id("categories"),
    statusId: v.id("categories"),
    title: v.string(), // short label, e.g. "Terrain 2 ha à Diamniadio"
    region: v.string(),
    city: v.string(),
    area: v.string(), // quartier / zone, matched against deal zones (phase 5)
    address: v.string(),
    ownerContactId: v.optional(v.id("contacts")),
    referredByContactId: v.optional(v.id("contacts")),
    askingPrice: v.optional(v.number()), // FCFA
    surface: v.optional(v.number()), // m²
    rooms: v.optional(v.number()),
    capacity: v.optional(v.number()), // people
    notes: v.string(),
    createdBy: v.id("users"),
    updatedBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_owner", ["ownerContactId"])
    .index("by_referrer", ["referredByContactId"]),

  photos: defineTable({
    workspaceId: v.id("workspaces"),
    propertyId: v.id("properties"),
    storageId: v.id("_storage"),
    caption: v.string(),
    order: v.number(),
    uploadedBy: v.id("users"),
    uploadedAt: v.number(),
  }).index("by_property", ["propertyId"]),

  dealProperties: defineTable({
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    propertyId: v.id("properties"),
    state: v.union(v.literal("suggested"), v.literal("shortlisted"), v.literal("rejected")),
    updatedBy: v.id("users"),
    updatedAt: v.number(),
  })
    .index("by_deal", ["dealId"])
    .index("by_property", ["propertyId"]),

  // Files uploaded into the app (contracts, land titles, scans), stored in Convex file storage.
  // Downloads go through an authenticated HTTP route (convex/http.ts): no permanent public links.
  documents: defineTable({
    workspaceId: v.id("workspaces"),
    dealId: v.optional(v.id("deals")),
    propertyId: v.optional(v.id("properties")),
    storageId: v.id("_storage"),
    name: v.string(),
    contentType: v.string(),
    size: v.number(),
    uploadedBy: v.id("users"),
    uploadedAt: v.number(),
  })
    .index("by_deal", ["dealId"])
    .index("by_property", ["propertyId"]),

  dealContacts: defineTable({
    workspaceId: v.id("workspaces"),
    dealId: v.id("deals"),
    contactId: v.id("contacts"),
  })
    .index("by_deal", ["dealId"])
    .index("by_contact", ["contactId"])
    .index("by_workspace", ["workspaceId"]),
});
