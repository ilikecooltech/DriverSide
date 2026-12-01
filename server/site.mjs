/* The app's public address on the server side (api/* and server/*),
   mirroring src/config/site.js. Set SITE_URL in Vercel when the domain
   changes; until then the fallback is the domain that works today. */
const FALLBACK = "https://www.driverside.ai";

export const SITE_URL = String(process.env.SITE_URL || FALLBACK).replace(/\/+$/, "");
