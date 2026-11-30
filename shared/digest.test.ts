import { describe, expect, it } from "vitest";
import { DEFAULT_DIGEST, digestDue, isValidTime, parseLocalDateTime, toLocalDateTime } from "./digest";

const at = (iso: string) => Date.parse(iso);

describe("digestDue", () => {
  it("is due from 07:30 Africa/Dakar (UTC) by default, once a day", () => {
    expect(digestDue(DEFAULT_DIGEST, at("2026-12-01T07:29:00Z"), false)).toBe(false);
    expect(digestDue(DEFAULT_DIGEST, at("2026-12-01T07:30:00Z"), false)).toBe(true);
    expect(digestDue(DEFAULT_DIGEST, at("2026-12-01T15:00:00Z"), false)).toBe(true);
    expect(digestDue(DEFAULT_DIGEST, at("2026-12-01T15:00:00Z"), true)).toBe(false);
  });
  it("respects off, the chosen time and weekdays-only", () => {
    expect(digestDue({ ...DEFAULT_DIGEST, enabled: false }, at("2026-12-01T09:00:00Z"), false)).toBe(false);
    expect(digestDue({ ...DEFAULT_DIGEST, sendTime: "18:00" }, at("2026-12-01T09:00:00Z"), false)).toBe(false);
    // 2026-12-05 is a Saturday, 2026-12-07 a Monday
    expect(digestDue({ ...DEFAULT_DIGEST, days: "weekdays" }, at("2026-12-05T09:00:00Z"), false)).toBe(false);
    expect(digestDue({ ...DEFAULT_DIGEST, days: "weekdays" }, at("2026-12-07T09:00:00Z"), false)).toBe(true);
  });
  it("validates times and round-trips reminder date-times", () => {
    expect(isValidTime("07:30")).toBe(true);
    expect(isValidTime("24:00")).toBe(false);
    expect(isValidTime("7:30")).toBe(false);
    expect(parseLocalDateTime("2026-12-02T08:00")).toBe(at("2026-12-02T08:00:00Z"));
    expect(parseLocalDateTime("demain")).toBeNull();
    expect(toLocalDateTime(at("2026-12-02T08:00:00Z"))).toBe("2026-12-02T08:00");
  });
});
