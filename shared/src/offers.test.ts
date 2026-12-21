import { describe, expect, it } from "vitest";
import { MAX_OFFER_CUSTOMERS, audienceCount, audienceMatches, istInstant, offerProblem, offerShareText, offerStatus, offerVisible, type AudienceMember, type OfferAudience } from "./index";

const m = (over: Partial<AudienceMember> = {}): AudienceMember => ({ customerId: "c1", areaId: "a1", ...over });

describe("audience selection", () => {
  it("all matches everyone", () => expect(audienceMatches({ kind: "all" }, m({ areaId: null }))).toBe(true));
  it("areas match by area only; a customer with no area never matches", () => {
    const a: OfferAudience = { kind: "areas", areaIds: ["a1", "a2"] };
    expect(audienceMatches(a, m())).toBe(true);
    expect(audienceMatches(a, m({ areaId: "a3" }))).toBe(false);
    expect(audienceMatches(a, m({ areaId: null }))).toBe(false);
  });
  it("selected customers match by id only", () => {
    const a: OfferAudience = { kind: "customers", customerIds: ["c1", "c9"] };
    expect(audienceMatches(a, m())).toBe(true);
    expect(audienceMatches(a, m({ customerId: "c2" }))).toBe(false);
    expect(audienceMatches({ kind: "customers", customerIds: [] }, m())).toBe(false);
  });
  it("a retired or unknown audience kind shows to nobody", () => {
    expect(audienceMatches({ kind: "items", itemIds: ["milk"] } as unknown as OfferAudience, m())).toBe(false);
  });
  it("reach counts only matching customers", () => {
    const list = [m(), m({ customerId: "c2", areaId: "a2" }), m({ customerId: "c3", areaId: "a3" })];
    expect(audienceCount({ kind: "all" }, list)).toBe(3);
    expect(audienceCount({ kind: "areas", areaIds: ["a1", "a2"] }, list)).toBe(2);
    expect(audienceCount({ kind: "customers", customerIds: ["c1", "c3", "zz"] }, list)).toBe(2);
  });
});

describe("scheduling", () => {
  const startsAt = istInstant("2026-12-27", 7 * 60); // Sun 27 Dec, 7:00 AM IST
  const validTill = "2026-12-27";
  it("istInstant is +05:30", () => expect(startsAt.toISOString()).toBe("2026-12-27T01:30:00.000Z"));
  it("scheduled before startsAt, active from the exact instant", () => {
    expect(offerStatus({ startsAt, validTill }, new Date(startsAt.getTime() - 1))).toBe("scheduled");
    expect(offerStatus({ startsAt, validTill }, startsAt)).toBe("active");
  });
  it("valid till is inclusive to the end of the IST day, expired after midnight IST", () => {
    expect(offerStatus({ startsAt, validTill }, new Date("2026-12-27T18:29:59Z"))).toBe("active"); // 23:59:59 IST
    expect(offerStatus({ startsAt, validTill }, new Date("2026-12-27T18:30:00Z"))).toBe("expired"); // 00:00 IST 28 Dec
  });
  it("visible only when active, in the audience and not muted", () => {
    const o = { startsAt, validTill, audience: { kind: "areas", areaIds: ["a1"] } as OfferAudience };
    const during = new Date("2026-12-27T05:00:00Z");
    expect(offerVisible(o, m(), during)).toBe(true);
    expect(offerVisible(o, m(), during, true)).toBe(false);
    expect(offerVisible(o, m({ areaId: "a2" }), during)).toBe(false);
    expect(offerVisible(o, m(), new Date(startsAt.getTime() - 60_000))).toBe(false);
  });
  it("validation: title, order of dates, past end, empty audience", () => {
    const now = new Date("2026-12-20T05:00:00Z");
    const ok = { title: "Chhas", validTill: "2026-12-27", startsAt, audience: { kind: "all" } as OfferAudience };
    expect(offerProblem(ok, now)).toBeNull();
    expect(offerProblem({ ...ok, title: "  " }, now)).toMatch(/title/);
    expect(offerProblem({ ...ok, validTill: "2026-12-26" }, now)).toMatch(/before the start/);
    expect(offerProblem({ ...ok, startsAt: now, validTill: "2026-12-19" }, now)).toMatch(/past/);
    expect(offerProblem({ ...ok, audience: { kind: "areas", areaIds: [] } }, now)).toMatch(/society/);
    expect(offerProblem({ ...ok, audience: { kind: "customers", customerIds: [] } }, now)).toMatch(/customer/);
    const many = Array.from({ length: MAX_OFFER_CUSTOMERS + 1 }, (_, i) => `c${i}`);
    expect(offerProblem({ ...ok, audience: { kind: "customers", customerIds: many.slice(0, MAX_OFFER_CUSTOMERS) } }, now)).toBeNull();
    expect(offerProblem({ ...ok, audience: { kind: "customers", customerIds: many } }, now)).toMatch(/at most/);
  });
});

describe("share text", () => {
  it("skips empty parts", () => {
    const t = offerShareText("Sharma Dairy", { title: "Chhas", message: "", offerText: "₹25", validTill: "2026-12-27" }, "Sun 27 Dec", "https://x/y");
    expect(t).toBe("*Chhas*\n₹25\nValid till Sun 27 Dec. Sharma Dairy\nhttps://x/y");
  });
});
