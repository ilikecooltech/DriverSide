import React, { useEffect, useState } from "react";
import { C, mono, heading, sans, fmt } from "../theme.js";
import { Kicker, PrimaryBtn, GhostBtn } from "./ui.jsx";
import { DRIVE_TAGS } from "../data/testDrives.js";
import { pickMessage } from "../lib/shareLink.js";
import { shareOut } from "../lib/share.js";
import { initAnalytics, track } from "../lib/analytics.js";

/* What a partner, parent or friend sees when a buyer sends "Help me
   pick?". Read-only, no account, nothing saved: the list lives in the
   link (see lib/shareLink.js). The helper can pick one and send it back
   through their own phone, and that's the whole loop for now. Opening
   the real app from here leaves the buyer's list behind. */

const tagLabel = (k) => DRIVE_TAGS.find((t) => t.key === k)?.label || null;
const day = (iso) => {
  if (!iso) return null;
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

function Stars({ n }) {
  return (
    <span style={{ fontFamily: mono, fontSize: n ? 17 : 13, letterSpacing: "0.06em", color: n ? C.accentText : C.inkSoft }}>
      {n ? <><span aria-hidden="true">{"★".repeat(n)}{"☆".repeat(5 - n)}</span><span className="ds-sr">{n} of 5 stars</span></> : "Not rated"}
    </span>
  );
}

function PickBtn({ on, title, onClick }) {
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={on ? `${title} is your pick` : `Pick ${title}`}
      style={{ minHeight: 44, padding: "0 16px", borderRadius: 999, border: `1px solid ${on ? C.accentText : C.control}`, background: on ? C.accentText : C.card, color: on ? "#fff" : C.ink, fontFamily: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer", flexShrink: 0 }}>
      {on ? "✓ My pick" : "Pick this"}
    </button>
  );
}

const card = { border: `1px solid ${C.line}`, borderRadius: 14, background: C.card, padding: 14, display: "flex", flexDirection: "column", gap: 6 };

export function SharedView({ snap, onStart }) {
  const [pick, setPick] = useState(null);
  const [why, setWhy] = useState("");
  const [sent, setSent] = useState(null);

  useEffect(() => {
    initAnalytics();
    if (snap) track("shared_view_opened", { cars: snap.cars.length, drives: snap.drives.length, prices: snap.prices });
    else track("shared_view_broken");
    document.title = "Help pick the car · BuyNotSold";
  }, []);

  const choose = (t) => { setPick(pick === t ? null : t); setSent(null); };
  const send = async () => {
    const r = await shareOut({ title: "My pick", text: pickMessage(pick, why) });
    setSent(r);
    track("shared_pick_sent", { result: r, has_reason: Boolean(why.trim()) });
  };

  return (
    <div style={{ background: C.paper, minHeight: "100vh", display: "flex", justifyContent: "center", fontFamily: sans, color: C.ink }}>
      <div style={{ width: "100%", maxWidth: 520, display: "flex", flexDirection: "column", borderLeft: `1px solid ${C.line}`, borderRight: `1px solid ${C.line}` }}>
        <header style={{ padding: "16px", background: C.card, borderBottom: `1px solid ${C.line}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontFamily: heading, fontWeight: 700, fontSize: 22 }}>Buy<span style={{ color: C.green }}>NotSold</span></span>
          <span style={{ fontSize: 13, fontWeight: 600, color: C.inkSoft }}>Shared with you</span>
        </header>
        <main id="ds-main" style={{ padding: "20px 16px 32px", display: "flex", flexDirection: "column", gap: 16 }}>
          {!snap ? (
            <>
              <h1 style={{ fontFamily: heading, fontWeight: 600, fontSize: 28, lineHeight: 1.12, margin: 0 }}>This link didn't come through.</h1>
              <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: C.inkSoft }}>
                Part of it may have been cut off when it was copied. Ask them to send it again.
              </p>
              <PrimaryBtn onClick={onStart} height={52}>OPEN BUYNOTSOLD</PrimaryBtn>
            </>
          ) : (
            <>
              <div>
                <Kicker style={{ letterSpacing: "0.1em", marginBottom: 8 }}>{snap.at ? `THEIR LIST AS OF ${day(snap.at).toUpperCase()}` : "THEIR LIST"}</Kicker>
                <h1 style={{ fontFamily: heading, fontWeight: 600, fontSize: 30, lineHeight: 1.1, margin: 0 }}>Help them pick the car.</h1>
                <p style={{ margin: "8px 0 0", fontSize: 14, lineHeight: 1.55, color: C.inkSoft }}>
                  These are in their order, best first. Pick the one you'd buy and send it back. No app or account needed.
                </p>
              </div>

              {snap.drives.length > 0 && (
                <section aria-label="How the test drives felt" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <h2 style={{ fontFamily: heading, fontWeight: 600, fontSize: 20, margin: 0 }}>How the test drives felt</h2>
                  {snap.drives.map((d, i) => (
                    <div key={`d${i}`} style={card}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: C.inkSoft }}>#{i + 1}{d.dealer ? ` · ${d.dealer}` : ""}</div>
                          <div style={{ fontWeight: 700, fontSize: 16, lineHeight: 1.3 }}>{d.title}</div>
                        </div>
                        <PickBtn on={pick === d.title} title={d.title} onClick={() => choose(d.title)} />
                      </div>
                      <div style={{ display: "flex", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
                        <Stars n={d.stars} />
                        {d.price ? <span style={{ fontSize: 14, fontWeight: 700 }}>{fmt(d.price)}</span> : null}
                      </div>
                      {d.tags.length > 0 && (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {d.tags.map(tagLabel).filter(Boolean).map((t) => (
                            <span key={t} style={{ fontSize: 12.5, fontWeight: 600, padding: "4px 10px", borderRadius: 999, background: C.neutralTint, color: C.ink }}>{t}</span>
                          ))}
                        </div>
                      )}
                      {d.note && <div style={{ fontSize: 14, lineHeight: 1.5, color: C.ink }}>“{d.note}”</div>}
                    </div>
                  ))}
                </section>
              )}

              {snap.cars.length > 0 && (
                <section aria-label="Their shortlist" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <h2 style={{ fontFamily: heading, fontWeight: 600, fontSize: 20, margin: 0 }}>Their shortlist</h2>
                  {snap.cars.map((c, i) => (
                    <div key={`c${i}`} style={card}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, color: C.inkSoft }}>#{i + 1}{c.dealer ? ` · ${c.dealer}` : ""}</div>
                          <div style={{ fontWeight: 700, fontSize: 16, lineHeight: 1.3 }}>{c.title}</div>
                        </div>
                        <PickBtn on={pick === c.title} title={c.title} onClick={() => choose(c.title)} />
                      </div>
                      <div style={{ fontSize: 13.5, lineHeight: 1.5, color: C.inkSoft }}>
                        {[c.price ? fmt(c.price) : null, c.miles ? `${c.miles.toLocaleString()} miles` : null, c.mpg ? `${c.mpg[0]}/${c.mpg[1]} mpg` : null, c.drivetrain].filter(Boolean).join(" · ") || "No details shared"}
                      </div>
                      {c.url && (
                        <a href={c.url} target="_blank" rel="noopener noreferrer nofollow" style={{ fontSize: 13, fontWeight: 700, color: C.accentText, minHeight: 32, display: "inline-flex", alignItems: "center" }}>
                          See the listing ↗
                        </a>
                      )}
                    </div>
                  ))}
                </section>
              )}

              {!snap.prices && <div style={{ fontSize: 13, color: C.inkSoft }}>They kept the prices to themselves.</div>}

              <section aria-label="Send your pick" style={{ border: `1px solid ${C.line}`, borderRadius: 14, background: C.card, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                <h2 style={{ fontFamily: heading, fontWeight: 600, fontSize: 20, margin: 0 }}>{pick ? `Your pick: ${pick}` : "Which would you buy?"}</h2>
                {pick ? (
                  <>
                    <label htmlFor="pick-why" style={{ fontSize: 13, fontWeight: 700 }}>Why? (optional)</label>
                    <textarea id="pick-why" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={280} rows={3}
                      placeholder="Felt the safest, the car seat fit, better gas…"
                      style={{ fontFamily: "inherit", fontSize: 15, padding: 10, borderRadius: 12, border: `1px solid ${C.control}`, background: C.paper, color: C.ink, resize: "vertical" }} />
                    <PrimaryBtn onClick={send} height={52}>SEND MY PICK</PrimaryBtn>
                    <div role="status" aria-live="polite" style={{ fontSize: 13, color: C.inkSoft, minHeight: 18 }}>
                      {sent === "copied" ? "Copied. Paste it into your text to them." : sent === "failed" ? "Couldn't open sharing on this phone. Text them your pick." : sent === "shared" ? "Thanks for helping." : ""}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: 14, lineHeight: 1.5, color: C.inkSoft }}>Tap “Pick this” on any car above.</div>
                )}
              </section>

              <div style={{ fontSize: 12.5, lineHeight: 1.55, color: C.inkSoft }}>
                This list lives in the link itself. BuyNotSold doesn't keep a copy, and nobody gets your name or number.
              </div>
              <GhostBtn onClick={() => { track("shared_view_start"); onStart(); }}>Shopping for a car too? Start free →</GhostBtn>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
