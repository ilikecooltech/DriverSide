import { describe, it, expect } from "vitest";
import { SITE_URL } from "../../src/config/site.js";
import { SITE_URL as SERVER_SITE_URL } from "../../server/site.mjs";
import { carShareText, garageShareText } from "../../src/lib/share.js";

/* Every link the app hands out goes through one constant, so moving to a
   new domain is an env var change. Until it's set, links must keep
   pointing at the domain that works today. */
describe("site URL", () => {
  it("falls back to the live domain when no env var is set", () => {
    expect(SITE_URL).toBe(import.meta.env.VITE_SITE_URL ? import.meta.env.VITE_SITE_URL.replace(/\/+$/, "") : "https://www.driverside.ai");
    expect(SERVER_SITE_URL).toBe(process.env.SITE_URL ? process.env.SITE_URL.replace(/\/+$/, "") : "https://www.driverside.ai");
  });

  it("is the link in shared text", () => {
    expect(carShareText({ year: 2021, make: "Honda", model: "CR-V", price: 25000 })).toContain(SITE_URL);
    expect(garageShareText([{ title: "2021 Honda CR-V", price: 25000 }])).toContain(SITE_URL);
  });
});
