import { describe, expect, it } from "vitest";
import { actionBucket, dayKey, daysOverdue, isStale, isValidDayKey, normalizeEmail } from "./rules";
import { formatAgo, formatDay, formatFCFA, formatLongDay } from "./format";

const now = Date.parse("2026-11-30T09:00:00Z");
const daysAgo = (n: number) => now - n * 86400000;

describe("isStale", () => {
  it("an open deal without a next action date is stale, even if touched today", () => {
    expect(isStale({ stageFlag: "open", nextActionDate: null, lastTouchedAt: now }, now, 14)).toBe(true);
  });
  it("an open deal untouched for the threshold or more is stale", () => {
    expect(isStale({ stageFlag: "open", nextActionDate: "2026-12-05", lastTouchedAt: daysAgo(14) }, now, 14)).toBe(true);
    expect(isStale({ stageFlag: "open", nextActionDate: "2026-12-05", lastTouchedAt: daysAgo(13) }, now, 14)).toBe(false);
  });
  it("the threshold is configurable", () => {
    expect(isStale({ stageFlag: "open", nextActionDate: "2026-12-05", lastTouchedAt: daysAgo(7) }, now, 7)).toBe(true);
  });
  it("won, lost and dormant deals are never stale", () => {
    for (const stageFlag of ["won", "lost", "dormant"] as const) {
      expect(isStale({ stageFlag, nextActionDate: null, lastTouchedAt: daysAgo(100) }, now, 14)).toBe(false);
    }
  });
});

describe("actionBucket", () => {
  it("sorts open deals into overdue, today and upcoming", () => {
    expect(actionBucket({ stageFlag: "open", nextActionDate: "2026-11-29", lastTouchedAt: now }, now)).toBe("overdue");
    expect(actionBucket({ stageFlag: "open", nextActionDate: "2026-11-30", lastTouchedAt: now }, now)).toBe("today");
    expect(actionBucket({ stageFlag: "open", nextActionDate: "2026-12-01", lastTouchedAt: now }, now)).toBe("upcoming");
  });
  it("dormant or closed deals leave Aujourd'hui", () => {
    expect(actionBucket({ stageFlag: "dormant", nextActionDate: "2026-11-29", lastTouchedAt: now }, now)).toBe("none");
    expect(actionBucket({ stageFlag: "won", nextActionDate: "2026-11-30", lastTouchedAt: now }, now)).toBe("none");
  });
  it("counts days overdue", () => {
    expect(daysOverdue("2026-11-27", now)).toBe(3);
  });
});

describe("helpers", () => {
  it("day keys use Africa/Dakar (UTC+0)", () => {
    expect(dayKey(Date.parse("2026-11-30T23:59:00Z"))).toBe("2026-11-30");
  });
  it("validates day keys", () => {
    expect(isValidDayKey("2026-02-28")).toBe(true);
    expect(isValidDayKey("2026-02-30")).toBe(false);
    expect(isValidDayKey("30/11/2026")).toBe(false);
  });
  it("normalizes emails", () => {
    expect(normalizeEmail("  Mbaye@Example.COM ")).toBe("mbaye@example.com");
  });
  it("formats in French", () => {
    expect(formatFCFA(12500000)).toBe("12.500.000\u00a0FCFA");
    expect(formatFCFA(500)).toBe("500\u00a0FCFA");
    expect(formatDay("2026-11-28")).toBe("28 nov.");
    expect(formatDay("2027-01-05", 2026)).toBe("5 janv. 2027");
    expect(formatLongDay("2026-11-30")).toBe("lundi 30 novembre");
    expect(formatAgo(daysAgo(5), now)).toBe("il y a 5 jours");
  });
});
