import { describe, it, expect } from "vitest";
import {
  aaaClass, AAA_2026, valueFromMarket, ownValue, valueLine, energyPerYear, depreciationPerYear,
  runningPerYear, compareTable, score, needsStats, researchLinks, sideBySideUrl, equity, equityLine,
} from "../../src/data/compare.js";
import { toOwnedItem, loanAmount } from "../../src/data/owned.js";

const camry = toOwnedItem({
  year: 2016, make: "Toyota", model: "Camry", epaId: "36700", mpgCity: 25, mpgHwy: 35, mpgComb: 28,
  powertrain: "Gas", sizeClass: "Midsize Cars", seats: 5, passengerVol: 102, cargoVol: 15,
  safety: { overall: 5, front: 4, side: 5, rollover: 4, recalls: 3, complaints: 410 }, upkeep: { perYear: 580, known: true, age: 10 },
}, { miles: 98000 });
const owned = { ...camry, value: { source: "market", mid: 11500, low: 9800, high: 13900, count: 18, at: 1 } };

const rav4 = {
  id: "r1", title: "2024 Toyota RAV4 Hybrid XLE", year: 2024, make: "Toyota", model: "RAV4 Hybrid", price: 33500, miles: 12000,
  stats: { at: 1, mpgComb: 39, powertrain: "Hybrid", sizeClass: "Small Sport Utility Vehicle 4WD", seats: 5, epaId: "47001",
    safety: { overall: 5, front: 4, side: 5, rollover: 4, recalls: 1, complaints: 60 }, upkeep: { perYear: 440, known: true, age: 2 } },
};
const ev = {
  id: "e1", title: "2025 Tesla Model 3", year: 2025, make: "Tesla", model: "Model 3", price: 38000,
  stats: { at: 1, powertrain: "Electric", evRange: 363, epaFuelCostYear: 600, sizeClass: "Midsize Cars", upkeep: { perYear: 650 } },
};

describe("AAA class", () => {
  it("maps EPA size classes to AAA's", () => {
    expect(aaaClass(camry)).toBe("mediumSedan");
    expect(aaaClass(rav4)).toBe("compactSuv");
    expect(aaaClass({ stats: { sizeClass: "Standard Pickup Trucks 4WD" } })).toBe("halfTonPickup");
    expect(aaaClass({ stats: { sizeClass: "Small Pickup Trucks 2WD" } })).toBe("midsizePickup");
    expect(aaaClass({ stats: { sizeClass: "Standard Sport Utility Vehicle 4WD" } })).toBe("mediumSuv");
    expect(aaaClass({ stats: { sizeClass: "Compact Cars" } })).toBe("smallSedan");
  });
  it("falls back to body type, then the all-vehicle average", () => {
    expect(aaaClass({ bodyType: "SUV" })).toBe("compactSuv");
    expect(aaaClass({ bodyType: "Pickup" })).toBe("halfTonPickup");
    expect(aaaClass({})).toBe("average");
  });
  it("carries AAA 2026's published numbers", () => {
    expect(AAA_2026.mediumSedan).toMatchObject({ insurance: 1788, depreciation: 3664 });
    expect(AAA_2026.average).toMatchObject({ insurance: 2098, depreciation: 4422 });
  });
});

describe("what your car is worth", () => {
  it("only trusts a market answer with real listings behind it", () => {
    expect(valueFromMarket({ source: "none", note: "x" })).toBe(null);
    expect(valueFromMarket(null)).toBe(null);
    expect(valueFromMarket({ source: "live", median: 11500, low: 9800, high: 13900, count: 18 }, 5))
      .toEqual({ source: "market", mid: 11500, low: 9800, high: 13900, count: 18, milesWidened: false, trimWidened: false, at: 5 });
  });
  it("takes the buyer's own number, and refuses zero", () => {
    expect(ownValue("12,000".replace(",", ""), 1)).toEqual({ source: "mine", mid: 12000, at: 1 });
    expect(ownValue(0)).toBe(null);
  });
  it("says where the number came from, and that trade offers run lower", () => {
    expect(valueLine(owned.value)).toMatch(/18 similar listings near you.*Dealers offer less on trade/);
    expect(valueLine({ source: "mine", mid: 1 })).toBe("Your number");
    expect(valueLine({ ...owned.value, milesWidened: true })).toMatch(/any mileage/);
  });
});

describe("yearly costs", () => {
  it("uses EPA's yearly cost for electric cars, scaled to the buyer's miles", () => {
    expect(energyPerYear(ev, 3.5, 15000)).toBe(600);
    expect(energyPerYear(ev, 3.5, 7500)).toBe(300);
    expect(energyPerYear(camry, 3.5, 12000)).toBe(Math.round((12000 / 28) * 3.5));
  });
  it("gives value lost only for cars two model years old or newer", () => {
    expect(depreciationPerYear(rav4, 2026)).toBe(AAA_2026.compactSuv.depreciation);
    expect(depreciationPerYear(camry, 2026)).toBe(null);
  });
  it("won't total a running cost with a piece missing", () => {
    expect(runningPerYear(camry, 3.5, 12000)).toBe(Math.round((12000 / 28) * 3.5) + 580 + 1788);
    expect(runningPerYear(camry, null, 12000)).toBe(null);
    expect(runningPerYear({ id: "x", stats: { mpgComb: 30 } }, 3.5)).toBe(null);
  });
});

describe("the comparison table", () => {
  const sections = compareTable(owned, [rav4, ev], { gasPrice: 3.5, nowYear: 2026 });
  const find = (label) => sections.flatMap((s) => s.rows).find((r) => r.label === label);

  it("puts your car first and its value in the price row", () => {
    const r = find("Price / worth today");
    expect(r.cells.map((c) => c.text)).toEqual(["$11,500", "$33,500", "$38,000"]);
  });
  it("works out the cost to switch from what yours is worth", () => {
    const r = find("Cost to switch");
    expect(r.cells.map((c) => c.n)).toEqual([null, 22000, 26500]);
  });
  it("spells out each car's difference from yours, colored by which way is better", () => {
    const gas = find("Gas or charging");
    const mine = Math.round((12000 / 28) * 3.5);
    expect(gas.cells[0].diff).toBe(null);
    expect(gas.cells[1].diff).toEqual({ text: `−$${(mine - Math.round((12000 / 39) * 3.5)).toLocaleString()}/yr`, good: true });
    const ins = find("Insurance (about)");
    expect(ins.cells[1].diff.good).toBe(false);
    const comp = find("Owner complaints");
    expect(comp.cells[1].diff).toEqual({ text: "−350", good: true });
  });
  it("marks one best value, and nothing on a tie", () => {
    const comp = find("Owner complaints");
    expect(comp.cells.map((c) => c.best)).toEqual([false, true, false]);
    const overall = find("Overall crash rating");
    expect(overall.cells.some((c) => c.best)).toBe(false);
  });
  it("drops rows nobody has data for, and never prints undefined or NaN", () => {
    expect(find("Lane departure warning")).toBeUndefined();
    const text = JSON.stringify(sections);
    expect(text).not.toMatch(/undefined|NaN/);
  });
  it("leaves cost to switch blank until your car has a value", () => {
    const s = compareTable(camry, [rav4], { gasPrice: 3.5 });
    const r = s.flatMap((x) => x.rows).find((x) => x.label === "Cost to switch");
    expect(r).toBeUndefined();
  });
  it("compares shopping cars with each other when you own nothing", () => {
    const s = compareTable(null, [rav4, ev], { gasPrice: 3.5 });
    const r = s.flatMap((x) => x.rows).find((x) => x.label === "Price");
    expect(r.cells.map((c) => c.text)).toEqual(["$33,500", "$38,000"]);
    expect(r.cells.every((c) => c.diff === null)).toBe(true);
  });
  it("scores 'same' when the difference rounds to zero", () => {
    const r = score({ label: "x", better: "lower", delta: String, cells: [{ text: "1", n: 1 }, { text: "1", n: 1 }] }, true);
    expect(r.cells[1].diff).toEqual({ text: "same", good: null });
  });
});

describe("research the rest", () => {
  it("lists only shopping cars still missing stats", () => {
    expect(needsStats([owned, rav4, { id: "z", title: "z" }]).map((c) => c.id)).toEqual(["z"]);
  });
  it("builds per-car IIHS and NHTSA links", () => {
    const [iihs, nhtsa] = researchLinks(rav4);
    expect(iihs.url).toBe("https://www.iihs.org/ratings/vehicle/toyota/rav4/2024");
    expect(nhtsa.url).toBe("https://www.nhtsa.gov/vehicle/2024/TOYOTA/RAV4");
  });
  it("links EPA's side-by-side only with two or more EPA ids", () => {
    expect(sideBySideUrl([owned, rav4])).toBe("https://www.fueleconomy.gov/feg/Find.do?action=sbs&id=36700&id=47001");
    expect(sideBySideUrl([owned, ev])).toBe(null);
  });
});

describe("the loan on your car", () => {
  it("reads a payoff: blank is unknown, 0 is paid off", () => {
    expect(loanAmount("")).toBe(null);
    expect(loanAmount(undefined)).toBe(null);
    expect(loanAmount("0")).toBe(0);
    expect(loanAmount("8250")).toBe(8250);
    expect(loanAmount(-5)).toBe(null);
    expect(toOwnedItem({ year: 2016, make: "Toyota", model: "Camry" }, { loanPayoff: "6000" }).loanPayoff).toBe(6000);
    expect(toOwnedItem({ year: 2016, make: "Toyota", model: "Camry" }).loanPayoff).toBe(null);
  });
  it("works out equity only when both numbers are known", () => {
    expect(equity(owned)).toBe(null);
    expect(equity({ ...owned, loanPayoff: 0 })).toBe(11500);
    expect(equity({ ...owned, loanPayoff: 14000 })).toBe(-2500);
    expect(equity({ ...camry, loanPayoff: 4000 })).toBe(null);
  });
  it("says plainly when you're underwater", () => {
    expect(equityLine({ ...owned, loanPayoff: 14000 })).toMatchObject({ tone: "bad" });
    expect(equityLine({ ...owned, loanPayoff: 14000 }).text).toMatch(/Underwater by about \$2,500/);
    expect(equityLine({ ...owned, loanPayoff: 0 })).toMatchObject({ tone: "good", text: expect.stringMatching(/Paid off/) });
    expect(equityLine({ ...owned, loanPayoff: 4000 }).text).toMatch(/\$7,500 toward your next car/);
    expect(equityLine(owned)).toBe(null);
  });
  it("uses equity, not value, for the cost to switch once the loan is known", () => {
    const rows = (base) => compareTable(base, [rav4], { gasPrice: 3.5 }).flatMap((x) => x.rows);
    const under = rows({ ...owned, loanPayoff: 14000 });
    expect(under.find((r) => r.label === "Cost to switch").cells[1].n).toBe(33500 + 2500);
    expect(under.find((r) => r.label === "Your equity").cells[0].text).toBe("−$2,500");
    expect(under.find((r) => r.label === "Left on the loan").cells[0].text).toBe("$14,000");
    const paid = rows({ ...owned, loanPayoff: 0 });
    expect(paid.find((r) => r.label === "Left on the loan")).toBeUndefined();
    expect(paid.find((r) => r.label === "Cost to switch").cells[1].n).toBe(22000);
  });
});
