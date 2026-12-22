import { describe, expect, it } from "vitest";
import { shouldReloadForStaleChunk, STALE_RELOAD_GAP_MS } from "./stale-chunk";

describe("reload for a chunk removed by an update", () => {
  const now = 1_800_000_000_000;
  it("reloads once when online", () => {
    expect(shouldReloadForStaleChunk(now, null, true)).toBe(true);
  });
  it("never reloads offline (the screen is not cached: a real error, a reload would not help)", () => {
    expect(shouldReloadForStaleChunk(now, null, false)).toBe(false);
  });
  it("does not loop: no second reload within the gap", () => {
    expect(shouldReloadForStaleChunk(now, now - 1000, true)).toBe(false);
    expect(shouldReloadForStaleChunk(now, now - STALE_RELOAD_GAP_MS + 1, true)).toBe(false);
  });
  it("reloads again after the gap, or when the stored time is in the future (clock changed)", () => {
    expect(shouldReloadForStaleChunk(now, now - STALE_RELOAD_GAP_MS, true)).toBe(true);
    expect(shouldReloadForStaleChunk(now, now + 60_000, true)).toBe(true);
  });
});
