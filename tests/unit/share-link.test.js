import { describe, it, expect } from "vitest";
import { buildSnapshot, encodeSnapshot, decodeSnapshot, shareUrl, readShareHash, isShareHash, shareMessage, pickMessage, SHARE_CARS_CAP } from "../../src/lib/shareLink.js";
import { stripHashes } from "../../src/lib/analytics.js";

const cars = [
  { id: "g1", title: "2021 Honda CR-V EX", price: 24500, miles: 31000, mpgCity: 28, mpgHwy: 34, drivetrain: "AWD", dealer: "Gillman Honda", url: "https://example.com/crv", vin: "5J6RW2H85ML000000", value: { mid: 9000 }, loanPayoff: 4000 },
  { id: "g2", title: "2022 Toyota RAV4 XLE", price: 27900, miles: 18000, url: "javascript:alert(1)" },
];
const drives = [
  { id: "d1", title: "2021 Honda CR-V EX", stars: 4, tags: ["comfy", "seats", "bogus"], note: "Car seat went in easy. Señor at the desk was nice.", price: 24500, dealer: "Gillman Honda" },
];

const roundTrip = (snap) => decodeSnapshot(encodeSnapshot(snap));

describe("share link", () => {
  it("round-trips the shortlist and drives in order", () => {
    const s = roundTrip(buildSnapshot({ cars, drives }, { now: Date.UTC(2026, 11, 4) }));
    expect(s.at).toBe("2026-12-04");
    expect(s.cars.map((c) => c.title)).toEqual(["2021 Honda CR-V EX", "2022 Toyota RAV4 XLE"]);
    expect(s.cars[0]).toMatchObject({ miles: 31000, mpg: [28, 34], drivetrain: "AWD", dealer: "Gillman Honda", url: "https://example.com/crv" });
    expect(s.drives[0]).toMatchObject({ stars: 4, tags: ["comfy", "seats"], note: "Car seat went in easy. Señor at the desk was nice." });
  });

  it("leaves prices out unless asked", () => {
    const off = roundTrip(buildSnapshot({ cars, drives }));
    expect(off.prices).toBe(false);
    expect(off.cars[0].price).toBeNull();
    expect(off.drives[0].price).toBeNull();
    const on = roundTrip(buildSnapshot({ cars, drives }, { prices: true }));
    expect(on.cars[0].price).toBe(24500);
    expect(on.drives[0].price).toBe(24500);
  });

  it("never carries the VIN, the owned-car value or the loan", () => {
    const json = JSON.stringify(buildSnapshot({ cars, drives }, { prices: true }));
    expect(json).not.toMatch(/5J6RW2H85ML000000|9000|4000|loan|value/);
  });

  it("can leave the drive notes out", () => {
    expect(roundTrip(buildSnapshot({ cars, drives }, { notes: false })).drives[0].note).toBeNull();
  });

  it("drops links that aren't plain web links", () => {
    expect(roundTrip(buildSnapshot({ cars })).cars[1].url).toBeNull();
  });

  it("caps how many cars go in", () => {
    const many = Array.from({ length: SHARE_CARS_CAP + 4 }, (_, i) => ({ title: `Car ${i}` }));
    expect(roundTrip(buildSnapshot({ cars: many })).cars).toHaveLength(SHARE_CARS_CAP);
  });

  it("builds a link whose list sits after the #", () => {
    const url = shareUrl(buildSnapshot({ cars }), "https://www.buynotsold.com/");
    expect(url.startsWith("https://www.buynotsold.com/#with=")).toBe(true);
    const hash = url.slice(url.indexOf("#"));
    expect(isShareHash(hash)).toBe(true);
    expect(readShareHash(hash).cars).toHaveLength(2);
  });

  it("treats a broken or tampered link as nothing, never as a crash", () => {
    expect(readShareHash("#with=not-base64!!")).toBeNull();
    expect(readShareHash("#with=abc")).toBeNull();
    expect(decodeSnapshot(encodeSnapshot({ v: 99, c: [{ t: "x" }] }))).toBeNull();
    expect(decodeSnapshot(encodeSnapshot({ v: 1, c: [], d: [] }))).toBeNull();
    expect(decodeSnapshot("A".repeat(20000))).toBeNull();
    expect(isShareHash("#ds-main")).toBe(false);
    const evil = decodeSnapshot(encodeSnapshot({ v: 1, pr: 1, c: [{ t: "<img src=x onerror=alert(1)>".repeat(5), p: -5, mi: "lots", u: "data:text/html,hi", mpg: ["a", 3] }], d: [{ t: "Car", s: 99, g: ["comfy", 7] }] }));
    expect(evil.cars[0].title.length).toBeLessThanOrEqual(80);
    expect(evil.cars[0]).toMatchObject({ price: null, miles: null, url: null, mpg: null });
    expect(evil.drives[0]).toMatchObject({ stars: 0, tags: ["comfy"] });
  });

  it("writes the messages in plain words", () => {
    expect(shareMessage(buildSnapshot({ cars, drives }))).toBe("Help me pick? Here are the 2 cars I'm looking at and 1 I test drove. No app or account needed.");
    expect(pickMessage("2021 Honda CR-V EX", "  safer  ")).toBe("My pick: 2021 Honda CR-V EX.\nWhy: safer");
  });

  it("keeps the shared list out of analytics", () => {
    const ev = stripHashes({ properties: { $current_url: "https://www.buynotsold.com/#with=abc", $referrer: "https://x.com/#with=abc", kind: "a#b" }, $set: { $initial_current_url: "https://www.buynotsold.com/#with=abc" } });
    expect(ev.properties.$current_url).toBe("https://www.buynotsold.com/");
    expect(ev.properties.$referrer).toBe("https://x.com/");
    expect(ev.properties.kind).toBe("a#b");
    expect(ev.$set.$initial_current_url).toBe("https://www.buynotsold.com/");
  });
});
