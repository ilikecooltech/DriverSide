import crypto from "node:crypto";
import { supabaseEnv, serviceHeaders, verifyUser } from "../server/supabaseRest.mjs";
import { requireEntitlement, activePassFor } from "../server/entitlement.mjs";

/* Deal Pass — the money, server side.

   Everything that must not be forgeable lives here: what a pass costs,
   whether a promo code is real, and (later) the Stripe call. The client
   is never trusted with any of it and never receives a list of codes.

   TEST MODE: with no STRIPE_SECRET_KEY the checkout action returns a
   simulated session and the whole flow works end to end without a charge.
   Adding the key flips it to real hosted Stripe Checkout — card data
   never touches our app either way. See DEPLOY.md for the setup. */

const PRICE_CENTS = { founding: 1900, list: 2900, bundle: 4900 };
const FOUNDING_ACTIVE = true;

/* Codes are issued in batches and validated by signature, so no list of
   live codes exists in the bundle, in this file, or in any response. A
   code is only ever checked one at a time, and only the server can mint
   one. */
const BATCHES = ["FOUNDER", "CREATOR", "PARTNER", "MAKEGOOD", "GIFT"];
/* BATCH-DDRRRR-CCCC. The body carries the issue day (2 chars, base-30)
   and 4 random chars; the tail is a 4-character HMAC.

   Both widths were found by testing rather than chosen. A 2-char check
   scanned across the batch window gave a random guess roughly a 1-in-30
   chance of validating — fine as a typo check, useless as a credential;
   reading the day out of the code instead means exactly one signature to
   verify, over 30^4 (~810k). And 2 random chars gave only 900 codes per
   batch-day, which collided inside a 40-code batch; 4 gives 810k. */
/* Body is the 2-char issue day plus 7 random characters. Codes minted
   before Nov 2026 carry 4 random characters (a 6-char body) and still
   validate; only new codes are longer. */
const CODE_RE = /^(FOUNDER|CREATOR|PARTNER|MAKEGOOD|GIFT)-([A-Z0-9]{6}|[A-Z0-9]{9})-([A-Z0-9]{4})$/;
const RANDOM_CHARS = 7;
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ2345678"; // exactly 30, no look-alikes
const RADIX = 30;
const DAY_CYCLE = RADIX * RADIX; // 900 days, far beyond any batch window

/* Batch lifetimes. Nothing is evergreen — every batch has an end date, so
   a code that leaks onto Reddit dies on its own. Gift codes are the
   shortest at 30 days. */
const BATCH_DAYS = { FOUNDER: 120, CREATOR: 120, PARTNER: 180, MAKEGOOD: 90, GIFT: 30 };

/* No fallback, on purpose. A hard-coded dev secret lives in the public
   repo, so anyone could mint codes that validate. With PROMO_SIGNING_SECRET
   unset, codes can be neither issued nor accepted: fail closed. */
export class SecretMissingError extends Error {
  constructor() { super("PROMO_SIGNING_SECRET is not set"); this.name = "SecretMissingError"; }
}
function secret() {
  const s = String(process.env.PROMO_SIGNING_SECRET || "").trim();
  if (!s) throw new SecretMissingError();
  return s;
}

const b32 = (buf, n) => [...buf].map((b) => ALPHA[b % ALPHA.length]).join("").slice(0, n);

/* Uniform random characters. Bytes at or above 240 are thrown away so
   every letter is equally likely (256 isn't a multiple of 30, and a plain
   modulo favored the first 16 letters). 7 characters is 30^7, about 22
   billion bodies per day: a 500-code batch collides about once in
   180,000 batches instead of about one in four. */
function randomChars(n) {
  let out = "";
  while (out.length < n) {
    for (const b of crypto.randomBytes(n * 2)) {
      if (b < 240 && out.length < n) out += ALPHA[b % 30];
    }
  }
  return out;
}

function checkFor(batch, body) {
  const h = crypto.createHmac("sha256", secret()).update(`${batch}:${body}`).digest();
  return b32(h, 4);
}

const encodeDay = (day) => {
  const v = ((day % DAY_CYCLE) + DAY_CYCLE) % DAY_CYCLE;
  return ALPHA[Math.floor(v / RADIX)] + ALPHA[v % RADIX];
};

/* Recover the issue day from its 2-char encoding, given today. Exact for
   any batch window shorter than DAY_CYCLE. */
function decodeDay(enc, today) {
  const hi = ALPHA.indexOf(enc[0]);
  const lo = ALPHA.indexOf(enc[1]);
  if (hi < 0 || lo < 0 || hi >= RADIX || lo >= RADIX) return null;
  const v = hi * RADIX + lo;
  return today - (((today - v) % DAY_CYCLE) + DAY_CYCLE) % DAY_CYCLE;
}

const dayNow = () => Math.floor(Date.now() / 86400000);

/* Mint a code. Server-only — there is no client path to this. */
export function issueCode(batch, issuedDay = dayNow()) {
  if (!BATCHES.includes(batch)) throw new Error("unknown batch");
  secret(); // throws SecretMissingError before any random work
  const body = encodeDay(issuedDay) + randomChars(RANDOM_CHARS);
  return `${batch}-${body}-${checkFor(batch, body)}`;
}

/* Validate one code. Returns { ok, batch, reason }. Never enumerates.

   Signature proves we issued it; the day-window proves it has not
   outlived its batch. Single use is the one property this cannot enforce
   alone — it needs somewhere to record a redemption. See REDEMPTION
   STORE below. */
export function validateCode(code, now = Date.now()) {
  const s = String(code || "").trim().toUpperCase();
  if (!s) return { ok: false, reason: "empty" };
  const m = CODE_RE.exec(s);
  if (!m) return { ok: false, reason: "malformed" };
  const [, batch, body, check] = m;

  try { secret(); } catch { return { ok: false, reason: "not_configured" }; }

  /* Constant-shape comparison: signature first, then expiry, and one
     reason for every failure so the endpoint cannot be used to tell a
     forged code from an expired one. */
  if (checkFor(batch, body) !== check) return { ok: false, reason: "invalid_or_expired" };

  const today = Math.floor(now / 86400000);
  const issuedDay = decodeDay(body.slice(0, 2), today);
  if (issuedDay === null) return { ok: false, reason: "invalid_or_expired" };

  const window = BATCH_DAYS[batch] ?? 90;
  const expiresDay = issuedDay + window;
  if (today > expiresDay || today < issuedDay) return { ok: false, reason: "invalid_or_expired" };

  return { ok: true, batch, code: s, issuedDay, expiresDay };
}

/* ── REDEMPTION STORE ───────────────────────────────────────────────────
   Single use is enforced by a primary key in Supabase
   (public.promo_redemptions, migration 20261130_money_blockers.sql), so it
   holds across serverless instances and cold starts. Only a SHA-256 of the
   code is stored. The insert is the check: if two requests race for one
   code, exactly one insert succeeds.

   Returns "ok" (first use), "used" (already spent) or "unavailable" (store
   not configured or erroring). "unavailable" is a refusal, never a pass:
   with no durable store we cannot promise single use, so we do not redeem. */
export async function markRedeemed(code, { batch, userId = null } = {}, env = process.env, fetchImpl = fetch) {
  const cfg = supabaseEnv(env);
  if (!cfg.canWrite) return "unavailable";
  const code_hash = crypto.createHash("sha256").update(String(code)).digest("hex");
  try {
    const r = await fetchImpl(`${cfg.url}/rest/v1/promo_redemptions`, {
      method: "POST",
      headers: serviceHeaders(cfg, { Prefer: "return=minimal" }),
      body: JSON.stringify({ code_hash, batch, user_id: userId }),
    });
    if (r.status === 409) return "used";
    return r.ok ? "ok" : "unavailable";
  } catch {
    return "unavailable";
  }
}

/* Record the comped pass for a signed-in redeemer, so the server (not the
   browser) knows they are entitled. Guests redeem without an account and
   get no server-side entitlement until they sign in and redeem again. */
async function grantCompedPass(user, batch, env, fetchImpl) {
  const cfg = supabaseEnv(env);
  try {
    const r = await fetchImpl(`${cfg.url}/rest/v1/passes`, {
      method: "POST",
      headers: serviceHeaders(cfg, { Prefer: "return=minimal" }),
      body: JSON.stringify({ user_id: user.id, email: user.email, product: "deal_pass", cohort: "comped_batch", amount_cents: 0, gift_depth: batch === "GIFT" ? 1 : 0 }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/* One gift per pass, claimed atomically: the update only matches while
   gifted_at is still null, so a double-tap or a race mints one code. */
async function claimGift(passId, env, fetchImpl) {
  const cfg = supabaseEnv(env);
  const q = new URLSearchParams({ id: `eq.${passId}`, gifted_at: "is.null", select: "id" });
  try {
    const r = await fetchImpl(`${cfg.url}/rest/v1/passes?${q}`, {
      method: "PATCH",
      headers: serviceHeaders(cfg, { Prefer: "return=representation" }),
      body: JSON.stringify({ gifted_at: new Date().toISOString() }),
    });
    if (!r.ok) return false;
    const rows = await r.json();
    return Array.isArray(rows) && rows.length === 1;
  } catch {
    return false;
  }
}

async function stripeCheckout({ priceCents, origin }) {
  const KEY = process.env.STRIPE_SECRET_KEY;
  const body = new URLSearchParams({
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(priceCents),
    "line_items[0][price_data][product_data][name]": "DriverSide Deal Pass",
    "line_items[0][price_data][product_data][description]": "One vehicle. Every script, counter and rebuttal for this negotiation.",
    success_url: `${origin}/?pass=ok&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/?pass=cancelled`,
  });
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!r.ok) throw new Error(`stripe ${r.status}`);
  return r.json();
}

const MAX_GIFT_DEPTH = 2;
const deny = (res, status, reason) => res.status(status).json({ ok: false, reason });

export default async function handler(req, res) {
  const action = String(req.query?.action || req.body?.action || "").toLowerCase();
  const live = Boolean(process.env.STRIPE_SECRET_KEY);
  const priceCents = FOUNDING_ACTIVE ? PRICE_CENTS.founding : PRICE_CENTS.list;

  try {
    if (action === "checkout") {
      if (!live) {
        /* Test mode: no charge, no card, no account — the rest of the
           flow is identical so the real thing swaps in cleanly. */
        return res.json({
          mode: "test",
          ok: true,
          priceCents,
          sessionId: `test_${crypto.randomBytes(8).toString("hex")}`,
          note: "TEST MODE — no payment provider configured, no charge made",
        });
      }
      const origin = req.headers?.origin || `https://${req.headers?.host || "driverside.ai"}`;
      const session = await stripeCheckout({ priceCents, origin });
      return res.json({ mode: "live", ok: true, priceCents, sessionId: session.id, url: session.url });
    }

    /* Who does the server say holds a pass? The browser's own flag is a
       UI convenience; this is the answer that counts. */
    if (action === "entitlement") {
      const user = await verifyUser(req.headers);
      if (!user) return deny(res, 401, "sign_in_required");
      const pass = await activePassFor(user.id);
      return res.json({ ok: true, entitled: Boolean(pass), cohort: pass?.cohort || null });
    }

    if (action === "redeem") {
      const code = req.query?.code || req.body?.code;
      const v = validateCode(code);
      if (v.reason === "not_configured") return deny(res, 503, "unavailable");
      /* One shape for every failure: a caller must not be able to tell a
         wrong batch from an expired code from a used one, or the endpoint
         becomes an oracle for guessing codes. */
      if (!v.ok) return deny(res, 400, "invalid");
      const user = await verifyUser(req.headers); // optional: guests may redeem
      const spent = await markRedeemed(v.code, { batch: v.batch, userId: user?.id || null });
      if (spent === "unavailable") return deny(res, 503, "unavailable");
      if (spent === "used") return deny(res, 400, "invalid");
      if (user) {
        const granted = await grantCompedPass(user, v.batch, process.env, fetch);
        if (!granted) console.error("redeem: code spent but pass row not written");
      }
      return res.json({ ok: true, batch: v.batch, expiresDay: v.expiresDay, entitled: Boolean(user) });
    }

    if (action === "gift") {
      /* Minting a code is minting value: needs a signed-in account with
         an active pass, and depth and one-gift-per-pass come from the
         server's own record, not from anything the browser sends. */
      const ent = await requireEntitlement(req);
      if (!ent.ok) return deny(res, ent.status, ent.reason);
      const depth = Number(ent.pass.gift_depth ?? 0);
      if (!Number.isFinite(depth) || depth >= MAX_GIFT_DEPTH) return deny(res, 400, "chain_depth");
      if (ent.pass.gifted_at) return deny(res, 400, "already_gifted");
      const code = issueCode("GIFT"); // throws if PROMO_SIGNING_SECRET is unset, before the gift is claimed
      if (!(await claimGift(ent.pass.id, process.env, fetch))) return deny(res, 400, "already_gifted");
      return res.json({ ok: true, code, days: BATCH_DAYS.GIFT, depth: depth + 1 });
    }

    if (action === "refund") {
      /* The $290 promise: a button, never a form. This used to return ok
         to anyone with no refund behind it. Now: sign-in is required, and
         live mode is disabled until the Stripe refund call and the webhook
         that records payment intents exist (see DEPLOY.md). It must not
         say "refunded" when no money moved. Test mode has no money, so it
         stays a simulated success for a signed-in user. */
      const user = await verifyUser(req.headers);
      if (!user) return deny(res, 401, "sign_in_required");
      if (live) return deny(res, 501, "refund_unavailable");
      return res.json({ ok: true, mode: "test", refundedAt: Date.now() });
    }

    return deny(res, 400, "unknown_action");
  } catch (err) {
    if (err instanceof SecretMissingError) {
      console.error("pass endpoint: PROMO_SIGNING_SECRET is not set");
      return deny(res, 503, "unavailable");
    }
    console.error("pass endpoint failed:", err.message);
    return deny(res, 502, "upstream");
  }
}
