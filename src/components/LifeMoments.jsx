import React from "react";
import { C, heading, sans } from "../theme.js";
import { LIFE_MOMENTS } from "../data/road.js";
import { RoadIcon } from "./RoadIcons.jsx";

/* Phase 0: the opening question. Not year, make and model: what's
   changing in your life. The choice seeds the goal profile where an
   honest mapping exists (see LIFE_MOMENTS) and names the Road.

   Guided next step: pick a moment. The wheel: skip the story and open
   the toolbox, for the power user and the panic walk-in. */
export function LifeMoments({ current = null, onPick, onSkip, onBack }) {
  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "16px 16px 24px" }}>
      {onBack && (
        <button
          onClick={onBack}
          style={{ minHeight: 44, background: "none", border: "none", color: C.inkSoft, fontSize: 13, fontWeight: 700, cursor: "pointer", padding: 0, fontFamily: sans }}
        >
          <span aria-hidden="true">←</span> Back
        </button>
      )}
      <h1 style={{ fontFamily: heading, fontWeight: 700, fontSize: 30, lineHeight: 1.1, margin: onBack ? "6px 0 0" : "6px 0 0", maxWidth: "18ch" }}>
        What&apos;s changing in your life?
      </h1>
      <p style={{ color: C.inkSoft, fontSize: 14, lineHeight: 1.5, margin: "8px 0 16px", maxWidth: "46ch" }}>
        A car is never just a car. It&apos;s how you answer what&apos;s next. Start there, and we&apos;ll handle the rest of the road.
      </p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
        {LIFE_MOMENTS.map((m) => {
          const sel = current === m.key;
          return (
            <li key={m.key} style={{ display: "flex" }}>
              <button
                onClick={() => onPick(m.key)}
                style={{
                  flex: 1, minHeight: 124, textAlign: "left", cursor: "pointer", fontFamily: sans, color: C.ink,
                  display: "flex", flexDirection: "column", gap: 5, padding: "13px 12px",
                  background: sel ? C.greenBg : C.card,
                  border: sel ? `2px solid ${C.ink}` : `1px solid ${C.line}`,
                }}
              >
                <span style={{ color: sel ? C.green : C.accent, height: 22, display: "flex", alignItems: "center" }}>
                  <RoadIcon name={m.key} />
                </span>
                <b style={{ fontFamily: heading, fontWeight: 700, fontSize: 19, lineHeight: 1.1 }}>{m.title}</b>
                <span style={{ fontSize: 13, lineHeight: 1.4, color: C.inkSoft }}>{m.line}</span>
                {sel && <span className="ds-sr">, your current road</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p style={{ fontSize: 13, color: C.inkSoft, lineHeight: 1.6, margin: "18px 0 0" }}>
        Already know the car, or standing at a dealer right now?{" "}
        <button
          onClick={onSkip}
          /* Inline in the sentence, still a 44px target (same trick as
             the account line on Start). */
          style={{ background: "none", border: "none", font: "inherit", color: C.accentText, fontWeight: 700, cursor: "pointer", textDecoration: "underline", display: "inline-block", padding: "13px 4px", margin: "-13px -4px" }}
        >
          Skip the story, open the toolbox <span aria-hidden="true">→</span>
        </button>
      </p>
    </div>
  );
}
