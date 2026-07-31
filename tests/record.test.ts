/**
 * record.test.ts — Unit tests for subtitle formatting helpers
 *
 * Tests buildSrt and formatTime from the orchestrator module.
 * These are the only pure functions in the pipeline that can be
 * tested without agent-browser or edge-tts.
 */

import { describe, test, expect } from "bun:test";
import { buildSrt, formatTime } from "../src/showzo/pipeline/orchestrator";

// ── formatTime ─────────────────────────────────────────────────────────────

describe("formatTime", () => {
  test("formats seconds as SRT timestamp (HH:MM:SS,mmm)", () => {
    expect(formatTime(0)).toBe("00:00:00,000");
    expect(formatTime(5)).toBe("00:00:05,000");
    expect(formatTime(65)).toBe("00:01:05,000");
    expect(formatTime(3661)).toBe("01:01:01,000");
  });

  test("pads all fields to fixed width", () => {
    expect(formatTime(9.5)).toBe("00:00:09,500");
    expect(formatTime(59.99)).toBe("00:00:59,990");
  });

  test("handles fractional seconds (millisecond precision)", () => {
    expect(formatTime(0.25)).toBe("00:00:00,250");
    expect(formatTime(59.99)).toBe("00:00:59,990");
  });
});

// ── buildSrt ───────────────────────────────────────────────────────────────

describe("buildSrt", () => {
  test("generates valid SRT for a single entry", () => {
    const srt = buildSrt([{ index: 1, start: 0, end: 10, text: "Hello and welcome to this demo." }]);

    const lines = srt.split("\n").filter((l) => l.trim());
    expect(lines[0]).toBe("1");
    expect(lines[1]).toMatch(/\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/);
    expect(lines[2]).toBe("Hello and welcome to this demo.");
    expect(srt.endsWith("\n")).toBe(true);
  });

  test("emits sequential numbering for multiple entries", () => {
    const srt = buildSrt([
      { index: 1, start: 0, end: 5, text: "Scene one." },
      { index: 2, start: 5, end: 10, text: "Scene two." },
    ]);

    const seqNums = srt.match(/^\d+$/gm)?.map(Number) || [];
    expect(seqNums).toEqual([1, 2]);
  });

  test("timestamps are sequential and non-overlapping", () => {
    const srt = buildSrt([
      { index: 1, start: 0, end: 10, text: "First scene." },
      { index: 2, start: 10, end: 25, text: "Second scene." },
      { index: 3, start: 25, end: 30, text: "Third scene." },
    ]);

    const timeMatches = [...srt.matchAll(/(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})/g)];
    expect(timeMatches).toHaveLength(3);

    let prevEnd = 0;
    for (const match of timeMatches) {
      const start = srtTimeToSec(match[1]);
      const end = srtTimeToSec(match[2]);
      expect(start).toBeGreaterThanOrEqual(prevEnd);
      expect(end).toBeGreaterThanOrEqual(start);
      prevEnd = end;
    }
  });

  test("handles empty text entries", () => {
    const srt = buildSrt([{ index: 1, start: 0, end: 3, text: "" }]);
    // Raw line 3 (index 2) is blank for empty text
    expect(srt.split("\n")[2]).toBe("");
  });

  test("returns empty string for no entries", () => {
    expect(buildSrt([])).toBe("");
  });
});

// ── Helpers ────────────────────────────────────────────────────────────────

function srtTimeToSec(t: string): number {
  const [h, m, rest] = t.split(":");
  const [s, ms] = rest.split(",");
  return parseInt(h) * 3600 + parseInt(m) * 60 + parseInt(s) + parseInt(ms) / 1000;
}
