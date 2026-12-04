import React, { useState } from "react";
import { C, heading, sans, mono } from "../theme.js";
import { LIFE_MOMENTS, SITUATIONS, situationByKey, situationMoments } from "../data/road.js";
import { RoadIcon } from "./RoadIcons.jsx";
import { AddOwnedCar } from "./AddOwnedCar.jsx";
import { OwnedValue } from "./OwnedValue.jsx";

/* The second step of the one starting flow. Start asks which situation
   this is (replacing, adding, first car); this screen asks why, using
   only the moments that belong to that situation. The choice seeds the
   goal profile where an honest mapping exists and names the Road.

   Replacing opens with the car they already own, because that is the
   first useful number they can have: what it's worth today, from real
   listings near them, with no account. The other situations never see
   it.

   Guided next step: pick a moment. The wheel: skip the story and open
   the toolbox, for the power user and the panic walk-in. */
const SITUATION_COPY = {
  replace: { h: "Replacing your car", lead: "Start with the car you have. Then tell us what's behind the switch.", why: "What's behind the switch?" },
  add: { h: "Adding a car", lead: "Keeping the one you have. Who is the new one for?", why: "Who is it for?" },
};

function OwnedFirst({ owned = [], gas, zip, onAddOwned, onOwnedValue, onOwnedLoan, onUseAsTrade, tradeCar = "" }) {
  const [adding, setAdding] = useState(false);
  return (
    <section aria-labelledby="own-first" style={{ borderRadius: 14, border: `1px solid ${C.ink}`, background: C.card, padding: "13px 13px 6px", margin: "0 0 18px" }}>
      <p style={{ margin: 0, fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.green }}>STEP 1 · FREE · NO ACCOUNT</p>
      <h2 id="own-first" style={{ fontFamily: heading, fontWeight: 700, fontSize: 21, margin: "3px 0 4px" }}>I already own a car</h2>
      {owned.length > 0 ? (
        owned.map((car) => (
          <div key={car.id} style={{ paddingBottom: 6 }}>
            <b style={{ fontSize: 14 }}>{car.title}</b>
            {car.miles > 0 && <span style={{ fontSize: 12.5, color: C.inkSoft }}> · {Number(car.miles).toLocaleString("en-US")} mi</span>}
            {onOwnedValue && (
              <OwnedValue car={car} zip={zip} onValue={onOwnedValue} onLoan={onOwnedLoan} onUseAsTrade={onUseAsTrade} isTrade={Boolean(tradeCar) && tradeCar === car.title} />
            )}
          </div>
        ))
      ) : adding ? (
        <AddOwnedCar gas={gas} onAdd={(c) => { onAddOwned(c); setAdding(false); }} onCancel={() => setAdding(false)} />
      ) : (
        <>
          <p style={{ fontSize: 13.5, color: C.inkSoft, lineHeight: 1.5, margin: "0 0 8px" }}>
            Add it and see what it&apos;s worth today, from real listings near you. It becomes the baseline every car you shop is compared against, and your trade-in number before a dealer names one.
          </p>
          <button
            onClick={() => setAdding(true)}
            style={{ borderRadius: 12, width: "100%", minHeight: 48, margin: "0 0 8px", border: "none", background: C.green, color: "#fff", fontFamily: heading, fontWeight: 700, fontSize: 16, letterSpacing: "0.03em", cursor: "pointer" }}
          >
            ADD MY CAR, SEE WHAT IT&apos;S WORTH <span aria-hidden="true">→</span>
          </button>
        </>
      )}
    </section>
  );
}

export function LifeMoments({ current = null, situation = null, onSituation = null, onPick, onSkip, onBack, owned, gas, zip, onAddOwned, onOwnedValue, onOwnedLoan, onUseAsTrade, tradeCar }) {
  const sit = situationByKey(situation);
  const moments = sit ? situationMoments(sit.key) : LIFE_MOMENTS;
  const copy = (sit && SITUATION_COPY[sit.key]) || null;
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
      <h1 style={{ fontFamily: heading, fontWeight: 700, fontSize: 30, lineHeight: 1.1, margin: "6px 0 0", maxWidth: "18ch" }}>
        {copy ? copy.h : "What's changing in your life?"}
      </h1>
      <p style={{ color: C.inkSoft, fontSize: 14, lineHeight: 1.5, margin: "8px 0 16px", maxWidth: "46ch" }}>
        {copy ? copy.lead : "A car is never just a car. It's how you answer what's next. Start there, and we'll handle the rest of the road."}
      </p>
      {sit?.ownsCar && onAddOwned && (
        <OwnedFirst owned={owned} gas={gas} zip={zip} onAddOwned={onAddOwned} onOwnedValue={onOwnedValue} onOwnedLoan={onOwnedLoan} onUseAsTrade={onUseAsTrade} tradeCar={tradeCar} />
      )}
      {copy && <h2 style={{ fontFamily: heading, fontWeight: 700, fontSize: 21, margin: "0 0 10px" }}>{copy.why}</h2>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10 }}>
        {moments.map((m) => {
          const sel = current === m.key;
          return (
            <li key={m.key} style={{ display: "flex" }}>
              <button
                onClick={() => onPick(m.key)}
                style={{
                  flex: 1, minHeight: 124, textAlign: "left", cursor: "pointer", fontFamily: sans, color: C.ink,
                  display: "flex", flexDirection: "column", gap: 5, padding: "13px 12px",
                  background: sel ? C.greenBg : C.card,
                  borderRadius: 16, border: sel ? `2px solid ${C.ink}` : `1px solid ${C.line}`,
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
      {sit && onSituation && (
        <p style={{ fontSize: 13, color: C.inkSoft, lineHeight: 1.6, margin: "18px 0 0" }}>
          Not your situation?{" "}
          {SITUATIONS.filter((o) => o.key !== sit.key).map((o, i) => (
            <React.Fragment key={o.key}>
              {i > 0 && " or "}
              <button
                onClick={() => onSituation(o.key)}
                style={{ background: "none", border: "none", font: "inherit", color: C.accentText, fontWeight: 700, cursor: "pointer", textDecoration: "underline", display: "inline-block", padding: "13px 4px", margin: "-13px -4px" }}
              >
                {o.title}
              </button>
            </React.Fragment>
          ))}
        </p>
      )}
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
