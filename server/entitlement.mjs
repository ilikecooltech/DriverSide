/* Server-side entitlement: does this signed-in account hold an active Deal
   Pass? The browser's own "I have a pass" flag is a convenience for the UI
   and is never trusted for anything that costs us money or mints value.

   A pass is a row in public.passes (written by the server, never by the
   user; see migrations/20261108_accounts.sql). Active means status
   'active' and not past expires_at. */

import { supabaseEnv, serviceHeaders, verifyUser } from "./supabaseRest.mjs";

export const PAID_COHORTS = ["paid_full", "paid_founding"];

/* The best active pass for a user, or null. Paid beats comped. */
export async function activePassFor(userId, env = process.env, fetchImpl = fetch) {
  const cfg = supabaseEnv(env);
  if (!cfg.canWrite || !userId) return null;
  const q = new URLSearchParams({
    select: "id,cohort,gift_depth,gifted_at,expires_at",
    user_id: `eq.${userId}`,
    status: "eq.active",
    or: `(expires_at.is.null,expires_at.gt.${new Date().toISOString()})`,
    order: "created_at.desc",
    limit: "5",
  });
  try {
    const r = await fetchImpl(`${cfg.url}/rest/v1/passes?${q}`, { headers: serviceHeaders(cfg) });
    if (!r.ok) return null;
    const rows = await r.json();
    if (!Array.isArray(rows) || !rows.length) return null;
    return rows.find((p) => PAID_COHORTS.includes(p.cohort)) || rows[0];
  } catch {
    return null;
  }
}

/* One call for every paid endpoint. Returns { ok:true, user, pass } or
   { ok:false, status, reason }. 401 = no valid sign-in, 403 = signed in but
   no active pass. Fails closed: if Supabase is not configured, nobody has
   an entitlement. */
export async function requireEntitlement(req, { env = process.env, fetchImpl = fetch, paidOnly = false } = {}) {
  const user = await verifyUser(req?.headers, env, fetchImpl);
  if (!user) return { ok: false, status: 401, reason: "sign_in_required" };
  const pass = await activePassFor(user.id, env, fetchImpl);
  if (!pass || (paidOnly && !PAID_COHORTS.includes(pass.cohort))) return { ok: false, status: 403, reason: "pass_required" };
  return { ok: true, user, pass };
}
