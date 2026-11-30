// FICTIONAL data for the local design demo (npm run demo). Never deployed.
const now = Date.now();
const day = (offset: number) => new Date(now + offset * 86400000).toISOString().slice(0, 10);
const ago = (d: number) => now - d * 86400000;

const cat = (id: string, list: string, name: string, color: string, order: number, flag?: string, key?: string) => ({ _id: id, list, name, color, order, archived: false, flag, key, workspaceId: "w", _creationTime: 0 });
export const categories = [
  cat("t1", "dealType", "Signer un accord", "#2563eb", 0), cat("t2", "dealType", "Rencontrer ou mettre en relation", "#7c3aed", 1), cat("t3", "dealType", "Trouver un site", "#0d9488", 2), cat("t4", "dealType", "Trouver un acquéreur ou un client", "#c2410c", 3), cat("t5", "dealType", "Financement", "#a16207", 4),
  cat("s1", "dealStage", "Idée", "#64748b", 0, "open"), cat("s2", "dealStage", "Premier contact", "#2563eb", 1, "open"), cat("s3", "dealStage", "En discussion", "#7c3aed", 2, "open"), cat("s4", "dealStage", "Proposition ou document", "#c2410c", 3, "open"), cat("s5", "dealStage", "Signée ou conclue", "#15803d", 4, "won"), cat("s6", "dealStage", "En sommeil ou perdue", "#78716c", 5, "dormant"),
  cat("p1", "propertyType", "Terrain", "#a16207", 0, undefined, "land"), cat("p2", "propertyType", "Immeuble", "#2563eb", 1, undefined, "building"), cat("p3", "propertyType", "Hôtel", "#7c3aed", 2, undefined, "hotel"), cat("p4", "propertyType", "Villa", "#c2410c", 3, undefined, "villa"),
  cat("st1", "propertyStatus", "Disponible", "#15803d", 0), cat("st2", "propertyStatus", "Sous option", "#c2410c", 1), cat("st3", "propertyStatus", "Vendu", "#64748b", 2),
];
const stage = (id: string) => categories.find((c) => c._id === id)!;
const deal = (id: string, title: string, stageId: string, typeId: string | null, nextAction: string | null, nextActionDate: string | null, assignedTo: string, touched: number, extra: Record<string, unknown> = {}) => ({
  _id: id, title, priority: "normal", estimatedValue: null, nextAction, nextActionDate, waitingOn: "us", lastTouchedAt: ago(touched), stageId, stageName: stage(stageId).name, stageColor: stage(stageId).color, stageFlag: stage(stageId).flag,
  typeName: typeId ? categories.find((c) => c._id === typeId)!.name : null, assignedTo, assigneeName: assignedTo === "u1" ? "Amadou Fall" : "Ibrahima Fall", contactNames: [], ...extra,
});
export const deals = [
  deal("d1", "Protocole d’accord avec un banquier d’affaires pour une levée de fonds régionale", "s3", "t1", "Relancer pour la signature du protocole", day(-3), "u1", 6, { estimatedValue: 250000000, contactNames: ["M. Banquier"] }),
  deal("d2", "Recherche d’un site industriel de 5 ha près de Diamniadio", "s2", "t3", "Visiter le terrain avec le client", day(0), "u1", 2),
  deal("d3", "Trouver un acquéreur pour un hôtel en difficulté", "s4", "t4", "Envoyer le dossier à l’investisseur", day(0), "u2", 1, { waitingOn: "them" }),
  deal("d4", "Rencontre avec un ingénieur pour un logiciel de gestion hospitalière", "s1", "t2", null, null, "u1", 20),
  deal("d5", "Financement d’un projet agricole", "s1", "t5", null, null, "u1", 3),
  deal("d6", "Partenariat pour un programme immobilier", "s3", "t1", "Préparer la note de cadrage", day(4), "u1", 1, { estimatedValue: 1200000000 }),
  deal("d7", "Recherche de clients pour des produits maraîchers", "s6", "t4", null, null, "u2", 40),
  deal("d8", "Mise en relation entre une banque et un ancien ministre", "s5", "t2", null, null, "u1", 10),
];
export const members = [{ userId: "u1", displayName: "Amadou Fall", role: "member", email: "proprietaire@exemple.sn" }, { userId: "u2", displayName: "Ibrahima Fall", role: "admin", email: "assistant@exemple.sn" }];
export const me = { userId: "u2", email: "assistant@exemple.sn", member: { role: "admin", displayName: "Ibrahima Fall", tourDone: false }, workspace: { name: "Dealbook", accentColor: "#0f766e", staleDays: 14 } };
export const contacts = [
  { _id: "c1", name: "M. Banquier", organization: "Banque d’affaires", role: "Associé", phone: "77 000 00 01", email: "", dealCount: 1, ownedCount: 0, referredCount: 0 },
  { _id: "c2", name: "Mme Propriétaire", organization: "", role: "", phone: "77 000 00 02", email: "", dealCount: 0, ownedCount: 2, referredCount: 0 },
  { _id: "c3", name: "M. Apporteur", organization: "Agence immobilière", role: "Agent", phone: "77 000 00 03", email: "", dealCount: 0, ownedCount: 0, referredCount: 1 },
];
const prop = (id: string, title: string, typeId: string, statusId: string, city: string, area: string, askingPrice: number | undefined, capacity: number | undefined, ownerName: string | null, cover: boolean) => {
  const t = categories.find((c) => c._id === typeId)!, s = categories.find((c) => c._id === statusId)!;
  return { _id: id, title, typeId, statusId, city, area, region: "Dakar", address: "", askingPrice, capacity, rooms: capacity ? Math.ceil(capacity / 2) : undefined, surface: 1200, notes: "", typeName: t.name, typeColor: t.color, statusName: s.name, statusColor: s.color, ownerName, coverPhotoId: cover ? `ph-${id}` : null, updatedAt: ago(2), createdBy: "u2", updatedBy: "u2", createdAt: ago(10), ownerContactId: "c2", referredByContactId: "c3", workspaceId: "w", _creationTime: 0 };
};
export const properties = [
  prop("pr1", "Terrain 5 ha route nationale", "p1", "st1", "Diamniadio", "Zone industrielle", 900000000, undefined, "Mme Propriétaire", true),
  prop("pr2", "", "p2", "st1", "Dakar", "Mermoz", 450000000, 20, "Mme Propriétaire", true),
  prop("pr3", "Hôtel 40 chambres", "p3", "st2", "Saly", "", 2500000000, 80, null, false),
];
export const dealGet = (id: string) => {
  const d = deals.find((x) => x._id === id) ?? deals[0];
  return {
    deal: { ...d, typeId: categories.find((c) => c.name === d.typeName)?._id, notes: "Le client préfère être contacté le matin.", criteria: { propertyTypeIds: [], zones: ["Diamniadio"] }, createdBy: "u2", updatedBy: "u1", reminderAt: undefined },
    createdByName: "Ibrahima Fall", updatedByName: "Amadou Fall", assigneeName: d.assigneeName,
    interactions: [
      { _id: "i1", date: day(-6), kind: "meeting", summary: "Rendez-vous au bureau, intérêt confirmé", authorName: "Amadou Fall" },
      { _id: "i2", date: day(-15), kind: "call", summary: "Premier appel, envoi de la présentation", authorName: "Ibrahima Fall" },
    ],
    contacts: [{ ...contacts[0], linkId: "l1", notes: "", createdBy: "u2", updatedBy: "u2", updatedAt: 0, workspaceId: "w", _creationTime: 0 }],
  };
};
export const documents = [
  { _id: "doc1", name: "Protocole d’accord – version 3.pdf", contentType: "application/pdf", size: 482000, uploadedAt: ago(3), uploadedByName: "Ibrahima Fall" },
  { _id: "doc2", name: "Présentation investisseurs.pptx", contentType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", size: 5200000, uploadedAt: ago(9), uploadedByName: "Amadou Fall" },
];
export const forDeal = [{ linkId: "dp1", state: "shortlisted", propertyId: "pr1", title: "Terrain 5 ha route nationale", typeName: "Terrain", city: "Diamniadio", area: "Zone industrielle", askingPrice: 900000000 }];
export const propertyGet = (id: string) => {
  const p = properties.find((x) => x._id === id) ?? properties[0];
  return { property: p, owner: { ...contacts[1], _id: "c2" }, referrer: { ...contacts[2], _id: "c3" }, createdByName: "Ibrahima Fall", updatedByName: "Ibrahima Fall",
    photos: [{ _id: "ph-a", caption: "Vue d’ensemble" }, { _id: "ph-b", caption: "Accès" }, { _id: "ph-c", caption: "" }], deals: [{ linkId: "dp1", state: "shortlisted", dealId: "d2", title: deals[1].title }] };
};
export const contactGet = { contact: { ...contacts[1], notes: "", updatedAt: 0 }, deals: [{ _id: "d2", title: deals[1].title }], owned: properties.slice(0, 2).map((p) => ({ _id: p._id, title: p.title || "Immeuble", city: p.city, area: p.area })), referred: [] };
export const digest = { settings: { enabled: true, sendTime: "07:30", days: "every", email: "", sections: { due: true, overdue: true, stale: true }, staleDays: null }, accountEmail: "assistant@exemple.sn", workspaceStaleDays: 14, today: day(0), lastLog: { day: day(0), status: "sent", error: null } };
export const invites = [{ _id: "inv1", email: "nouveau@exemple.sn", displayName: "Nouveau collaborateur", role: "member", createdAt: ago(1), emailStatus: "sent", emailSentAt: ago(1), expired: false }];
