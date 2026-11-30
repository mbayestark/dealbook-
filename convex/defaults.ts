// Starting category lists, in French. Workspaces edit them in Paramètres; nothing else depends on these names.
export type DefaultCategory = { key: string; name: string; color: string; flag?: "open" | "won" | "lost" | "dormant" };

export const DEFAULT_CATEGORIES: Record<"dealType" | "dealStage" | "propertyType" | "propertyStatus", DefaultCategory[]> = {
  dealType: [
    { key: "agreement", name: "Signer un accord", color: "#2563eb" },
    { key: "meet", name: "Rencontrer ou mettre en relation", color: "#7c3aed" },
    { key: "site", name: "Trouver un site", color: "#0d9488" },
    { key: "buyer", name: "Trouver un acquéreur ou un client", color: "#c2410c" },
    { key: "financing", name: "Financement", color: "#a16207" },
  ],
  dealStage: [
    { key: "idea", name: "Idée", color: "#64748b", flag: "open" },
    { key: "first-contact", name: "Premier contact", color: "#2563eb", flag: "open" },
    { key: "discussion", name: "En discussion", color: "#7c3aed", flag: "open" },
    { key: "proposal", name: "Proposition ou document", color: "#c2410c", flag: "open" },
    { key: "closed", name: "Signée ou conclue", color: "#15803d", flag: "won" },
    { key: "dormant", name: "En sommeil ou perdue", color: "#78716c", flag: "dormant" },
  ],
  propertyType: [
    { key: "land", name: "Terrain", color: "#a16207" },
    { key: "building", name: "Immeuble", color: "#2563eb" },
    { key: "factory", name: "Usine", color: "#475569" },
    { key: "hotel", name: "Hôtel", color: "#7c3aed" },
    { key: "warehouse", name: "Entrepôt", color: "#0d9488" },
    { key: "villa", name: "Villa", color: "#c2410c" },
    { key: "other", name: "Autre", color: "#64748b" },
  ],
  propertyStatus: [
    { key: "available", name: "Disponible", color: "#15803d" },
    { key: "option", name: "Sous option", color: "#c2410c" },
    { key: "sold", name: "Vendu", color: "#64748b" },
    { key: "withdrawn", name: "Retiré", color: "#78716c" },
  ],
};

export const DEFAULT_WORKSPACE = { name: "Mon espace", accentColor: "#0f766e", staleDays: 14 };
