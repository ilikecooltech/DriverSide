/* The one public address of the app, for every link it hands out (share
   text, and anything else that leaves the device). Read from
   VITE_SITE_URL at build time so the domain cutover is an env var flip in
   Vercel, not a code change; until then links keep pointing at the domain
   that works today. Server code has the same constant in server/site.mjs. */
const FALLBACK = "https://www.driverside.ai";

const fromEnv = (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SITE_URL) || "";

export const SITE_URL = String(fromEnv || FALLBACK).replace(/\/+$/, "");
