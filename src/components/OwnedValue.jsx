import React, { useState } from "react";
import { C, mono, fmt } from "../theme.js";
import { Slider } from "./ui.jsx";
import { valueFromMarket, ownValue, valueLine, equityLine } from "../data/compare.js";

/* What the car you own is worth: asking prices of similar listings near
   you (same year, make, model, within 20k miles), or a number you type
   from an offer you got. Never a made-up trade-in discount. */

export async function fetchValue(car, zip) {
  const q = new URLSearchParams({
    zip: zip || "77471", radius: "100", year: String(car.year || ""),
    make: car.make || "", model: car.model || "", trim: car.trim || "",
  });
  if (car.miles > 0) q.set("miles", String(car.miles));
  const m = await fetch(`/api/market?${q}`).then((r) => r.json());
  return valueFromMarket(m) || { source: "none", at: Date.now() };
}

export function OwnedValue({ car, zip, onValue, onLoan, onUseAsTrade, isTrade }) {
  const [state, setState] = useState("idle");
  const [typing, setTyping] = useState(false);
  const [mine, setMine] = useState("");
  const [editingLoan, setEditingLoan] = useState(false);
  const [owe, setOwe] = useState("");
  const eq = equityLine(car);
  const v = car.value;

  const estimate = async () => {
    setState("loading");
    try { onValue(car.id, await fetchValue(car, zip)); setState("idle"); }
    catch { setState("error"); }
  };

  const lab = { fontFamily: mono, fontSize: 12, letterSpacing: "0.1em", color: C.inkSoft, textTransform: "uppercase" };
  const link = { minHeight: 44, padding: "0 2px", border: "none", background: "none", fontFamily: "inherit", color: C.accentText, fontSize: 12.5, fontWeight: 700, cursor: "pointer" };

  return (
    <div style={{ marginTop: 10, borderTop: `1px dashed ${C.line}`, paddingTop: 10 }}>
      <div style={lab}>Worth today</div>
      {v?.mid ? (
        <>
          <div style={{ fontFamily: mono, fontSize: 18, fontWeight: 800 }}>
            {v.source === "market" ? "about " : ""}{fmt(v.mid)}
          </div>
          {v.source === "market" && v.low && v.high && v.low !== v.high && (
            <div style={{ fontSize: 12, color: C.inkSoft }}>Listed from {fmt(v.low)} to {fmt(v.high)}</div>
          )}
          <div style={{ fontSize: 11.5, color: C.inkSoft, lineHeight: 1.4 }}>{valueLine(v)}</div>
        </>
      ) : v?.source === "none" ? (
        <div style={{ fontSize: 13, lineHeight: 1.45 }}>
          No similar listings near you right now. Type in an offer you got (Carvana, CarMax or a dealer) and we'll use that.
        </div>
      ) : (
        <div style={{ fontSize: 13, color: C.inkSoft }}>Not estimated yet.</div>
      )}
      {onLoan && (
        <div style={{ marginTop: 10 }}>
          <div style={lab}>Left on the loan</div>
          {editingLoan ? (
            <div style={{ marginTop: 4 }}>
              <Slider id={`loan-${car.id}`} label="Loan payoff" pre="$" value={owe} onChange={setOwe} min={0} max={80000} step={250} rest={0}
                hint="0 if it's paid off. Your lender's payoff quote is the exact number." />
              <div style={{ display: "flex", gap: 12 }}>
                <button style={link} onClick={() => { onLoan(car.id, owe === "" ? 0 : owe); setEditingLoan(false); }}>Save</button>
                <button style={{ ...link, color: C.inkSoft }} onClick={() => setEditingLoan(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontFamily: mono, fontSize: 16, fontWeight: 800 }}>
                {car.loanPayoff == null ? <span style={{ fontFamily: "inherit", fontSize: 13, fontWeight: 400, color: C.inkSoft }}>Not added</span> : car.loanPayoff === 0 ? "Paid off" : fmt(car.loanPayoff)}
              </span>
              <button style={link} onClick={() => { setOwe(car.loanPayoff != null ? String(car.loanPayoff) : ""); setEditingLoan(true); }}>
                {car.loanPayoff == null ? "Add what I owe" : "Change"}
              </button>
            </div>
          )}
          {eq && !editingLoan && (
            <p style={{ margin: "4px 0 0", padding: "6px 8px", fontSize: 12.5, lineHeight: 1.45, fontWeight: 600,
              background: eq.tone === "bad" ? C.redBg : eq.tone === "good" ? C.greenBg : C.neutralTint,
              color: eq.tone === "bad" ? C.red : eq.tone === "good" ? C.green : C.ink }}>
              {eq.text}
            </p>
          )}
        </div>
      )}
      {state === "error" && <p role="alert" style={{ margin: "4px 0 0", fontSize: 12.5, color: C.red }}>Couldn't reach the market. Try again.</p>}

      {typing ? (
        <div style={{ marginTop: 8 }}>
          <Slider id={`val-${car.id}`} label="What it's worth to you" pre="$" value={mine} onChange={setMine} min={500} max={80000} step={250} rest={v?.mid || 12000} />
          <div style={{ display: "flex", gap: 12 }}>
            <button style={link} onClick={() => { const o = ownValue(mine); if (o) onValue(car.id, o); setTyping(false); }}>Save</button>
            <button style={{ ...link, color: C.inkSoft }} onClick={() => setTyping(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0 14px" }}>
          <button style={link} onClick={() => state !== "loading" && estimate()} aria-disabled={state === "loading"}>
            {state === "loading" ? "Checking listings…" : v?.mid || v?.source === "none" ? "Re-check the market" : "Estimate what it's worth"}
          </button>
          <button style={link} onClick={() => { setMine(v?.mid ? String(v.mid) : ""); setTyping(true); }}>I got an offer</button>
          {v?.mid && onUseAsTrade && (
            isTrade
              ? <span style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: 12.5, fontWeight: 700, color: C.green }}>✓ Your trade-in</span>
              : <button style={link} onClick={() => onUseAsTrade(car)}>Use as my trade-in</button>
          )}
        </div>
      )}
    </div>
  );
}
