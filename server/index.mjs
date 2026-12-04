/* BuyNotSold API server.
   - GET /api/market → live MarketCheck listings when MARKETCHECK_API_KEY
     is set; otherwise a real Aug 8, 2026 snapshot so the demo always works.
   - In production (after `npm run build`) it also serves the built app,
     so `npm start` runs everything on one port. */

import express from "express";
import { lookupListing } from "./lookup.mjs";
import { answerQuestion, askStatus } from "./ask.mjs";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { toListing } from "./listing.mjs";
import passHandler from "../api/pass.js";
import demoLoginHandler from "../api/demo-login.js";
import gasHandler from "../api/gas.js";
import vehicleStatsHandler from "../api/vehicle-stats.js";
import marketHandler from "../api/market.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 8787;
const KEY = process.env.MARKETCHECK_API_KEY;


/* Market comps — mounted from the serverless handler so the two can't
   drift (it also takes ?miles= when valuing a car the buyer owns). */
app.get("/api/market", (req, res) => marketHandler(req, res));

/* Deal Pass money endpoint. Mounted straight from the serverless handler
   rather than reimplemented, so local and production cannot drift on the
   one surface where that would matter. */
app.all("/api/pass", (req, res) => passHandler(req, res));

/* Demo sign-in, mounted from the serverless handler for parity. */
app.post("/api/demo-login", express.json(), (req, res) => demoLoginHandler(req, res));

// Gas price by ZIP (EIA) and stats for any car (EPA, NHTSA). Same handlers as Vercel.
app.get("/api/gas", (req, res) => gasHandler(req, res));
/* One car by VIN — parity with api/listing.js. */
/* Ask — parity with api/ask.js. */
app.get("/api/ask", (req, res) => res.set("Cache-Control", "no-store").json(askStatus()));
app.post("/api/ask", express.json({ limit: "32kb" }), async (req, res) => {
  const out = await answerQuestion({ body: req.body || {}, ip: req.ip });
  res.status(out.status).json(out.json);
});
app.get("/api/listing", async (req, res) => res.json(await lookupListing({ vin: req.query.vin, key: KEY })));
app.get("/api/vehicle-stats", (req, res) => vehicleStatsHandler(req, res));

/* Inventory search for the Shop tab — parity with api/shop.js, sharing
   its listing shape from ./listing.mjs. */
app.get("/api/shop", async (req, res) => {
  const { zip = "77471", radius = "100", bodyType = "", maxPrice = "", maxMiles = "", minYear = "" } = req.query;
  if (!KEY) return res.json({ source: "none", listings: [], note: "Set MARKETCHECK_API_KEY for live inventory" });
  try {
    const p = new URLSearchParams({
      api_key: KEY, car_type: "used", zip: String(zip), radius: String(radius),
      rows: "30", sort_by: "price", sort_order: "asc",
      include_dealer_object: "true", include_build_object: "true",
    });
    if (bodyType) p.set("body_type", String(bodyType));
    if (maxPrice) p.set("price_range", `0-${Number(maxPrice)}`);
    if (maxMiles) p.set("miles_range", `0-${Number(maxMiles)}`);
    if (minYear) p.set("year_range", `${Number(minYear)}-2026`);
    const r = await fetch(`https://mc-api.marketcheck.com/v2/search/car/active?${p}`);
    if (!r.ok) throw new Error(`MarketCheck ${r.status}`);
    const data = await r.json();
    const listings = (data.listings || [])
      .filter((l) => l.price > 0 && l.build?.make && l.build?.model)
      .slice(0, 24)
      .map(toListing);
    res.json({ source: "live", count: data.num_found ?? listings.length, listings });
  } catch (err) {
    console.error("MarketCheck shop request failed:", err.message);
    res.json({ source: "none", listings: [], note: "Live request failed" });
  }
});

/* Image proxy — parity with api/photo.js. The api_key never leaves this
   process; the client only ever sees /api/photo?src=... */
app.get("/api/photo", async (req, res) => {
  const PHOTO_PREFIX = "/v2/image/cache/";
  let u = null;
  try {
    u = new URL(String(req.query.src || ""));
    if (u.protocol !== "https:" || u.hostname !== "mc-api.marketcheck.com" || !u.pathname.startsWith(PHOTO_PREFIX)) u = null;
    else u.search = "";
  } catch { u = null; }
  if (!u) return res.status(400).json({ error: "Unsupported image source" });
  if (!KEY) return res.status(404).end();
  u.searchParams.set("api_key", KEY);
  try {
    const r = await fetch(u.toString());
    if (!r.ok) return res.status(r.status === 429 ? 429 : 404).end();
    const type = r.headers.get("content-type") || "";
    if (!type.startsWith("image/")) return res.status(415).end();
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=604800, immutable");
    return res.status(200).send(Buffer.from(await r.arrayBuffer()));
  } catch {
    return res.status(502).end();
  }
});


// Serve the built app if it exists (production mode).
const dist = path.join(__dirname, "..", "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

app.listen(PORT, () => {
  console.log(`BuyNotSold API on http://localhost:${PORT}${KEY ? " (live MarketCheck)" : " (snapshot mode — no API key)"}`);
});
