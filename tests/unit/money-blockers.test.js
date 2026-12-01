import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import handler, { issueCode, validateCode, markRedeemed } from "../../api/pass.js";
import { requireEntitlement } from "../../server/entitlement.mjs";
import { checkLimits, _resetMemoryLimits } from "../../server/limits.mjs";
import { answerQuestion } from "../../server/ask.mjs";
import { listingRequest } from "../../server/lookup.mjs";

const SB = { SUPABASE_URL: "https://x.supabase.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" };
const JWT = "aaa.bbb.ccc";
const authed = { authorization: `Bearer ${JWT}` };
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

/* A tiny fake Supabase: auth user, passes, promo_redemptions, rpc. */
function fakeSupabase({ user = { id: "u1", email: "a@b.co", email_confirmed_at: "2026-01-01" }, passes = [], failStore = false } = {}) {
  const spent = new Set();
  const calls = [];
  const f = vi.fn(async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.endsWith("/auth/v1/user")) return init.headers?.Authorization === `Bearer ${JWT}` && user ? json(user) : json({}, 401);
    if (failStore) return json({}, 500);
    if (u.includes("/rest/v1/promo_redemptions")) {
      const { code_hash } = JSON.parse(init.body);
      if (spent.has(code_hash)) return json({}, 409);
      spent.add(code_hash);
      return json({}, 201);
    }
    if (u.includes("/rest/v1/passes") && (init.method || "GET") === "GET") return json(passes);
    if (u.includes("/rest/v1/passes") && init.method === "PATCH") {
      const p = passes[0];
      if (!p || p.gifted_at) return json([]);
      p.gifted_at = "now";
      return json([{ id: p.id }]);
    }
    if (u.includes("/rest/v1/passes") && init.method === "POST") return json({}, 201);
    if (u.includes("/rpc/hit_rate_limit")) return json(true);
    return json({}, 404);
  });
  f.calls = calls;
  return f;
}

function call(query, headers = {}) {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  return handler({ query, body: {}, headers }, res).then(() => res);
}

const saved = { ...process.env };
beforeEach(() => {
  Object.keys(SB).forEach((k) => delete process.env[k]);
  delete process.env.STRIPE_SECRET_KEY;
  process.env.PROMO_SIGNING_SECRET = "test-only-promo-secret-not-for-production";
  _resetMemoryLimits();
});
afterEach(() => { vi.unstubAllGlobals(); process.env = { ...saved }; });

describe("promo signing secret fails closed", () => {
  it("cannot issue or validate a code with no PROMO_SIGNING_SECRET", () => {
    const code = issueCode("GIFT");
    delete process.env.PROMO_SIGNING_SECRET;
    expect(() => issueCode("GIFT")).toThrow(/PROMO_SIGNING_SECRET/);
    expect(validateCode(code)).toMatchObject({ ok: false, reason: "not_configured" });
  });

  it("rejects a code forged with the old public dev secret", async () => {
    const crypto = await import("node:crypto");
    const body = "AB" + "KKKKKKK";
    const check = [...crypto.createHmac("sha256", "driverside-dev-only-not-a-secret").update(`FOUNDER:${body}`).digest()]
      .map((b) => "ABCDEFGHJKMNPQRSTUVWXYZ2345678"[b % 30]).join("").slice(0, 4);
    expect(validateCode(`FOUNDER-${body}-${check}`).ok).toBe(false);
  });

  it("the endpoint answers 503 for redeem and gift, never ok", async () => {
    delete process.env.PROMO_SIGNING_SECRET;
    expect((await call({ action: "redeem", code: "GIFT-AAAAAA-AAAA" })).code).toBe(503);
  });
});

describe("durable single use", () => {
  it("first redemption wins, second is refused (same shape as any bad code)", async () => {
    const f = fakeSupabase();
    vi.stubGlobal("fetch", f);
    Object.assign(process.env, SB);
    const code = issueCode("GIFT");
    const a = await call({ action: "redeem", code });
    const b = await call({ action: "redeem", code });
    expect(a.body).toMatchObject({ ok: true, batch: "GIFT" });
    expect(b.code).toBe(400);
    expect(b.body).toEqual({ ok: false, reason: "invalid" });
  });

  it("stores only a hash, never the code", async () => {
    const f = fakeSupabase();
    const code = issueCode("FOUNDER");
    await markRedeemed(code, { batch: "FOUNDER" }, SB, f);
    const body = f.calls.find((c) => c.url.includes("promo_redemptions")).init.body;
    expect(body).not.toContain(code);
    expect(JSON.parse(body).code_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses to redeem when the store is not configured or erroring (no in-memory fallback)", async () => {
    expect(await markRedeemed("X", { batch: "GIFT" }, {}, fakeSupabase())).toBe("unavailable");
    expect(await markRedeemed("X", { batch: "GIFT" }, SB, fakeSupabase({ failStore: true }))).toBe("unavailable");
    const r = await call({ action: "redeem", code: issueCode("GIFT") });
    expect(r.code).toBe(503);
  });

  it("writes a comped pass for a signed-in redeemer", async () => {
    const f = fakeSupabase();
    vi.stubGlobal("fetch", f);
    Object.assign(process.env, SB);
    const r = await call({ action: "redeem", code: issueCode("PARTNER") }, authed);
    expect(r.body.entitled).toBe(true);
    const post = f.calls.find((c) => c.url.endsWith("/rest/v1/passes") && c.init.method === "POST");
    expect(JSON.parse(post.init.body)).toMatchObject({ user_id: "u1", cohort: "comped_batch", amount_cents: 0 });
  });
});

describe("server-side entitlement", () => {
  const paid = { id: "p1", cohort: "paid_founding", gift_depth: 0, gifted_at: null };

  it("401 with no token, 403 with a token but no pass, ok with a pass", async () => {
    expect(await requireEntitlement({ headers: {} }, { env: SB, fetchImpl: fakeSupabase() })).toMatchObject({ ok: false, status: 401 });
    expect(await requireEntitlement({ headers: authed }, { env: SB, fetchImpl: fakeSupabase({ passes: [] }) })).toMatchObject({ ok: false, status: 403 });
    expect(await requireEntitlement({ headers: authed }, { env: SB, fetchImpl: fakeSupabase({ passes: [paid] }) })).toMatchObject({ ok: true });
  });

  it("fails closed when Supabase is not configured", async () => {
    expect(await requireEntitlement({ headers: authed }, { env: {}, fetchImpl: fakeSupabase({ passes: [paid] }) })).toMatchObject({ ok: false, status: 401 });
  });

  it("rejects a malformed token without calling Supabase", async () => {
    const f = fakeSupabase({ passes: [paid] });
    expect((await requireEntitlement({ headers: { authorization: "Bearer nope" } }, { env: SB, fetchImpl: f })).ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it("gift needs auth and a pass, ignores a client-sent depth, and mints once per pass", async () => {
    const passes = [{ ...paid }];
    vi.stubGlobal("fetch", fakeSupabase({ passes }));
    Object.assign(process.env, SB);
    expect((await call({ action: "gift", depth: "0" })).code).toBe(401);
    const first = await call({ action: "gift", depth: "99" }, authed);
    expect(first.body).toMatchObject({ ok: true, depth: 1 });
    expect(validateCode(first.body.code).ok).toBe(true);
    const second = await call({ action: "gift" }, authed);
    expect(second.body).toEqual({ ok: false, reason: "already_gifted" });
  });

  it("gift is refused at max depth and with no pass", async () => {
    vi.stubGlobal("fetch", fakeSupabase({ passes: [{ ...paid, gift_depth: 2 }] }));
    Object.assign(process.env, SB);
    expect((await call({ action: "gift" }, authed)).body.reason).toBe("chain_depth");
    vi.stubGlobal("fetch", fakeSupabase({ passes: [] }));
    expect((await call({ action: "gift" }, authed)).code).toBe(403);
  });

  it("entitlement action reports what the server knows", async () => {
    vi.stubGlobal("fetch", fakeSupabase({ passes: [paid] }));
    Object.assign(process.env, SB);
    expect((await call({ action: "entitlement" }, authed)).body).toEqual({ ok: true, entitled: true, cohort: "paid_founding" });
    expect((await call({ action: "entitlement" })).code).toBe(401);
  });
});

describe("refund endpoint", () => {
  it("requires sign-in", async () => {
    vi.stubGlobal("fetch", fakeSupabase());
    Object.assign(process.env, SB);
    const r = await call({ action: "refund" });
    expect(r.code).toBe(401);
    expect(r.body.ok).toBe(false);
  });

  it("is disabled in live mode: never claims a refund that did not happen", async () => {
    vi.stubGlobal("fetch", fakeSupabase());
    Object.assign(process.env, SB, { STRIPE_SECRET_KEY: "set-in-test" });
    const r = await call({ action: "refund" }, authed);
    expect(r.code).toBe(501);
    expect(r.body.ok).toBe(false);
  });

  it("test mode, signed in: simulated success", async () => {
    vi.stubGlobal("fetch", fakeSupabase());
    Object.assign(process.env, SB);
    const r = await call({ action: "refund" }, authed);
    expect(r.body).toMatchObject({ ok: true, mode: "test" });
  });
});

describe("spend caps and rate limits", () => {
  it("per-address hourly limit, then recovers next window (memory fallback)", async () => {
    const env = { ASK_HOURLY_PER_IP: "3" };
    const t = 1_800_000_000_000;
    for (let i = 0; i < 3; i++) expect((await checkLimits("ask", "9.9.9.9", { env, now: t })).ok).toBe(true);
    expect(await checkLimits("ask", "9.9.9.9", { env, now: t })).toEqual({ ok: false, scope: "ip" });
    expect((await checkLimits("ask", "8.8.8.8", { env, now: t })).ok).toBe(true);
    expect((await checkLimits("ask", "9.9.9.9", { env, now: t + 3_700_000 })).ok).toBe(true);
  });

  it("global daily cap stops everyone, whoever calls", async () => {
    const env = { LISTING_DAILY_CAP: "2" };
    const t = 1_800_000_000_000;
    expect((await checkLimits("listing", "1.1.1.1", { env, now: t })).ok).toBe(true);
    expect((await checkLimits("listing", "2.2.2.2", { env, now: t })).ok).toBe(true);
    expect(await checkLimits("listing", "3.3.3.3", { env, now: t })).toEqual({ ok: false, scope: "daily" });
  });

  it("uses the durable store when configured, and falls back to memory if it errors", async () => {
    const f = fakeSupabase();
    await checkLimits("ask", "1.1.1.1", { env: SB, fetchImpl: f });
    expect(f.calls.some((c) => c.url.includes("/rpc/hit_rate_limit"))).toBe(true);
    const bad = vi.fn(async () => json({}, 500));
    expect((await checkLimits("ask", "5.5.5.5", { env: { ...SB, ASK_HOURLY_PER_IP: "1" }, fetchImpl: bad })).ok).toBe(true);
    expect((await checkLimits("ask", "5.5.5.5", { env: { ...SB, ASK_HOURLY_PER_IP: "1" }, fetchImpl: bad })).ok).toBe(false);
  });

  it("the durable store saying no is a no", async () => {
    const f = vi.fn(async () => json(false));
    expect(await checkLimits("ask", "1.1.1.1", { env: SB, fetchImpl: f })).toEqual({ ok: false, scope: "ip" });
  });

  it("/api/ask returns 429 over the cap and never calls the model", async () => {
    const env = { ANTHROPIC_API_KEY: "set-in-test", ASK_HOURLY_PER_IP: "1" };
    const model = vi.fn(async () => json({ content: [{ type: "text", text: "ok" }] }));
    const a = await answerQuestion({ body: { question: "hi" }, ip: "7.7.7.7", env, fetchImpl: model });
    const b = await answerQuestion({ body: { question: "hi" }, ip: "7.7.7.7", env, fetchImpl: model });
    expect(a.status).toBe(200);
    expect(b.status).toBe(429);
    expect(model).toHaveBeenCalledTimes(1);
  });

  it("/api/listing 429s over the cap without touching MarketCheck; bad VINs cost nothing", async () => {
    const env = { LISTING_HOURLY_PER_IP: "1" };
    const VIN = "1HGCM82633A004352";
    const up = vi.fn(async () => json({ listings: [] }));
    expect((await listingRequest({ vin: "nope", key: "k", ip: "6.6.6.6", env, fetchImpl: up })).status).toBe(200);
    expect(up).not.toHaveBeenCalled();
    expect((await listingRequest({ vin: VIN, key: "k", ip: "6.6.6.6", env, fetchImpl: up })).status).toBe(200);
    const over = await listingRequest({ vin: VIN, key: "k", ip: "6.6.6.6", env, fetchImpl: up });
    expect(over.status).toBe(429);
    expect(up.mock.calls.length).toBeLessThanOrEqual(2); // only the first real lookup reached upstream
  });
});
