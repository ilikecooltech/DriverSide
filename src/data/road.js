/* Phase 0: the Road. The journey layer over the tools we already have.

   Three things live here, all pure so they can be tested without a
   browser:

     1. The six life moments, and how each one seeds the goal profile
        (the archetype Shop ranks against).
     2. Who sees the brand opening and who goes straight in.
     3. The five chapters, each marked done / in progress / ahead from
        what is actually on the device. Same rule as the Start plan: a
        chapter is never marked done on a guess.

   Strings here say BuyNotSold, like the rest of the app. */

import { ARCHETYPES } from "./archetypes.js";

/* ── 1. Life moments ──────────────────────────────────────────────────

   `archetype` is the goal profile the moment seeds, where the mapping is
   honest. Where it isn't, it's null and the buyer answers the five goal
   questions the first time Shop needs a goal, exactly as today. */
export const LIFE_MOMENTS = [
  { key: "family", title: "Growing family", line: "More seats, more safety, more stuff. The classic.", archetype: "hauler" },
  { key: "first", title: "First car", line: "First deal too. We make sure it goes your way.", archetype: "firstride" },
  { key: "commute", title: "New commute", line: "New job, new miles. Fuel and reliability math matters now.", archetype: "commuter" },
  /* TODO(road): no archetype fits "new city, new life" yet. The existing
     Fresh Start archetype means underwater or cutting costs, and seeding
     it here would tell a buyer who just moved that they're in financial
     trouble. Needs its own goal profile, or a decision to map elsewhere. */
  { key: "fresh", title: "Fresh start", line: "New city, new life, new wheels. Clean slate, smart buy.", archetype: null },
  { key: "upgrade", title: "The upgrade", line: "You earned it. Want it without overpaying for it.", archetype: "upgrade" },
  /* TODO(road): no "fast replacement" archetype exists. The goal quiz
     has a "My car died" answer, but scoreArchetype() doesn't route on it
     alone, so any seed here would be a guess. Candidate for the fast
     path the mockup describes ("No warning, no patience"). */
  { key: "died", title: "Mine died", line: "No warning, no patience. Fast path, full protection.", archetype: null },
  /* A parent adding a car for a new driver. First Ride is the honest
     seed: reliability, insurance in every comparison, all-in cost. */
  { key: "teen", title: "A new driver", line: "Their first car, your rules. Safe, insurable, affordable.", archetype: "firstride" },
];

export const momentByKey = (key) => LIFE_MOMENTS.find((m) => m.key === key) || null;

/* ── 1b. Situations ───────────────────────────────────────────────────

   The one starting question, asked the same way on the front door and
   on the in-app Start screen: which kind of purchase is this? Each
   situation holds the life moments that belong to it.

   Ordered by how common each situation is among real purchases (see
   SITUATION_SOURCES). Replacing a car you have is the large majority,
   so it comes first, and only that path opens with "I already own a
   car": its value is the first useful number a replacing buyer can get,
   before any account or any shopping. */
export const SITUATIONS = [
  {
    key: "replace",
    title: "Replacing my car",
    line: "Upgrading, outgrowing it, or it died. Start with what yours is worth.",
    ownsCar: true,
    moments: ["upgrade", "family", "commute", "died", "fresh"],
  },
  {
    key: "add",
    title: "Adding a car",
    line: "Keeping the one you have: a car for a new driver, or one more for the household.",
    ownsCar: false,
    moments: ["teen", "family", "commute"],
  },
  {
    key: "first",
    title: "My first car",
    line: "First car, first deal. We make sure both go your way.",
    ownsCar: false,
    moments: ["first"],
  },
];

export const situationByKey = (key) => SITUATIONS.find((s) => s.key === key) || null;

/* The moments a situation offers, as full records, in its order. */
export const situationMoments = (key) => (situationByKey(key)?.moments || []).map(momentByKey).filter(Boolean);

/* Where the order comes from. Kept beside the data so the next person to
   reorder it has to argue with a source. */
export const SITUATION_SOURCES = [
  {
    /* Among repeat buyers (the slide excludes first-time buyers): 80%
       disposed of a vehicle (40% traded it in, 12% sold it privately,
       the rest gave, junked, returned or sold it elsewhere); 14% kept
       theirs. Replacing about 80, adding about 14. */
    name: "Cox Automotive, 2025 Car Buyer Journey Study, slide 43 (n=2,344, Sep 2024 to Aug 2025)",
    url: "https://www.coxautoinc.com/retail/wp-content/uploads/sites/20/2026/03/2025-Car-Buyer-Journey-Study.pdf",
  },
  {
    /* 84% of new and 73% of used buyers bought to replace the car they
       were driving. Older, but the same direction. */
    name: "Cox Automotive / Autotrader re-purchaser white paper (2015 survey, n=38,169)",
    url: "https://www.coxautoinc.com/wp-content/uploads/2017/08/15-q4-178-re-purchaserWhitePaper-v8.pdf",
  },
  {
    /* 49% of new and 31% of used transactions include a trade-in. */
    name: "Edmunds Q1 2024 trade-in data, via Tradepending 2025 trade-in report",
    url: "https://tradepending.com/blog/blog-2025-automotive-trade-in-market-statistics-dealers/",
  },
];
/* TODO(research): none of these gives the first-time buyers' share of all
   purchases (Cox leaves them out of the base above). First car sits last
   as the least common of the three until a source says otherwise. */

/* The goal a moment seeds, tagged so we know it was seeded rather than
   chosen. A seeded goal can be replaced by the next moment; a goal the
   buyer confirmed through the five questions never is. */
export function seededArchetype(momentKey) {
  const k = momentByKey(momentKey)?.archetype;
  if (!k || !ARCHETYPES[k]) return null;
  return { ...ARCHETYPES[k], key: k, source: "moment" };
}

export const isSeeded = (archetype) => Boolean(archetype && archetype.source === "moment");

/* Picking a moment: what gets stored, and what the goal becomes.
   Returns { lifeMoment, archetype }. */
export function chooseMoment({ archetype = null } = {}, momentKey, now = Date.now(), situationKey = null) {
  const m = momentByKey(momentKey);
  if (!m) return { lifeMoment: null, archetype };
  const lifeMoment = { key: m.key, at: now };
  /* Which situation it was picked under, when it fits that situation. */
  if (situationByKey(situationKey)?.moments.includes(m.key)) lifeMoment.situation = situationKey;
  /* Never overwrite a goal the buyer built themselves. */
  if (archetype && !isSeeded(archetype)) return { lifeMoment, archetype };
  return { lifeMoment, archetype: seededArchetype(m.key) };
}

/* ── 2. Who sees what on arrival ──────────────────────────────────────

   The brand opening is for someone who has never been here. Anyone with
   anything on the device is a returning buyer and goes to their home;
   anyone with a live dealer session goes straight back into it, because
   they are probably standing at a desk right now. */
export function isFirstVisit(p = {}) {
  if (!p || typeof p !== "object") return true;
  return !(
    p.brandSeen ||
    p.lifeMoment ||
    p.archetypeKey ||
    p.dealerSession ||
    p.pass ||
    p.hasPass ||
    p.cars?.length ||
    p.owned?.length ||
    p.watching?.length ||
    p.dealHistory?.length ||
    p.testDrives?.length
  );
}

/* { screen: "app", tab, dealView? } enters the app as a guest at once;
   { screen: "brand" } or { screen: "start" } shows that front door. */
export function entryRoute(p = {}) {
  if (p?.dealerSession) return { screen: "app", tab: "dealer", dealView: "live" };
  if (p?.lifeMoment && momentByKey(p.lifeMoment.key)) return { screen: "app", tab: "road" };
  return isFirstVisit(p) ? { screen: "brand" } : { screen: "start" };
}

/* ── 3. The five chapters ─────────────────────────────────────────── */

export const CHAPTER_KEYS = ["dream", "find", "fund", "win", "drive"];
const ORDINALS = ["first", "second", "third", "fourth", "fifth"];
const money = (n) => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/* Past dealer sessions, newest last. Recorded when a session ends so the
   Road can say a visit happened after the live session is gone. */
export const HISTORY_CAP = 10;
export function recordSessionEnd(history = [], session, outcome, now = Date.now()) {
  const list = Array.isArray(history) ? history : [];
  if (!session) return list;
  const rounds = session.rounds || [];
  const entry = {
    id: `s${session.startedAt || now}`,
    title: session.car?.title || "",
    outcome: ["bought", "walked", "later"].includes(outcome) ? outcome : "later",
    startedAt: session.startedAt || null,
    endedAt: now,
    rounds: rounds.length,
    lastAmount: rounds.length ? rounds[rounds.length - 1].amount : null,
  };
  return [...list.filter((h) => h.id !== entry.id), entry].slice(-HISTORY_CAP);
}

/* Each chapter: { key, title, feel, status, stLabel, line, milestone,
   cta, nextLine, dest }. `status` is "done" | "in_progress" | "ahead".
   Inputs are the same values App already holds. */
export function roadChapters({
  lifeMoment = null,
  archetype = null,
  cars = [],
  watching = [],
  setup = {},
  dealerSession = null,
  dealHistory = [],
  hasDeal = false,
} = {}) {
  const moment = momentByKey(lifeMoment?.key);
  const carList = Array.isArray(cars) ? cars : [];
  const watchCount = Array.isArray(watching) ? watching.length : 0;
  const history = Array.isArray(dealHistory) ? dealHistory : [];

  /* Dream it: Shop and goal matching. Done once the goal is the buyer's
     own (confirmed through the questions) or has produced a short list. */
  const goal = archetype?.key && ARCHETYPES[archetype.key] ? { ...ARCHETYPES[archetype.key], key: archetype.key } : null;
  const goalConfirmed = Boolean(goal && !isSeeded(archetype));
  const dreamDone = Boolean(goal && (goalConfirmed || carList.length > 0));
  const dream = {
    key: "dream",
    title: "Dream it",
    feel: moment?.key === "family"
      ? "From “we need more room” to a short list that fits your life."
      : "From a feeling to a short list that fits your life.",
    status: dreamDone ? "done" : goal || moment ? "in_progress" : "ahead",
    dest: { tab: "shop", needsGoal: true },
  };
  if (dreamDone) {
    dream.line = `${goal.name} profile built. Shop ranks every live car by your life: ${goal.opts.slice(0, 3).join(", ").toLowerCase()}.`;
    dream.milestone = carList.length ? "You turned a feeling into a short list." : null;
    dream.cta = "OPEN SHOP";
    dream.nextLine = "SAVE THE ONES THAT FIT";
  } else if (goal) {
    dream.line = `Starting from ${goal.name}, read from “${moment?.title || "your answers"}.” See live cars ranked by what your life needs now.`;
    dream.cta = "SEE CARS THAT FIT";
    dream.nextLine = "SEE WHAT FITS, SAVE A FEW";
  } else {
    dream.line = "Five quick taps turn what's changing into a goal. Then every live car gets ranked by your life.";
    dream.cta = "SET YOUR GOAL";
    dream.nextLine = "FIVE TAPS, THEN SHOP";
  }

  /* Find it: saved cars (the Garage), plus price watch. */
  const find = {
    key: "find",
    title: "Find it",
    feel: "The one, plus the Plan B that makes “the one” cheaper.",
    status: carList.length ? "done" : "ahead",
    dest: { tab: "garage" },
    cta: "OPEN GARAGE",
  };
  if (carList.length) {
    const top = carList[0];
    const name = top?.title || [top?.year, top?.make, top?.model].filter(Boolean).join(" ") || "A car";
    const more = carList.length - 1;
    find.line = `${name} saved${more ? `, plus ${plural(more, "more")}` : ""}.` +
      (watchCount
        ? ` ${plural(watchCount, "price")} watched. Time is working for you while you sleep.`
        : " Watch a price and time works for you while you sleep.");
    find.nextLine = "WATCH A PRICE, ADD A PLAN B";
  } else {
    find.line = "Nothing saved yet. Save the one from Shop, or paste a link from any site.";
    find.nextLine = "SAVE THE ONE, THEN A PLAN B";
  }

  /* Fund it: a pre-approval, or the finance inputs that lead to one.
     `aprSet` is true only once the buyer typed their own rate; the 7.2%
     default is a placeholder, not a pre-approval. */
  const rate = setup?.aprSet && Number(setup.apr) > 0 ? Number(setup.apr) : null;
  const budget = Number(setup?.budget) > 0 ? Number(setup.budget) : null;
  const started = Boolean(budget || Number(setup?.down) > 0 || Number(setup?.tradeValue) > 0 || Number(setup?.tradePayoff) > 0);
  const fund = {
    key: "fund",
    title: "Fund it",
    feel: "Walk in with your own money. It changes how the room treats you.",
    status: rate ? "done" : started ? "in_progress" : "ahead",
    dest: { tab: "tools", toolsCalc: "rates" },
  };
  if (rate) {
    fund.line = `Pre-approved at ${rate}%.${budget ? ` Budget set at ${money(budget)}/mo.` : ""} Dealers have to beat it.`;
    fund.milestone = "Their rate markup can't touch you now.";
    fund.cta = "OPEN TOOLS";
    fund.nextLine = "CHECK THE MATH";
  } else if (started) {
    fund.line = `${budget ? `Budget set at ${money(budget)}/mo.` : "Your numbers are started."} Add a pre-approval rate and their markup has nothing to work with.`;
    fund.cta = "ADD YOUR RATE";
    fund.nextLine = "ADD YOUR PRE-APPROVAL RATE";
  } else {
    fund.line = "Get a rate from your bank or credit union before you go. Then dealers have to beat it.";
    fund.cta = "GET PRE-APPROVED";
    fund.nextLine = "GET A RATE TO BEAT";
  }

  /* Win it: the dealer session, live or past, or a decoded quote. */
  const last = history.length ? history[history.length - 1] : null;
  const bought = history.find((h) => h.outcome === "bought");
  const visits = history.filter((h) => h.outcome !== "bought").length;
  const win = {
    key: "win",
    title: "Win it",
    feel: "The afternoon everything above was for.",
    dest: { tab: "dealer", dealView: "home" },
    cta: "OPEN DEALER MODE",
  };
  if (dealerSession) {
    const rounds = dealerSession.rounds || [];
    const latest = rounds.length ? rounds[rounds.length - 1].amount : null;
    win.status = "in_progress";
    win.stLabel = "IN PROGRESS · SESSION LIVE";
    win.line = `Session live on the ${dealerSession.car?.title || "car"}. ${plural(rounds.length, "number")} logged${latest ? `, latest ${money(latest)}` : ""}.`;
    win.dest = { tab: "dealer", dealView: "live" };
    win.cta = "OPEN YOUR SESSION";
    win.nextLine = "LOG THEIR NEXT NUMBER";
  } else if (hasDeal) {
    win.status = "in_progress";
    win.line = "A quote is decoded and waiting: every line checked against the market.";
    win.dest = { tab: "dealer", dealView: "decoder" };
    win.cta = "OPEN YOUR DECODE";
    win.nextLine = "TAKE YOUR NUMBERS TO THE DESK";
  } else if (bought) {
    win.status = "done";
    win.line = `You bought the ${bought.title || "car"}. You didn't get sold.`;
    win.dest = { tab: "tools", toolsStage: "after" };
    win.cta = "AFTER THE KEYS";
  } else if (last) {
    win.status = "in_progress";
    win.stLabel = `IN PROGRESS · ${plural(visits, "VISIT")} LOGGED`;
    win.line = `Visit logged on the ${last.title || "car"}${last.lastAmount ? `. Their last number was ${money(last.lastAmount)}` : ""}. Go back with it.`;
    win.nextLine = "PLAN VISIT " + (visits + 1);
  } else {
    win.status = "ahead";
    win.line = "At the dealer, save and rank the cars you test drive, then start the deal on your top pick: the live market number, every offer logged, the words to say.";
    win.nextLine = "OPEN A SESSION AT THE DEALER";
  }

  /* Drive it: ahead, a short line, no card until the ownership phase. */
  const drive = {
    key: "drive",
    title: "Drive it",
    feel: "The chapter that lasts six years. We stay in the glovebox.",
    status: "ahead",
    dest: null,
  };

  const chapters = [dream, find, fund, win, drive];
  for (const c of chapters) {
    if (!c.stLabel) c.stLabel = c.status === "done" ? "DONE" : c.status === "in_progress" ? "IN PROGRESS" : "AHEAD";
    if (c.milestone === undefined) c.milestone = null;
  }
  return chapters;
}

/* The one guided next step. A live session outranks everything (they're
   at the desk); otherwise the first chapter that isn't done. Drive it is
   never "next" in Phase 0. Returns the chapter key, or null. */
export function nextChapter(chapters = []) {
  const win = chapters.find((c) => c.key === "win");
  if (win && win.dest?.dealView === "live" && win.status === "in_progress") return "win";
  const first = chapters.find((c) => c.key !== "drive" && c.status !== "done");
  return first ? first.key : null;
}

/* "You're in the fourth." and "CHAPTER 4 OF 5". */
export function roadPosition(chapters = []) {
  const next = nextChapter(chapters);
  const i = next ? CHAPTER_KEYS.indexOf(next) : CHAPTER_KEYS.length - 1;
  return {
    next,
    number: i + 1,
    sentence: next
      ? `Five chapters. You're in the ${ORDINALS[i]}. Everything you've done is money in your pocket at the table.`
      : "Five chapters. The first four are behind you. Everything you did is money that stayed in your pocket.",
  };
}

/* "Nov 2" for the kicker. */
export function startedLabel(at) {
  const d = new Date(Number(at) || 0);
  if (!at || Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
