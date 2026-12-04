import React, { useEffect, useState } from "react";
import { C, mono, heading, highlight, sans, fmt } from "../theme.js";
import { JOURNEY_DOORS, resumeSummary, statsFromShop, planSteps } from "../data/start.js";
import { SITUATIONS } from "../data/road.js";
import { RoadIcon } from "./RoadIcons.jsx";
import { affordability } from "../data/tools.js";
import { OtpForm } from "./OtpForm.jsx";
import { signInCopy } from "../lib/supabase.js";
import { PassAnchor } from "./Paywall.jsx";
import { GhostBtn, useWide } from "./ui.jsx";

/* Phase 1 — Start.

   Replaces the old welcome screen and the guest interstitial behind it.
   That flow asked the same question twice — "SKIP FOR NOW" and "continue
   as guest" were one door wearing two coats — and made everyone settle an
   account decision before seeing anything. This one opens with the work
   instead: five doors, one per place a buyer can actually be standing.

   Guest-first is structural here rather than a button. There is no gate
   to clear; every door goes straight in. The account is one quiet line at
   the bottom, which is the whole of its presence on this screen. */

/* The verb on each plan tile, so it reads as something to tap. */
const PLAN_CTA = { rate: "Get a rate", budget: "Set it", cars: "Find cars", watch: "Pick one", quote: "Decode it" };

const TRUST = ["NO ACCOUNT NEEDED", "STAYS ON THIS PHONE", "NEVER SOLD TO DEALERS"];

/* The strip wants live inventory numbers, but a MarketCheck call on every
   landing view would spend the rate limit on decoration. One call, then
   six hours off the device's own copy. */
const STATS_CACHE = "ds_start_stats";
const STATS_TTL = 6 * 60 * 60 * 1000;

function readCachedStats(zip) {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_CACHE) || "null");
    if (raw && raw.zip === zip && Date.now() - raw.at < STATS_TTL) return raw.tiles;
  } catch {
    /* private mode, or someone cleared it — just refetch */
  }
  return null;
}

function writeCachedStats(zip, tiles) {
  try {
    localStorage.setItem(STATS_CACHE, JSON.stringify({ at: Date.now(), zip, tiles }));
  } catch {
    /* nothing to do; the strip refetches next time */
  }
}

/* Line icons for the doors. No emoji: they render differently on every
   phone and read as decoration. */
const DOOR_ICONS = {
  shop: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  garage: "M3 21V9l9-5 9 5v12M7 21v-7h10v7M7 17h10",
  finance: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 7h8M8 11h2M12 11h2M8 15h2M12 15h2",
  quote: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7",
  bought: "M20 6L9 17l-5-5",
};

function DoorIcon({ k }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={DOOR_ICONS[k] || DOOR_ICONS.shop} />
    </svg>
  );
}

export function Start({ cars, archetypeName, setup, onEnter, onSignedIn, hasPass = false, onOpenPass, signedIn = false, userName = null, watchingCount = 0, hasDeal = false, dealerSession = null, road = null, onGuide = null, onSituation = null, owned = [] }) {
  const zip = setup?.zip || "77471";
  const wide = useWide();
  const [tiles, setTiles] = useState(() => readCachedStats(zip) || []);
  const [signIn, setSignIn] = useState(false);
  const resume = resumeSummary({ cars, archetypeName });
  const afford = affordability({ budget: setup?.budget, down: setup?.down, apr: setup?.aprSet ? setup?.apr : null, term: setup?.term });
  const plan = planSteps({ setup, cars, watchingCount, hasDeal, affordMax: afford?.maxPrice || null });
  const doneCount = plan.filter((s) => s.done).length;
  const nextKey = plan.find((s) => !s.done)?.key || null;
  /* The checklist leads the page for everyone: it is the whole purchase
     on one card, and each step opens the screen that finishes it. */
  const showPlan = plan.length > 0;
  /* No road yet: ask the one starting question. */
  const asking = !road && Boolean(onSituation);
  /* The one big number on this screen: what the car they own is worth.
     Only shown once there is a real value (market listings or their own
     offer); never a placeholder. */
  const mine = (owned || []).find((c) => c?.value?.mid);
  const owes = mine && typeof mine.loanPayoff === "number" && mine.loanPayoff > 0 ? mine.loanPayoff : null;

  useEffect(() => {
    if (tiles.length) return;
    let dead = false;
    const q = new URLSearchParams({ zip: String(zip), radius: String(setup?.radius || 100) });
    fetch("/api/shop?" + q)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (dead || !d) return;
        const next = statsFromShop(d);
        if (next.length) {
          setTiles(next);
          writeCachedStats(zip, next);
        }
      })
      .catch(() => {
        /* no strip is fine — it is not load-bearing */
      });
    return () => {
      dead = true;
    };
  }, []);

  // Signed in while the form was open (or it was opened by mistake): go home.
  useEffect(() => { if (signedIn && signIn) setSignIn(false); }, [signedIn, signIn]);

  if (signIn && !signedIn)
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "24px 20px", minHeight: 0, overflowY: "auto" }}>
        <button
          onClick={() => setSignIn(false)}
          style={{ alignSelf: "flex-start", minHeight: 44, background: "none", border: "none", color: C.inkSoft, fontSize: 13, fontWeight: 700, cursor: "pointer", padding: 0 }}
        >
          ← Back
        </button>
        <h1 style={{ fontFamily: heading, fontWeight: 600, fontSize: 26, margin: "12px 0 6px" }}>{signInCopy().title}</h1>
        <div style={{ fontSize: 13, color: C.inkSoft, marginBottom: 16, lineHeight: 1.5 }}>
          {signInCopy().line}
        </div>
        <OtpForm onDone={(session) => onSignedIn(session)} autoFocus />
        <GhostBtn onClick={() => setSignIn(false)} style={{ marginTop: "auto" }}>
          Not now — just let me in
        </GhostBtn>
      </div>
    );


  const valueTile = mine && (
        <button
          onClick={() => onEnter({ tab: "garage" })}
          style={{ display: "block", width: wide ? "100%" : "calc(100% - 32px)", margin: wide ? 0 : "14px 16px 0", padding: "16px", borderRadius: 18, border: "none", background: C.card, color: C.ink, textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}
        >
          <span style={{ display: "block", fontSize: 14, color: C.inkSoft }}>Your {mine.title || "car"} is worth {mine.value.source === "market" ? "about" : ""}</span>
          <span style={{ display: "inline-block", fontFamily: heading, fontWeight: 700, fontSize: 46, lineHeight: 1.05, marginTop: 2, ...highlight(0.34) }}>{fmt(mine.value.mid)}</span>
          {owes != null && (
            <span style={{ display: "block", fontSize: 14, marginTop: 6 }}>
              {`You owe ${fmt(owes)}. `}
              <b style={{ color: mine.value.mid - owes >= 0 ? C.green : C.red }}>
                {mine.value.mid - owes >= 0 ? `${fmt(mine.value.mid - owes)} is yours to keep.` : `${fmt(owes - mine.value.mid)} more than it's worth.`}
              </b>
            </span>
          )}
          <span style={{ display: "block", fontSize: 13, color: C.inkSoft, marginTop: 6 }}>
            {mine.value.source === "market" ? `From asking prices of ${mine.value.count || "similar"} similar cars near you` : "From the offer you entered"}
          </span>
        </button>
  );

  return (
    <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
      {/* ── hero ──
          One starting question, the same one the brand opening leads to:
          which kind of purchase is this. Someone already on the Road gets
          their road instead, and the question moves to the Road's
          "change" link. */}
      <div style={{ padding: "22px 16px 16px", borderBottom: `1px solid ${C.line}` }}>
        <h1 style={{ fontFamily: heading, fontWeight: 700, fontSize: 34, lineHeight: 1.05, margin: 0, maxWidth: "16ch" }}>
          {asking ? <>What brings you <span style={highlight(0.36)}>here?</span></> : <>Where are you <span style={highlight(0.36)}>in the process?</span></>}
        </h1>
        <p style={{ color: C.inkSoft, fontSize: 14, marginTop: 8, marginBottom: 0, lineHeight: 1.5, maxWidth: "46ch" }}>
          {asking ? "Pick your situation and we'll lay out the road. Useful from the first tap." : "Pick where you are. You can jump anywhere later."}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
          {TRUST.map((t) => (
            <span
              key={t}
              style={{ borderRadius: 99, fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.green, background: C.greenBg, padding: "3px 8px" }}
            >
              {t}
            </span>
          ))}
        </div>
      </div>

      {!wide && valueTile}
      {/* Laptop: the journey on the left, your car and your money in a
          rail on the right, so the one big number stays in view. */}
      <div style={wide ? { display: "grid", gridTemplateColumns: "minmax(0, 1fr) 340px", gap: 20, padding: "0 16px 0 0", alignItems: "start" } : undefined}>
      <div>
      {/* ── the situations, most common first (see SITUATIONS) ── */}
      {asking && (
        <ul aria-label="Your situation" style={{ listStyle: "none", margin: "14px 16px 0", padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {SITUATIONS.map((s, i) => (
            <li key={s.key}>
              <button
                onClick={() => onSituation(s.key)}
                style={{ borderRadius: 14, 
                  width: "100%", display: "flex", alignItems: "center", gap: 12, minHeight: 72, padding: "12px 13px",
                  textAlign: "left", cursor: "pointer", fontFamily: "inherit", color: C.ink,
                  background: i === 0 ? C.greenBg : C.card, border: `1px solid ${i === 0 ? C.green : C.line}`,
                }}
              >
                <span aria-hidden="true" style={{ color: i === 0 ? C.green : C.accent, display: "flex" }}>
                  <RoadIcon name={s.key} size={22} />
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  {i === 0 && <span style={{ display: "block", fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.green }}>MOST BUYERS START HERE</span>}
                  <b style={{ display: "block", fontFamily: heading, fontWeight: 700, fontSize: 20, lineHeight: 1.15 }}>{s.title}</b>
                  <span style={{ display: "block", fontSize: 13, color: C.inkSoft, lineHeight: 1.4, marginTop: 2 }}>{s.line}</span>
                </span>
                <span aria-hidden="true" style={{ color: C.accentText, fontWeight: 700, fontSize: 18 }}>›</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* ── on the Road: the way back to it ── */}
      {road && onGuide && (
        <div style={{ borderRadius: 14, margin: "14px 16px 0", border: `1px solid ${C.line}`, background: C.card, padding: "11px 13px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span style={{ flex: "1 1 180px", minWidth: 0 }}>
            <span style={{ display: "block", fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.green }}>
              {`YOUR ROAD \u00B7 ${String(road.moment || "").toUpperCase()}`}
            </span>
            <span style={{ display: "block", fontSize: 13, color: C.inkSoft, marginTop: 2, lineHeight: 1.45 }}>
              {`Chapter ${road.number} of 5${road.chapter ? `: ${road.chapter}` : ""}.`}
            </span>
          </span>
          <button
            onClick={onGuide}
            style={{ borderRadius: 12, minHeight: 44, padding: "0 14px", border: "none", background: C.green, color: "#fff", fontFamily: heading, fontWeight: 700, fontSize: 15, letterSpacing: "0.04em", cursor: "pointer" }}
          >
            BACK TO YOUR ROAD <span aria-hidden="true">→</span>
          </button>
        </div>
      )}

      {/* ── signed in: a greeting, and the plan built from what's on the device ── */}
      {signedIn && (
        <div style={{ borderRadius: 14, margin: "14px 16px 0", background: C.greenBg, padding: "12px 13px" }}>
          <div style={{ fontFamily: heading, fontWeight: 700, fontSize: 20 }}>Welcome back{userName ? `, ${userName}` : ""}.</div>
          <div style={{ fontSize: 12.5, color: C.ink, marginTop: 2, lineHeight: 1.5 }}>
            {watchingCount ? `Watching ${watchingCount} price${watchingCount === 1 ? "" : "s"} for drops and the 60-day mark.` : "Watch a price from any car's page and we'll keep an eye on it."}
          </div>
        </div>
      )}
      {showPlan && (
        <section aria-labelledby="ds-plan" style={{ margin: "14px 16px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
            <h2 id="ds-plan" style={{ fontFamily: heading, fontWeight: 700, fontSize: 22, margin: 0 }}>Your plan</h2>
            <span style={{ fontSize: 13, fontWeight: 600, color: C.green }}>{doneCount} of {plan.length} done</span>
          </div>
          <div aria-hidden="true" style={{ height: 6, borderRadius: 6, background: C.line, margin: "8px 0 10px", overflow: "hidden" }}>
            <div style={{ height: 6, borderRadius: 6, width: `${(doneCount / plan.length) * 100}%`, background: C.greenFill }} />
          </div>
          <p style={{ fontSize: 13, color: C.inkSoft, margin: "0 0 10px" }}>Tap a step to do it. Any order works; we suggest the next one.</p>
          {/* Bento: each step is a tile, so the whole purchase reads at a
              glance and a done tile visibly fills in (goal gradient). Every
              tile carries a verb and an arrow so it reads as a button, not
              a status; the first open step is filled ink as "next up". */}
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
            {plan.map((s, i) => {
              const next = s.key === nextKey;
              const fg = next ? "#FFFFFF" : C.ink;
              const soft = next ? "rgba(255,255,255,0.8)" : C.inkSoft;
              const cta = s.done ? "Review" : PLAN_CTA[s.key] || "Start";
              return (
                <li key={s.key} style={{ display: "flex" }}>
                  <button
                    onClick={() => onEnter(s.dest)}
                    style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "stretch", gap: 6, minHeight: 128, padding: "12px 13px", borderRadius: 16, border: next ? `2px solid ${C.ink}` : `1px solid ${s.done ? C.green : C.line}`, background: next ? C.ink : s.done ? C.greenBg : C.card, cursor: "pointer", textAlign: "left", color: fg, fontFamily: "inherit", boxShadow: next ? "0 2px 0 rgba(17,27,46,0.25)" : "0 1px 0 rgba(17,27,46,0.06)" }}
                  >
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <span aria-hidden="true" style={{ width: 26, height: 26, flexShrink: 0, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, background: s.done ? C.greenFill : next ? "#FFFFFF" : "transparent", color: s.done ? "#FFFFFF" : C.ink, border: s.done || next ? "none" : `2px solid ${C.dash}`, boxSizing: "border-box" }}>{s.done ? "✓" : i + 1}</span>
                      {next && <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.04em", borderRadius: 99, padding: "3px 9px", background: C.highlight, color: "#111B2E" }}>NEXT UP</span>}
                    </span>
                    <b style={{ display: "block", fontSize: 15, lineHeight: 1.25 }}>{s.title}<span className="ds-sr">{s.done ? ", done" : next ? ", next step" : ", to do"}</span></b>
                    <span style={{ display: "block", fontSize: 13, color: soft, lineHeight: 1.35, flex: 1 }}>{s.line}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 14, fontWeight: 700, color: next ? "#FFFFFF" : s.done ? C.green : C.ink }}>
                      {cta} <span aria-hidden="true">→</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* ── returning buyer: only what's actually on the device ── */}
      {resume && (
        <div style={{ borderRadius: 14, margin: "14px 16px 0", border: `1px solid ${C.green}`, background: C.greenBg, padding: "12px 13px" }}>
          <div style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.green }}>
            WELCOME BACK — PICK UP WHERE YOU LEFT OFF
          </div>
          <div style={{ fontFamily: heading, fontWeight: 600, fontSize: 17, marginTop: 3 }}>{resume.title}</div>
          <p style={{ fontSize: 12.5, color: C.inkSoft, marginTop: 3, marginBottom: 0, lineHeight: 1.5 }}>{resume.line}</p>
          <button
            onClick={() => onEnter(resume.dest)}
            style={{ borderRadius: 12, marginTop: 9, background: C.green, color: "#fff", border: "none", fontFamily: heading, fontWeight: 600, fontSize: 13.5, padding: "9px 14px", minHeight: 44, cursor: "pointer" }}
          >
            {resume.cta}
          </button>
        </div>
      )}

      {/* ── the doors, as tiles: two across on a phone, three on a wide
          screen. Just looking leads; the dealer tile beside it stays dark: someone at a desk
          right now has the least time and the most to lose. ── */}
      <div style={{ padding: "16px 16px 8px" }}>
        <h2 style={{ fontFamily: heading, fontWeight: 700, fontSize: 21, margin: "0 0 10px" }}>{asking ? "Already in the middle of it?" : showPlan ? "Jump to" : "Start wherever you are"}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
          {JOURNEY_DOORS.map((door) => {
            /* A live dealer session turns the dealer tile into the way back to it. */
            const d = door.key === "dealer" && dealerSession
              ? { ...door, title: "Back to your session", blurb: dealerSession.car?.title || "Your dealer session is live.", cta: "RESUME →", dest: { tab: "dealer", dealView: "live" } }
              : door;
            return (
            <button
              key={d.key}
              onClick={() => onEnter(d.dest)}
              style={{ borderRadius: 14, 
                minHeight: 132, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8,
                padding: 14, textAlign: "left", cursor: "pointer", fontFamily: "inherit",
                background: d.urgent ? C.ink : C.card, color: d.urgent ? "#F3F6F9" : C.ink,
                border: `1px solid ${d.urgent ? C.ink : C.line}`,
              }}
            >
              <span style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <span aria-hidden="true" style={{ height: 22, display: "flex", alignItems: "center", color: C.accent }}>
                  {d.urgent
                    ? <span className="ds-pulse" style={{ width: 10, height: 10, borderRadius: "50%", background: C.onNavySuccess, display: "block" }} />
                    : <DoorIcon k={d.key} />}
                </span>
                <b style={{ fontFamily: heading, fontWeight: 600, fontSize: 19, lineHeight: 1.12 }}>{d.title}</b>
                <span style={{ fontSize: 13, lineHeight: 1.4, color: d.urgent ? "#B9C6D6" : C.inkSoft }}>{d.blurb}</span>
              </span>
              <span style={{ fontFamily: sans, fontSize: 12.5, letterSpacing: "0.05em", fontWeight: 700, color: d.urgent ? C.onNavySuccess : C.accentText }}>{d.cta}</span>
            </button>
            );
          })}
        </div>
      </div>

      </div>
      {wide && (
        <aside aria-label="Your car and your money" style={{ position: "sticky", top: 14, marginTop: 14, display: "flex", flexDirection: "column", gap: 12 }}>
          {valueTile || (
            <button
              onClick={() => onEnter({ tab: "garage" })}
              style={{ display: "block", width: "100%", padding: 16, borderRadius: 18, border: `1px dashed ${C.dash}`, background: C.card, color: C.ink, textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}
            >
              <b style={{ display: "block", fontFamily: heading, fontSize: 21 }}>What's your car worth?</b>
              <span style={{ display: "block", fontSize: 14, color: C.inkSoft, marginTop: 4 }}>Add the car you own to see its value from real listings near you.</span>
              <span style={{ display: "block", fontSize: 14, fontWeight: 700, marginTop: 10 }}>Add my car →</span>
            </button>
          )}
          <div style={{ borderRadius: 18, background: C.card, padding: 16 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.05em", color: C.inkSoft, margin: "0 0 8px" }}>YOUR MONEY</h2>
            {[
              ["Rate", setup?.aprSet && setup?.apr ? `${setup.apr}%` : null, C.ink],
              ["Shop under", afford?.maxPrice ? fmt(afford.maxPrice) : null, C.ink],
              ["Trade equity", mine ? fmt(Math.abs(mine.value.mid - (owes || 0))) : null, mine && mine.value.mid - (owes || 0) < 0 ? C.red : C.green],
            ].map(([k, v, color]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 0", fontSize: 15 }}>
                <span>{k}</span>
                <b style={{ color: v ? color : C.inkSoft }}>{v ? (k === "Trade equity" && color === C.red ? `−${v}` : v) : "Not set"}</b>
              </div>
            ))}
          </div>
        </aside>
      )}
      </div>

      {/* ── the pass, anchored at the front ──
          Below the doors on purpose: the doors are the guest-first
          promise and nothing may displace them. But it sits above the
          fold-end so the pass is introduced here rather than sprung at
          the moment of asking for money. */}
      {!hasPass && onOpenPass && <PassAnchor variant="start" onOpen={onOpenPass} />}

      {/* ── stats: only the ones we can source ── */}
      {tiles.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${tiles.length}, 1fr)`, gap: 8, padding: "8px 16px 16px" }}>
          {tiles.map((s) => (
            <div key={s.key} style={{ borderRadius: 14, border: `1px solid ${C.line}`, background: C.card, padding: "10px 11px" }}>
              <div style={{ fontFamily: heading, fontWeight: 700, fontSize: 18 }}>{s.value}</div>
              <div style={{ fontFamily: mono, fontSize: 8.5, letterSpacing: "0.04em", color: C.inkSoft, marginTop: 2, lineHeight: 1.4 }}>
                {s.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── the account, in one quiet line ── */}
      {signedIn ? (
        <div style={{ padding: "0 16px 22px", fontSize: 12, color: C.inkSoft, textAlign: "center", lineHeight: 1.6 }}>
          Signed in{userName ? ` as ${userName}` : ""}. Your garage and numbers follow you.{" "}
          <button
            onClick={() => onEnter({ tab: "profile" })}
            style={{ background: "none", border: "none", font: "inherit", color: C.accentText, fontWeight: 700, cursor: "pointer", textDecoration: "underline", display: "inline-block", padding: "13px 6px", margin: "-13px -2px" }}
          >
            Profile
          </button>
        </div>
      ) : (
      <div style={{ padding: "0 16px 22px", fontSize: 12, color: C.inkSoft, textAlign: "center", lineHeight: 1.6 }}>
        Works without an account. Add one later and everything you&apos;ve built comes with you.{" "}
        <button
          onClick={() => setSignIn(true)}
          /* Inline in the sentence, but still a real tap target: the
             padding buys the 44px hit area and the negative margin gives
             the line its spacing back. */
          style={{ background: "none", border: "none", font: "inherit", color: C.accentText, fontWeight: 700, cursor: "pointer", textDecoration: "underline", display: "inline-block", padding: "13px 6px", margin: "-13px -2px" }}
        >
          Sign in
        </button>
      </div>
      )}
    </div>
  );
}
