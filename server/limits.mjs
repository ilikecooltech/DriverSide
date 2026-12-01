/* Spend caps and rate limits for the endpoints that cost us money
   (/api/ask spends Anthropic tokens, /api/listing spends MarketCheck calls).

   Two layers, both fixed-window counters:
     - per caller (hashed IP): stops one person running up the bill
     - global per day: a hard ceiling on total spend, whoever is calling

   Durable when Supabase is configured (public.hit_rate_limit, see
   migrations/20261130_money_blockers.sql), because a serverless function
   has no memory between cold starts or between instances. Without
   Supabase, or if it errors, it falls back to a per-instance in-memory
   counter: weaker, but still bounded, never "unlimited".

   Env (names only): ASK_DAILY_CAP, ASK_HOURLY_PER_IP, LISTING_DAILY_CAP,
   LISTING_HOURLY_PER_IP. */

import crypto from "node:crypto";
import { supabaseEnv, serviceHeaders } from "./supabaseRest.mjs";

const mem = new Map(); // key -> { start, hits }

function memHit(key, windowMs, max, now) {
  const start = Math.floor(now / windowMs) * windowMs;
  const cur = mem.get(key);
  const row = cur && cur.start === start ? cur : { start, hits: 0 };
  row.hits += 1;
  mem.set(key, row);
  if (mem.size > 5000) mem.delete(mem.keys().next().value);
  return row.hits <= max;
}

async function dbHit(cfg, key, windowSeconds, max, fetchImpl) {
  const r = await fetchImpl(`${cfg.url}/rest/v1/rpc/hit_rate_limit`, {
    method: "POST",
    headers: serviceHeaders(cfg),
    body: JSON.stringify({ p_key: key, p_window_seconds: windowSeconds, p_max: max }),
  });
  if (!r.ok) throw new Error(`rate limit store ${r.status}`);
  return (await r.json()) === true;
}

/* True when this hit is within the cap. */
export async function hit(key, { windowSeconds, max, env = process.env, fetchImpl = fetch, now = Date.now() }) {
  const cfg = supabaseEnv(env);
  if (cfg.canWrite) {
    try { return await dbHit(cfg, key, windowSeconds, max, fetchImpl); }
    catch (err) { console.error("rate limit store failed, using memory:", err.message); }
  }
  return memHit(key, windowSeconds * 1000, max, now);
}

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : d);
const hashIp = (ip) => crypto.createHash("sha256").update(String(ip || "unknown")).digest("hex").slice(0, 16);

export const LIMIT_DEFAULTS = {
  ask: { perIpHour: 30, perDay: 2000 },
  listing: { perIpHour: 60, perDay: 5000 },
};

/* Check both layers for one request. name is "ask" or "listing".
   Returns { ok:true } or { ok:false, scope:"ip"|"daily" }. */
export async function checkLimits(name, ip, { env = process.env, fetchImpl = fetch, now = Date.now() } = {}) {
  const up = name.toUpperCase();
  const d = LIMIT_DEFAULTS[name];
  const perIp = num(env[`${up}_HOURLY_PER_IP`], d.perIpHour);
  const perDay = num(env[`${up}_DAILY_CAP`], d.perDay);
  const day = new Date(now).toISOString().slice(0, 10);
  if (!(await hit(`${name}:ip:${hashIp(ip)}`, { windowSeconds: 3600, max: perIp, env, fetchImpl, now }))) return { ok: false, scope: "ip" };
  if (!(await hit(`${name}:day:${day}`, { windowSeconds: 86400, max: perDay, env, fetchImpl, now }))) return { ok: false, scope: "daily" };
  return { ok: true };
}

export const _resetMemoryLimits = () => mem.clear();
