import { describe, expect, it } from "vitest";
import { dueLabel, isoWeek, monthShort } from "./format";

describe("dueLabel", () => {
  const today = "2026-12-01";
  it("words the due date relative to today", () => {
    expect(dueLabel("2026-11-27", today)).toEqual({ text: "En retard de 4\u00a0j", tone: "late" });
    expect(dueLabel("2026-11-30", today)).toEqual({ text: "En retard d’1\u00a0j", tone: "late" });
    expect(dueLabel("2026-12-01", today)).toEqual({ text: "Aujourd’hui", tone: "today" });
    expect(dueLabel("2026-12-02", today)).toEqual({ text: "Demain", tone: "soon" });
    expect(dueLabel("2026-12-05", today)).toEqual({ text: "Dans 4\u00a0jours", tone: "soon" });
    expect(dueLabel(null, today)).toEqual({ text: "Sans date", tone: "none" });
  });
});

describe("isoWeek", () => {
  it("returns the ISO 8601 week number", () => {
    expect(isoWeek("2026-12-01")).toBe(49);
    expect(isoWeek("2026-01-01")).toBe(1);
    expect(isoWeek("2027-01-01")).toBe(53);
    expect(isoWeek("2025-12-29")).toBe(1);
  });
});

it("monthShort gives the abbreviated month without the dot", () => {
  expect(monthShort("2026-12-01")).toBe("Déc");
  expect(monthShort("2026-02-10")).toBe("Févr");
});
