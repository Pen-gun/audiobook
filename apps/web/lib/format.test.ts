import { describe, expect, it } from "vitest";
import {
  durationValueText,
  formatClock,
  formatCount,
  formatDate,
  formatDuration,
  formatRating,
} from "./format";

describe("format helpers", () => {
  it("formatDuration", () => {
    expect(formatDuration(0)).toBe("—");
    expect(formatDuration(59)).toBe("1 min");
    expect(formatDuration(2700)).toBe("45 min");
    expect(formatDuration(3600)).toBe("1 h");
    expect(formatDuration(75720)).toBe("21 h 2 min");
    expect(formatDuration(360000)).toBe("100 h");
    expect(formatDuration(3599)).toBe("1 h");
    expect(formatDuration(3541)).toBe("1 h");
    expect(formatDuration(-5)).toBe("—");
    expect(formatDuration(Number.NaN)).toBe("—");
  });
  it("formatClock", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(724)).toBe("12:04");
    expect(formatClock(3765)).toBe("1:02:45");
    expect(formatClock(-1)).toBe("0:00");
  });
  it("formatCount and formatRating", () => {
    expect(formatCount(1204)).toBe("1,204");
    expect(formatRating(4.666)).toBe("4.7");
    expect(formatRating(4)).toBe("4.0");
    expect(formatRating(Number.NaN)).toBe("—");
  });
  it("durationValueText", () => {
    expect(durationValueText(724, 2700)).toBe("12 minutes 4 seconds of 45 minutes");
    expect(durationValueText(60, 60)).toBe("1 minute of 1 minute");
  });

  it("formatDate", () => {
    expect(formatDate("2026-03-12T09:30:00.000Z")).toBe("12 Mar 2026");
    expect(formatDate("2026-12-01T12:00:00.000Z")).toBe("1 Dec 2026");
  });
});
