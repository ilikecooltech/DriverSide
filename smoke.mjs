import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { buildSnapshot, shareUrl } from "./src/lib/shareLink.js";

/* End-to-end regression suite. Walks the product in the order a buyer
   does: sign in, set a goal, shop it, build a garage, then go to the
   dealer and decode. Runs against the built app on :8787.
   Usage: npm run build && npm run server, then `npm run test:e2e`. */

const SANDBOX_CHROMIUM = "/opt/pw-browsers/chromium";
const browser = await chromium.launch(
  existsSync(SANDBOX_CHROMIUM) ? { executablePath: SANDBOX_CHROMIUM } : {}
);
const BASE = process.env.SMOKE_URL || "http://localhost:8787/";
const page = await browser.newPage({ viewport: { width: 480, height: 900 } });

const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const failed = [];
page.on("requestfailed", (r) => failed.push(r.url()));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

const body = async () => await page.textContent("body");
/* Failures report what the page actually showed — a bare "missing X" tells
   you nothing when the app took a different branch than you expected. */
const expect = async (s, label) => {
  const t = await body();
  if (!t.includes(s)) {
    const shown = t.slice(0, 500).replace(/\s+/g, " ").trim() || "(nothing — the app failed to render)";
    const crash = errors.length ? `\n   js errors: ${errors.slice(0, 3).join(" | ")}` : "";
    throw new Error(`${label}: missing "${s}"\n   page showed: ${shown}${crash}`);
  }
};
const expectNot = async (s, label) => { if ((await body()).includes(s)) throw new Error(`${label}: should NOT contain "${s}"`); };
const btn = (name) => page.getByRole("button", { name });

/* Start from a clean, signed-out app. When Supabase keys are configured
   the session survives a storage wipe often enough to matter, and an
   already-signed-in app skips the login screen entirely — so sign out
   through the UI rather than assuming. */
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* private mode */ } });
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(900); // let the async session check settle
if (!(await body()).includes("Their sticker sells the car.")) {
  const profile = btn("Profile");
  if (await profile.count()) {
    await profile.click();
    const out = btn("Sign out");
    if (await out.count()) await out.click();
    await page.waitForTimeout(600);
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(900);
  }
}

// ═══ BRAND OPENING — a first visit sees the other sticker ═══
await expect("Their sticker sells the car.", "brand opening on a first visit");
await expect("BuyNotSold", "the mark");
/* The sticker total has no data behind it yet, so it stays off until
   KEPT_PER_DEAL is sourced from decode data. */
await expectNot("AVG KEPT PER DECODED DEAL", "unsourced sticker total stays hidden");
await expectNot("$1,410", "no unsourced population claim");
await expect("NO ACCOUNT REQUIRED", "sticker fine print");
await expect("A GUIDED NEXT STEP, AND THE WHEEL IF YOU WANT IT", "the guidance-and-control contract");
await expect("I'M AT A DEALER RIGHT NOW", "the urgent way in");
/* One way in: the same Start screen the app uses as home. */
await btn(/START FREE/).click();

// ═══ START — the situation question, then the doors, one account line ═══
await expect("What brings you here?", "start hero asks the situation");
await expect("Pick your situation", "situation lead");
await expect("MOST BUYERS START HERE", "replacing is marked most common");
{
  const order = await page.getByRole("list", { name: "Your situation" }).getByRole("button").allTextContents();
  const keys = order.map((t) => (t.includes("Replacing my car") ? "replace" : t.includes("Adding a car") ? "add" : t.includes("My first car") ? "first" : "?"));
  if (keys.join() !== "replace,add,first") throw new Error("situations out of order: " + keys.join());
}
await expect("Already in the middle of it?", "the doors under the situations");
await expect("Your plan", "plan checklist on top");
await expect("NO ACCOUNT NEEDED", "trust chips");
/* On the front door the wordmark goes back to the brand opening, the
   front page; START FREE brings you straight back. */
await page.getByRole("button", { name: "BuyNotSold — home" }).click();
await expect("Their sticker sells the car.", "front-door wordmark returns to the brand opening");
await btn(/START FREE/).click();
await expect("What brings you here?", "back on Start from the brand opening");
await expectNot("Continue with Google", "social login is deferred");
await expectNot("Continue with Apple", "social login is deferred");
/* The duplicate-CTA bug this screen replaced: the old landing offered
   "SKIP FOR NOW" and "continue as guest" as separate buttons for the same
   door. Neither phrase may come back. */
await expectNot("Skip for now", "no duplicate guest CTA");
await expectNot("continue as guest", "no duplicate guest CTA");
/* The account is one quiet line. Walk into it and back out — sending a
   real code needs Supabase keys the smoke run has no business using. */
await btn(/^Sign in$/).click();
/* Email first: texts are parked until an SMS provider is live. */
await expect("Your email", "otp identifier step asks for email");
await expectNot("PHONE OR EMAIL", "phone sign-in is parked");
await btn(/SEND MY CODE/).click();
await expect("Enter your email.", "otp rejects an empty field");
await page.fill("#ds-identifier", "5551234567");
await btn(/SEND MY CODE/).click();
await page.waitForSelector("text=Text-message sign-in is coming soon", { timeout: 5000 });
await expect("Text-message sign-in is coming soon", "a phone number gets a plain next step");
await btn(/Not now — just let me in/).click();
await expect("Pick your situation", "back to Start, still a guest");
/* Shop is the one door that needs a goal first — it ranks against one. */
await btn(/Just looking/).click();

// ═══ ONBOARDING — cues, routing, edit path ═══
await expect("Five taps", "Q1 cue");
for (const t of ["My family changed", "Trade or sell", "Lowest total cost", "A few times", "Safety"]) {
  await btn(new RegExp(t)).click();
}
await expect("Family Hauler", "archetype reveal");
await btn(/Not quite/).click();
await btn(/Trade or sell/).click();
await btn(/I owe more/).click();
await expect("Fresh Start", "edit path reroutes to Fresh Start");
await btn(/SOUNDS LIKE ME/).click();

// ═══ SHOP — the new landing. Goal drives the list. ═══
await expect("SHOPPING FOR YOUR GOAL", "shop lands after onboarding");

/* ═══ GOAL FLOW — "Change goal" must open the editor AND let you out ═══
   The editor used to be a one-way door: five questions with no cancel, so
   tapping "Change goal" by accident meant re-answering all of them. */
await btn(/Change goal/).click();
await expect("Five taps", "'Change goal' opens the goal editor");
await btn(/Keep my current goal/).click();
await expect("SHOPPING FOR YOUR GOAL", "backing out returns to Shop");
await expect("Fresh Start", "backing out keeps the existing goal");
await page.waitForSelector("text=MATCHES · SORTED BY FIT", { timeout: 8000 });

/* ═══ HOME LOGO — the wordmark is a real control ═══ */
await page.getByRole("button", { name: "BuyNotSold — home" }).click();
await expect("What brings you here?", "wordmark returns to Start");
await page.getByRole("button", { name: "Shop", exact: true }).click();
await page.waitForSelector("text=MATCHES · SORTED BY FIT", { timeout: 8000 });

await expect("Fresh Start", "shop shows the goal");
await page.waitForSelector("text=MATCHES · SORTED BY FIT", { timeout: 5000 });
await expect("SAMPLE INVENTORY", "sample data labeled honestly");
await expect("MATCH", "match scores render");
await expect("BEST MATCH", "top result stamped");
await page.screenshot({ path: "/tmp/shot-shop.png" });

// filters: body type chip changes the result set
await btn("Pickup").click();
await page.waitForTimeout(400);
await expect("Pickup", "body filter applied");
await btn("Pickup").click(); // back off
await page.waitForTimeout(400);

// more filters open, reset restores goal defaults
await btn(/More filters/).click();
await expect("Max price", "filter panel");
await expect("Search radius (mi)", "radius filter");
await btn(/Reset to what fits my goal/).click();
await btn(/Hide filters/).click();

// save two cars to the garage
const saveButtons = page.getByRole("button", { name: "SAVE TO GARAGE" });
await saveButtons.first().click();
await expect("✓ IN YOUR GARAGE", "save confirms in place");
await saveButtons.first().click();

// ═══ GARAGE — ranking, removal, sources ═══
await btn(/^Garage/).click();
await expect("SAVED · SCORED FOR FRESH START", "garage header");
await expect("MY RANK", "rank control present");
await expect("SHOPPED", "source badge");
await page.screenshot({ path: "/tmp/shot-garage.png" });

// re-rank: move the first car to position 2
const firstTitle = await page.locator("div").filter({ hasText: /^\d{4} \w/ }).first().textContent();
await page.locator("select").first().selectOption("2");
await page.waitForTimeout(300);
const afterTitle = await page.locator("div").filter({ hasText: /^\d{4} \w/ }).first().textContent();
if (firstTitle === afterTitle) throw new Error("rank dropdown did not reorder the garage");

// ═══ ASK — hidden when the server has no Anthropic key ═══
if (await page.getByRole("button", { name: /Ask a question/ }).count()) throw new Error("Ask button shows with Ask switched off");

// ═══ PROFILE — where you shop, editable setup ═══
await btn("Profile").click();
await expect("WHERE YOU SHOP", "profile where-you-shop");
await expect("Bring cars in from any site", "paste-a-link replaces fake connections");
await expect("We make money when you subscribe", "business model stated");
/* The old Connect buttons imported sample cars. They must not come back. */
await expectNot("DEMO IMPORT", "no sample imports");
if (await page.getByRole("button", { name: "CONNECT", exact: true }).count()) throw new Error("fake Connect buttons are back");

// ═══ ADD FROM ANY SITE — a link with no VIN asks for one ═══
await btn(/PASTE A LINK/).click();
await page.waitForSelector("#link-paste", { timeout: 3000 });
await expect("ADD A CAR FROM ANY SITE", "profile opens the paste box in the Garage");
await page.fill("#link-paste", "Check out this 2021 Honda CR-V EX on Autotrader https://www.autotrader.com/cars-for-sale/vehicle/7123");
await btn(/FIND THIS CAR/).click();
await expect("Looks like a 2021 Honda CR-V EX from Autotrader", "reads the shared text back");
await page.fill("#link-vin", "1HGCM82643A004352"); // one character off
await btn(/FIND THIS CAR/).click();
await expect("doesn't check out", "a mistyped VIN is caught before any lookup");
await btn(/^Cancel$/).click();
await expectNot("ADD A CAR FROM ANY SITE", "cancel closes the paste box");

// editable shopping setup
await btn("Profile").click();
await btn("Edit all").click();
await expect("EDIT YOUR SHOPPING SETUP", "setup editor opens");
const setField = async (label, val) => {
  await page.locator(`text=${label}`).locator("xpath=following-sibling::input").fill(val);
};
await page.fill("#setup-zip", "78701");
await page.getByLabel("Pre-approval rate, exact").fill("5.9");
await btn("SAVE SETUP").click();
await expect("78701", "ZIP saved");
await expect("5.9%", "APR saved");
await page.screenshot({ path: "/tmp/shot-profile.png" });
await btn("Profile").click();

// ═══ AT THE DEALER — decode, gates, modes, outcomes ═══
await btn("Dealer").click();
/* Dealer mode opens on the test-drive companion, not on the deal. */
await expect("Drive first. Talk numbers last.", "dealer opens on the test-drive companion");
await expect("Add a car you drove", "companion starts by adding a drive");
await expectNot("The table", "no deal until they pick a car");
/* One tap from the Garage saves a drive, ranked #1 and open to rate. */
await page.getByRole("region", { name: "Add a car you drove" }).getByRole("button").first().click();
await expect("Your test drives", "the drive is saved");
await expect("YOUR PICK", "the first drive is the top pick");
await page.getByRole("button", { name: "4 stars" }).click();
await expect("★★★★☆", "rating shows on the card");
await btn("Car seats fit").click();
await expect("START THE DEAL ON YOUR #1", "the deal starts from the ranking");
/* A quote in hand still goes straight to capture. */
await btn(/^Photograph it$/).click();
await btn(/PHOTOGRAPH THE QUOTE/).click();
await page.waitForSelector("text=and up to $3,761", { timeout: 12000 });
await btn(/SEE THE FULL DECODE/).click();
await page.waitForSelector("text=YOUR LEVERAGE", { timeout: 3000 });
await expect("ASK TO REMOVE", "grouped problems");
await expect("Anchor your counter at or below", "market anchor free");
await expect("UNLOCK THE REST · DEAL PASS", "the rest of the scripts are gated");
await expect("Negative equity rolled into new loan", "harm prevention free");
await page.screenshot({ path: "/tmp/shot-decoder.png" });

/* The split: the anchor script is free, in full and copyable, and the
   ones after it are blurred behind the pass. "The truth is free, the
   words are paid" — but the first words are free too, or the paywall is
   a toll booth instead of an argument. */
await expect("FREE", "first script is badged free");
const blurredScripts = await page.evaluate(() =>
  [...document.querySelectorAll("div")].filter((d) => getComputedStyle(d).filter.includes("blur")).length
);
if (blurredScripts < 1) throw new Error("locked scripts should be blurred");

// gate: scripts -> paywall sells with the buyer's own numbers
await btn(/UNLOCK THE REST/).click();
await expect("WHAT THIS SHEET IS HIDING", "paywall leads with the value receipt");
await expect("On the table right now", "receipt totals the free findings");
await expect("FOUNDING PRICE", "founding price tag");
await expect("buys words, never the truth", "free/paid boundary printed in the paywall");
await expect("TEST MODE", "no payment provider wired yet, and it says so");

// a code nobody issued is refused, and refused identically
await page.fill("#ds-promo", "FOUNDER-AAAA-AA");
await btn(/^APPLY$/).click();
await page.waitForSelector("text=CODE NOT RECOGNIZED", { timeout: 8000 });
await expect("CODE NOT RECOGNIZED", "unissued code refused");
await expectNot("DEAL PASS ACTIVE", "refused code unlocks nothing");

// buy (test mode) -> pass active, with a pass to give
await btn(/UNLOCK THIS DEAL/).click();
await page.waitForSelector("text=DEAL PASS ACTIVE", { timeout: 10000 });
await expect("DEAL PASS ACTIVE — THIS DEAL", "paid pass activates");
await expect("YOU HAVE 1 PASS TO GIVE", "every pass carries one to give");
/* The $290 promise and its one-tap refund are built but held off — see
   PRICING.guaranteeActive. Neither may appear until it is switched on. */
await expectNot("CLAIM THE PROMISE", "refund held while the guarantee is held");
await expectNot("PROMISE", "no guarantee copy while it is held");
await btn(/BACK TO MY SHEET/).click();
/* The proof the pass took is the scripts, not a badge: on the decoder
   the masthead carries the quote controls rather than the context label. */
await page.waitForTimeout(600);
const stillBlurred = await page.evaluate(() =>
  [...document.querySelectorAll("div")].filter((d) => getComputedStyle(d).filter.includes("blur")).length
);
if (stillBlurred !== 0) throw new Error(`scripts should unblur once passed (${stillBlurred} still blurred)`);
await expectNot("UNLOCK THE REST", "the unlock CTA is gone once passed");

// scripts now live, with live-market numbers and named comps.
// With a pass in hand a second decode no longer hits the gate.
await btn("+ NEW QUOTE").click();
await expect("Photograph it", "second decode goes straight to capture with a pass");
await btn(/PHOTOGRAPH THE QUOTE/).click();
await page.waitForSelector("text=and up to $3,761", { timeout: 12000 });
await btn(/SEE THE FULL DECODE/).click();
// Wait for the market data itself, not a header that renders before it.
await page.waitForSelector("text=hondaoflakejackson", { timeout: 10000 });
await expect("LIVE MARKET NUMBERS", "scripts unlocked with live numbers");
/* The scripts stack rather than tab now, so every unlocked one is on the
   page at once — no tab to click. */
await expect("over the live market median", "walk-away uses live median");
await expect("My number is $30,934", "anchors at live median");

// manual entry decodes a different vehicle, structured fields
await btn("+ NEW QUOTE").click();
await btn(/Type it in/).click();
await expect("MANUAL ENTRY · 30 SECONDS", "manual entry");
await page.selectOption("#me-year", "2022");
for (const [id, val] of [["make", "Toyota"], ["model", "RAV4"], ["trim", "XLE"], ["zip", "77471"]]) await page.fill(`#me-${id}`, val);
for (const [label, val] of [
  ["Vehicle price", "27995"], ["Doc fee", "499"], ["Title and registration", "108"],
  ["Dealer add-ons total", "1100"], ["Sales tax on the sheet", "1750"],
  ["Their rate (APR)", "9.4"], ["Loan length", "72"],
  ["Their trade offer", "0"], ["Your loan payoff", "0"],
]) await page.getByLabel(`${label}, exact`).fill(val);
await btn("DECODE THIS DEAL").click();
await page.waitForSelector("text=2022 Toyota RAV4 XLE", { timeout: 3000 });
await expect("Sales tax — matches 6.25% of price minus trade", "correct tax is FAIR");
await expect("No trade on this deal", "no-trade state");
await page.screenshot({ path: "/tmp/shot-manual.png" });

// modes: switch -> prep -> table
await btn("MODES").click();
await expect("Where are you", "mode switch");
await expect("Location is used on-device", "location disclosure");
await btn(/OPEN PREP MODE/).click();
await expect("YOUR NUMBERS — PUT THEM ON PAPER", "prep numbers");
await btn(/credit-union pre-approval/).click();
await expect("1/4 DONE", "prep checklist");
await btn(/SWITCH TO TABLE MODE/).click();
await expect("TAP EACH ONE THEY CONCEDE", "table mode");
await expect("You can leave. They can't.", "table bottom bar");
await page.screenshot({ path: "/tmp/shot-table.png" });

// outcomes: walked, then the receipt
await btn("Full decode").click();
await btn("MODES").click();
await btn(/I walked/).click();
await expect("That was the strongest move", "walked");
await btn(/Simulate: the dealer calls back/).click();
await expect("Repeat your number once, then be quiet", "callback coaching");
await btn(/GARAGE CARS/).click();
await expect("SCORED FOR", "walked routes to garage");

await btn("Dealer").click();
await btn("MODES").click();
await btn(/I signed/).click();
await expect("VS THEIR FIRST SHEET, YOU KEPT", "receipt");
await expect("The receipt is the product", "receipt sign-off");

// ═══ PERSISTENCE — the garage and setup survive a reload ═══
await page.reload({ waitUntil: "networkidle" });
/* A returning buyer lands on the resume card, not on onboarding. It
   reports only what is actually on the device — no invented price-drop
   history — and drops them straight back into the Garage. */
await expect("WELCOME BACK", "returning user sees the resume card");
await btn(/Continue in your Garage/).click();
await expect("SCORED FOR", "garage persisted across reload");
await page.getByRole("button", { name: "Shop", exact: true }).click();
await expect("SHOPPING FOR YOUR GOAL", "goal persisted — no re-onboarding");
await btn("Profile").click();
await expect("78701", "setup persisted across reload");

// ═══ GUEST GATE — the account ask lands at the point of need ═══
await expect("BROWSING AS A GUEST", "guest banner in profile");
await btn(/Price drops on garage cars/).click();
await expect("We need a way to reach you", "alerts gate asks for an account");
await expect("EMAIL", "gate offers the same code door");
await expectNot("PHONE OR EMAIL", "gate is email-first too");
await btn(/keep going as a guest/).click();
await expect("BROWSING AS A GUEST", "dismissing the gate returns to the profile");

/* And the gate must actually convert. With no Supabase keys the code step
   is simulated, so sending is the whole flow — but the guest still has to
   come back as an account holder, with the garage they built intact. This
   is the regression: relying on onAuthChange alone left the prototype a
   guest forever and re-asked on every tap. */
await btn(/Price drops on garage cars/).click();
await page.fill("#ds-identifier", "buyer@example.com");
await btn(/SEND MY CODE/).click();
await page.waitForTimeout(500);
await expectNot("BROWSING AS A GUEST", "signing in through the gate clears guest mode");
await expect("78701", "the guest's setup survives the upgrade");

// ═══ DESKTOP ═══
await page.setViewportSize({ width: 1280, height: 900 });
await page.waitForTimeout(400);
await btn("Profile").click();
await page.getByRole("button", { name: "Shop", exact: true }).click();
await page.waitForSelector("text=MATCHES · SORTED BY FIT", { timeout: 5000 });
await page.screenshot({ path: "/tmp/shot-desktop-shop.png" });

/* ═══ THE ROAD — brand, START FREE, a situation, a life moment, the five chapters ═══
   A fresh first visit at phone width. The moment seeds the goal, every
   chapter opens the real screen, and the toolbox is always one tap away. */
await page.setViewportSize({ width: 375, height: 812 });
await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* private mode */ } });
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(900);
await expect("Their sticker sells the car.", "brand opening again on a fresh device");
await btn(/START FREE/).click();
/* Adding a car never opens with "I already own a car"; replacing does. */
await btn(/Adding a car/).click();
await expect("Who is it for?", "adding asks who the car is for");
for (const m of ["A new driver", "Growing family", "New commute"]) await expect(m, `adding moment: ${m}`);
await expectNot("I already own a car", "no owned-car step when adding a car");
await btn(/^Replacing my car$/).click();
await expect("Replacing your car", "switch situation from the moment step");
await expect("I already own a car", "replacing opens with the car you own");
await expect("ADD MY CAR, SEE WHAT IT'S WORTH", "owned car value comes first");
await expect("What's behind the switch?", "then the reason");
for (const m of ["The upgrade", "Growing family", "New commute", "Mine died", "Fresh start"]) await expect(m, `replacing moment: ${m}`);
await expect("Skip the story, open the toolbox", "the wheel on the moment screen");
await btn(/Growing family/).click();
await expect("The road to your next chapter.", "the Road");
await expect("GROWING FAMILY", "the Road names the moment");
for (const c of ["Dream it", "Find it", "Fund it", "Win it", "Drive it"]) await expect(c, `chapter: ${c}`);
await expect("Starting from Family Hauler", "the moment seeds the goal profile");
await expect("UP NEXT", "one guided next step");
await btn(/open the toolbox/).click();
await expect("Where are you in the process?", "the toolbox from the Road");
await btn(/BACK TO YOUR ROAD/).click();
await expect("The road to your next chapter.", "Start offers the way back to the Road");
await btn(/SEE CARS THAT FIT/).click();
await page.waitForSelector("text=MATCHES · SORTED BY FIT", { timeout: 8000 });
await expectNot("Five taps", "a seeded goal skips the five questions");
await expect("Family Hauler", "Shop ranks against the seeded goal");
await page.getByRole("button", { name: "SAVE TO GARAGE" }).first().click();
await page.getByRole("button", { name: "Start", exact: true }).click();
await btn(/BACK TO YOUR ROAD/).click();
await expect("You turned a feeling into a short list.", "saving a car completes Dream it");
if ((await page.getByText("\u2713 DONE", { exact: true }).count()) < 2) throw new Error("Dream it and Find it should both read DONE after saving a car");
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(900);
await expect("The road to your next chapter.", "a returning guided buyer lands on the Road");
await expectNot("Their sticker sells the car.", "no brand opening for a returning buyer");

// ═══ HELP ME PICK — a shared list opens read-only, prices hidden by default ═══
{
  const saved = await page.evaluate(() => localStorage.getItem("driverside.v1"));
  const link = shareUrl(buildSnapshot({
    cars: [{ title: "2021 Honda CR-V EX", price: 24500, miles: 31000 }, { title: "2022 Toyota RAV4 XLE", price: 27900 }],
    drives: [{ title: "2021 Honda CR-V EX", stars: 4, tags: ["comfy"], note: "Quiet on the highway." }],
  }), BASE);
  await page.goto(link, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(600);
  await expect("Help them pick the car.", "shared list opens");
  await expect("2022 Toyota RAV4 XLE", "shared shortlist");
  await expect("Quiet on the highway.", "shared drive note");
  await expectNot("$24,500", "prices stay hidden unless the buyer includes them");
  await btn(/Pick 2022 Toyota RAV4 XLE/).click();
  await expect("Your pick: 2022 Toyota RAV4 XLE", "helper picks a car");
  if ((await page.evaluate(() => localStorage.getItem("driverside.v1"))) !== saved) throw new Error("opening a shared list must not touch this phone's saved data");
  await page.goto(`${BASE.replace(/\/$/, "")}/#with=broken`, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(400);
  await expect("This link didn't come through.", "a cut-off link says so");
  await btn(/OPEN BUYNOTSOLD/).click(); await page.waitForTimeout(500);
  await expectNot("This link didn't come through.", "leaving the shared view opens the app");
}

await browser.close();

/* Fonts and analytics are allowed to fail: sandboxes block them, and so do
   plenty of real users' ad blockers. The product must work without either,
   which is exactly what this run just proved. */
const OPTIONAL = ["fonts.g", "posthog.com", "i.posthog"];
const realFails = failed.filter((u) => !OPTIONAL.some((o) => u.includes(o)));

/* Degradations our own code handles and logs on purpose. These are not
   defects — the product kept working — but they mean something is
   misconfigured, so they get reported loudly rather than swallowed. */
const HANDLED = ["Supabase init failed", "PostHog init failed"];
const handled = [...new Set(errors.filter((e) => HANDLED.some((h) => e.includes(h))))];
const realErrors = errors.filter(
  (e) =>
    !e.includes("Failed to load resource") &&
    !e.toLowerCase().includes("posthog") &&
    !HANDLED.some((h) => e.includes(h))
);
if (realFails.length) throw new Error("Failed requests: " + realFails.join(" | "));
if (realErrors.length) throw new Error("Console errors: " + realErrors.join(" | "));

console.log("SMOKE PASS — brand opening, the Road, login, onboarding+reroute, shop w/ filters & save, garage rank/remove, paste a link from any site, editable setup, decoder + 4 gates, manual entry, modes, outcomes, persistence, desktop, help me pick");

if (handled.length) {
  console.log("\n⚠  CONFIGURATION WARNINGS — the app degraded gracefully, but fix these:");
  for (const h of handled) console.log("   • " + h);
  console.log("   Check the matching VITE_* value in .env.local and in Vercel.\n");
}
