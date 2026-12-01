/* Vercel serverless: /api/listing?vin=... — one car by VIN, for adding a
   car from any site. Logic lives in server/lookup.mjs (parity with
   server/index.mjs). The MarketCheck key stays server-side. Rate limited
   and daily-capped in listingRequest, because each lookup can spend a
   paid MarketCheck call. */

import { listingRequest } from "../server/lookup.mjs";

export default async function handler(req, res) {
  const ip = String(req.headers?.["x-forwarded-for"] || "").split(",")[0].trim() || req.socket?.remoteAddress || "";
  const out = await listingRequest({ vin: req.query?.vin, key: process.env.MARKETCHECK_API_KEY, ip });
  /* A listing's price moves, so only a short cache. */
  if (out.status === 200 && out.json.ok) res.setHeader("Cache-Control", "public, s-maxage=900, stale-while-revalidate=3600");
  else res.setHeader("Cache-Control", "no-store");
  res.status(out.status).json(out.json);
}
