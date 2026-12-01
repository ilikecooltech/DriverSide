/* Server-only access to Supabase over plain HTTP, so the money code can be
   tested with a fake fetch and never needs a client library on the server.

   Env var NAMES only (values live in Vercel, never in the repo):
     SUPABASE_URL               (falls back to VITE_SUPABASE_URL)
     SUPABASE_ANON_KEY          (falls back to VITE_SUPABASE_ANON_KEY), used to verify a user's token
     SUPABASE_SERVICE_ROLE_KEY  used for the money tables; never sent to the browser

   Everything here returns null / false when not configured, and callers
   decide whether that means "fail closed" or "fall back". */

export function supabaseEnv(env = process.env) {
  const url = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const anon = String(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || "").trim();
  const service = String(env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return { url, anon, service, canVerify: Boolean(url && anon), canWrite: Boolean(url && service) };
}

export function serviceHeaders(cfg, extra = {}) {
  return { apikey: cfg.service, Authorization: `Bearer ${cfg.service}`, "content-type": "application/json", ...extra };
}

/* Verify a bearer token with Supabase Auth itself (no local JWT secret to
   leak or get wrong). Returns { id, email, emailConfirmed } or null. */
export async function verifyUser(headers = {}, env = process.env, fetchImpl = fetch) {
  const cfg = supabaseEnv(env);
  const raw = String(headers.authorization || headers.Authorization || "");
  const m = /^Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)$/.exec(raw.trim());
  if (!m || !cfg.canVerify) return null;
  try {
    const r = await fetchImpl(`${cfg.url}/auth/v1/user`, { headers: { apikey: cfg.anon, Authorization: `Bearer ${m[1]}` } });
    if (!r.ok) return null;
    const u = await r.json();
    if (!u?.id) return null;
    return { id: u.id, email: u.email || null, emailConfirmed: Boolean(u.email_confirmed_at) };
  } catch {
    return null;
  }
}
