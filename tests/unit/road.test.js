import { describe, it, expect } from "vitest";
import {
  LIFE_MOMENTS, momentByKey, seededArchetype, chooseMoment, isSeeded,
  SITUATIONS, situationByKey, situationMoments, SITUATION_SOURCES,
  isFirstVisit, entryRoute, roadChapters, nextChapter, roadPosition,
  recordSessionEnd, HISTORY_CAP, CHAPTER_KEYS,
} from "../../src/data/road.js";
import { ARCHETYPES } from "../../src/data/archetypes.js";
import { mergeStates, pickSynced, hasGuestData } from "../../src/lib/cloud.js";
import { STICKER_LINES, KEPT_PER_DEAL, keptPerDealLabel } from "../../src/components/Brand.jsx";

/* Phase 0 promises: the Road only ever marks a chapter from real state,
   a life moment never overwrites a goal the buyer built, and first-timers
   are the only people who see the brand opening. */

const status = (chs) => Object.fromEntries(chs.map((c) => [c.key, c.status]));

describe("life moments", () => {
  it("offers the six moments from the mockup, in order, plus a new driver", () => {
    expect(LIFE_MOMENTS.map((m) => m.title)).toEqual([
      "Growing family", "First car", "New commute", "Fresh start", "The upgrade", "Mine died", "A new driver",
    ]);
  });

  it("seeds a real archetype wherever it maps, and nothing invented where it doesn't", () => {
    const map = Object.fromEntries(LIFE_MOMENTS.map((m) => [m.key, m.archetype]));
    expect(map).toEqual({ family: "hauler", first: "firstride", commute: "commuter", fresh: null, upgrade: "upgrade", died: null, teen: "firstride" });
    for (const m of LIFE_MOMENTS) if (m.archetype) expect(ARCHETYPES[m.archetype], m.key).toBeTruthy();
  });

  it("never maps Fresh start (new life) to the Fresh Start archetype (underwater)", () => {
    expect(seededArchetype("fresh")).toBeNull();
  });

  it("tags a seeded goal so it can be told apart from a chosen one", () => {
    const a = seededArchetype("family");
    expect(a).toMatchObject({ key: "hauler", name: "Family Hauler", source: "moment" });
    expect(isSeeded(a)).toBe(true);
    expect(isSeeded({ ...ARCHETYPES.hauler, key: "hauler" })).toBe(false);
  });

  it("stores the moment with a timestamp and seeds the goal", () => {
    const r = chooseMoment({ archetype: null }, "family", 1000);
    expect(r.lifeMoment).toEqual({ key: "family", at: 1000 });
    expect(r.archetype.key).toBe("hauler");
  });

  it("never overwrites a goal the buyer confirmed through the questions", () => {
    const mine = { ...ARCHETYPES.enthusiast, key: "enthusiast" };
    const r = chooseMoment({ archetype: mine }, "family", 1);
    expect(r.archetype).toBe(mine);
    expect(r.lifeMoment.key).toBe("family");
  });

  it("replaces a seeded goal, and clears it when the new moment has no mapping", () => {
    const first = chooseMoment({}, "family", 1);
    expect(chooseMoment({ archetype: first.archetype }, "upgrade", 2).archetype.key).toBe("upgrade");
    expect(chooseMoment({ archetype: first.archetype }, "died", 2).archetype).toBeNull();
  });

  it("ignores an unknown moment", () => {
    const a = { ...ARCHETYPES.hauler, key: "hauler" };
    expect(chooseMoment({ archetype: a }, "nope")).toEqual({ lifeMoment: null, archetype: a });
    expect(momentByKey("nope")).toBeNull();
  });
});

describe("situations: the one starting question", () => {
  it("orders replacing, adding, first car: most common first", () => {
    expect(SITUATIONS.map((s) => s.key)).toEqual(["replace", "add", "first"]);
  });

  it("offers 'I already own a car' only on the replacing path", () => {
    expect(SITUATIONS.filter((s) => s.ownsCar).map((s) => s.key)).toEqual(["replace"]);
  });

  it("puts the upgrade first among replacing moments", () => {
    expect(situationByKey("replace").moments[0]).toBe("upgrade");
  });

  it("only lists moments that exist, and covers every moment", () => {
    const used = new Set();
    for (const s of SITUATIONS) {
      expect(situationMoments(s.key).length, s.key).toBe(s.moments.length);
      s.moments.forEach((k) => used.add(k));
    }
    expect([...used].sort()).toEqual(LIFE_MOMENTS.map((m) => m.key).sort());
  });

  it("cites a source for the order", () => {
    expect(SITUATION_SOURCES.length).toBeGreaterThan(0);
    for (const src of SITUATION_SOURCES) expect(src.url).toMatch(/^https:\/\//);
  });

  it("stores the situation with the moment only when the moment belongs to it", () => {
    expect(chooseMoment({}, "upgrade", 5, "replace").lifeMoment).toEqual({ key: "upgrade", at: 5, situation: "replace" });
    expect(chooseMoment({}, "upgrade", 5, "add").lifeMoment).toEqual({ key: "upgrade", at: 5 });
    expect(chooseMoment({}, "teen", 5, "add").archetype.key).toBe("firstride");
  });

  it("situation copy has no em dashes", () => {
    expect(JSON.stringify(SITUATIONS)).not.toContain("\u2014");
  });
});

describe("who sees the brand opening", () => {
  it("shows it on a first visit, even after the app saved its defaults", () => {
    expect(entryRoute({})).toEqual({ screen: "brand" });
    expect(entryRoute({ setup: { zip: "77471" }, cars: [], owned: [], watching: [], archetype: null })).toEqual({ screen: "brand" });
  });

  it("skips it once either button was pressed", () => {
    expect(entryRoute({ brandSeen: true })).toEqual({ screen: "start" });
  });

  it("sends a returning buyer with anything saved to their home, not the brand", () => {
    for (const p of [{ cars: [{ id: "a" }] }, { archetypeKey: "hauler" }, { owned: [{ id: "o" }] }, { watching: ["a"] }, { pass: { active: true } }, { dealHistory: [{ id: "s1" }] }]) {
      expect(isFirstVisit(p), JSON.stringify(p)).toBe(false);
      expect(entryRoute(p).screen).toBe("start");
    }
  });

  it("sends a live dealer session straight back into it", () => {
    expect(entryRoute({ dealerSession: { car: { title: "x" }, rounds: [] }, lifeMoment: { key: "family", at: 1 } }))
      .toEqual({ screen: "app", tab: "dealer", dealView: "live" });
  });

  it("lands someone on the guided road back on the Road", () => {
    expect(entryRoute({ lifeMoment: { key: "first", at: 1 } })).toEqual({ screen: "app", tab: "road" });
    // A stored moment we no longer know is not a road.
    expect(entryRoute({ lifeMoment: { key: "gone", at: 1 }, brandSeen: true })).toEqual({ screen: "start" });
  });
});

describe("chapter status, from real state only", () => {
  const moment = { key: "family", at: 1 };

  it("a brand-new road: Dream it in progress, the rest ahead, Drive it always ahead", () => {
    const chs = roadChapters({ lifeMoment: moment, archetype: seededArchetype("family") });
    expect(chs.map((c) => c.key)).toEqual(CHAPTER_KEYS);
    expect(status(chs)).toEqual({ dream: "in_progress", find: "ahead", fund: "ahead", win: "ahead", drive: "ahead" });
    expect(nextChapter(chs)).toBe("dream");
  });

  it("a moment with no mapping still starts Dream it, and asks for the goal", () => {
    const chs = roadChapters({ lifeMoment: { key: "died", at: 1 }, archetype: null });
    expect(chs[0].status).toBe("in_progress");
    expect(chs[0].cta).toBe("SET YOUR GOAL");
  });

  it("Dream it is done once the goal is the buyer's own, or has made a short list", () => {
    expect(roadChapters({ archetype: { ...ARCHETYPES.hauler, key: "hauler" } })[0].status).toBe("done");
    const seededWithCar = roadChapters({ archetype: seededArchetype("family"), cars: [{ id: "a", title: "2022 Toyota RAV4" }] });
    expect(seededWithCar[0].status).toBe("done");
    expect(seededWithCar[0].milestone).toBe("You turned a feeling into a short list.");
  });

  it("saved cars complete Find it, and the line names the car", () => {
    const chs = roadChapters({ lifeMoment: moment, cars: [{ id: "a", title: "2022 Toyota RAV4 XLE" }, { id: "b", title: "CR-V" }], watching: ["a"] });
    const find = chs.find((c) => c.key === "find");
    expect(find.status).toBe("done");
    expect(find.line).toContain("2022 Toyota RAV4 XLE saved, plus 1 more");
    expect(find.line).toContain("1 price watched");
    expect(find.dest).toEqual({ tab: "garage" });
  });

  it("the default 7.2% is not a pre-approval; a typed rate is", () => {
    const fund = (setup) => roadChapters({ setup }).find((c) => c.key === "fund");
    expect(fund({ apr: 7.2, term: 60 }).status).toBe("ahead");
    expect(fund({ apr: 7.2, budget: 450 }).status).toBe("in_progress");
    expect(fund({ tradeValue: 9000 }).status).toBe("in_progress");
    const done = fund({ apr: 6.4, aprSet: true, budget: 450 });
    expect(done.status).toBe("done");
    expect(done.line).toContain("Pre-approved at 6.4%");
    expect(done.milestone).toBe("Their rate markup can't touch you now.");
  });

  it("a live dealer session puts Win it in progress, links to it, and outranks everything", () => {
    const session = { car: { title: "2021 Honda CR-V EX" }, startedAt: 5, rounds: [{ amount: 21500 }, { amount: 21300 }] };
    const chs = roadChapters({ lifeMoment: moment, dealerSession: session });
    const win = chs.find((c) => c.key === "win");
    expect(win.status).toBe("in_progress");
    expect(win.dest).toEqual({ tab: "dealer", dealView: "live" });
    expect(win.line).toContain("2 numbers logged, latest $21,300");
    expect(nextChapter(chs)).toBe("win");
  });

  it("a decoded quote puts Win it in progress", () => {
    expect(roadChapters({ hasDeal: true }).find((c) => c.key === "win")).toMatchObject({ status: "in_progress", dest: { tab: "dealer", dealView: "decoder" } });
  });

  it("a past visit keeps Win it in progress; buying finishes it", () => {
    const s = { car: { title: "2021 Honda CR-V EX" }, startedAt: 5, rounds: [{ amount: 21500 }] };
    const walked = recordSessionEnd([], s, "walked", 10);
    const w = roadChapters({ dealHistory: walked }).find((c) => c.key === "win");
    expect(w.status).toBe("in_progress");
    expect(w.stLabel).toBe("IN PROGRESS · 1 VISIT LOGGED");
    expect(w.line).toContain("$21,500");
    const bought = recordSessionEnd(walked, { ...s, startedAt: 6 }, "bought", 20);
    expect(roadChapters({ dealHistory: bought }).find((c) => c.key === "win").status).toBe("done");
  });

  it("Drive it is always ahead with no card", () => {
    const everything = roadChapters({
      archetype: { ...ARCHETYPES.hauler, key: "hauler" }, cars: [{ id: "a" }], setup: { apr: 5, aprSet: true },
      dealHistory: [{ id: "s1", outcome: "bought", title: "x" }],
    });
    expect(everything.find((c) => c.key === "drive")).toMatchObject({ status: "ahead", dest: null });
    expect(nextChapter(everything)).toBeNull();
    expect(roadPosition(everything).number).toBe(5);
  });

  it("every chapter with a card names where it goes and how to get there", () => {
    for (const c of roadChapters({ lifeMoment: moment })) {
      if (c.key === "drive") continue;
      expect(c.dest?.tab, c.key).toBeTruthy();
      expect(c.line && c.cta && c.stLabel, c.key).toBeTruthy();
    }
  });

  it("says where you are in words", () => {
    const p = roadPosition(roadChapters({ lifeMoment: moment, archetype: { ...ARCHETYPES.hauler, key: "hauler" }, cars: [{ id: "a" }] }));
    expect(p).toMatchObject({ next: "fund", number: 3 });
    expect(p.sentence).toContain("You're in the third.");
  });

  it("new copy has no em dashes and never renders undefined", () => {
    const states = [
      {}, { lifeMoment: moment }, { hasDeal: true },
      { lifeMoment: { key: "fresh", at: 1 }, cars: [{ id: "x" }], setup: { budget: 300 }, dealerSession: { car: {}, rounds: [] } },
    ];
    for (const st of states) {
      const text = JSON.stringify(roadChapters(st)) + roadPosition(roadChapters(st)).sentence;
      expect(text).not.toMatch(/—|undefined|NaN/);
    }
    const copy = JSON.stringify(LIFE_MOMENTS) + JSON.stringify(STICKER_LINES);
    expect(copy).not.toContain("—");
  });
});

describe("sticker total", () => {
  /* "AVG KEPT PER DECODED DEAL $1,410+" was the mockup's number with no
     data behind it. It stays hidden until it comes from decode data. */
  it("ships with no number, so the row is hidden", () => {
    expect(KEPT_PER_DEAL).toBeNull();
    expect(keptPerDealLabel()).toBeNull();
  });

  it("renders only a real number", () => {
    for (const v of [null, undefined, "", "$1,410+", "1410", NaN, Infinity, 0, -5]) {
      expect(keptPerDealLabel(v)).toBeNull();
    }
    expect(keptPerDealLabel(1410)).toBe("$1,410+");
    expect(keptPerDealLabel(987.6)).toBe("$988+");
  });
});

describe("past sessions", () => {
  it("records the car, outcome and last number, newest last, capped", () => {
    let h = [];
    for (let i = 0; i < HISTORY_CAP + 3; i++) h = recordSessionEnd(h, { car: { title: `car ${i}` }, startedAt: i + 1, rounds: [{ amount: 100 + i }] }, "walked", 1000 + i);
    expect(h).toHaveLength(HISTORY_CAP);
    expect(h[h.length - 1]).toEqual({ id: `s${HISTORY_CAP + 3}`, title: `car ${HISTORY_CAP + 2}`, outcome: "walked", startedAt: HISTORY_CAP + 3, endedAt: 1000 + HISTORY_CAP + 2, rounds: 1, lastAmount: 100 + HISTORY_CAP + 2 });
  });

  it("does nothing without a session", () => {
    expect(recordSessionEnd([{ id: "a" }], null, "walked")).toEqual([{ id: "a" }]);
  });
});

describe("the Road syncs with the account", () => {
  it("carries the life moment and past visits in user_state", () => {
    const s = pickSynced({ lifeMoment: { key: "family", at: 1 }, dealHistory: [{ id: "s1" }], brandSeen: true });
    expect(s).toEqual({ lifeMoment: { key: "family", at: 1 }, dealHistory: [{ id: "s1" }] });
  });

  it("the account's moment wins; a phone-only moment is kept; visits are joined", () => {
    expect(mergeStates({ lifeMoment: { key: "first", at: 1 } }, { lifeMoment: { key: "family", at: 2 } }).lifeMoment.key).toBe("family");
    expect(mergeStates({ lifeMoment: { key: "first", at: 1 } }, {}).lifeMoment.key).toBe("first");
    expect(mergeStates({ dealHistory: [{ id: "a" }, { id: "b" }] }, { dealHistory: [{ id: "b" }, { id: "c" }] }).dealHistory.map((h) => h.id)).toEqual(["b", "c", "a"]);
  });

  it("a guest who only picked a moment still has something to bring in", () => {
    expect(hasGuestData({ lifeMoment: { key: "family", at: 1 } })).toBe(true);
  });
});
