/* Accessibility check: walks every main screen at phone width (or
   A11Y_WIDTH=820 for tablet, 1440 for laptop), runs axe
   (WCAG 2.0 to 2.2, A and AA, plus best practices) on each, and checks
   the keyboard behaviors axe can't see: focus lands on each new screen's
   heading, the Ask panel keeps focus inside and returns it, LOG IT is
   really disabled until there's a number, and the dark focus ring is the
   light one. Fails on any problem. Run against the built app on :8787,
   after smoke.mjs (npm run test:e2e does both). */
import { chromium } from "playwright";
import fs from "node:fs";
import { createRequire } from "node:module";
import { buildSnapshot, shareUrl } from "./src/lib/shareLink.js";

const AXE = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.env.BASE_URL || "http://localhost:8787";
const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
const W = Number(process.env.A11Y_WIDTH) || 390;
const p = await b.newPage({ viewport: { width: W, height: W >= 1024 ? 900 : 844 } });
p.setDefaultTimeout(8000);
const btn = (n, o) => p.getByRole("button", { name: n, ...o });
const problems = [];
const fail = (m) => { problems.push(m); console.log("  ✗", m); };
const active = () => p.evaluate(() => { const e = document.activeElement; return e === document.body ? "BODY" : e.tagName + ":" + (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 40); });

/* Ask on, with a canned answer, so its panel can be checked. */
await p.route("**/api/ask", (r) => r.request().method() === "GET" ? r.fulfill({ json: { on: true } }) : r.fulfill({ json: { ok: true, tier: "fast", answer: "Short answer.\n\nThe Deal Pass has the exact words for this." } }));

async function scan(name, { expectHeading = true } = {}) {
  await p.waitForTimeout(450);
  await p.addScriptTag({ content: AXE });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] } })).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.nodes[0].target.join(" ")}`));
  v.forEach((x) => fail(`${name}: ${x}`));
  if (expectHeading && !(await active()).startsWith("H1:")) fail(`${name}: focus should be on the screen's heading, was ${await active()}`);
  console.log(v.length ? "✗" : "✓", name);
}

await p.goto(BASE); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
await scan("brand opening", { expectHeading: false });
await btn(/START FREE/).click();
await scan("start");
await p.getByRole("button", { name: /^Sign in$/ }).last().click();
await scan("sign in", { expectHeading: false });
await btn(/SEND MY CODE/).click();
await scan("sign in error", { expectHeading: false });
if ((await p.getAttribute("#ds-identifier", "aria-invalid")) !== "true") fail("sign in error: field not marked invalid");
if (!(await active()).startsWith("INPUT")) fail("sign in error: focus should return to the field");
await btn(/Not now/).click();
await btn(/Just looking/).click(); await scan("goal question 1");
await btn(/My family changed/).click(); await scan("goal question 2");
for (const t of ["Trade or sell", "Lowest total cost", "A few times", "Safety"]) await btn(new RegExp(t)).click();
await scan("goal result");
await btn(/SOUNDS LIKE ME/).click(); await p.waitForTimeout(1200); await scan("shop");
/* On a laptop the filters are always open beside the results. */
if (W < 1024) { await btn(/More filters/).click(); await scan("shop filters", { expectHeading: false }); }
await p.getByRole("button", { name: /See photos and details/ }).first().click(); await p.waitForTimeout(600); await scan("car page");
await btn("Garage", { exact: true }).click(); await scan("garage");
await btn(/Paste a link from any site/).first().click(); await scan("paste a link", { expectHeading: false });
await btn(/FIND THIS CAR/).click(); await scan("paste a link error", { expectHeading: false });
await btn("Tools", { exact: true }).click(); await scan("tools");
await p.getByRole("button", { name: /Payment and total cost/ }).click(); await scan("calculator");
await btn("Profile").click(); await scan("profile");
const dealerTab = () => (W < 1024 ? btn("Dealer", { exact: true }) : btn(/I'm at a dealer/));
await dealerTab().click(); await scan("dealer");
await btn(/^Photograph it$/).click(); await scan("photograph the quote");
await btn(/PHOTOGRAPH THE QUOTE/).click(); await p.waitForTimeout(5000); await scan("quote decoded");
await dealerTab().click();
const picker = p.getByRole("button", { name: /not in my Garage/ });
if (!(await picker.count())) { const back = p.getByRole("button", { name: /^Back to/ }); if (await back.count()) await back.click(); }
await scan("test-drive companion");
/* With an empty Garage the typed form is already open. */
if (await picker.count()) await picker.click();
await p.selectOption("#dl-year", "2021"); await p.fill("#dl-make", "Honda"); await p.fill("#dl-model", "CR-V EX");
await p.getByLabel("Their price, exact").first().fill("21500"); await btn(/SAVE THIS DRIVE/).click(); await p.waitForTimeout(200);
await btn("5 stars").click(); await btn("Quiet ride").click();
await btn(/What to try on the drive/).click();
await scan("test drive, rated", { expectHeading: false });
await btn(/START THE DEAL ON YOUR #1/).click(); await p.waitForSelector("text=The table");
await scan("dealer session");
if (!(await btn(/^LOG IT$/).isDisabled())) fail("LOG IT should be disabled until there's a number");
await p.getByLabel("Their new number, exact").fill("21300"); await btn(/^LOG IT$/).click(); await p.waitForTimeout(200);
if (!/Logged \$21,300/.test(await p.textContent("#ds-announce"))) fail("logging a number should be announced");
await p.getByRole("button", { name: /^Add-ons$/ }).focus(); await p.keyboard.press("Shift+Tab"); await p.keyboard.press("Tab");
if ((await p.evaluate(() => getComputedStyle(document.activeElement).outlineColor)) !== "rgb(141, 180, 220)") fail("dark screens should use the light focus ring");
await btn(/Ask a question/).click(); await p.waitForTimeout(200); await scan("ask", { expectHeading: false });
for (let i = 0; i < 14; i++) { await p.keyboard.press("Tab"); if (!(await p.evaluate(() => !!document.activeElement.closest("dialog")))) { fail("Ask: Tab left the panel"); break; } }
await p.keyboard.press("Escape"); await p.waitForTimeout(200);
if (!/Ask a question/.test(await active())) fail(`Ask: focus should return to the Ask button, was ${await active()}`);
await btn(/Ask a question/).click(); await p.getByRole("button", { name: /good number|come down/ }).first().click(); await p.waitForTimeout(500);
await scan("ask answer", { expectHeading: false });
await btn(/See what the Deal Pass includes/).click(); await p.waitForTimeout(600); await scan("deal pass");

/* Phase 0. A live dealer session skips the brand opening and goes
   straight back to the session; a fresh device gets the brand, the
   life-moment question and the Road, all reachable by keyboard. */
await p.reload(); await p.waitForTimeout(900);
if (!(await p.textContent("body")).includes("The table")) fail("a live dealer session should reopen straight into the session");
if ((await p.textContent("body")).includes("Their sticker sells the car.")) fail("a live dealer session should skip the brand opening");
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(900);
await btn(/START FREE/).focus(); await p.keyboard.press("Enter"); await scan("start, first visit");
await btn(/Replacing my car/).focus(); await p.keyboard.press("Enter"); await scan("replacing: own car, then moments");
await btn(/ADD MY CAR/).click(); await scan("replacing: add your car", { expectHeading: false });
await btn(/^Cancel$/).first().click();
await btn(/Growing family/).focus(); await p.keyboard.press("Enter"); await scan("the road");
await btn(/Change what's changing/).click(); await scan("life moments, from the road");
await btn(/^My first car$/).click(); await scan("the road, first car");
if (!(await p.textContent("body")).includes("Starting from First Ride")) fail("road: a new moment should re-seed the goal");

/* Your car vs. what you're shopping: the owned car with a value, then
   the side-by-side table. */
await p.route("**/api/market?**", (r) => r.fulfill({ json: { source: "live", median: 11500, low: 9800, high: 13900, count: 18, comps: [] } }));
const ownedStats = { at: 1, epaId: "36700", mpgComb: 28, powertrain: "Gas", sizeClass: "Midsize Cars", seats: 5, safety: { overall: 5, recalls: 3, complaints: 410 }, upkeep: { perYear: 580, known: true, age: 10 } };
await p.evaluate((ownedStats) => localStorage.setItem("driverside.v1", JSON.stringify({
  lifeMoment: { key: "family" }, archetypeKey: "hauler", setup: { zip: "77471" },
  owned: [{ id: "own-camry", owned: true, title: "2016 Toyota Camry SE", year: 2016, make: "Toyota", model: "Camry", miles: 98000, loanPayoff: 14000, stats: ownedStats }],
  cars: [{ id: "c1", title: "2024 Toyota RAV4 Hybrid XLE", year: 2024, make: "Toyota", model: "RAV4 Hybrid", price: 33500, miles: 12000, bodyType: "SUV", src: "CARGURUS",
    stats: { ...ownedStats, mpgComb: 39, powertrain: "Hybrid", sizeClass: "Small Sport Utility Vehicle 4WD", safety: { overall: 5, recalls: 1, complaints: 60 } } }],
})), ownedStats);
await p.reload(); await p.waitForTimeout(900);
await btn("Garage", { exact: true }).click();
await btn(/Estimate what it's worth/).click(); await p.waitForTimeout(400);
await scan("garage, car you own", { expectHeading: false });
if ((await active()) === "BODY") fail("garage: focus should stay on the estimate button, not drop to the page");
if (!(await p.textContent("body")).includes("about $11,500")) fail("garage: the owned car should show its market value");
await btn(/Compare your 2016 Camry/).click(); await scan("compare");
if (!(await p.textContent("body")).includes("$36,000")) fail("compare: cost to switch should be price minus your equity");

/* "Help me pick?": the sheet the buyer sends from, then what the
   helper sees from the link, then a link that got cut off. */
await btn(/^Back to/).first().click().catch(() => {});
await p.reload(); await p.waitForTimeout(900);
await btn("Garage", { exact: true }).click();
await btn(/Ask them to help pick/).click(); await scan("share sheet", { expectHeading: false });
if (!(await p.getByRole("dialog").count())) fail("share sheet: should open as a dialog");
const link = shareUrl(buildSnapshot({
  cars: [{ title: "2024 Toyota RAV4 Hybrid XLE", miles: 12000, price: 33500, url: "https://example.com/rav4" }],
  drives: [{ title: "2024 Toyota RAV4 Hybrid XLE", stars: 4, tags: ["seats", "quiet"], note: "Car seat fit." }],
}), BASE);
await p.goto(link); await p.waitForTimeout(700); await scan("shared list", { expectHeading: false });
await btn(/Pick 2024 Toyota RAV4/).first().click(); await scan("shared list, picked", { expectHeading: false });
await p.goto(`${BASE}/#with=cut-off`); await p.waitForTimeout(500); await scan("shared link broken", { expectHeading: false });

await b.close();
if (problems.length) { console.error(`\nA11Y FAIL: ${problems.length} problem(s)`); process.exit(1); }
console.log("\nA11Y PASS: 35 screens, zero axe violations, keyboard checks pass");
