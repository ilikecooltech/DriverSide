import React, { useEffect, useMemo, useRef, useState } from "react";
import { C, mono, heading, sans } from "../theme.js";
import { PrimaryBtn, useDesktop } from "./ui.jsx";
import { compareTable, needsStats, researchLinks, sideBySideUrl, RESEARCH_CHECKLIST, AAA_SOURCE, valueLine } from "../data/compare.js";
import { lookupStats } from "./CarStats.jsx";
import { focusMainHeading } from "../lib/screen.js";

/* Your car vs. the ones you're shopping, side by side. The first column
   is the car you drive now, so every other number reads as "more or less
   than what I have". Up to three shopping cars at a time; on a phone the
   table scrolls sideways inside its box, never the page. */

const MAX = 3;
const short = (c) => [c.year, c.model].filter(Boolean).join(" ") || c.title;

/* A phone fits your car plus one without scrolling sideways; a wide
   screen starts with two. Tap more in either case. */
export function pickDefault(cars, wide = false) {
  return cars.slice(0, wide ? 2 : 1).map((c) => c.id);
}

export function Compare({ owned = [], cars = [], gas, onCarStats, onBack, onShop }) {
  const [baseId, setBaseId] = useState(owned[0]?.id || null);
  const desktop = useDesktop();
  const [picked, setPicked] = useState(() => pickDefault(cars, desktop));
  const tableRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(0);
  /* A new screen inside the Garage: put focus on its heading. */
  useEffect(() => { focusMainHeading(); window.scrollTo?.(0, 0); }, []);

  const base = owned.find((c) => c.id === baseId) || null;
  const chosen = cars.filter((c) => picked.includes(c.id));
  const sections = useMemo(
    () => compareTable(base, chosen, { gasPrice: gas?.price, gasLabel: gas?.label }),
    [base, chosen, gas]
  );
  const cols = [...(base ? [base] : []), ...chosen];
  const missing = needsStats(chosen);

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= MAX ? [...p.slice(1), id] : [...p, id]));

  const lookUpAll = async () => {
    setLoading(true);
    let bad = 0;
    for (const c of missing) {
      try { onCarStats?.(c.id, await lookupStats(c)); } catch { bad++; }
    }
    setFailed(bad);
    setLoading(false);
    /* The button that had focus is gone now; land on what it filled in. */
    tableRef.current?.focus();
  };

  const sbs = sideBySideUrl(cols);
  const colW = desktop ? 170 : 124;
  const labelW = desktop ? 180 : 112;

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: 16, minHeight: 0 }}>
      <button onClick={onBack} style={{ minHeight: 44, padding: 0, border: "none", background: "none", color: C.accentText, fontFamily: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
        ← Back to Garage
      </button>
      <h1 style={{ fontFamily: heading, fontWeight: 600, fontSize: 26, lineHeight: 1.15, margin: "4px 0 6px" }}>
        {base ? `Your ${short(base)} vs. what you're shopping` : "Side by side"}
      </h1>
      <p style={{ margin: "0 0 12px", fontSize: 13.5, lineHeight: 1.5, color: C.inkSoft }}>
        {base
          ? "Your car is the yardstick. Every number shows how much more or less you'd spend, and how much safer or roomier you'd be."
          : "Add the car you drive now and every number reads against it."}
      </p>

      {owned.length > 1 && (
        <div style={{ marginBottom: 10 }}>
          <label htmlFor="cmp-base" style={{ display: "block", fontFamily: mono, fontSize: 12, letterSpacing: "0.1em", color: C.inkSoft, marginBottom: 4 }}>COMPARE AGAINST</label>
          <select id="cmp-base" value={baseId || ""} onChange={(e) => setBaseId(e.target.value || null)}
            style={{ borderRadius: 14, width: "100%", minHeight: 44, border: `1px solid ${C.control}`, background: C.paper, color: C.ink, fontSize: 14, fontWeight: 600, padding: "0 8px" }}>
            {owned.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </div>
      )}

      {cars.length > 0 ? (
        <fieldset style={{ border: "none", padding: 0, margin: "0 0 12px" }}>
          <legend style={{ fontFamily: mono, fontSize: 12, letterSpacing: "0.1em", color: C.inkSoft, fontWeight: 700, marginBottom: 6 }}>
            SHOPPING · PICK UP TO {MAX}
          </legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {cars.map((c) => {
              const on = picked.includes(c.id);
              return (
                <button key={c.id} aria-pressed={on} onClick={() => toggle(c.id)}
                  style={{ borderRadius: 14, minHeight: 44, padding: "0 12px", border: `1px solid ${on ? C.ink : C.line}`, background: on ? C.ink : C.card, color: on ? C.onInk : C.ink, fontFamily: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                  {on ? "✓ " : ""}{c.title}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <div style={{ border: `1px dashed ${C.dash}`, padding: 14, marginBottom: 12, fontSize: 13.5, lineHeight: 1.5 }}>
          Nothing on your shopping list yet. Save a few cars and they'll line up against yours here.
          {onShop && <PrimaryBtn onClick={onShop} style={{ marginTop: 10 }}>SHOP FOR MY GOAL →</PrimaryBtn>}
        </div>
      )}

      {missing.length > 0 && (
        <button onClick={lookUpAll} disabled={loading}
          style={{ borderRadius: 14, width: "100%", minHeight: 48, marginBottom: 12, border: `1px solid ${C.accent}`, background: C.accentTint, color: C.accentText, fontFamily: "inherit", fontSize: 13.5, fontWeight: 700, cursor: "pointer" }}>
          {loading ? "Looking up safety, size and repairs…" : `Fill in safety, size and repairs for ${missing.length === 1 ? short(missing[0]) : `${missing.length} cars`}`}
        </button>
      )}
      {failed > 0 && !loading && <p role="alert" style={{ margin: "-6px 0 12px", fontSize: 12.5, color: C.red }}>Couldn't find {failed === 1 ? "one car" : `${failed} cars`}. The rest are filled in.</p>}

      {cols.length > 0 && (
        <div ref={tableRef} role="region" aria-label="Comparison table" tabIndex={0} style={{ borderRadius: 14, overflowX: "auto", border: `1px solid ${C.line}`, background: C.card, marginBottom: 14 }}>
          <table style={{ borderCollapse: "collapse", width: "100%", minWidth: labelW + cols.length * colW, fontSize: 13 }}>
            <caption className="ds-sr">{base ? `${base.title} compared with ${chosen.map((c) => c.title).join(", ")}` : "Cars compared"}</caption>
            <thead>
              <tr>
                <th scope="col" style={{ position: "sticky", left: 0, background: C.card, textAlign: "left", padding: 10, width: labelW, borderBottom: `1.5px solid ${C.ink}` }}>
                  <span className="ds-sr">Measure</span>
                </th>
                {cols.map((c, i) => (
                  <th key={c.id} scope="col" style={{ textAlign: "left", verticalAlign: "bottom", padding: 10, width: colW, borderBottom: `1.5px solid ${C.ink}`, background: base && i === 0 ? C.neutralTint : C.card }}>
                    <div style={{ fontFamily: sans, fontSize: 12.5, letterSpacing: "0.05em", color: base && i === 0 ? C.ink : C.accentText, fontWeight: 700 }}>{base && i === 0 ? "YOURS" : "SHOPPING"}</div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.25 }}>{c.title}</div>
                  </th>
                ))}
              </tr>
            </thead>
            {sections.map((s) => (
              <tbody key={s.key}>
                <tr>
                  <th colSpan={cols.length + 1} scope="colgroup" style={{ textAlign: "left", padding: "12px 10px 4px", fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.inkSoft, borderBottom: `1px solid ${C.line}` }}>
                    {s.title.toUpperCase()}
                  </th>
                </tr>
                {s.rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row" style={{ position: "sticky", left: 0, background: C.card, textAlign: "left", verticalAlign: "top", padding: "8px 10px", fontWeight: 600, borderBottom: `1px solid ${C.line}` }}>
                      {r.label}
                      {r.note && <div style={{ fontSize: 11, fontWeight: 400, maxWidth: labelW, color: C.inkSoft, lineHeight: 1.35, marginTop: 2 }}>{r.note}</div>}
                    </th>
                    {r.cells.map((cell, i) => (
                      <td key={cols[i].id} style={{ verticalAlign: "top", padding: "8px 10px", borderBottom: `1px solid ${C.line}`, background: base && i === 0 ? C.neutralTint : "transparent" }}>
                        <span style={{ fontWeight: 700, color: cell.text === "—" ? C.inkSoft : C.ink, ...(cell.best ? { background: C.greenBg, color: C.green, padding: "1px 4px" } : {}) }}>
                          {cell.text}
                          {cell.best && <span className="ds-sr"> (best)</span>}
                        </span>
                        {cell.diff && (
                          <div style={{ fontFamily: mono, fontSize: 11.5, fontWeight: 700, marginTop: 2, color: cell.diff.good === true ? C.green : cell.diff.good === false ? C.red : C.inkSoft }}>
                            {cell.diff.text}{cell.diff.text !== "same" && <span className="ds-sr"> vs yours</span>}
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}

      {base?.value?.mid && (
        <p style={{ margin: "0 0 14px", fontSize: 12, color: C.inkSoft, lineHeight: 1.45 }}>
          Your {short(base)}: {valueLine(base.value)} Insurance and value-lost figures are national class averages from{" "}
          <a href={AAA_SOURCE.url} target="_blank" rel="noopener noreferrer" style={{ color: C.accentText }}>{AAA_SOURCE.name}</a>.
        </p>
      )}
      {base && !base.value?.mid && (
        <p style={{ margin: "0 0 14px", fontSize: 12.5, color: C.inkSoft, lineHeight: 1.45 }}>
          No value on your {short(base)} yet, so "cost to switch" is blank. Get an estimate or type in an offer on its card in the Garage.
        </p>
      )}

      {/* What the free data can't answer, and where to look. */}
      <section aria-labelledby="cmp-research" style={{ borderTop: `1.5px solid ${C.ink}`, paddingTop: 12 }}>
        <h2 id="cmp-research" style={{ fontFamily: heading, fontWeight: 600, fontSize: 20, margin: "0 0 4px" }}>Research the rest</h2>
        <p style={{ margin: "0 0 10px", fontSize: 13, color: C.inkSoft, lineHeight: 1.5 }}>What careful buyers check before they pick. Links open the page for each car.</p>
        {cols.length > 0 && (
          <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
            {cols.map((c) => (
              <div key={c.id} style={{ borderRadius: 14, border: `1px solid ${C.line}`, background: C.card, padding: "8px 12px" }}>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>{c.title}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0 14px" }}>
                  {researchLinks(c).map((l) => (
                    <a key={l.k} href={l.url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: 13, fontWeight: 700, color: C.accentText }}>{l.text} ↗</a>
                  ))}
                </div>
              </div>
            ))}
            {sbs && (
              <a href={sbs} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontSize: 13, fontWeight: 700, color: C.accentText }}>
                EPA side-by-side: fuel cost, emissions and specs ↗
              </a>
            )}
          </div>
        )}
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
          {RESEARCH_CHECKLIST.map((r, i) => (
            <li key={r.k} style={{ display: "flex", gap: 10, fontSize: 13, lineHeight: 1.5 }}>
              <span style={{ fontFamily: mono, fontWeight: 800, color: C.accentText }}>{i + 1}</span>
              <span><b>{r.t}.</b> {r.b}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
