import React, { useEffect, useMemo, useRef, useState } from "react";
import { C, heading } from "../theme.js";
import { Kicker, PrimaryBtn, GhostBtn } from "./ui.jsx";
import { buildSnapshot, shareUrl, shareMessage, SHARE_CARS_CAP, SHARE_DRIVES_CAP } from "../lib/shareLink.js";
import { shareOut } from "../lib/share.js";
import { track } from "../lib/analytics.js";

/* "Help me pick?": the buyer sends their shortlist and test drives to
   someone they trust as one link. The sheet says exactly what goes in
   and what never does, with prices off until they turn them on. */

function Toggle({ id, label, hint, on, onChange }) {
  return (
    <label htmlFor={id} style={{ display: "flex", gap: 12, alignItems: "flex-start", minHeight: 44, cursor: "pointer" }}>
      <input id={id} type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} style={{ width: 22, height: 22, marginTop: 2, accentColor: C.accentText, flexShrink: 0 }} />
      <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ fontSize: 14.5, fontWeight: 700, color: C.ink }}>{label}</span>
        {hint && <span style={{ fontSize: 13, lineHeight: 1.45, color: C.inkSoft }}>{hint}</span>}
      </span>
    </label>
  );
}

export function ShareSheet({ cars = [], drives = [], from = "garage", onClose }) {
  const [prices, setPrices] = useState(false);
  const [notes, setNotes] = useState(true);
  const [result, setResult] = useState(null);
  const ref = useRef(null);
  const hasNotes = drives.some((d) => (d.note || "").trim());
  const hasPrices = cars.some((c) => c.price) || drives.some((d) => d.price);
  const snap = useMemo(() => buildSnapshot({ cars, drives }, { prices, notes }), [cars, drives, prices, notes]);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const send = async () => {
    const r = await shareOut({ title: "Help me pick?", text: shareMessage(snap), url: shareUrl(snap) });
    setResult(r);
    track("share_link_created", { from, result: r, cars: snap.c.length, drives: snap.d.length, prices, notes: notes && hasNotes });
  };

  const lines = [
    snap.c.length ? `${snap.c.length} car${snap.c.length === 1 ? "" : "s"} from your Garage, in your order${cars.length > SHARE_CARS_CAP ? ` (your top ${SHARE_CARS_CAP})` : ""}` : null,
    snap.d.length ? `${snap.d.length} test drive${snap.d.length === 1 ? "" : "s"} with your stars and tags${drives.length > SHARE_DRIVES_CAP ? ` (your top ${SHARE_DRIVES_CAP})` : ""}` : null,
  ].filter(Boolean);

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(10,17,28,0.55)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="share-title"
        style={{ width: "100%", maxWidth: 520, maxHeight: "90vh", overflowY: "auto", background: C.paper, color: C.ink, borderRadius: "16px 16px 0 0", padding: "20px 16px calc(20px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 14, outline: "none" }}>
        <div>
          <Kicker style={{ letterSpacing: "0.1em", marginBottom: 6 }}>BRING SOMEONE IN</Kicker>
          <h2 id="share-title" style={{ fontFamily: heading, fontWeight: 600, fontSize: 26, lineHeight: 1.12, margin: 0 }}>Help me pick?</h2>
          <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: 1.5, color: C.inkSoft }}>
            Send a partner, parent or friend one link. They see your list and pick a favorite. They don't need the app or an account.
          </p>
        </div>

        <div style={{ border: `1px solid ${C.line}`, borderRadius: 14, background: C.card, padding: 14, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.inkSoft }}>What they'll see</div>
          {lines.map((l) => <div key={l} style={{ fontSize: 14, lineHeight: 1.45 }}>✓ {l}</div>)}
          <div style={{ fontSize: 14, lineHeight: 1.45 }}>✓ Miles, listing links and dealers</div>
        </div>

        {hasPrices && <Toggle id="share-prices" label="Include prices" hint="Off unless you want them to see what each car costs." on={prices} onChange={setPrices} />}
        {hasNotes && <Toggle id="share-notes" label="Include my drive notes" on={notes} onChange={setNotes} />}

        <div style={{ fontSize: 13, lineHeight: 1.5, color: C.inkSoft }}>
          <b style={{ color: C.ink }}>Never included:</b> your name, your phone or email, what your car is worth, your loan, your trade-in or your deal. The list lives in the link itself, and BuyNotSold doesn't keep a copy. It's a snapshot, so send a new one when your list changes.
        </div>

        <PrimaryBtn onClick={send} height={52}>SEND THE LINK</PrimaryBtn>
        <div role="status" aria-live="polite" style={{ fontSize: 13, color: C.inkSoft, minHeight: 18 }}>
          {result === "copied" ? "Link copied. Paste it into a text." : result === "failed" ? "Couldn't open sharing on this device." : result === "shared" ? "Their pick comes back to you as a text." : ""}
        </div>
        <GhostBtn onClick={onClose}>Done</GhostBtn>
      </div>
    </div>
  );
}
