/* Your car vs. what you're shopping.

   The car you own is the baseline: what it's worth today, what it costs
   to keep a year, how safe and how big it is. Every car on the shopping
   list is read against it, row by row, with the difference spelled out.

   Sources, all labeled where they show:
   - Worth today: asking prices of similar listings near you (MarketCheck,
     within 20k miles of yours), or a number the buyer typed in.
   - Gas: EPA mpg at the local price; electric uses EPA's own yearly cost.
   - Repairs: RepairPal brand average, scaled for age (vehicle-stats).
   - Insurance and value lost: AAA "Your Driving Costs" 2026, by vehicle
     class. National averages for a full-coverage adult driver; they're
     the same for every car in a class, so they say "about", never "yours".
   - Safety: NHTSA 5-Star ratings, recalls and owner complaints.
   - Size: EPA size class and interior volume, NHTSA seats and body. */

import { statsFor, mpgOf, fuelPerYear, TYPICAL_MILES } from "./owned.js";

/* AAA Your Driving Costs 2026 (released Sept 15, 2026), new vehicles,
   15,000 miles a year over five years. Insurance is full coverage for a
   driver under 65 with 6+ years of driving and no accidents.
   newsroom.aaa.com/wp-content/uploads/2026/09/8-YDC-Brochure_2026-1.pdf */
export const AAA_SOURCE = {
  name: "AAA Your Driving Costs 2026",
  url: "https://newsroom.aaa.com/2026/09/aaa-new-vehicle-ownership-costs-hit-12863-annually/",
};
export const AAA_2026 = {
  smallSedan: { label: "small sedan", insurance: 1623, depreciation: 2745 },
  mediumSedan: { label: "medium sedan", insurance: 1788, depreciation: 3664 },
  compactSuv: { label: "compact SUV", insurance: 2294, depreciation: 3998 },
  mediumSuv: { label: "medium SUV", insurance: 2469, depreciation: 4913 },
  midsizePickup: { label: "midsize pickup", insurance: 1867, depreciation: 4040 },
  halfTonPickup: { label: "half-ton pickup", insurance: 2134, depreciation: 6248 },
  average: { label: "all new vehicles", insurance: 2098, depreciation: 4422 },
};

/* EPA size class (or a listing's body type) → AAA's class. */
export function aaaClass(car) {
  const s = statsFor(car);
  const v = String(s.sizeClass || "").toLowerCase();
  const body = String(s.body || car?.bodyType || "").toLowerCase();
  if (v.includes("standard pickup")) return "halfTonPickup";
  if (v.includes("small pickup")) return "midsizePickup";
  if (v.includes("small sport utility")) return "compactSuv";
  if (v.includes("sport utility") || v.includes("minivan") || v.includes("van")) return "mediumSuv";
  if (/minicompact|subcompact|compact|two seater/.test(v)) return "smallSedan";
  if (/midsize|large|station wagon/.test(v)) return "mediumSedan";
  if (/pickup|truck/.test(body)) return "halfTonPickup";
  if (/suv|sport utility|crossover|multipurpose/.test(body)) return "compactSuv";
  if (/minivan|van/.test(body)) return "mediumSuv";
  if (/sedan|hatch|coupe|wagon|convertible/.test(body)) return "mediumSedan";
  return "average";
}

/* ── What your car is worth ── */

/* A market answer becomes a value only when it has real listings behind
   it. Asking prices run above what a dealer pays on trade, and we say so
   on screen rather than inventing a discount. */
export function valueFromMarket(m, now = Date.now()) {
  if (!m || !m.median || !(m.source === "live" || m.source === "snapshot")) return null;
  return {
    source: "market", mid: m.median, low: m.low ?? null, high: m.high ?? null,
    count: m.count ?? null, milesWidened: Boolean(m.milesWidened), trimWidened: Boolean(m.trimWidened), at: now,
  };
}

export function ownValue(amount, now = Date.now()) {
  const n = Math.round(Number(amount));
  return n > 0 ? { source: "mine", mid: n, at: now } : null;
}

/* Equity: what it's worth minus what's left on the loan. Negative means
   underwater, and that gap follows you into the next loan if you trade.
   Null until we know both numbers (a paid-off car has loanPayoff 0). */
export function equity(car) {
  const mid = car?.value?.mid;
  const owe = car?.loanPayoff;
  if (!mid || owe == null) return null;
  return mid - owe;
}

export function equityLine(car) {
  const e = equity(car);
  if (e == null) return null;
  if (car.loanPayoff === 0) return { tone: "good", text: "Paid off, so all of it goes toward your next car." };
  if (e > 0) return { tone: "good", text: `About $${e.toLocaleString()} toward your next car after the loan is paid.` };
  if (e === 0) return { tone: "neutral", text: "Even: selling it would just pay off the loan." };
  return { tone: "bad", text: `Underwater by about $${(-e).toLocaleString()}. Trade it now and that gets added to your next loan. Ask for it in writing, line by line.` };
}

export function valueLine(v) {
  if (!v?.mid) return null;
  if (v.source === "mine") return "Your number";
  const n = v.count ? `${v.count.toLocaleString()} similar listing${v.count === 1 ? "" : "s"} near you` : "similar listings near you";
  return `Asking prices of ${n}${v.milesWidened ? " (any mileage)" : ""}. Dealers offer less on trade.`;
}

/* ── The rows ── */

const money = (n) => `$${Math.round(n).toLocaleString()}`;
const age = (car, nowYear) => Math.max(0, nowYear - Number(car.year || nowYear));

/* Yearly gas (or charging) at the buyer's miles. EPA's own yearly cost
   for electric cars, scaled from its 15,000-mile assumption. */
export function energyPerYear(car, gasPrice, miles = TYPICAL_MILES) {
  const s = statsFor(car);
  if (s.powertrain === "Electric") return s.epaFuelCostYear ? Math.round((s.epaFuelCostYear * miles) / 15000) : null;
  return fuelPerYear(car, gasPrice, miles);
}

export function insurancePerYear(car) {
  return AAA_2026[aaaClass(car)].insurance;
}

/* AAA's figure is for a new car's first five years. A used car loses
   less, and we have no honest number for it, so only cars two model
   years old or newer get one. */
export function depreciationPerYear(car, nowYear = new Date().getFullYear()) {
  return age(car, nowYear) <= 2 ? AAA_2026[aaaClass(car)].depreciation : null;
}

/* Gas + repairs + insurance: what it costs to keep driving it, before
   any payment. Null if any piece is missing, rather than a low total. */
export function runningPerYear(car, gasPrice, miles) {
  const e = energyPerYear(car, gasPrice, miles);
  const r = statsFor(car).upkeep?.perYear;
  if (e == null || !r) return null;
  return e + r + insurancePerYear(car);
}

const stars = (n) => (n ? `${n} of 5` : null);
const yesNo = (v) => (v ? String(v) : null);

/* A row: label, one cell per car (base first), which way is better, and
   a note naming the source. cell = { text, n } where n is the number we
   compare on (null when the row isn't numeric or the value is missing). */
function row(label, cars, get, { better = null, note = null, fmt = (x) => String(x), delta = null } = {}) {
  const cells = cars.map((c, i) => {
    const v = get(c, i);
    if (v == null || v === "") return { text: "—", n: null };
    return typeof v === "number" ? { text: fmt(v), n: v } : { text: String(v), n: null };
  });
  return { label, cells, better, note, delta };
}

/* Mark the best number in a row and spell out each car's difference
   from the base (cars[0]). Ties for best mark nothing. */
export function score(r, hasBase) {
  const ns = r.cells.map((c) => c.n);
  const known = ns.filter((n) => n != null);
  let best = null;
  if (r.better && known.length > 1) {
    const pick = r.better === "lower" ? Math.min(...known) : Math.max(...known);
    if (ns.filter((n) => n === pick).length === 1) best = ns.indexOf(pick);
  }
  const base = hasBase ? ns[0] : null;
  const cells = r.cells.map((c, i) => {
    let diff = null;
    if (hasBase && i > 0 && base != null && c.n != null && r.delta) {
      const d = c.n - base;
      if (Math.round(d) !== 0) {
        const good = r.better ? (r.better === "lower" ? d < 0 : d > 0) : null;
        diff = { text: `${d > 0 ? "+" : "−"}${r.delta(Math.abs(d))}`, good };
      } else diff = { text: "same", good: null };
    }
    return { ...c, best: i === best, diff };
  });
  return { ...r, cells };
}

export function compareTable(base, shopping = [], { gasPrice = null, gasLabel = "", miles = TYPICAL_MILES, nowYear = new Date().getFullYear() } = {}) {
  const cars = [...(base ? [base] : []), ...shopping];
  const isBase = (i) => Boolean(base) && i === 0;
  const m = (car) => car.milesPerYear || miles;
  const perYear = (x) => `${money(x)}/yr`;

  const cost = [
    row(base ? "Price / worth today" : "Price", cars, (c, i) => (isBase(i) ? c.value?.mid ?? null : c.price || null), {
      fmt: money, note: base ? "Yours: what similar ones are listed for near you" : null,
    }),
    ...(base && base.loanPayoff > 0 ? [row("Left on the loan", cars, (c, i) => (isBase(i) ? base.loanPayoff : null), { fmt: money })] : []),
    ...(base && equity(base) != null ? [row("Your equity", cars, (c, i) => (isBase(i) ? equity(base) : null), {
      fmt: (x) => (x < 0 ? `−${money(-x)}` : money(x)), note: "Worth today minus the loan payoff",
    })] : []),
    ...(base ? [row("Cost to switch", cars, (c, i) => {
      if (isBase(i) || !c.price) return null;
      const e = equity(base);
      return e != null ? c.price - e : base.value?.mid ? c.price - base.value.mid : null;
    }, {
      fmt: money, better: "lower",
      note: equity(base) != null ? "Price minus your equity, before tax and fees" : "Price minus what yours is worth, before tax and fees. Add your loan payoff for the real number",
    })] : []),
    row("Gas or charging", cars, (c) => energyPerYear(c, gasPrice, m(c)), {
      fmt: perYear, better: "lower", delta: perYear,
      note: gasPrice ? `EPA mpg at $${gasPrice.toFixed(2)}/gal${gasLabel ? `, ${gasLabel}` : ""}` : "EPA mpg; set your ZIP for local gas",
    }),
    row("Repairs and upkeep", cars, (c) => statsFor(c).upkeep?.perYear ?? null, {
      fmt: perYear, better: "lower", delta: perYear, note: "RepairPal brand average, adjusted for age",
    }),
    row("Insurance (about)", cars, (c) => insurancePerYear(c), {
      fmt: perYear, better: "lower", delta: perYear,
      note: "AAA 2026 national average for the class, adult driver. A teen driver pays far more: get quotes",
    }),
    row("Value lost a year", cars, (c) => depreciationPerYear(c, nowYear), {
      fmt: perYear, better: "lower", delta: perYear,
      note: "AAA 2026, new cars over 5 years. Older cars lose less; we leave them blank rather than guess",
    }),
    row("Running cost, 5 years", cars, (c) => { const r = runningPerYear(c, gasPrice, m(c)); return r == null ? null : r * 5; }, {
      fmt: money, better: "lower", delta: money, note: "Gas + repairs + insurance, before any payment",
    }),
  ];

  const safety = [
    row("Overall crash rating", cars, (c) => statsFor(c).safety?.overall ?? (statsFor(c).safety ? "Not rated" : null), { fmt: stars, better: "higher", note: "NHTSA 5-Star" }),
    row("Front crash", cars, (c) => statsFor(c).safety?.front ?? null, { fmt: stars, better: "higher" }),
    row("Side crash", cars, (c) => statsFor(c).safety?.side ?? null, { fmt: stars, better: "higher" }),
    row("Rollover", cars, (c) => statsFor(c).safety?.rollover ?? null, { fmt: stars, better: "higher" }),
    row("Recalls", cars, (c) => statsFor(c).safety?.recalls ?? null, { better: "lower", delta: String, note: "Check any car's VIN at nhtsa.gov/recalls" }),
    row("Owner complaints", cars, (c) => statsFor(c).safety?.complaints ?? null, { better: "lower", delta: String, note: "Filed with NHTSA for that model year; unverified" }),
    row("Forward collision warning", cars, (c) => yesNo(statsFor(c).safety?.forwardCollisionWarning)),
    row("Lane departure warning", cars, (c) => yesNo(statsFor(c).safety?.laneDepartureWarning)),
  ];

  const size = [
    row("Size class", cars, (c) => statsFor(c).sizeClass || c.bodyType || null),
    row("Seats", cars, (c) => statsFor(c).seats ?? null, { better: "higher", delta: String }),
    row("Passenger room", cars, (c) => statsFor(c).passengerVol ?? null, { fmt: (x) => `${x} cu ft`, better: "higher", delta: (x) => `${x} cu ft`, note: "EPA; not published for SUVs, trucks or vans" }),
    row("Cargo room", cars, (c) => statsFor(c).cargoVol ?? null, { fmt: (x) => `${x} cu ft`, better: "higher", delta: (x) => `${x} cu ft` }),
    row("Body", cars, (c) => statsFor(c).body || null),
    row("Drive", cars, (c) => statsFor(c).drive || null),
  ];

  const features = [
    row("Powertrain", cars, (c) => statsFor(c).powertrain || null),
    row("Fuel economy", cars, (c) => (statsFor(c).powertrain === "Electric" ? null : mpgOf(c)), { fmt: (x) => `${x} mpg`, better: "higher", delta: (x) => `${x} mpg` }),
    row("Electric range", cars, (c) => statsFor(c).evRange ?? null, { fmt: (x) => `${x} mi`, better: "higher", delta: (x) => `${x} mi` }),
    row("Engine", cars, (c) => statsFor(c).engine || null),
    row("Model year", cars, (c) => Number(c.year) || null, { better: "higher", delta: (x) => `${x} yr` }),
    row("Miles on it", cars, (c) => (c.miles > 0 ? c.miles : null), { fmt: (x) => `${x.toLocaleString()} mi`, better: "lower", delta: (x) => `${x.toLocaleString()} mi` }),
  ];

  const hasBase = Boolean(base);
  /* A row nobody has a value for is noise. */
  const keep = (rows) => rows.filter((r) => r.cells.some((c) => c.text !== "—")).map((r) => score(r, hasBase));
  return [
    { key: "cost", title: "What it costs", rows: keep(cost) },
    { key: "safety", title: "Safety and reliability", rows: keep(safety) },
    { key: "size", title: "Size and space", rows: keep(size) },
    { key: "features", title: "Features", rows: keep(features) },
  ].filter((s) => s.rows.length);
}

/* Cars whose stats we haven't looked up yet. */
export const needsStats = (cars) => cars.filter((c) => !c.owned && !c.stats?.at);

/* ── Research the rest ──
   What people check that we can't answer from free data, with the place
   to check it. Links are built from the car, so they land on its page. */
const slug = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function researchLinks(car) {
  const out = [];
  if (car.make && car.model && car.year)
    out.push({ k: "iihs", text: "IIHS crash tests and headlight ratings", url: `https://www.iihs.org/ratings/vehicle/${slug(car.make)}/${slug(car.model.split(" ")[0])}/${car.year}` });
  if (car.make && car.model && car.year)
    out.push({ k: "nhtsa", text: "NHTSA recalls and complaints", url: `https://www.nhtsa.gov/vehicle/${car.year}/${encodeURIComponent(String(car.make).toUpperCase())}/${encodeURIComponent(String(car.model).split(" ")[0].toUpperCase())}` });
  return out;
}

export function sideBySideUrl(cars) {
  const ids = cars.map((c) => statsFor(c).epaId).filter(Boolean);
  if (ids.length < 2) return null;
  return `https://www.fueleconomy.gov/feg/Find.do?action=sbs&${ids.slice(0, 4).map((id) => `id=${encodeURIComponent(id)}`).join("&")}`;
}

export const RESEARCH_CHECKLIST = [
  { k: "quotes", t: "Get real insurance quotes", b: "Two or three quotes on your top two cars. Rates swing by model, ZIP and driver, and a teen on the policy can double them." },
  { k: "reliability", t: "Check predicted reliability", b: "Consumer Reports rates reliability by model year from owner surveys (paid). The complaint counts here are a free first look." },
  { k: "tco", t: "Look at five-year cost to own", b: "Edmunds True Cost to Own and KBB 5-Year Cost to Own add financing, taxes and resale for a specific trim." },
  { k: "fit", t: "Bring your real life to the test drive", b: "Car seats, the stroller, the tallest passenger, your garage. Install the seat; don't trust the brochure." },
  { k: "history", t: "Pull a history report on any used car", b: "Carfax or AutoCheck by VIN: accidents, owners, title brands, service records." },
  { k: "inspect", t: "Get a pre-purchase inspection", b: "An independent mechanic, about an hour, before you sign. Any seller who refuses is telling you something." },
];
