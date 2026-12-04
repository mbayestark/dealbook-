import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { createUserForSignup } from "./lib/workspace";
import { modules } from "./test.setup";

const ADMIN = "assistant@example.test";
const OWNER = "owner@example.test";

beforeEach(() => { vi.stubEnv("BOOTSTRAP_ADMIN_EMAIL", ADMIN); vi.stubEnv("SITE_URL", "https://dealbook.test"); });
const tokenOf = (link: string) => new URL(link).searchParams.get("token")!;
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

/** Signs up through the same function Convex Auth calls, then returns a client acting as that user. */
async function signUp(t: ReturnType<typeof convexTest>, email: string, token?: string) {
  const userId = await t.run((ctx) => createUserForSignup(ctx as never, email, Date.now(), token));
  return { userId, as: t.withIdentity({ subject: `${userId}|session` }) };
}

async function setup() {
  const t = convexTest(schema, modules);
  const admin = await signUp(t, ADMIN);
  const { link } = await admin.as.action(api.invites.create, { email: OWNER, displayName: "Le propriétaire", role: "member" });
  const owner = await signUp(t, OWNER, tokenOf(link));
  return { t, admin, owner };
}

describe("closed signup", () => {
  it("lets the bootstrap admin create the first workspace with French default categories", async () => {
    const t = convexTest(schema, modules);
    const admin = await signUp(t, "  Assistant@Example.test ");
    const me = await admin.as.query(api.workspace.me, {});
    expect(me?.member?.role).toBe("admin");
    const cats = await admin.as.query(api.categories.list, {});
    expect(cats.filter((c) => c.list === "dealStage").map((c) => `${c.name}:${c.flag}`)).toEqual([
      "Idée:open", "Premier contact:open", "En discussion:open", "Proposition ou document:open", "Signée ou conclue:won", "En sommeil ou perdue:dormant",
    ]);
    expect(cats.filter((c) => c.list === "propertyType")).toHaveLength(7);
  });
  it("refuses anyone without an invitation", async () => {
    const t = convexTest(schema, modules);
    await signUp(t, ADMIN);
    await expect(t.run((ctx) => createUserForSignup(ctx as never, "stranger@example.test", Date.now()))).rejects.toThrow("Aucune invitation");
  });
  it("the bootstrap email cannot create a second workspace", async () => {
    const { t } = await setup();
    await expect(t.run((ctx) => createUserForSignup(ctx as never, ADMIN, Date.now()))).rejects.toThrow("Aucune invitation");
  });
  it("an invited person joins the inviter's workspace as a member", async () => {
    const { owner } = await setup();
    const me = await owner.as.query(api.workspace.me, {});
    expect(me?.member).toEqual({ role: "member", displayName: "Le propriétaire", tourDone: false });
    await owner.as.mutation(api.workspace.completeTour, {});
    expect((await owner.as.query(api.workspace.me, {}))?.member?.tourDone).toBe(true);
    await expect(owner.as.mutation(api.workspace.updateSettings, { staleDays: 7 })).rejects.toThrow("administrateur");
  });
});

describe("invitations by email", () => {
  it("without Resend configured, the invite still works and returns the link for the admin to share", async () => {
    const t = convexTest(schema, modules);
    const admin = await signUp(t, ADMIN);
    const r = await admin.as.action(api.invites.create, { email: " Owner@Example.test ", displayName: "Le propriétaire", role: "member" });
    expect(r.emailStatus).toBe("not_configured");
    expect(r.link).toMatch(/^https:\/\/dealbook\.test\/invitation\?token=[\w-]{43}&email=owner%40example\.test$/);
    const pending = await admin.as.query(api.workspace.invites, {});
    expect(pending[0]).toMatchObject({ email: OWNER, emailStatus: "not_configured", expired: false });
  });
  it("sends a French email through Resend with the personal link", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("MAIL_FROM", "Dealbook <notifications@dealbook.test>");
    const calls: { url: string; body: Record<string, unknown>; auth: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)), auth: new Headers(init.headers).get("Authorization") ?? "" });
      return new Response(JSON.stringify({ id: "1" }), { status: 200 });
    });
    const t = convexTest(schema, modules);
    const admin = await signUp(t, ADMIN);
    const r = await admin.as.action(api.invites.create, { email: OWNER, displayName: "Le propriétaire", role: "member" });
    expect(r.emailStatus).toBe("sent");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.resend.com/emails");
    expect(calls[0].auth).toBe("Bearer re_test");
    expect(calls[0].body).toMatchObject({ from: "Dealbook <notifications@dealbook.test>", to: [OWNER], subject: "Administrateur vous invite sur Mon espace" });
    expect(String(calls[0].body.html)).toContain("Créer mon mot de passe");
    expect(String(calls[0].body.text)).toContain(r.link);
    expect((await admin.as.query(api.workspace.invites, {}))[0].emailStatus).toBe("sent");
  });
  it("a Resend error is recorded and reported, and the link still works", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("MAIL_FROM", "x@dealbook.test");
    vi.stubGlobal("fetch", async () => new Response("domain not verified", { status: 403 }));
    const t = convexTest(schema, modules);
    const admin = await signUp(t, ADMIN);
    const r = await admin.as.action(api.invites.create, { email: OWNER, displayName: "P", role: "member" });
    expect(r.emailStatus).toBe("failed");
    expect((await admin.as.query(api.workspace.invites, {}))[0].emailStatus).toBe("failed");
    await signUp(t, OWNER, tokenOf(r.link));
  });
  it("signing up for an invited address needs the link's token", async () => {
    const t = convexTest(schema, modules);
    const admin = await signUp(t, ADMIN);
    await admin.as.action(api.invites.create, { email: OWNER, displayName: "P", role: "member" });
    await expect(signUp(t, OWNER)).rejects.toThrow("Lien d’invitation invalide");
    await expect(signUp(t, OWNER, "a-guessed-token")).rejects.toThrow("Lien d’invitation invalide");
  });
  it("Renvoyer issues a new link and the old one stops working", async () => {
    const t = convexTest(schema, modules);
    const admin = await signUp(t, ADMIN);
    const first = await admin.as.action(api.invites.create, { email: OWNER, displayName: "P", role: "member" });
    const inviteId = (await admin.as.query(api.workspace.invites, {}))[0]._id;
    const second = await admin.as.action(api.invites.resend, { inviteId });
    expect(tokenOf(second.link)).not.toBe(tokenOf(first.link));
    await expect(signUp(t, OWNER, tokenOf(first.link))).rejects.toThrow("invalide");
    await signUp(t, OWNER, tokenOf(second.link));
  });
  it("an expired link is refused", async () => {
    const t = convexTest(schema, modules);
    const admin = await signUp(t, ADMIN);
    const { link } = await admin.as.action(api.invites.create, { email: OWNER, displayName: "P", role: "member" });
    await expect(t.run((ctx) => createUserForSignup(ctx as never, OWNER, Date.now() + 8 * 86400000, tokenOf(link)))).rejects.toThrow("expiré");
  });
  it("only an admin can invite, and an address cannot be invited twice", async () => {
    const { owner, admin } = await setup();
    await expect(owner.as.action(api.invites.create, { email: "x@example.test", displayName: "X", role: "member" })).rejects.toThrow("administrateur");
    await admin.as.action(api.invites.create, { email: "x@example.test", displayName: "X", role: "member" });
    await expect(admin.as.action(api.invites.create, { email: "x@example.test", displayName: "X", role: "member" })).rejects.toThrow("déjà invitée");
    await expect(admin.as.action(api.invites.create, { email: OWNER, displayName: "X", role: "member" })).rejects.toThrow("déjà un compte");
  });
});

describe("workspace scoping", () => {
  it("a user of another workspace can neither read nor change a deal", async () => {
    const { t, admin } = await setup();
    const dealId = await admin.as.mutation(api.deals.create, { title: "Affaire A" });
    // A second, separate workspace (as if created for another client).
    const otherUser = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", { email: "other@example.test" });
      const workspaceId = await ctx.db.insert("workspaces", { name: "Autre", accentColor: "#000000", staleDays: 14, createdAt: 0 });
      await ctx.db.insert("memberships", { workspaceId, userId, role: "admin", displayName: "Autre" });
      return userId;
    });
    const other = t.withIdentity({ subject: `${otherUser}|s` });
    expect(await other.query(api.deals.get, { id: dealId })).toBeNull();
    expect(await other.query(api.deals.list, {})).toEqual([]);
    await expect(other.mutation(api.deals.update, { id: dealId, title: "piraté" })).rejects.toThrow("Introuvable");
  });
  it("signed-out calls are refused", async () => {
    const t = convexTest(schema, modules);
    await expect(t.query(api.deals.list, {})).rejects.toThrow("Non connecté");
  });
});

describe("deals and the next-action rule", () => {
  it("a new deal starts at the first open stage, assigned to its creator, with no next action", async () => {
    const { owner } = await setup();
    const id = await owner.as.mutation(api.deals.create, { title: "Nouvelle", newTypeName: "Conseil" });
    const d = await owner.as.query(api.deals.get, { id });
    expect(d?.deal.nextActionDate).toBeUndefined();
    expect(d?.assigneeName).toBe("Le propriétaire");
    const list = await owner.as.query(api.deals.list, {});
    expect(list[0]).toMatchObject({ stageName: "Idée", stageFlag: "open", typeName: "Conseil" });
  });
  it("logging an interaction on an open deal requires the next action and date", async () => {
    const { owner } = await setup();
    const id = await owner.as.mutation(api.deals.create, { title: "X" });
    await expect(owner.as.mutation(api.deals.logInteraction, { dealId: id, date: "2026-11-30", kind: "call", summary: "Appel" })).rejects.toThrow("prochaine action");
    await owner.as.mutation(api.deals.logInteraction, { dealId: id, date: "2026-11-30", kind: "call", summary: "Appel", nextAction: "Envoyer le MOU", nextActionDate: "2026-12-03" });
    const d = await owner.as.query(api.deals.get, { id });
    expect(d?.deal).toMatchObject({ nextAction: "Envoyer le MOU", nextActionDate: "2026-12-03" });
    expect(d?.interactions).toHaveLength(1);
  });
  it("moving to a closed stage while logging clears the next action", async () => {
    const { owner } = await setup();
    const id = await owner.as.mutation(api.deals.create, { title: "X" });
    const won = (await owner.as.query(api.categories.list, {})).find((c) => c.flag === "won")!;
    await owner.as.mutation(api.deals.logInteraction, { dealId: id, date: "2026-11-30", kind: "meeting", summary: "Signé", stageId: won._id });
    const d = await owner.as.query(api.deals.get, { id });
    expect(d?.deal.stageId).toBe(won._id);
    expect(d?.deal.nextActionDate).toBeUndefined();
  });
  it("rejects invalid dates and future interactions", async () => {
    const { owner } = await setup();
    const id = await owner.as.mutation(api.deals.create, { title: "X" });
    await expect(owner.as.mutation(api.deals.setNextAction, { id, nextAction: "a", nextActionDate: "2026-02-30" })).rejects.toThrow("Date invalide");
    await expect(owner.as.mutation(api.deals.logInteraction, { dealId: id, date: "2999-01-01", kind: "call", summary: "s", nextAction: "a", nextActionDate: "2999-01-02" })).rejects.toThrow("futur");
  });
  it("records who created and who last touched a deal", async () => {
    const { admin, owner } = await setup();
    const id = await admin.as.mutation(api.deals.create, { title: "X" });
    await owner.as.mutation(api.deals.update, { id, notes: "vu" });
    const d = await admin.as.query(api.deals.get, { id });
    expect([d?.createdByName, d?.updatedByName]).toEqual(["Administrateur", "Le propriétaire"]);
  });
});

describe("categories", () => {
  it("'Créer cette catégorie' reuses an existing entry with the same name, case-insensitively", async () => {
    const { owner } = await setup();
    const a = await owner.as.mutation(api.deals.create, { title: "A", newTypeName: "financement" });
    const d = await owner.as.query(api.deals.get, { id: a });
    const cats = await owner.as.query(api.categories.list, {});
    expect(cats.find((c) => c._id === d?.deal.typeId)?.name).toBe("Financement");
  });
  it("a category in use cannot be deleted, only archived; the last open stage is protected", async () => {
    const { admin } = await setup();
    await admin.as.mutation(api.deals.create, { title: "A" });
    const cats = await admin.as.query(api.categories.list, {});
    const idea = cats.find((c) => c.name === "Idée")!;
    await expect(admin.as.mutation(api.categories.remove, { id: idea._id })).rejects.toThrow("archivez");
    for (const s of cats.filter((c) => c.flag === "open" && c._id !== idea._id)) await admin.as.mutation(api.categories.update, { id: s._id, archived: true });
    await expect(admin.as.mutation(api.categories.update, { id: idea._id, archived: true })).rejects.toThrow("au moins une étape ouverte");
  });
});

describe("seed import", () => {
  const file = {
    version: 1 as const,
    ownerEmail: OWNER,
    contacts: [{ key: "c1", name: "Contact Un", organization: "Org", role: "Rôle" }],
    deals: [
      { key: "d1", title: "Titre exact , avec faute", type: "Signer un accord", contactKeys: ["c1"], zones: [] },
      { key: "d2", title: "Recherche site", type: "Trouver un site", contactKeys: [], zones: ["Diamniadio"] },
      { key: "d3", title: "Sans type pour l’instant", type: "", contactKeys: [], zones: [] },
    ],
  };
  it("imports verbatim, assigns to the owner, and is safe to run twice", async () => {
    const { admin, owner } = await setup();
    const first = await admin.as.mutation(api.seed.importSeed, { data: file });
    expect(first).toMatchObject({ dealsCreated: 3, contactsCreated: 1, links: 1, ownerFound: true });
    const second = await admin.as.mutation(api.seed.importSeed, { data: file });
    expect(second).toMatchObject({ dealsCreated: 0, dealsUpdated: 3, contactsCreated: 0, links: 0 });
    const list = await owner.as.query(api.deals.list, {});
    expect(list).toHaveLength(3);
    expect(list.find((d) => d.title === "Sans type pour l’instant")?.typeName).toBeNull();
    const d1 = list.find((d) => d.title === "Titre exact , avec faute")!;
    expect(d1).toMatchObject({ stageName: "Idée", nextActionDate: null, assigneeName: "Le propriétaire" });
    const d2 = await owner.as.query(api.deals.get, { id: list.find((d) => d.title === "Recherche site")!._id as Id<"deals"> });
    expect(d2?.deal.criteria.zones).toEqual(["Diamniadio"]);
  });
  it("a re-run keeps the stage and next action set since", async () => {
    const { admin, owner } = await setup();
    await admin.as.mutation(api.seed.importSeed, { data: file });
    const d = (await owner.as.query(api.deals.list, {}))[0];
    await owner.as.mutation(api.deals.setNextAction, { id: d._id, nextAction: "Appeler", nextActionDate: "2026-12-02" });
    await admin.as.mutation(api.seed.importSeed, { data: file });
    expect((await owner.as.query(api.deals.get, { id: d._id }))?.deal.nextAction).toBe("Appeler");
  });
  it("imported before the owner joins: deals go to the admin, then a re-run hands unplanned ones to the owner", async () => {
    const t = convexTest(schema, modules);
    const admin = await signUp(t, ADMIN);
    expect(await admin.as.mutation(api.seed.importSeed, { data: file })).toMatchObject({ ownerFound: false });
    expect((await admin.as.query(api.deals.list, {})).every((d) => d.assigneeName === "Administrateur")).toBe(true);
    const { link } = await admin.as.action(api.invites.create, { email: OWNER, displayName: "Le propriétaire", role: "member" });
    await signUp(t, OWNER, tokenOf(link));
    const planned = (await admin.as.query(api.deals.list, {}))[0];
    await admin.as.mutation(api.deals.setNextAction, { id: planned._id, nextAction: "Moi", nextActionDate: "2026-12-02" });
    await admin.as.mutation(api.seed.importSeed, { data: file });
    const after = await admin.as.query(api.deals.list, {});
    expect(after.find((d) => d._id === planned._id)?.assigneeName).toBe("Administrateur");
    expect(after.filter((d) => d._id !== planned._id).every((d) => d.assigneeName === "Le propriétaire")).toBe(true);
  });
  it("only the admin can import", async () => {
    const { owner } = await setup();
    await expect(owner.as.mutation(api.seed.importSeed, { data: file })).rejects.toThrow("administrateur");
  });
});

describe("documents", () => {
  const store = (t: ReturnType<typeof convexTest>, bytes: number, type: string) =>
    t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(bytes)], { type })));

  it("attaches a PDF to a deal, lists it with its uploader, and serves it only to members", async () => {
    const { t, admin, owner } = await setup();
    const dealId = await admin.as.mutation(api.deals.create, { title: "MOU" });
    const storageId = await store(t, 2048, "application/pdf");
    await owner.as.mutation(api.documents.attach, { target: { kind: "deal", id: dealId }, storageId, name: "MOU signé.pdf" });
    const docs = await admin.as.query(api.documents.list, { target: { kind: "deal", id: dealId } });
    expect(docs).toMatchObject([{ name: "MOU signé.pdf", contentType: "application/pdf", size: 2048, uploadedByName: "Le propriétaire" }]);

    const ok = await admin.as.fetch(`/document?id=${docs[0]._id}`, { method: "GET" });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("Content-Type")).toBe("application/pdf");
    expect(ok.headers.get("Content-Disposition")).toContain("MOU%20sign%C3%A9.pdf");
    expect((await ok.arrayBuffer()).byteLength).toBe(2048);

    expect((await t.fetch(`/document?id=${docs[0]._id}`, { method: "GET" })).status).toBe(404); // signed out
    expect((await admin.as.fetch(`/document?id=not-an-id`, { method: "GET" })).status).toBe(404);
  });

  it("refuses wrong types and oversized files, and deletes the refused upload", async () => {
    const { t, admin } = await setup();
    const dealId = await admin.as.mutation(api.deals.create, { title: "X" });
    const exe = await store(t, 10, "application/x-msdownload");
    expect(await admin.as.mutation(api.documents.attach, { target: { kind: "deal", id: dealId }, storageId: exe, name: "setup.exe" })).toEqual({ ok: false, error: expect.stringContaining("Type de fichier non accepté") });
    expect(await t.run((ctx) => ctx.db.system.get(exe))).toBeNull();
    const big = await store(t, 25 * 1024 * 1024 + 1, "application/pdf");
    expect(await admin.as.mutation(api.documents.attach, { target: { kind: "deal", id: dealId }, storageId: big, name: "gros.pdf" })).toEqual({ ok: false, error: expect.stringContaining("trop lourd") });
    expect(await admin.as.query(api.documents.list, { target: { kind: "deal", id: dealId } })).toEqual([]);
    expect(await t.run((ctx) => ctx.db.system.get(big))).toBeNull();
  });

  it("accepts a HEIC photo whose browser type is empty, by extension", async () => {
    const { t, admin } = await setup();
    const dealId = await admin.as.mutation(api.deals.create, { title: "X" });
    const heic = await store(t, 100, "");
    await admin.as.mutation(api.documents.attach, { target: { kind: "deal", id: dealId }, storageId: heic, name: "IMG_0001.HEIC" });
    expect((await admin.as.query(api.documents.list, { target: { kind: "deal", id: dealId } }))[0].contentType).toBe("image/heic");
  });

  it("another workspace sees nothing and cannot download; delete removes the stored file", async () => {
    const { t, admin } = await setup();
    const dealId = await admin.as.mutation(api.deals.create, { title: "X" });
    const storageId = await store(t, 10, "application/pdf");
    await admin.as.mutation(api.documents.attach, { target: { kind: "deal", id: dealId }, storageId, name: "a.pdf" });
    const [doc] = await admin.as.query(api.documents.list, { target: { kind: "deal", id: dealId } });
    const otherId = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", { email: "other@example.test" });
      const workspaceId = await ctx.db.insert("workspaces", { name: "Autre", accentColor: "#000000", staleDays: 14, createdAt: 0 });
      await ctx.db.insert("memberships", { workspaceId, userId, role: "admin", displayName: "Autre" });
      return userId;
    });
    const other = t.withIdentity({ subject: `${otherId}|s` });
    expect(await other.query(api.documents.list, { target: { kind: "deal", id: dealId } })).toEqual([]);
    expect((await other.fetch(`/document?id=${doc._id}`, { method: "GET" })).status).toBe(404);
    await expect(other.mutation(api.documents.remove, { id: doc._id })).rejects.toThrow("Introuvable");
    await admin.as.mutation(api.documents.remove, { id: doc._id });
    expect(await t.run((ctx) => ctx.db.system.get(storageId))).toBeNull();
    expect(await admin.as.query(api.documents.list, { target: { kind: "deal", id: dealId } })).toEqual([]);
  });
});

describe("properties, photos, contacts (phase 3)", () => {
  const cat = async (as: { query: Function }, list: string, name: string) =>
    ((await as.query(api.categories.list, {})) as { _id: string; list: string; name: string }[]).find((c) => c.list === list && c.name === name)!._id as Id<"categories">;

  it("quick entry: type, place, owner (created on the spot) and price; default status Disponible", async () => {
    const { owner } = await setup();
    const id = await owner.as.mutation(api.properties.create, { typeId: await cat(owner.as, "propertyType", "Immeuble"), city: "Dakar", area: "Mermoz", newOwner: { name: "M. Propriétaire", phone: "77 000 11 22" }, askingPrice: 150000000, rooms: 10, capacity: 20 });
    const p = await owner.as.query(api.properties.get, { id });
    expect(p?.owner).toMatchObject({ name: "M. Propriétaire", phone: "77 000 11 22" });
    const list = await owner.as.query(api.properties.list, {});
    expect(list[0]).toMatchObject({ typeName: "Immeuble", statusName: "Disponible", ownerName: "M. Propriétaire", askingPrice: 150000000, capacity: 20 });
    const c = await owner.as.query(api.contacts.list, {});
    expect(c.find((x) => x.name === "M. Propriétaire")).toMatchObject({ ownedCount: 1, referredCount: 0 });
  });
  it("rejects negative numbers and a status from the wrong list", async () => {
    const { owner } = await setup();
    const typeId = await cat(owner.as, "propertyType", "Terrain");
    await expect(owner.as.mutation(api.properties.create, { typeId, askingPrice: -1 })).rejects.toThrow("Prix invalide");
    await expect(owner.as.mutation(api.properties.create, { typeId, statusId: typeId })).rejects.toThrow("Catégorie incorrecte");
  });
  it("photos: JPEG accepted and ordered, other formats refused and deleted, served to members only", async () => {
    const { t, owner } = await setup();
    const id = await owner.as.mutation(api.properties.create, { typeId: await cat(owner.as, "propertyType", "Villa") });
    const jpg = await t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(500)], { type: "image/jpeg" })));
    const jpg2 = await t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(400)], { type: "image/jpeg" })));
    const gif = await t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(50)], { type: "image/gif" })));
    expect(await owner.as.mutation(api.properties.addPhoto, { propertyId: id, storageId: jpg, caption: "Façade" })).toEqual({ ok: true });
    await owner.as.mutation(api.properties.addPhoto, { propertyId: id, storageId: jpg2 });
    expect((await owner.as.mutation(api.properties.addPhoto, { propertyId: id, storageId: gif })).ok).toBe(false);
    expect(await t.run((ctx) => ctx.db.system.get(gif))).toBeNull();
    let p = await owner.as.query(api.properties.get, { id });
    expect(p?.photos.map((x) => x.caption)).toEqual(["Façade", ""]);
    await owner.as.mutation(api.properties.updatePhoto, { id: p!.photos[1]._id, move: "first" });
    p = await owner.as.query(api.properties.get, { id });
    expect(p?.photos.map((x) => x.caption)).toEqual(["", "Façade"]);
    expect((await owner.as.fetch(`/document?id=${p!.photos[0]._id}`, { method: "GET" })).status).toBe(200);
    expect((await t.fetch(`/document?id=${p!.photos[0]._id}`, { method: "GET" })).status).toBe(404);
  });
  it("documents attach to properties too", async () => {
    const { t, owner } = await setup();
    const id = await owner.as.mutation(api.properties.create, { typeId: await cat(owner.as, "propertyType", "Terrain") });
    const pdf = await t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(10)], { type: "application/pdf" })));
    await owner.as.mutation(api.documents.attach, { target: { kind: "property", id }, storageId: pdf, name: "titre foncier.pdf" });
    expect((await owner.as.query(api.documents.list, { target: { kind: "property", id } }))[0].name).toBe("titre foncier.pdf");
  });
  it("links a property to a deal with a state, visible from both sides, and keeps one link per pair", async () => {
    const { owner } = await setup();
    const dealId = await owner.as.mutation(api.deals.create, { title: "Site pour CAETANO" });
    const propertyId = await owner.as.mutation(api.properties.create, { typeId: await cat(owner.as, "propertyType", "Terrain"), title: "Terrain 2 ha", city: "Diamniadio" });
    await owner.as.mutation(api.properties.linkToDeal, { dealId, propertyId, state: "shortlisted" });
    await owner.as.mutation(api.properties.linkToDeal, { dealId, propertyId, state: "rejected" });
    const fromDeal = await owner.as.query(api.properties.forDeal, { dealId });
    expect(fromDeal).toMatchObject([{ title: "Terrain 2 ha", state: "rejected", city: "Diamniadio" }]);
    expect((await owner.as.query(api.properties.get, { id: propertyId }))?.deals).toMatchObject([{ title: "Site pour CAETANO", state: "rejected" }]);
  });
  it("a property type in use cannot be deleted", async () => {
    const { admin } = await setup();
    const typeId = await cat(admin.as, "propertyType", "Usine");
    await admin.as.mutation(api.properties.create, { typeId });
    await expect(admin.as.mutation(api.categories.remove, { id: typeId })).rejects.toThrow("archivez");
  });
  it("a contact page lists their deals, owned and referred properties", async () => {
    const { owner } = await setup();
    const cId = await owner.as.mutation(api.contacts.create, { name: "Apporteur", organization: "", role: "", phone: "", email: "", notes: "" });
    const dealId = await owner.as.mutation(api.deals.create, { title: "D" });
    await owner.as.mutation(api.deals.linkContact, { dealId, contactId: cId });
    await owner.as.mutation(api.properties.create, { typeId: await cat(owner.as, "propertyType", "Hôtel"), title: "Hôtel", referredByContactId: cId });
    const page = await owner.as.query(api.contacts.get, { id: cId });
    expect(page).toMatchObject({ deals: [{ title: "D" }], owned: [], referred: [{ title: "Hôtel" }] });
    await expect(owner.as.mutation(api.contacts.update, { id: cId, name: "A", organization: "", role: "", phone: "", email: "pas-un-email", notes: "" })).rejects.toThrow("e-mail invalide");
  });
});

describe("digest and reminders (phase 4)", () => {
  type Sent = { to: string[]; subject: string; text: string };
  const mail = () => {
    const sent: Sent[] = [];
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("MAIL_FROM", "Dealbook <n@dealbook.test>");
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response("{}", { status: 200 }); });
    return sent;
  };
  afterEach(() => { vi.useRealTimers(); });
  const at = (iso: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(iso)); };

  async function world() {
    at("2026-12-01T06:00:00Z");
    const { t, admin, owner } = await setup();
    const overdue = await owner.as.mutation(api.deals.create, { title: "MOU DIANTÉ" });
    await owner.as.mutation(api.deals.setNextAction, { id: overdue, nextAction: "Relancer pour signature", nextActionDate: "2026-11-28" });
    const today = await owner.as.mutation(api.deals.create, { title: "Site CAETANO" });
    await owner.as.mutation(api.deals.setNextAction, { id: today, nextAction: "Appeler", nextActionDate: "2026-12-01" });
    await owner.as.mutation(api.deals.create, { title: "Sans date" }); // stale: no next action date
    const adminsDeal = await admin.as.mutation(api.deals.create, { title: "Affaire de l’assistant" });
    return { t, admin, owner, overdue, today, adminsDeal };
  }

  it("builds each person's digest from their own deals: overdue, today, à relancer", async () => {
    const { t, owner } = await world();
    const c = await t.query(internal.digest.contentFor, { userId: owner.userId, now: Date.now() });
    expect(c?.to).toBe(OWNER);
    expect(c?.overdue).toMatchObject([{ title: "MOU DIANTÉ", daysLate: 3 }]);
    expect(c?.due).toMatchObject([{ title: "Site CAETANO" }]);
    expect(c?.stale.map((x) => x.title)).toEqual(["Sans date"]);
  });

  it("sends at 07:30 once, never twice the same day; a day with nothing to report sends nothing", async () => {
    const { t } = await world();
    const sent = mail();
    at("2026-12-01T07:15:00Z");
    await t.action(internal.digest.run, {});
    expect(sent).toHaveLength(0);
    at("2026-12-01T07:30:00Z");
    await t.action(internal.digest.run, {});
    const toOwner = sent.filter((m) => m.to[0] === OWNER);
    expect(toOwner).toHaveLength(1);
    expect(toOwner[0].subject).toBe("2 actions aujourd’hui · 1 à relancer — Mon espace");
    expect(toOwner[0].text).toContain("MOU DIANTÉ → Relancer pour signature (3 jours de retard) https://dealbook.test/affaires/");
    // The assistant only has a stale deal: still a digest. Run again: no new email.
    const count = sent.length;
    at("2026-12-01T07:45:00Z");
    await t.action(internal.digest.run, {});
    expect(sent).toHaveLength(count);
  });

  it("an empty day is logged and sends nothing; off or weekdays-only are respected", async () => {
    at("2026-12-05T06:00:00Z"); // Saturday
    const { t, admin, owner } = await setup();
    const sent = mail();
    await owner.as.mutation(api.digest.updateMySettings, { enabled: true, sendTime: "07:30", days: "weekdays", email: "", sections: { due: true, overdue: true, stale: true }, staleDays: null });
    await admin.as.mutation(api.digest.updateMySettings, { enabled: false, sendTime: "07:30", days: "every", email: "", sections: { due: true, overdue: true, stale: true }, staleDays: null });
    await owner.as.mutation(api.deals.create, { title: "X" }); // would be stale
    at("2026-12-05T08:00:00Z");
    await t.action(internal.digest.run, {});
    expect(sent).toHaveLength(0);
    at("2026-12-07T08:00:00Z"); // Monday
    await t.action(internal.digest.run, {});
    expect(sent.map((m) => m.to[0])).toEqual([OWNER]);
    const s = await owner.as.query(api.digest.mySettings, {});
    expect(s.lastLog).toMatchObject({ day: "2026-12-07", status: "sent" });
  });

  it("settings: custom address, time and personal threshold; invalid values refused", async () => {
    const { t, owner } = await world();
    await owner.as.mutation(api.digest.updateMySettings, { enabled: true, sendTime: "18:00", days: "every", email: "Perso@Example.test", sections: { due: true, overdue: false, stale: false }, staleDays: 30 });
    const c = await t.query(internal.digest.contentFor, { userId: owner.userId, now: Date.now() });
    expect(c).toMatchObject({ to: "perso@example.test", overdue: [], stale: [], staleDays: 30 });
    await expect(owner.as.mutation(api.digest.updateMySettings, { enabled: true, sendTime: "25:00", days: "every", email: "", sections: { due: true, overdue: true, stale: true }, staleDays: null })).rejects.toThrow("Heure invalide");
    await expect(owner.as.mutation(api.digest.updateMySettings, { enabled: true, sendTime: "07:00", days: "every", email: "x", sections: { due: true, overdue: true, stale: true }, staleDays: null })).rejects.toThrow("e-mail invalide");
  });

  it("a one-off reminder is emailed once at its time, and a changed next action cancels it", async () => {
    const { t, owner, today } = await world();
    const sent = mail();
    await owner.as.mutation(api.digest.updateMySettings, { enabled: false, sendTime: "07:30", days: "every", email: "", sections: { due: true, overdue: true, stale: true }, staleDays: null });
    await owner.as.mutation(api.deals.setNextAction, { id: today, nextAction: "Appeler M. Caetano", nextActionDate: "2026-12-01", reminderAt: Date.parse("2026-12-01T10:00:00Z") });
    at("2026-12-01T09:45:00Z");
    await t.action(internal.digest.run, {});
    expect(sent.filter((m) => m.subject.startsWith("Rappel"))).toHaveLength(0);
    at("2026-12-01T10:00:00Z");
    await t.action(internal.digest.run, {});
    at("2026-12-01T10:15:00Z");
    await t.action(internal.digest.run, {});
    expect(sent.filter((m) => m.subject === "Rappel : Appeler M. Caetano")).toHaveLength(1);

    await owner.as.mutation(api.deals.setNextAction, { id: today, nextAction: "Envoyer le plan", nextActionDate: "2026-12-02", reminderAt: Date.parse("2026-12-02T09:00:00Z") });
    await owner.as.mutation(api.deals.logInteraction, { dealId: today, date: "2026-12-01", kind: "call", summary: "Fait", nextAction: "Autre chose", nextActionDate: "2026-12-03" });
    at("2026-12-02T09:30:00Z");
    await t.action(internal.digest.run, {});
    expect(sent.filter((m) => m.subject.startsWith("Rappel"))).toHaveLength(1);
  });

  it("a digest stuck in 'sending' (the run crashed) is retried after 15 minutes, not before", async () => {
    const { t, admin, owner } = await world();
    const sent = mail();
    await t.run(async (ctx) => {
      await ctx.db.insert("digestLog", { userId: owner.userId, day: "2026-12-01", status: "sending", at: Date.parse("2026-12-01T07:00:00Z") });
      await ctx.db.insert("digestLog", { userId: admin.userId, day: "2026-12-01", status: "sending", at: Date.parse("2026-12-01T07:25:00Z") });
    });
    at("2026-12-01T07:30:00Z");
    await t.action(internal.digest.run, {});
    expect(sent.map((m) => m.to[0])).toEqual([OWNER]);
    const s = await owner.as.query(api.digest.mySettings, {});
    expect(s.lastLog).toMatchObject({ day: "2026-12-01", status: "sent" });
  });

  it("a reminder whose email fails is not lost: retried on the next run, dropped after 24 hours", async () => {
    const { t, owner, today, overdue } = await world();
    await owner.as.mutation(api.digest.updateMySettings, { enabled: false, sendTime: "07:30", days: "every", email: "", sections: { due: true, overdue: true, stale: true }, staleDays: null });
    await owner.as.mutation(api.deals.setNextAction, { id: today, nextAction: "Appeler M. Caetano", nextActionDate: "2026-12-01", reminderAt: Date.parse("2026-12-01T10:00:00Z") });
    await owner.as.mutation(api.deals.setNextAction, { id: overdue, nextAction: "Relancer", nextActionDate: "2026-12-01", reminderAt: Date.parse("2026-12-01T11:00:00Z") });
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("MAIL_FROM", "Dealbook <n@dealbook.test>");
    vi.stubGlobal("fetch", async () => new Response("down", { status: 500 }));
    at("2026-12-01T10:00:00Z");
    await t.action(internal.digest.run, {});
    expect((await t.run((ctx) => ctx.db.get(today)))?.reminderSentAt).toBeUndefined();
    const sent = mail();
    at("2026-12-01T10:15:00Z");
    await t.action(internal.digest.run, {});
    expect(sent.map((m) => m.subject)).toEqual(["Rappel : Appeler M. Caetano"]);
    // The second reminder fails until more than a day has passed: then it is dropped, not sent late.
    vi.stubGlobal("fetch", async () => new Response("down", { status: 500 }));
    at("2026-12-01T11:00:00Z");
    await t.action(internal.digest.run, {});
    const later = mail();
    at("2026-12-02T11:15:00Z");
    await t.action(internal.digest.run, {});
    expect(later.filter((m) => m.subject.startsWith("Rappel"))).toHaveLength(0);
  });

  it("the admin sees each person's morning email: address used, settings and last send", async () => {
    const { t, admin, owner } = await setup();
    await owner.as.mutation(api.digest.updateMySettings, { enabled: true, sendTime: "08:15", days: "weekdays", email: "Perso@Example.test", sections: { due: true, overdue: true, stale: true }, staleDays: null });
    await t.run(async (ctx) => { await ctx.db.insert("digestLog", { userId: owner.userId, day: "2026-12-03", status: "failed", error: "Resend 422", at: 1 }); await ctx.db.insert("digestLog", { userId: owner.userId, day: "2026-12-02", status: "sent", at: 0 }); });
    const rows = await admin.as.query(api.digest.overview, {});
    const o = rows.find((r) => r.userId === owner.userId)!;
    expect(o).toMatchObject({ displayName: "Le propriétaire", to: "perso@example.test", accountEmail: OWNER, enabled: true, sendTime: "08:15", days: "weekdays", last: { day: "2026-12-03", status: "failed", error: "Resend 422" } });
    expect(rows.find((r) => r.userId === admin.userId)).toMatchObject({ to: ADMIN, enabled: true, sendTime: "07:30", last: null });
    await expect(owner.as.query(api.digest.overview, {})).rejects.toThrow("administrateur");
  });
  it("a reminder in the past is refused", async () => {
    const { owner, today } = await world();
    await expect(owner.as.mutation(api.deals.setNextAction, { id: today, nextAction: "a", nextActionDate: "2026-12-01", reminderAt: Date.parse("2026-11-01T10:00:00Z") })).rejects.toThrow("futur");
  });

  it("the test button sends the caller's digest immediately", async () => {
    const { owner } = await world();
    const sent = mail();
    const r = await owner.as.action(api.digest.sendTest, {});
    expect(r).toEqual({ status: "sent", to: OWNER });
    expect(sent[0].subject).toMatch(/^\[Test\] /);
  });
});

describe("forgotten password (Convex Auth flows reset / reset-verification)", () => {
  async function authEnv() {
    const { generateKeyPair, exportPKCS8, exportJWK } = await import("jose");
    const keys = await generateKeyPair("RS256", { extractable: true });
    vi.stubEnv("JWT_PRIVATE_KEY", (await exportPKCS8(keys.privateKey)).trimEnd().replace(/\n/g, " "));
    vi.stubEnv("JWKS", JSON.stringify({ keys: [{ use: "sig", ...(await exportJWK(keys.publicKey)) }] }));
    vi.stubEnv("CONVEX_SITE_URL", "https://example.convex.site");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    vi.stubEnv("MAIL_FROM", "Dealbook <notifications@example.test>");
  }
  const sent: { to: string[]; subject: string; text: string }[] = [];
  const codeOf = () => sent.at(-1)!.text.match(/\b\d{8}\b/)![0];
  const signIn = (t: ReturnType<typeof convexTest>, params: Record<string, string>) => t.action(api.auth.signIn, { provider: "password", params });

  it("emails an 8-digit code; the code sets a new password; the old one stops working", async () => {
    await authEnv();
    sent.length = 0;
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response("{}", { status: 200 }); }));
    const t = convexTest(schema, modules);
    await signIn(t, { email: ADMIN, password: "ancien-mot-de-passe", flow: "signUp" });

    await signIn(t, { email: ADMIN, flow: "reset" });
    expect(sent.at(-1)!.to).toEqual([ADMIN]);
    expect(sent.at(-1)!.subject).toMatch(/^Votre code Dealbook : \d{8}$/);

    await expect(signIn(t, { email: ADMIN, code: "00000000", newPassword: "nouveau-mot-de-passe", flow: "reset-verification" })).rejects.toThrow();
    await signIn(t, { email: ADMIN, flow: "reset" });
    await expect(signIn(t, { email: ADMIN, code: codeOf(), newPassword: "court", flow: "reset-verification" })).rejects.toThrow("10 caractères");
    await signIn(t, { email: ADMIN, flow: "reset" });
    const ok = await signIn(t, { email: ADMIN, code: codeOf(), newPassword: "nouveau-mot-de-passe", flow: "reset-verification" });
    expect(ok.tokens).toBeTruthy();

    expect((await signIn(t, { email: ADMIN, password: "nouveau-mot-de-passe", flow: "signIn" })).tokens).toBeTruthy();
    await expect(signIn(t, { email: ADMIN, password: "ancien-mot-de-passe", flow: "signIn" })).rejects.toThrow();
  });

  it("an unknown address gets no email", async () => {
    await authEnv();
    sent.length = 0;
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return new Response("{}", { status: 200 }); }));
    const t = convexTest(schema, modules);
    await signIn(t, { email: ADMIN, password: "ancien-mot-de-passe", flow: "signUp" });
    await expect(signIn(t, { email: "inconnu@example.test", flow: "reset" })).rejects.toThrow();
    expect(sent).toHaveLength(0);
  });
});

describe("removing a member (admin)", () => {
  async function withSession(t: ReturnType<typeof convexTest>, userId: Id<"users">, email: string) {
    await t.run(async (ctx) => {
      await ctx.db.insert("authAccounts", { userId, provider: "password", providerAccountId: email, secret: "hash" });
      const sessionId = await ctx.db.insert("authSessions", { userId, expirationTime: Date.now() + 3_600_000 });
      await ctx.db.insert("authRefreshTokens", { sessionId, expirationTime: Date.now() + 3_600_000 });
    });
  }

  it("hands their deals to someone else, signs them out everywhere and keeps their name on the history", async () => {
    const { t, admin, owner } = await setup();
    await withSession(t, owner.userId, OWNER);
    const deal = await owner.as.mutation(api.deals.create, { title: "Affaire du membre" });
    await owner.as.mutation(api.deals.logInteraction, { dealId: deal, date: "2026-12-01", kind: "call", summary: "Appel", nextAction: "Rappeler", nextActionDate: "2026-12-04" });

    await admin.as.mutation(api.workspace.removeMember, { userId: owner.userId, reassignTo: admin.userId });

    const d = await admin.as.query(api.deals.get, { id: deal });
    expect(d?.deal.assignedTo).toBe(admin.userId);
    expect(d?.assigneeName).toBe("Administrateur");
    expect(d?.interactions[0].authorName).toBe("Le propriétaire (ancien membre)");
    expect((await admin.as.query(api.workspace.members, {})).map((m) => m.userId)).toEqual([admin.userId]);
    // Immediately locked out, with no session or password left.
    await expect(owner.as.query(api.deals.list, {})).rejects.toThrow();
    await t.run(async (ctx) => {
      expect(await ctx.db.query("authSessions").collect()).toHaveLength(0);
      expect(await ctx.db.query("authRefreshTokens").collect()).toHaveLength(0);
      expect(await ctx.db.query("authAccounts").collect()).toHaveLength(0);
      expect(await ctx.db.get(owner.userId)).toBeNull();
    });
    // The address can be invited again later.
    await admin.as.action(api.invites.create, { email: OWNER, displayName: "Le propriétaire", role: "member" });
  });

  it("refuses: non-admins, removing yourself, handing deals to a non-member", async () => {
    const { t, admin, owner } = await setup();
    await expect(owner.as.mutation(api.workspace.removeMember, { userId: admin.userId, reassignTo: owner.userId })).rejects.toThrow("administrateur");
    await expect(admin.as.mutation(api.workspace.removeMember, { userId: admin.userId, reassignTo: owner.userId })).rejects.toThrow("vous-même");
    await expect(admin.as.mutation(api.workspace.removeMember, { userId: owner.userId, reassignTo: owner.userId })).rejects.toThrow("autre personne");
    const stranger = await t.run((ctx) => ctx.db.insert("users", { email: "x@example.test" }));
    await expect(admin.as.mutation(api.workspace.removeMember, { userId: stranger, reassignTo: admin.userId })).rejects.toThrow("Introuvable");
  });
});

describe("deleting deals, contacts and properties", () => {
  const cat = async (as: { query: Function }, list: string, name: string) =>
    ((await as.query(api.categories.list, {})) as { _id: string; list: string; name: string }[]).find((c) => c.list === list && c.name === name)!._id as Id<"categories">;
  const file = (t: ReturnType<typeof convexTest>, type = "application/pdf") => t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(100)], { type })));
  const count = (t: ReturnType<typeof convexTest>) => t.run(async (ctx) => {
    const n = async (table: "deals" | "contacts" | "properties" | "interactions" | "dealContacts" | "dealProperties" | "documents" | "photos") => (await ctx.db.query(table).collect()).length;
    return { deals: await n("deals"), contacts: await n("contacts"), properties: await n("properties"), interactions: await n("interactions"), dealContacts: await n("dealContacts"), dealProperties: await n("dealProperties"), documents: await n("documents"), photos: await n("photos"), files: (await ctx.db.system.query("_storage").collect()).length };
  });

  async function world() {
    const { t, admin, owner } = await setup();
    const contact = await owner.as.mutation(api.contacts.create, { name: "M. Contact", organization: "", role: "", phone: "", email: "", notes: "" });
    const deal = await owner.as.mutation(api.deals.create, { title: "Affaire à supprimer" });
    await owner.as.mutation(api.deals.linkContact, { dealId: deal, contactId: contact });
    await owner.as.mutation(api.deals.logInteraction, { dealId: deal, date: "2026-12-01", kind: "call", summary: "Appel", nextAction: "Rappeler", nextActionDate: "2026-12-04" });
    await owner.as.mutation(api.documents.attach, { target: { kind: "deal", id: deal }, storageId: await file(t), name: "a.pdf" });
    const property = await owner.as.mutation(api.properties.create, { typeId: await cat(owner.as, "propertyType", "Hôtel"), title: "Hôtel", ownerContactId: contact, referredByContactId: contact });
    await owner.as.mutation(api.properties.addPhoto, { propertyId: property, storageId: await file(t, "image/jpeg") });
    await owner.as.mutation(api.documents.attach, { target: { kind: "property", id: property }, storageId: await file(t), name: "titre.pdf" });
    await owner.as.mutation(api.properties.linkToDeal, { dealId: deal, propertyId: property, state: "shortlisted" });
    return { t, admin, owner, contact, deal, property };
  }

  it("the confirmation shows what goes with it", async () => {
    const { owner, contact, deal, property } = await world();
    expect(await owner.as.query(api.removal.impact, { kind: "deal", id: deal })).toEqual({ kind: "deal", title: "Affaire à supprimer", interactions: 1, documents: 1, contacts: 1, properties: 1 });
    expect(await owner.as.query(api.removal.impact, { kind: "property", id: property })).toEqual({ kind: "property", title: "Hôtel", photos: 1, documents: 1, deals: 1 });
    expect(await owner.as.query(api.removal.impact, { kind: "contact", id: contact })).toEqual({ kind: "contact", title: "M. Contact", deals: 1, properties: 1 });
  });

  it("a deal goes with its history, documents and links; contacts and properties stay", async () => {
    const { t, owner, deal } = await world();
    await owner.as.mutation(api.removal.deal, { id: deal });
    expect(await count(t)).toEqual({ deals: 0, contacts: 1, properties: 1, interactions: 0, dealContacts: 0, dealProperties: 0, documents: 1, photos: 1, files: 2 });
    expect(await owner.as.query(api.deals.get, { id: deal })).toBeNull();
  });

  it("a property goes with its photos, documents and deal links; the deal stays", async () => {
    const { t, owner, property } = await world();
    await owner.as.mutation(api.removal.property, { id: property });
    expect(await count(t)).toEqual({ deals: 1, contacts: 1, properties: 0, interactions: 1, dealContacts: 1, dealProperties: 0, documents: 1, photos: 0, files: 1 });
  });

  it("a contact is unlinked from deals and properties, which stay", async () => {
    const { t, owner, contact, property } = await world();
    await owner.as.mutation(api.removal.contact, { id: contact });
    expect(await count(t)).toMatchObject({ deals: 1, contacts: 0, properties: 1, dealContacts: 0 });
    const p = await owner.as.query(api.properties.get, { id: property });
    expect(p).toMatchObject({ owner: null, referrer: null });
  });

  it("another workspace's records cannot be deleted", async () => {
    const { t, owner, deal } = await world();
    const other = await t.run(async (ctx) => {
      const ws = await ctx.db.insert("workspaces", { name: "Autre", accentColor: "#000000", staleDays: 14, createdAt: 0 });
      const u = await ctx.db.insert("users", { email: "autre@example.test" });
      await ctx.db.insert("memberships", { workspaceId: ws, userId: u, role: "admin", displayName: "Autre" });
      return u;
    });
    const stranger = t.withIdentity({ subject: `${other}|session` });
    await expect(stranger.mutation(api.removal.deal, { id: deal })).rejects.toThrow("Introuvable");
    await expect(stranger.query(api.removal.impact, { kind: "deal", id: deal })).rejects.toThrow("Introuvable");
    expect((await count(t)).deals).toBe(1);
    void owner;
  });

  it("re-running the seed import does not bring back what was deleted", async () => {
    const { admin } = await setup();
    const data = { version: 1 as const, ownerEmail: OWNER, contacts: [{ key: "c1", name: "Contact Un", organization: "", role: "" }, { key: "c2", name: "Contact Deux", organization: "", role: "" }], deals: [{ key: "d1", title: "Un", type: "", contactKeys: ["c1"], zones: [] }, { key: "d2", title: "Deux", type: "", contactKeys: ["c1"], zones: [] }] };
    await admin.as.mutation(api.seed.importSeed, { data });
    const deals = await admin.as.query(api.deals.list, {});
    await admin.as.mutation(api.removal.deal, { id: deals.find((d) => d.title === "Un")!._id });
    const contacts = await admin.as.query(api.contacts.list, {});
    await admin.as.mutation(api.removal.contact, { id: contacts.find((c) => c.name === "Contact Un")!._id });
    await admin.as.mutation(api.seed.importSeed, { data });
    expect((await admin.as.query(api.deals.list, {})).map((d) => d.title)).toEqual(["Deux"]);
    expect((await admin.as.query(api.contacts.list, {})).map((c) => c.name)).toEqual(["Contact Deux"]);
  });
});
