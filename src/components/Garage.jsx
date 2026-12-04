import React, { useEffect, useMemo, useState } from "react";
import { C, mono, heading, fmt, stripes, sans } from "../theme.js";
import { matchScore, profileFor, segmentMedian, valueLabel, toGarageItem } from "../data/shopping.js";
import { Kicker, PrimaryBtn, GhostBtn, useDesktop, Slider } from "./ui.jsx";
import { CarStats } from "./CarStats.jsx";
import { AddOwnedCar } from "./AddOwnedCar.jsx";
import { AddFromLink } from "./AddFromLink.jsx";
import { GasLine } from "./GasLine.jsx";
import { LeverageLine } from "./Leverage.jsx";
import { OwnedValue } from "./OwnedValue.jsx";
import { Compare } from "./Compare.jsx";

/* Garage — everything the buyer is considering, from any source, in one
   ranked list. Rank is the buyer's own call (dropdown); match is ours.
   Cars arrive from Shop, from a connected marketplace, or by hand. */

export function marketFit(price, median) {
  if (!median) return 70;
  const pct = ((median - price) / median) * 100;
  const fit = pct >= 0 ? 85 + pct * 1.3 : 85 + pct * 2.2;
  return Math.max(40, Math.min(98, Math.round(fit)));
}

const ADD_FIELDS = [
  { k: "make", label: "Make", ph: "Subaru" },
  { k: "model", label: "Model", ph: "Outback" },
  { k: "trim", label: "Trim (optional)", ph: "Premium" },
  { k: "dealer", label: "Dealer or seller (optional)", ph: "Katy Subaru" },
];
const thisYear = new Date().getFullYear();
const YEARS = Array.from({ length: thisYear + 2 - 2000 }, (_, i) => String(thisYear + 1 - i));

function AddVehicle({ onAdd, onCancel }) {
  const [v, setV] = useState({});
  const ready = /^(19|20)\d{2}$/.test(v.year || "") && v.make && v.model && Number(v.price) > 0;

  return (
    <div style={{ borderRadius: 14, border: `1px solid ${C.accent}`, background: C.card, padding: 14, marginBottom: 12 }}>
      <Kicker color={C.accentText} style={{ letterSpacing: "0.08em", marginBottom: 10 }}>ADD A CAR BY HAND</Kicker>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <label htmlFor="add-year" style={{ display: "block", fontFamily: mono, fontSize: 12, letterSpacing: "0.1em", color: C.inkSoft, marginBottom: 4, textTransform: "uppercase" }}>Year</label>
          <select id="add-year" value={v.year || ""} onChange={(e) => setV({ ...v, year: e.target.value })}
            style={{ borderRadius: 14, width: "100%", boxSizing: "border-box", minHeight: 44, padding: "8px 10px", border: `1px solid ${C.line}`, background: C.paper, fontFamily: mono, fontSize: 14, fontWeight: 600, color: C.ink }}>
            <option value="">Year</option>
            {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        {ADD_FIELDS.map((f) => (
          <div key={f.k}>
            <label style={{ display: "block", fontFamily: mono, fontSize: 12, letterSpacing: "0.1em", color: C.inkSoft, marginBottom: 4, textTransform: "uppercase" }}>{f.label}</label>
            <input
              value={v[f.k] || ""}
              onChange={(e) => setV({ ...v, [f.k]: f.max ? e.target.value.slice(0, f.max) : e.target.value })}
              placeholder={f.ph}
              style={{ borderRadius: 14, width: "100%", boxSizing: "border-box", minHeight: 44, padding: "8px 10px", border: `1px solid ${C.line}`, background: C.paper, fontFamily: f.mono ? mono : "inherit", fontSize: 14, fontWeight: 600, color: C.ink }}
            />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 12 }}>
        <Slider id="add-price" label="Listed price" pre="$" value={v.price ?? ""} onChange={(x) => setV((p) => ({ ...p, price: x }))} min={3000} max={100000} step={250} rest={25000} />
        <Slider id="add-miles" label="Miles (optional)" suf="mi" value={v.miles ?? ""} onChange={(x) => setV((p) => ({ ...p, miles: x }))} min={0} max={200000} step={1000} rest={40000} />
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <GhostBtn onClick={onCancel} style={{ width: "auto", flex: 1 }}>Cancel</GhostBtn>
        <PrimaryBtn
          onClick={() => ready && onAdd(toGarageItem({
            year: Number(v.year), make: v.make, model: v.model, trim: v.trim,
            price: Number(v.price), miles: Number(v.miles) || 0, dealer: v.dealer,
          }, "ADDED BY HAND"))}
          style={{ flex: 2, width: "auto", opacity: ready ? 1 : 0.45 }}
        >
          SAVE TO GARAGE
        </PrimaryBtn>
      </div>
    </div>
  );
}

const tag = (text, bg, color) => (
  <span style={{ fontFamily: sans, fontSize: 12.5, letterSpacing: "0.05em", fontWeight: 700, color, background: bg, padding: "2px 6px", verticalAlign: "middle" }}>{text}</span>
);

/* A car the buyer already owns: no price or match, just what it costs
   to keep and how it compares. */
function OwnedCard({ car, gas, onRemove, onStats, zip, onValue, onLoan, onUseAsTrade, isTrade }) {
  return (
    <div style={{ border: `1.5px solid ${C.ink}`, background: C.card, padding: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div>
          <div style={{ marginBottom: 4 }}>{tag("YOURS", C.ink, "#fff")}</div>
          <div style={{ fontSize: 15.5, fontWeight: 700 }}>{car.title}</div>
          {car.miles > 0 && <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 2 }}>{Math.round(car.miles / 1000)}k mi on it</div>}
        </div>
        <button onClick={() => onRemove(car.id)} style={{ minHeight: 44, minWidth: 44, fontSize: 12, fontWeight: 700, color: C.red, background: "none", border: "none", cursor: "pointer", padding: "6px 2px" }}>Remove</button>
      </div>
      {onValue && <OwnedValue car={car} zip={zip} onValue={onValue} onLoan={onLoan} onUseAsTrade={onUseAsTrade} isTrade={isTrade} />}
      <CarStats car={car} gas={gas} onStats={onStats} />
    </div>
  );
}

/* The way into the side-by-side. With a car you own it reads as "yours
   vs. these"; without one, two shopping cars against each other. */
function CompareCta({ owned, cars, onClick }) {
  const base = owned[0];
  const title = base
    ? `Compare your ${[base.year, base.model].filter(Boolean).join(" ")} with ${cars.length === 1 ? "this car" : `these ${cars.length}`}`
    : `Compare these ${cars.length} side by side`;
  return (
    <button onClick={onClick}
      style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, minHeight: 52, padding: "8px 14px", marginBottom: 12, border: `1.5px solid ${C.ink}`, background: C.highlight, cursor: "pointer", color: C.ink, fontFamily: "inherit", textAlign: "left" }}>
      <span>
        <span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>{title}</span>
        <span style={{ display: "block", fontSize: 12, color: C.inkSoft }}>Cost to switch, gas, repairs, insurance, safety, size</span>
      </span>
      <span aria-hidden="true" style={{ fontFamily: mono, fontSize: 12, fontWeight: 800, letterSpacing: "0.08em" }}>COMPARE →</span>
    </button>
  );
}

export function Garage({ cars, archetypeKey, archetypeName, onAdd, onRemove, onRank, onOpenDecode, onShop, onOpen, watchingIds = [], onShare,
  owned = [], onAddOwned, onRemoveOwned, onCarStats, onOwnedValue, onOwnedLoan, onUseAsTrade, tradeCar = "", gas, loc, zip, sharedLink = null, onSharedLinkUsed, openLinkNonce = 0, onLinkOpened }) {
  const [adding, setAdding] = useState(false);
  /* A link shared in from another app (Android share sheet) opens the
     paste box with it already filled in. */
  const [linking, setLinking] = useState(Boolean(sharedLink));
  useEffect(() => { if (sharedLink) setLinking(true); }, [sharedLink]);
  /* "Paste a link" from Profile: open once, then clear the request so the
     box doesn't reopen every time the Garage comes back. */
  useEffect(() => { if (openLinkNonce) { setLinking(true); onLinkOpened?.(); } }, [openLinkNonce]);
  const closeLink = () => { setLinking(false); onSharedLinkUsed?.(); };
  const linkForm = linking && (
    <AddFromLink
      initial={sharedLink || ""}
      onAdd={(c) => { onAdd(c); closeLink(); }}
      onCancel={closeLink}
      onByHand={() => { closeLink(); setAdding(true); }}
    />
  );
  const [addingOwned, setAddingOwned] = useState(false);
  const [comparing, setComparing] = useState(false);
  const desktop = useDesktop();
  const profile = useMemo(() => profileFor(archetypeKey), [archetypeKey]);
  const median = useMemo(() => segmentMedian(cars), [cars]);

  const scored = useMemo(
    () => cars.map((c) => ({ ...c, match: matchScore(c, profile, median) })),
    [cars, profile, median]
  );

  const ownedForm = addingOwned && onAddOwned && (
    <AddOwnedCar gas={gas} onAdd={(c) => { onAddOwned(c); setAddingOwned(false); }} onCancel={() => setAddingOwned(false)} />
  );

  if (comparing)
    return <Compare owned={owned} cars={cars} gas={gas} onCarStats={onCarStats} onBack={() => setComparing(false)} onShop={onShop} />;

  if (cars.length === 0 && owned.length === 0 && !adding && !addingOwned && !linking)
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "24px 20px", gap: 14, minHeight: 0, overflowY: "auto" }}>
        <h1 style={{ fontFamily: heading, fontWeight: 600, fontSize: 28, lineHeight: 1.12, margin: "8px 0 0" }}>
          Every site you browse.<br />One garage. One score.
        </h1>
        <div style={{ fontSize: 14, lineHeight: 1.55, color: C.inkSoft }}>
          Save from Shop, paste a link from any site you already use, or add a car by hand. We put it all in one place, score it
          against your <b style={{ color: C.ink }}>{archetypeName || "goal"}</b>, and watch for price drops.
        </div>
        <div style={{ border: `1px dashed ${C.dash}`, padding: "18px 16px", background: stripes }}>
          <Kicker style={{ letterSpacing: "0.1em", marginBottom: 10 }}>YOUR FIRST CAR GOES HERE</Kicker>
          {[
            ["1", "Shop by your goal — save anything that fits"],
            ["2", "Or paste a link from AutoTrader, CarGurus, Carvana, Facebook or any dealer"],
            ["3", "Rank them yourself; we price and watch them all"],
          ].map(([n, t]) => (
            <div key={n} style={{ display: "flex", gap: 12, fontSize: 13, lineHeight: 1.5, color: C.ink, marginBottom: n === "3" ? 0 : 8 }}>
              <span style={{ fontFamily: mono, fontWeight: 800, color: C.accentText }}>{n}</span>
              <span>{t}</span>
            </div>
          ))}
        </div>
        <PrimaryBtn onClick={onShop} height={52} style={{ fontSize: 18, marginTop: "auto" }}>SHOP FOR MY GOAL →</PrimaryBtn>
        <GhostBtn onClick={() => setLinking(true)}>Paste a link from any site</GhostBtn>
        <GhostBtn onClick={() => setAdding(true)}>Add a car by hand instead</GhostBtn>
        {onAddOwned && <GhostBtn onClick={() => setAddingOwned(true)}>I already own a car. Add it</GhostBtn>}
      </div>
    );

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 16, minHeight: 0 }}>
      <h1 className="ds-sr">Your Garage</h1>
      {loc && <GasLine gas={gas} loc={loc} zip={zip} style={{ marginBottom: 14 }} />}
      {cars.length > 0 && (owned.length > 0 || cars.length > 1) && (
        <CompareCta owned={owned} cars={cars} onClick={() => setComparing(true)} />
      )}
      {(owned.length > 0 || addingOwned) && (
        <section aria-label="Cars you own" style={{ marginBottom: 18 }}>
          <Kicker style={{ letterSpacing: "0.08em", marginBottom: 10 }}>{owned.length ? `CARS YOU OWN · ${owned.length}` : "CARS YOU OWN"}</Kicker>
          {ownedForm}
          <div style={{ display: "grid", gridTemplateColumns: desktop ? "1fr 1fr" : "1fr", gap: 12 }}>
            {owned.map((c) => <OwnedCard key={c.id} car={c} gas={gas} onRemove={onRemoveOwned} onStats={onCarStats}
              zip={zip} onValue={onOwnedValue} onLoan={onOwnedLoan} onUseAsTrade={onUseAsTrade} isTrade={Boolean(tradeCar) && tradeCar === c.title} />)}
          </div>
          {cars.length === 0 && owned.length > 0 && !addingOwned && (
            <div style={{ marginTop: 10, fontSize: 13, lineHeight: 1.5, color: C.inkSoft }}>
              Save cars you're considering and they'll line up against yours: cost to switch, gas, repairs, insurance, safety and size.{" "}
              <button onClick={onShop} style={{ minHeight: 44, padding: 0, border: "none", background: "none", color: C.accentText, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Shop for my goal →</button>
            </div>
          )}
        </section>
      )}

      {cars.length > 0 && (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10, gap: 8 }}>
        <Kicker style={{ letterSpacing: "0.08em" }}>
          {cars.length} SAVED · SCORED FOR {(archetypeName || "YOUR GOAL").toUpperCase()}
        </Kicker>
        <span style={{ fontFamily: mono, fontSize: 12, color: C.inkSoft }}>YOUR ORDER</span>
      </div>
      )}

      {/* Buying is rarely a solo decision. The garage goes to a partner or
          a parent as one link (see ShareSheet); they don't need the app
          or an account to weigh in. */}
      {onShare && cars.length > 0 && (
        <button
          onClick={onShare}
          style={{ borderRadius: 14, width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, minHeight: 48, padding: "0 14px", marginBottom: 12, border: `1px solid ${C.line}`, background: C.card, cursor: "pointer", color: C.ink, fontFamily: "inherit", fontSize: 13.5, fontWeight: 700, textAlign: "left" }}
        >
          Buying with someone? Ask them to help pick
          <span style={{ fontFamily: mono, fontSize: 12, color: C.accentText, letterSpacing: "0.08em" }}>SHARE</span>
        </button>
      )}

      {cars.length > 0 && owned.length === 0 && onAddOwned && !addingOwned && (
        <button onClick={() => setAddingOwned(true)}
          style={{ width: "100%", textAlign: "left", minHeight: 48, padding: "8px 14px", marginBottom: 12, border: `1px dashed ${C.dash}`, background: C.card, color: C.ink, fontFamily: "inherit", fontSize: 13, lineHeight: 1.45, cursor: "pointer" }}>
          <b>Driving something now?</b> Add it and we'll estimate what it's worth, then show every car here against it.{" "}
          <span style={{ color: C.accentText, fontWeight: 700 }}>Add my car →</span>
        </button>
      )}

      {linkForm}
      {adding && <AddVehicle onAdd={(c) => { onAdd(c); setAdding(false); }} onCancel={() => setAdding(false)} />}

      <div style={{ display: "grid", gridTemplateColumns: desktop ? "1fr 1fr" : "1fr", gap: 12 }}>
        {scored.map((g, ix) => {
          const val = valueLabel(g.price, median);
          const tone = val.tone === "good" ? C.green : val.tone === "warn" ? C.amber : C.inkSoft;
          return (
            <div key={g.id} style={{ borderRadius: 14, border: `1px solid ${C.line}`, background: C.card, padding: 14, position: "relative" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div style={{ flex: 1 }}>
                  {owned.length > 0 && <div style={{ marginBottom: 4 }}>{tag("SHOPPING", C.accentTint, C.accentText)}</div>}
                  <div style={{ fontSize: 15.5, fontWeight: 700 }}>
                    {g.title}
                    {watchingIds.includes(g.id) && (
                      <span style={{ borderRadius: 99, marginLeft: 8, verticalAlign: "middle", fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.accentText, background: C.accentTint, padding: "2px 6px" }}>WATCHING</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 2 }}>
                    {g.miles ? `${Math.round(g.miles / 1000)}k mi · ` : ""}
                    <span style={{ borderRadius: 14, fontFamily: mono, fontSize: 12, border: `1px solid ${C.line}`, padding: "1px 5px" }}>{g.src}</span>
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: mono, fontSize: 16, fontWeight: 800 }}>{fmt(g.price)}</div>
                  <div style={{ fontFamily: mono, fontSize: 11, fontWeight: 800, color: g.match >= 80 ? C.green : C.amber }}>
                    MATCH {g.match}/100
                  </div>
                </div>
              </div>
              <div style={{ height: 4, background: C.line, margin: "10px 0 8px" }}>
                <div style={{ width: `${g.match}%`, height: 4, background: g.match >= 80 ? C.green : C.amber }} />
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
                <span style={{ color: tone, fontWeight: 700 }}>{val.text}</span>
                {g.drop && (
                  <span style={{ borderRadius: 99, fontFamily: mono, fontSize: 12, color: C.green, fontWeight: 700, background: C.greenBg, padding: "2px 6px" }}>{g.drop}</span>
                )}
              </div>
              <LeverageLine price={g.price} days={g.days} />
              {g.dealer && <div style={{ fontSize: 11.5, color: C.inkSoft, marginTop: 6 }}>{g.dealer}</div>}
              <CarStats car={g} gas={gas} onStats={onCarStats} compact={!g.stats} />

              {/* buyer's own ranking + remove */}
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, borderTop: `1px dashed ${C.line}`, paddingTop: 10 }}>
                <label style={{ fontFamily: mono, fontSize: 12, letterSpacing: "0.1em", color: C.inkSoft }} htmlFor={`rank-${g.id}`}>
                  MY RANK
                </label>
                <select
                  id={`rank-${g.id}`}
                  value={ix + 1}
                  onChange={(e) => onRank(ix, Number(e.target.value) - 1)}
                  style={{ borderRadius: 14, minHeight: 44, border: `1px solid ${C.line}`, background: C.paper, fontFamily: mono, fontSize: 13, fontWeight: 700, color: C.ink, padding: "0 6px" }}
                >
                  {cars.map((_, i) => (
                    <option key={i} value={i + 1}>{i + 1}</option>
                  ))}
                </select>
                {onOpen && (
                  <button onClick={() => onOpen(g)} style={{ minHeight: 44, minWidth: 44, fontFamily: mono, fontSize: 12, color: C.accentText, fontWeight: 700, background: "none", border: "none", cursor: "pointer", padding: "6px 2px" }}>
                    DETAILS →
                  </button>
                )}
                {g.decoded && (
                  <button onClick={onOpenDecode} style={{ minHeight: 44, minWidth: 44, fontFamily: mono, fontSize: 12, color: C.accentText, fontWeight: 700, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                    QUOTE DECODED →
                  </button>
                )}
                <button
                  onClick={() => onRemove(g.id)}
                  style={{ marginLeft: "auto", minHeight: 44, minWidth: 44, fontSize: 12, fontWeight: 700, color: C.red, background: "none", border: "none", cursor: "pointer", padding: "6px 2px" }}
                >
                  Remove
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {!adding && !linking && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          <button onClick={() => setLinking(true)} style={{ flexBasis: "100%", border: `1px dashed ${C.dash}`, background: "none", minHeight: 48, fontSize: 13, fontWeight: 700, color: C.accentText, cursor: "pointer" }}>
            + Paste a link from any site
          </button>
          <button onClick={onShop} style={{ flex: 1, border: `1px dashed ${C.dash}`, background: "none", minHeight: 48, fontSize: 13, fontWeight: 700, color: C.accentText, cursor: "pointer" }}>
            + Shop for more
          </button>
          <button onClick={() => setAdding(true)} style={{ flex: 1, border: `1px dashed ${C.dash}`, background: "none", minHeight: 48, fontSize: 13, fontWeight: 700, color: C.accentText, cursor: "pointer" }}>
            + Add by hand
          </button>
          {onAddOwned && !addingOwned && (
            <button onClick={() => setAddingOwned(true)} style={{ flexBasis: "100%", border: `1px dashed ${C.dash}`, background: "none", minHeight: 48, fontSize: 13, fontWeight: 700, color: C.accentText, cursor: "pointer" }}>
              + Add a car you own
            </button>
          )}
        </div>
      )}
    </div>
  );
}
