import React from "react";
import { C_HEX as H, mono, heading, sans } from "../theme.js";

/* Phase 0: the brand opening. "The other sticker."

   The window sticker is the one document every buyer recognizes as the
   dealer's version of the truth, so the first screen is literally the
   other one: same Monroney grammar (black bar, line items, a total, fine
   print), but every line is something the buyer gets and the total is
   what people keep.

   One way in: START FREE goes to the same Start screen the app uses as
   home, so the front door and the app ask the same first question. The
   one exception is urgency: someone standing at a dealer skips straight
   to dealer mode. Start itself carries the guidance-and-control contract
   (situations to be guided, doors to grab the wheel).

   Shown to first-time visitors only (see entryRoute in data/road.js). */

/* Fixed navy rather than C.ink: this panel is always dark, and C.ink
   flips light inside a .ds-dark container. */
const NAVY = H.ink;
const ON_NAVY_SOFT = "#B9C6D6";
const ON_NAVY_MUTED = "#8FB0CE";

export const STICKER_LINES = [
  ["What the car is really worth", "LIVE MARKET"],
  ["What every fee really is", "DECODED"],
  ["What your money should cost", "YOUR RATE"],
  ["What to say at the table", "YOUR WORDS"],
  ["When to walk away", "YOUR CALL"],
];

/* TODO(brand): the mockup's "AVG KEPT PER DECODED DEAL $1,410+" row.
   It's a population claim and we have no data behind it yet (start.js
   keeps the same number off the Start screen for the same reason), so it
   is null and the row is hidden. It returns when this is sourced from
   decode data: set it to the average dollars kept per decoded deal, a
   plain number, and the row renders as "$N+". */
export const KEPT_PER_DEAL = null;

/* The sticker total's text, or null when there is no real number to show.
   Anything but a finite number (null, a string, NaN) hides the row. */
export function keptPerDealLabel(value = KEPT_PER_DEAL) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return `$${Math.round(value).toLocaleString("en-US")}+`;
}

export const STICKER_FINE = "NO ACCOUNT REQUIRED · STAYS ON THIS PHONE · NEVER SOLD TO DEALERS · NEW AND USED, ANY LOT, ANY STATE";

/* The mark: "Buy" in ink, "NotSold" in the brand green. */
export function BrandMark({ size = 40, as: Tag = "span", style }) {
  return (
    <Tag style={{ fontFamily: heading, fontWeight: 700, fontSize: size, lineHeight: 1, letterSpacing: "0.01em", margin: 0, ...style }}>
      <span style={{ color: H.ink }}>Buy</span>
      <span style={{ color: H.green }}>NotSold</span>
    </Tag>
  );
}

export function BrandOpening({ onStart, onDealer }) {
  const kept = keptPerDealLabel();
  return (
    <div className="ds-onnavy" style={{ flex: 1, minHeight: 0, overflowY: "auto", background: NAVY, padding: "24px 16px 28px" }}>
      <div
        style={{
          maxWidth: 340, margin: "0 auto", background: H.card, color: H.ink,
          boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
          /* A sticker on glass sits a hair off square. Static, so there
             is nothing for reduced motion to stop. */
          transform: "rotate(-1deg)",
        }}
      >
        <div style={{ background: H.ink, padding: "9px 14px" }}>
          <p style={{ margin: 0, fontFamily: mono, fontSize: 12, letterSpacing: "0.12em", color: ON_NAVY_MUTED }}>
            THE OTHER WINDOW STICKER
          </p>
        </div>
        <div style={{ padding: "14px 14px 4px" }}>
          <BrandMark as="h1" size={40} />
          <p style={{ margin: "10px 0 0", fontFamily: heading, fontWeight: 600, fontSize: 20, lineHeight: 1.25 }}>
            Their sticker sells the car.<br />You buy. You don&apos;t get sold.
          </p>
        </div>
        <dl style={{ margin: 0, padding: "8px 14px 2px" }}>
          {STICKER_LINES.map(([k, v], i) => (
            <div
              key={k}
              style={{
                display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "7px 0",
                borderBottom: i < STICKER_LINES.length - 1 ? `1px dashed ${H.line}` : "none",
              }}
            >
              <dt style={{ fontFamily: sans, fontSize: 14, color: H.inkSoft }}>{k}</dt>
              <dd style={{ margin: 0, fontFamily: mono, fontSize: 12, fontWeight: 700, letterSpacing: "0.04em", color: H.green, textAlign: "right", whiteSpace: "nowrap" }}>{v}</dd>
            </div>
          ))}
        </dl>
        {/* The total row only shows a real, sourced number. Without one the
            sticker still closes with its rule, just no claim on it. */}
        {kept ? (
          <div style={{ margin: "6px 14px 12px", borderTop: `2px solid ${H.ink}`, paddingTop: 8, display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em" }}>AVG KEPT PER DECODED DEAL</span>
            <span style={{ fontFamily: heading, fontWeight: 700, fontSize: 28, color: H.green }}>{kept}</span>
          </div>
        ) : (
          <div aria-hidden="true" style={{ margin: "6px 14px 12px", borderTop: `2px solid ${H.ink}` }} />
        )}
        <p style={{ margin: 0, background: H.neutralTint, padding: "9px 14px 11px", fontFamily: mono, fontSize: 12, lineHeight: 1.6, color: H.inkSoft, letterSpacing: "0.02em" }}>
          {STICKER_FINE}
        </p>
      </div>

      <div style={{ maxWidth: 340, margin: "22px auto 0", display: "flex", flexDirection: "column", gap: 10 }}>
        <button
          onClick={onStart}
          style={{ borderRadius: 12, 
            minHeight: 60, padding: "11px 14px", border: "none", background: H.green, color: "#FFFFFF",
            cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
          }}
        >
          <span style={{ fontFamily: heading, fontWeight: 700, fontSize: 19, letterSpacing: "0.04em" }}>
            START FREE <span aria-hidden="true">→</span>
          </span>
          <span style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em" }}>NO ACCOUNT. TELL US YOUR SITUATION.</span>
        </button>
        <button
          onClick={onDealer}
          style={{ borderRadius: 14, 
            minHeight: 56, padding: "10px 14px", border: `1px solid ${ON_NAVY_MUTED}`, background: "transparent", color: "#FFFFFF",
            cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
          }}
        >
          <span style={{ fontFamily: heading, fontWeight: 700, fontSize: 17, letterSpacing: "0.04em" }}>I&apos;M AT A DEALER RIGHT NOW</span>
          <span style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: ON_NAVY_SOFT, lineHeight: 1.45 }}>
            SKIP AHEAD: RANK YOUR TEST DRIVES, WORK THE DEAL
          </span>
        </button>
      </div>
      <p style={{ maxWidth: 340, margin: "16px auto 0", textAlign: "center", fontFamily: mono, fontSize: 12, lineHeight: 1.55, letterSpacing: "0.04em", color: ON_NAVY_MUTED }}>
        EVERY SCREEN, BOTH WAYS: A GUIDED NEXT STEP, AND THE WHEEL IF YOU WANT IT
      </p>
    </div>
  );
}
