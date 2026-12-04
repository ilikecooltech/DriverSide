import React, { useEffect, useMemo, useState } from "react";
import { C, mono, heading, fmt, sans } from "../theme.js";
import {
  BODY_TYPES, FILTER_META, profileFor, defaultFilters, matchScore,
  valueLabel, SAMPLE_INVENTORY, filterInventory, segmentMedian, formatFilterValue,
} from "../data/shopping.js";
import { Kicker, PrimaryBtn, useDesktop, VehicleImage, Slider, useWide, useTablet } from "./ui.jsx";
import { LeverageLine } from "./Leverage.jsx";

/* Shop — where the journey starts. The goal picks what you see; the
   filters are the six that change the answer, not forty that don't.
   Every card leads with match (does this serve YOUR need) and value
   (is it fairly priced), because that's the order the buyer thinks in. */

export function Shop({ archetypeKey, archetypeName, setup, savedIds, onSave, onOpenGoal, onOpen, onResults }) {
  const profile = useMemo(() => profileFor(archetypeKey), [archetypeKey]);
  const [filters, setFilters] = useState(() => defaultFilters(profile, setup));
  const [listings, setListings] = useState(null);
  const [source, setSource] = useState("loading");
  const [showFilters, setShowFilters] = useState(false);
  const desktop = useDesktop();
  const wide = useWide();
  const tablet = useTablet();

  // Re-seed filters when the buyer's goal changes.
  useEffect(() => { setFilters(defaultFilters(profile, setup)); }, [archetypeKey]);

  useEffect(() => {
    let dead = false;
    setSource("loading");
    // Sliders fire on every pixel; wait for the thumb to settle before searching.
    const t = setTimeout(() => {
    const q = new URLSearchParams({
      zip: filters.zip, radius: String(filters.radius),
      bodyType: filters.bodyType, maxPrice: String(filters.maxPrice),
      maxMiles: String(filters.maxMiles), minYear: String(filters.minYear),
    });
    fetch(`/api/shop?${q}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (dead) return;
        if (d?.source === "live" && d.listings?.length) {
          setListings(d.listings); setSource("live");
        } else {
          setListings(filterInventory(SAMPLE_INVENTORY, filters)); setSource("sample");
        }
      })
      .catch(() => {
        if (dead) return;
        setListings(filterInventory(SAMPLE_INVENTORY, filters)); setSource("sample");
      });
    }, 350);
    return () => { dead = true; clearTimeout(t); };
  }, [filters]);

  const median = useMemo(() => segmentMedian(listings || []), [listings]);

  /* The vehicle page prices a car against this same result set, so it
     hears about every new one. */
  useEffect(() => { if (listings) onResults?.(listings); }, [listings]);
  const ranked = useMemo(() => {
    if (!listings) return [];
    return listings
      .map((l) => ({ ...l, match: matchScore(l, profile, median) }))
      .sort((a, b) => b.match - a.match);
  }, [listings, profile, median]);

  const set = (k, v) => setFilters((prev) => ({ ...prev, [k]: v }));

  const stepper = (k) => {
    const m = FILTER_META[k];
    return (
      <div key={k} style={{ marginBottom: 6 }}>
        <Slider
          id={`filter-${k}`}
          label={m.label}
          value={filters[k]}
          onChange={(v) => set(k, Math.min(m.max, Math.max(m.min, Number(v) || m.min)))}
          min={m.min} max={m.max} step={m.step}
          format={(v) => formatFilterValue(m, v)}
          typeable={false}
          nudge
        />
      </div>
    );
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 16, minHeight: 0 }}>
      {/* goal banner — the recommendation's reason, always visible */}
      <div style={{ borderRadius: 14, background: C.accentTint, padding: "12px 14px", marginBottom: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <Kicker color={C.accentText} style={{ letterSpacing: "0.08em" }}>SHOPPING FOR YOUR GOAL</Kicker>
          <button onClick={onOpenGoal} style={{ minHeight: 44, minWidth: 44, fontSize: 11.5, fontWeight: 700, color: C.accentText, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
            Change goal
          </button>
        </div>
        <h1 style={{ margin: "2px 0 0", fontFamily: heading, fontWeight: 600, fontSize: 20 }}><span className="ds-sr">Shopping for: </span>{archetypeName || "Commuter Math"}</h1>
        <div style={{ fontSize: 12.5, color: C.ink, lineHeight: 1.5, marginTop: 2 }}>{profile.why}</div>
      </div>

      {/* Laptop: filters stay beside the results instead of scrolling
          away above them, and listings run three or four across. */}
      <div style={wide ? { display: "grid", gridTemplateColumns: "260px minmax(0, 1fr)", gap: 20, alignItems: "start" } : undefined}>
      <aside aria-label="Filters" style={wide ? { position: "sticky", top: 0, borderRadius: 16, background: C.card, border: `1px solid ${C.line}`, padding: 14 } : undefined}>
      {/* filter bar */}
      <div role="group" aria-label="Body type" style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
        {BODY_TYPES.map((b) => (
          <button
            key={b}
            onClick={() => set("bodyType", filters.bodyType === b ? "" : b)}
            aria-pressed={filters.bodyType === b}
            style={{
              /* On: solid ink and a check mark, not just a tint (WCAG 1.4.1). */
              borderRadius: 99, minHeight: 44, padding: "0 14px", cursor: "pointer", fontSize: 13, fontWeight: 700,
              display: "inline-flex", alignItems: "center", gap: 6,
              border: `1.5px solid ${filters.bodyType === b ? C.ink : C.control}`,
              background: filters.bodyType === b ? C.ink : C.card,
              color: filters.bodyType === b ? C.onInk : C.ink,
            }}
          >
            {filters.bodyType === b && <span aria-hidden="true">✓</span>}
            {b}
          </button>
        ))}
        {!wide && <button
          onClick={() => setShowFilters(!showFilters)}
          aria-expanded={showFilters}
          style={{ borderRadius: 14, minHeight: 44, padding: "0 14px", cursor: "pointer", fontSize: 13, fontWeight: 700, border: `1px solid ${C.line}`, background: C.card, color: C.accentText, marginLeft: "auto" }}
        >
          {showFilters ? "Hide filters −" : "More filters +"}
        </button>}
      </div>

      {(showFilters || wide) && (
        <div style={wide ? { marginTop: 6 } : { borderRadius: 14, border: `1px solid ${C.line}`, background: C.card, padding: 14, marginBottom: 12 }}>
          {["maxPrice", "maxMiles", "minYear", "radius"].map(stepper)}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label htmlFor="shop-zip" style={{ flex: 1, fontSize: 13, fontWeight: 700 }}>ZIP</label>
            <input
              id="shop-zip"
              autoComplete="postal-code"
              value={filters.zip}
              onChange={(e) => set("zip", e.target.value.replace(/\D/g, "").slice(0, 5))}
              inputMode="numeric"
              style={{ borderRadius: 14, width: 96, minHeight: 44, padding: "0 10px", border: `1px solid ${C.line}`, background: C.paper, fontFamily: mono, fontSize: 14, fontWeight: 700, color: C.ink }}
            />
          </div>
          <button
            onClick={() => setFilters(defaultFilters(profile, setup))}
            style={{ marginTop: 4, minHeight: 44, background: "none", border: "none", color: C.accentText, fontSize: 13, fontWeight: 700, cursor: "pointer", padding: 0 }}
          >
            ↺ Reset to what fits my goal
          </button>
        </div>
      )}

      </aside>
      <section aria-label="Matches">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
        <Kicker>
          {source === "loading" ? "SEARCHING…" : `${ranked.length} MATCHES · SORTED BY FIT`}
        </Kicker>
        {source === "sample" && (
          <span style={{ borderRadius: 99, fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.amber, background: C.amberBg, padding: "3px 7px" }}>SAMPLE INVENTORY</span>
        )}
        {source === "live" && (
          <span style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.green }}>LIVE · {filters.zip}</span>
        )}
      </div>

      {source === "loading" && (
        <div style={{ fontSize: 13, color: C.inkSoft, padding: "20px 0" }}>Pricing local inventory against your goal…</div>
      )}

      {source !== "loading" && ranked.length === 0 && (
        <div style={{ border: `1px dashed ${C.dash}`, padding: "18px 16px", fontSize: 13, color: C.inkSoft, lineHeight: 1.5 }}>
          Nothing matches those filters within {filters.radius} miles. Widen the radius or raise the price ceiling — or tap
          "Reset to what fits my goal."
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: wide ? "repeat(auto-fill, minmax(250px, 1fr))" : desktop || tablet ? "1fr 1fr" : "1fr", gap: wide ? 16 : 12 }}>
        {ranked.map((v, i) => {
          const id = v.id || `${v.year}-${v.make}-${v.model}-${v.price}`;
          const saved = savedIds.includes(id);
          const val = valueLabel(v.price, median);
          const tone = val.tone === "good" ? C.green : val.tone === "warn" ? C.amber : C.inkSoft;
          return (
            <div key={id} style={{ borderRadius: 16, border: `1px solid ${C.line}`, background: C.card, position: "relative", overflow: "hidden" }}>
              {/* The photo and the facts are one button into the vehicle
                  page. Save stays outside it so the two never collide. */}
              <button
                onClick={() => onOpen?.({ ...v, id })}
                aria-label={`See photos and details: ${[v.year, v.make, v.model, v.trim].filter(Boolean).join(" ")}`}
                style={{ display: "block", width: "100%", padding: 0, border: "none", background: "none", textAlign: "left", cursor: "pointer", color: C.ink, font: "inherit" }}
              >
              <VehicleImage src={v.image} alt={[v.year, v.make, v.model, v.trim].filter(Boolean).join(" ")} />
              {v.photos?.length > 1 && (
                <div style={{ position: "absolute", top: 8, left: 8, background: "rgba(22,35,59,0.8)", color: "#fff", fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", padding: "3px 7px" }}>
                  {v.photos.length} PHOTOS
                </div>
              )}
              {i === 0 && (
                <div style={{ position: "absolute", top: -1, right: -1, background: C.green, color: "#fff", fontFamily: sans, fontSize: 12.5, fontWeight: 700, letterSpacing: "0.05em", padding: "5px 10px", borderBottomLeftRadius: 12 }}>BEST MATCH</div>
              )}
              <div style={{ padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15.5, fontWeight: 700 }}>
                      {v.year} {v.make} {v.model} {v.trim}
                    </div>
                    <div style={{ fontSize: 12, color: C.inkSoft, marginTop: 2 }}>
                      {Math.round(v.miles / 1000)}k mi · {v.bodyType}
                      {v.certified ? " · CPO" : ""}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontFamily: mono, fontSize: 16, fontWeight: 800 }}>{fmt(v.price)}</div>
                    <div style={{ fontFamily: mono, fontSize: 11, fontWeight: 800, color: v.match >= 80 ? C.green : C.amber }}>
                      MATCH {v.match}/100
                    </div>
                  </div>
                </div>
                <div style={{ height: 6, borderRadius: 6, overflow: "hidden", background: C.line, margin: "10px 0 8px" }}>
                  <div style={{ width: `${v.match}%`, height: 6, borderRadius: 6, background: v.match >= 80 ? C.green : C.amber }} />
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
                  <span style={{ color: tone, fontWeight: 700 }}>{val.text}</span>
                </div>
                <LeverageLine price={v.price} days={v.days} />
                <div style={{ fontSize: 11.5, color: C.inkSoft, marginTop: 6 }}>{v.dealer}</div>
              </div>
              </button>
              <div style={{ padding: "0 14px 14px" }}>
                <button
                  onClick={() => !saved && onSave({ ...v, id })}
                  disabled={saved}
                  style={{ borderRadius: 14, 
                    width: "100%", minHeight: 44, marginTop: 10, cursor: saved ? "default" : "pointer",
                    border: `1px solid ${saved ? C.green : C.accent}`,
                    background: saved ? C.greenBg : C.card,
                    color: saved ? C.green : C.accentText,
                    fontSize: 12.5, fontWeight: 700,
                  }}
                >
                  {saved ? "✓ IN YOUR GARAGE" : "SAVE TO GARAGE"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      </section>
      </div>

      {source === "sample" && ranked.length > 0 && (
        <div style={{ fontSize: 11.5, color: C.inkSoft, marginTop: 12, lineHeight: 1.5 }}>
          Sample inventory — set a MarketCheck key to search real listings near {filters.zip}. Match scores use segment
          estimates until safety and reliability data is wired in.
        </div>
      )}
    </div>
  );
}
