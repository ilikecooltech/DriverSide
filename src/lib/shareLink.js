/* "Bring someone": a read-only snapshot of the shortlist and the test
   drives, carried entirely inside a link.

   Why a link and not an account or a server row: the person helping
   (a partner, a parent, a friend) should not need an account, and
   BuyNotSold should not hold a copy of anyone's shopping list. The list
   is packed into the part of the address after "#", which browsers never
   send to a server, so it isn't in our logs or anyone else's.

   What goes in is chosen here, not by the screen: car titles, miles,
   a few facts, the listing link, how each drive felt. Prices are left
   out unless the buyer turns them on, and nothing from the car they own
   (its value, the loan) or their deal ever goes in. The reader treats
   the link as untrusted input: every field is checked, trimmed and
   capped, and anything odd is dropped rather than shown. */

import { DRIVE_TAGS } from "../data/testDrives.js";
import { SITE_URL } from "../config/site.js";

export const SHARE_PARAM = "with";
export const SHARE_VERSION = 1;
export const SHARE_CARS_CAP = 8;
export const SHARE_DRIVES_CAP = 8;
export const NOTE_CAP = 160;
/* A link that big is not ours; refuse it before parsing. */
const MAX_ENCODED = 12000;

const TAG_KEYS = new Set(DRIVE_TAGS.map((t) => t.key));

const str = (v, cap = 80) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, cap) : "");
const num = (v, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n <= max ? n : null;
};
/* Only plain web links go out or come back in. */
const webUrl = (v) => {
  const s = str(v, 400);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
};
const titleOf = (c) => str(c.title || [c.year, c.make, c.model, c.trim].filter(Boolean).join(" "));

/* What the link holds, from App state. Order is the buyer's ranking. */
export function buildSnapshot({ cars = [], drives = [] } = {}, { prices = false, notes = true, now = Date.now() } = {}) {
  const g = (Array.isArray(cars) ? cars : []).slice(0, SHARE_CARS_CAP).map((c) => {
    const row = { t: titleOf(c) };
    if (num(c.miles, 999999)) row.mi = num(c.miles, 999999);
    if (prices && num(c.price, 5000000)) row.p = num(c.price, 5000000);
    const mpg = num(c.mpgHwy, 200), mpgC = num(c.mpgCity, 200);
    if (mpg && mpgC) row.mpg = [mpgC, mpg];
    if (str(c.drivetrain, 30)) row.dt = str(c.drivetrain, 30);
    if (str(c.dealer, 60)) row.dl = str(c.dealer, 60);
    if (webUrl(c.url)) row.u = webUrl(c.url);
    return row;
  }).filter((r) => r.t);
  const d = (Array.isArray(drives) ? drives : []).slice(0, SHARE_DRIVES_CAP).map((x) => {
    const row = { t: titleOf(x) };
    if (num(x.stars, 5)) row.s = num(x.stars, 5);
    const tags = (x.tags || []).filter((k) => TAG_KEYS.has(k));
    if (tags.length) row.g = tags;
    if (notes && str(x.note, NOTE_CAP)) row.n = str(x.note, NOTE_CAP);
    if (prices && num(x.price, 5000000)) row.p = num(x.price, 5000000);
    if (str(x.dealer, 60)) row.dl = str(x.dealer, 60);
    return row;
  }).filter((r) => r.t);
  return { v: SHARE_VERSION, at: new Date(now).toISOString().slice(0, 10), pr: prices ? 1 : 0, c: g, d };
}

/* UTF-8 safe base64url, the same in the browser and in tests. */
function toB64Url(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64Url(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

export function encodeSnapshot(snap) {
  return toB64Url(JSON.stringify(snap));
}

export function shareUrl(snap, base = SITE_URL) {
  return `${String(base).replace(/\/+$/, "")}/#${SHARE_PARAM}=${encodeSnapshot(snap)}`;
}

/* Reads a link back into something safe to render, or null. */
export function decodeSnapshot(encoded) {
  if (typeof encoded !== "string" || !encoded || encoded.length > MAX_ENCODED || !/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  let raw;
  try {
    raw = JSON.parse(fromB64Url(encoded));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || raw.v !== SHARE_VERSION) return null;
  const prices = raw.pr === 1;
  const cars = (Array.isArray(raw.c) ? raw.c : []).slice(0, SHARE_CARS_CAP).map((r) => {
    if (!r || typeof r !== "object") return null;
    const title = str(r.t);
    if (!title) return null;
    const mpg = Array.isArray(r.mpg) && r.mpg.length === 2 && num(r.mpg[0], 200) && num(r.mpg[1], 200) ? [num(r.mpg[0], 200), num(r.mpg[1], 200)] : null;
    return {
      title,
      miles: num(r.mi, 999999),
      price: prices ? num(r.p, 5000000) : null,
      mpg,
      drivetrain: str(r.dt, 30) || null,
      dealer: str(r.dl, 60) || null,
      url: webUrl(r.u),
    };
  }).filter(Boolean);
  const drives = (Array.isArray(raw.d) ? raw.d : []).slice(0, SHARE_DRIVES_CAP).map((r) => {
    if (!r || typeof r !== "object") return null;
    const title = str(r.t);
    if (!title) return null;
    return {
      title,
      stars: num(r.s, 5) || 0,
      tags: (Array.isArray(r.g) ? r.g : []).filter((k) => TAG_KEYS.has(k)).slice(0, DRIVE_TAGS.length),
      note: str(r.n, NOTE_CAP) || null,
      price: prices ? num(r.p, 5000000) : null,
      dealer: str(r.dl, 60) || null,
    };
  }).filter(Boolean);
  if (!cars.length && !drives.length) return null;
  const at = /^\d{4}-\d{2}-\d{2}$/.test(raw.at) ? raw.at : null;
  return { at, prices, cars, drives };
}

/* The snapshot from an address hash ("#with=..."), or null. */
export function readShareHash(hash) {
  const m = /^#?with=([A-Za-z0-9_-]+)$/.exec(String(hash || ""));
  return m ? decodeSnapshot(m[1]) : null;
}

/* True when the address is a share link, even a broken one, so the app
   can say "this link didn't come through" instead of silently opening. */
export function isShareHash(hash) {
  return /^#?with=/.test(String(hash || ""));
}

/* The one-line message that goes with the link. */
export function shareMessage(snap) {
  const n = (snap.c?.length || 0), d = (snap.d?.length || 0);
  const what = [n ? `${n} car${n === 1 ? "" : "s"} I'm looking at` : null, d ? `${d} I test drove` : null].filter(Boolean).join(" and ");
  return `Help me pick? Here are the ${what}. No app or account needed.`;
}

/* What the helper sends back. Plain text, through their own phone. */
export function pickMessage(title, why = "") {
  const reason = str(why, 280);
  return [`My pick: ${title}.`, reason ? `Why: ${reason}` : null].filter(Boolean).join("\n");
}
