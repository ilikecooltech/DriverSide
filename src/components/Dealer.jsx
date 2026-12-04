import React, { useEffect, useState } from "react";
import { D, mono, heading, fmt, sans } from "../theme.js";
import { Slider } from "./ui.jsx";
import { announce } from "../lib/announce.js";
import { elapsed, tableRows, yourMove, scripts, SCRIPT_TABS, CHECKS, offerRange, otdTarget } from "../data/dealer.js";
import { DRIVE_TAGS, DRIVE_CHECKS, newDrive, addDrive, updateDrive, removeDrive, rateDrive, toggleTag, moveDrive, rankByStars, topPick, tagLine } from "../data/testDrives.js";

/* Dealer mode. Dark on purpose (see D in theme.js): at a dealer the phone
   comes out between sentences under showroom lights, so the screen has
   to be read at a glance. Two screens: the test-drive companion (save,
   rate, rank and price the cars you drive), then the live session on the
   one you picked, with the numbers, the words to say and the checklist. */

const h2 = { margin: 0, fontFamily: heading, fontWeight: 700, fontSize: 30, letterSpacing: "-0.015em", lineHeight: 1.08, color: D.ink };
const h3 = { margin: 0, fontFamily: heading, fontWeight: 600, fontSize: 19, color: D.ink };
const cardS = { border: `1px solid ${D.rule}`, background: D.card, color: D.ink };
const btnLight = { minHeight: 48, padding: "0 16px", border: "none", background: D.ink, color: D.bg, fontSize: 15, fontWeight: 700, cursor: "pointer" };
const btnGhost = { minHeight: 48, padding: "0 14px", border: `1px solid ${D.control}`, background: "transparent", color: D.ink, fontSize: 14, fontWeight: 600, cursor: "pointer" };
const wrap = { flex: 1, overflowY: "auto", minHeight: 0, padding: "20px 16px 28px", display: "flex", flexDirection: "column", gap: 14, background: D.bg, color: D.ink };

const Chevron = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={D.link} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
);

const thisYear = new Date().getFullYear();

/* ── The test-drive companion ──

   At the dealer, numbers come last. Most of a visit is driving cars, and
   the buyer who walks into the finance office already knowing which car
   they liked best, and what it was priced at, is the one who can walk
   back out. So the Dealer tab opens here: save each car you drive, how it
   felt and its price, rank them, and start the deal from the top. */

const StarRow = ({ value, onRate, label }) => (
  <div role="group" aria-label={label} style={{ display: "flex", gap: 2 }}>
    {[1, 2, 3, 4, 5].map((n) => {
      const on = n <= value;
      return (
        <button key={n} onClick={() => onRate(value === n ? 0 : n)} aria-pressed={value === n} aria-label={`${n} star${n === 1 ? "" : "s"}`}
          style={{ width: 44, height: 44, border: "none", background: "transparent", cursor: "pointer", fontSize: 26, lineHeight: 1, color: on ? D.warnInk : D.control, padding: 0 }}>
          {on ? "★" : "☆"}
        </button>
      );
    })}
  </div>
);

const starsText = (n) => (n ? `${"★".repeat(n)}${"☆".repeat(5 - n)}` : "Not rated");

function DriveCard({ d, rank, count, open, onToggle, onChange, onRate, onTag, onMove, onRemove, onStart, onSave, starting }) {
  const pick = rank === 1;
  const meta = [d.dealer, d.price ? fmt(d.price) : "No price yet"].filter(Boolean).join(" · ");
  const tags = tagLine(d);
  const chip = (on) => ({ minHeight: 40, padding: "0 10px", fontSize: 13, fontWeight: 600, cursor: "pointer", border: `1px solid ${on ? D.success : D.control}`, background: on ? D.success : "transparent", color: on ? D.bg : D.ink });
  return (
    <article aria-label={`Number ${rank}: ${d.title}`} style={{ borderRadius: 14, ...cardS, border: `1px solid ${pick ? D.link : D.rule}`, display: "flex", flexDirection: "column" }}>
      <button onClick={onToggle} aria-expanded={open}
        style={{ display: "flex", gap: 12, alignItems: "center", padding: 14, background: "transparent", border: "none", color: D.ink, textAlign: "left", cursor: "pointer", fontFamily: "inherit", minHeight: 48 }}>
        <span aria-hidden="true" style={{ flexShrink: 0, width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: heading, fontWeight: 700, fontSize: 17, background: pick ? D.link : D.raised, color: pick ? D.bg : D.ink }}>{rank}</span>
        <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0, flex: 1 }}>
          {pick && <span style={{ fontFamily: mono, fontSize: 11, letterSpacing: "0.1em", color: D.link }}>YOUR PICK</span>}
          <span style={{ fontSize: 15, fontWeight: 700 }}>{d.title}</span>
          <span style={{ fontSize: 13, color: D.ink2 }}>{meta}</span>
          <span style={{ fontSize: 13, color: d.stars ? D.warnInk : D.ink2 }} aria-label={d.stars ? `${d.stars} of 5 stars` : "Not rated yet"}>{starsText(d.stars)}</span>
          {tags && <span style={{ fontSize: 12.5, color: D.ink2 }}>{tags}</span>}
        </span>
        <span aria-hidden="true" style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform 0.15s" }}><Chevron /></span>
      </button>

      {open && (
        <div style={{ padding: "0 14px 14px", display: "flex", flexDirection: "column", gap: 12, borderTop: `1px solid ${D.rule}` }}>
          <div style={{ paddingTop: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>How did it drive?</div>
            <StarRow value={d.stars || 0} onRate={onRate} label={`Rate the ${d.title}`} />
          </div>
          <Slider dark id={`drv-price-${d.id}`} label="Their price" pre="$" value={d.price ? String(d.price) : ""}
            onChange={(x) => onChange({ price: Number(x) > 0 ? Number(x) : null })} min={5000} max={100000} step={250} rest={28000} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>What stood out</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {DRIVE_TAGS.map((t) => {
                const on = (d.tags || []).includes(t.key);
                return <button key={t.key} onClick={() => onTag(t.key)} aria-pressed={on} style={chip(on)}>{t.label}</button>;
              })}
            </div>
          </div>
          <div>
            <label htmlFor={`drv-note-${d.id}`} style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Notes</label>
            <textarea id={`drv-note-${d.id}`} value={d.note || ""} onChange={(e) => onChange({ note: e.target.value.slice(0, 500) })} rows={2}
              placeholder="What bugged you, what the salesperson said"
              style={{ borderRadius: 14, width: "100%", boxSizing: "border-box", padding: 10, border: `1px solid ${D.rule}`, background: D.bg, color: D.ink, fontSize: 16, fontFamily: "inherit", resize: "vertical" }} />
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => onMove(-1)} disabled={rank === 1} aria-label={`Move ${d.title} up`} style={{ ...btnGhost, flex: 1, opacity: rank === 1 ? 0.4 : 1 }}>↑ Rank higher</button>
            <button onClick={() => onMove(1)} disabled={rank === count} aria-label={`Move ${d.title} down`} style={{ ...btnGhost, flex: 1, opacity: rank === count ? 0.4 : 1 }}>↓ Rank lower</button>
          </div>
          <button onClick={onStart} disabled={starting} style={btnLight}>{starting ? "PULLING THE MARKET…" : "START THE DEAL ON THIS CAR"}</button>
          <div style={{ display: "flex", gap: 8 }}>
            {onSave && <button onClick={onSave} style={{ ...btnGhost, flex: 1 }}>Save to Garage</button>}
            <button onClick={onRemove} style={{ ...btnGhost, flex: 1, color: D.alert, borderColor: D.rule }}>Remove</button>
          </div>
        </div>
      )}
    </article>
  );
}

/* Adding a car they drove: one tap from the Garage, or typed in at the lot. */
function AddDrive({ cars, onAdd, onCancel, canCancel }) {
  const [other, setOther] = useState(cars.length === 0);
  const [v, setV] = useState({ year: "", make: "", model: "", dealer: "", price: "" });
  const ready = /^(19|20)\d{2}$/.test(v.year) && v.make.trim() && v.model.trim();
  const field = { width: "100%", boxSizing: "border-box", minHeight: 48, padding: "0 12px", border: `1px solid ${D.rule}`, background: D.bg, color: D.ink, fontSize: 16 };
  const lab = { display: "block", fontFamily: mono, fontSize: 12, letterSpacing: "0.1em", color: D.ink2, marginBottom: 4 };
  const typed = () => {
    const [model, ...trim] = v.model.trim().split(/\s+/);
    return { year: Number(v.year), make: v.make.trim(), model, trim: trim.join(" "), price: Number(v.price) || null, dealer: v.dealer.trim() };
  };
  return (
    <section aria-label="Add a car you drove" style={{ ...cardS, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      <h2 style={h3}>Add a car you drove</h2>
      {cars.length > 0 && (
        <>
          <div style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: D.ink2 }}>FROM YOUR GARAGE</div>
          {cars.map((c) => (
            <button key={c.id} onClick={() => onAdd(c, { price: c.price, dealer: c.dealer })}
              style={{ ...btnGhost, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, textAlign: "left" }}>
              <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span>{c.title}</span>
                {(c.dealer || c.price) && <span style={{ fontSize: 12.5, fontWeight: 400, color: D.ink2 }}>{[c.dealer, c.price ? fmt(c.price) : null].filter(Boolean).join(" · ")}</span>}
              </span>
              <span aria-hidden="true" style={{ fontSize: 20, color: D.link }}>+</span>
            </button>
          ))}
        </>
      )}
      {!other ? (
        <button onClick={() => setOther(true)} style={{ ...btnGhost, textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          A car that's not in my Garage <Chevron />
        </button>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <label htmlFor="dl-year" style={lab}>YEAR</label>
              <select id="dl-year" value={v.year} onChange={(e) => setV({ ...v, year: e.target.value })} style={field}>
                <option value="">Year</option>
                {Array.from({ length: thisYear + 2 - 2005 }, (_, i) => String(thisYear + 1 - i)).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="dl-make" style={lab}>MAKE</label>
              <input id="dl-make" value={v.make} onChange={(e) => setV({ ...v, make: e.target.value })} placeholder="Honda" style={field} />
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="dl-model" style={lab}>MODEL AND TRIM</label>
              <input id="dl-model" value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} placeholder="CR-V EX" style={field} />
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="dl-dealer" style={lab}>DEALER (OPTIONAL)</label>
              <input id="dl-dealer" value={v.dealer} onChange={(e) => setV({ ...v, dealer: e.target.value })} placeholder="Gillman Honda" style={field} />
            </div>
          </div>
          <Slider dark id="dl-price" label="Their price" pre="$" value={v.price} onChange={(x) => setV({ ...v, price: x })} min={5000} max={100000} step={250} rest={28000} />
          <button onClick={() => ready && onAdd(typed())} disabled={!ready} aria-describedby="dl-add-help"
            style={{ ...btnLight, opacity: ready ? 1 : 0.45, cursor: ready ? "pointer" : "not-allowed" }}>SAVE THIS DRIVE</button>
          <div id="dl-add-help" style={{ fontSize: 13, color: D.ink2, marginTop: -6 }}>{ready ? "You can rate it and rank it next." : "Year, make and model first. Price can wait."}</div>
        </div>
      )}
      {canCancel && <button onClick={onCancel} style={{ ...btnGhost, border: "none", color: D.link }}>Done adding</button>}
    </section>
  );
}

export function DealerHome({ cars = [], drives = [], onDrives, onStart, onSaveToGarage, onPhoto, onType, starting = false, liveSession = null, onResume, onShare }) {
  const [adding, setAdding] = useState(drives.length === 0);
  const [open, setOpen] = useState(null);
  const [tips, setTips] = useState(false);
  const pick = topPick(drives);
  const fromGarage = cars.filter((c) => !drives.some((d) => d.carId === c.id));
  const anyStars = drives.some((d) => d.stars);

  const add = (car, opts = {}) => {
    const d = newDrive(car, opts);
    const next = addDrive(drives, d);
    onDrives(next);
    const added = next.find((x) => x.at === d.at) || d;
    setOpen(added.id);
    setAdding(false);
    announce(`Saved your drive in the ${added.title}. Rate it below.`);
  };
  const set = (fn, msg) => { onDrives(fn(drives)); if (msg) announce(msg); };

  return (
    <div style={wrap}>
      {liveSession && (
        <button onClick={onResume} style={{ borderRadius: 14, ...cardS, border: `1px solid ${D.alert}`, display: "flex", alignItems: "center", gap: 10, padding: 14, textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
          <span className="ds-pulse" aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: D.alert, flexShrink: 0 }} />
          <span style={{ flex: 1, fontSize: 14 }}><b>Back to your deal</b> on the {liveSession.car?.title}</span>
          <Chevron />
        </button>
      )}
      <div style={{ fontFamily: mono, fontSize: 12, letterSpacing: "0.1em", color: D.link }}>AT THE DEALER</div>
      <h1 style={h2}>Drive first. Talk numbers last.</h1>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: D.ink2 }}>
        Save each car you drive, how it felt and their price. Rank them, then start the deal from your top pick. Nothing here goes to the dealer.
      </p>

      {drives.length > 0 && (
        <section aria-label="Your test drives" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
            <h2 style={h3}>Your test drives</h2>
            {drives.length > 1 && anyStars && (
              <button onClick={() => set(rankByStars, "Ranked by your stars.")} style={{ minHeight: 44, padding: "0 4px", border: "none", background: "none", color: D.link, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Rank by stars</button>
            )}
          </div>
          {drives.map((d, i) => (
            <DriveCard key={d.id} d={d} rank={i + 1} count={drives.length} open={open === d.id} starting={starting}
              onToggle={() => setOpen(open === d.id ? null : d.id)}
              onChange={(patch) => set((l) => updateDrive(l, d.id, patch))}
              onRate={(n) => set((l) => rateDrive(l, d.id, n), n ? `${n} of 5 stars.` : "Rating cleared.")}
              onTag={(k) => set((l) => toggleTag(l, d.id, k))}
              onMove={(dir) => set((l) => moveDrive(l, d.id, dir), `${d.title} is now number ${Math.max(1, Math.min(drives.length, i + 1 + dir))}.`)}
              onRemove={() => { set((l) => removeDrive(l, d.id), `Removed ${d.title}.`); if (open === d.id) setOpen(null); }}
              onStart={() => onStart(d)}
              onSave={!d.carId && onSaveToGarage ? () => onSaveToGarage(d) : null} />
          ))}
          {onShare && (
            <button onClick={onShare} style={{ ...btnGhost, display: "flex", justifyContent: "space-between", alignItems: "center", textAlign: "left" }}>
              Not sure? Ask someone to help pick <Chevron />
            </button>
          )}
        </section>
      )}

      {adding ? (
        <AddDrive cars={fromGarage} onAdd={add} canCancel={drives.length > 0} onCancel={() => setAdding(false)} />
      ) : (
        <button onClick={() => setAdding(true)} style={{ ...btnGhost, display: "flex", justifyContent: "space-between", alignItems: "center", textAlign: "left" }}>
          + Add a car you drove <Chevron />
        </button>
      )}

      <section aria-label="What to try on the drive" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <button onClick={() => setTips(!tips)} aria-expanded={tips} style={{ ...btnGhost, display: "flex", justifyContent: "space-between", alignItems: "center", textAlign: "left" }}>
          What to try on the drive <span aria-hidden="true" style={{ transform: tips ? "rotate(90deg)" : "none" }}><Chevron /></span>
        </button>
        {tips && (
          <ul style={{ margin: 0, padding: "4px 0 0 20px", display: "flex", flexDirection: "column", gap: 6, fontSize: 14, lineHeight: 1.45 }}>
            {DRIVE_CHECKS.map((t) => <li key={t}>{t}</li>)}
          </ul>
        )}
      </section>

      {/* The deal starts from their ranking, not from a blank form. */}
      <section aria-label="Ready to talk numbers?" style={{ ...cardS, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
        <h2 style={h3}>Ready to talk numbers?</h2>
        {pick ? (
          <>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: D.ink2 }}>
              We'll pull the fair price for your #1, the words to say and your walk-away number. Any other car on your list works too: open it and start there.
            </p>
            <button onClick={() => onStart(pick)} disabled={starting} style={btnLight}>
              {starting ? "PULLING THE MARKET…" : `START THE DEAL ON YOUR #1`}
            </button>
            <div style={{ fontSize: 13, color: D.ink2, marginTop: -2 }}>{pick.title}{pick.price ? ` · ${fmt(pick.price)}` : ""}</div>
          </>
        ) : (
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: D.ink2 }}>
            Add the car you're looking at above, even if you skip the drive. The deal starts from it.
          </p>
        )}
      </section>

      <div style={{ borderTop: `1px solid ${D.rule}`, paddingTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: D.ink2 }}>THEY ALREADY HANDED YOU A QUOTE?</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onPhoto} style={{ ...btnGhost, flex: 1 }}>Photograph it</button>
          <button onClick={onType} style={{ ...btnGhost, flex: 1 }}>Type it in</button>
        </div>
      </div>
    </div>
  );
}

/* ── The live session ── */
export function DealerLive({ session, zip, apr, onUpdate, onEnd, onPhoto, onType, others = [], onDrives }) {
  const [now, setNow] = useState(Date.now());
  const [offer, setOffer] = useState("");
  const [copied, setCopied] = useState(false);
  const [ending, setEnding] = useState(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const c = session.car;
  const fair = session.fair;
  const otd = otdTarget(fair, zip);
  const rows = tableRows(session);
  const say = scripts(session, { zip, apr });
  const range = offerRange(session);

  const logOffer = () => {
    const n = Number(offer);
    if (!(n > 0)) return;
    onUpdate({ ...session, rounds: [...session.rounds, { amount: n, at: Date.now(), label: `Their number ${session.rounds.length + 1}` }] });
    setOffer("");
    /* Say the result: the table and Your move change silently otherwise. */
    const gap = session.fair ? n - session.fair : null;
    announce(`Logged ${fmt(n)}.` + (gap === null ? "" : gap > 100 ? ` That's ${fmt(gap)} over fair.` : gap < -100 ? ` That's ${fmt(-gap)} under fair.` : " That's right at fair."));
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(say[session.script]); setCopied(true); announce("Script copied."); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  };

  const tile = (label, value, tone) => (
    <div style={{ borderRadius: 14, padding: 12, background: tone === "target" ? D.raised : D.card, border: `1px solid ${tone === "target" ? D.link : D.rule}`, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <span style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: tone === "target" ? D.link : D.ink2 }}>{label}</span>
      <span style={{ fontFamily: heading, fontWeight: 700, fontSize: 22, fontVariantNumeric: "tabular-nums", color: tone === "fair" ? D.success : D.ink }}>{value}</span>
    </div>
  );

  return (
    <div style={wrap}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span className="ds-pulse" aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: D.alert, flexShrink: 0 }} />
        <span style={{ fontFamily: mono, fontSize: 12, letterSpacing: "0.1em" }}>LIVE · {elapsed(session.startedAt, now)}</span>
        {c.dealer && <span style={{ fontSize: 13, color: D.ink2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.dealer}</span>}
      </div>
      <h1 style={{ margin: 0, fontFamily: heading, fontWeight: 700, fontSize: 26, letterSpacing: "-0.015em", lineHeight: 1.1, color: D.ink }}>{c.title}</h1>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
        {tile("THEIR ASK", c.price ? fmt(c.price) : "—")}
        {tile("FAIR", fair ? fmt(fair) : "n/a", "fair")}
        {tile("YOUR OTD", otd ? fmt(otd) : "n/a", "target")}
      </div>
      {fair ? (
        <div style={{ fontSize: 12, color: D.ink2, marginTop: -6 }}>
          Fair is the middle of {session.market?.count ? `${session.market.count.toLocaleString()} ` : ""}similar listings near you{otd && otd !== fair ? ", plus Texas sales tax for out the door" : ""}.
        </div>
      ) : (
        <div style={{ fontSize: 12, color: D.ink2, marginTop: -6 }}>No live market for this one. Photograph their sheet and we'll check every line.</div>
      )}

      {/* The table: every number they give you */}
      <section aria-label="The table" style={{ ...cardS, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <h2 style={h3}>The table</h2>
          <span style={{ fontSize: 12, color: D.ink2 }}>Every number they give you</span>
        </div>
        {rows.map((r, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: `1px solid ${D.rule}` }}>
            <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontFamily: mono, fontSize: 11, color: D.ink2 }}>{r.label}</span>
              <span style={{ fontSize: 17, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{fmt(r.amount)}</span>
            </span>
            {r.gapText && <span style={{ fontFamily: mono, fontSize: 11.5, fontWeight: 700, padding: "3px 7px", color: r.tone === "over" ? D.bg : D.bg, background: r.tone === "over" ? D.alert : D.success }}>{r.gapText}</span>}
          </div>
        ))}
        <Slider dark id="dl-offer" label="Their new number" pre="$" value={offer} onChange={setOffer} min={range.min} max={range.max} step={range.step} rest={rows.length ? rows[rows.length - 1].amount : range.min} />
        {/* Truly disabled until there's a number, and says why (WCAG 4.1.2). */}
        <button onClick={logOffer} disabled={!(Number(offer) > 0)} aria-describedby="dl-logit-help"
          style={Number(offer) > 0 ? btnLight : { ...btnLight, background: "transparent", color: D.ink2, border: `1.5px dashed ${D.control}`, cursor: "not-allowed" }}>LOG IT</button>
        <div id="dl-logit-help" style={{ fontSize: 13, color: D.ink2, marginTop: -4 }}>{Number(offer) > 0 ? "Adds their number to the table and updates your move." : "Slide or type their number first."}</div>
        <div style={{ fontSize: 14, lineHeight: 1.5 }}><b style={{ color: D.link }}>Your move:</b> {yourMove(session, zip)}</div>
      </section>

      {/* Say this */}
      <section aria-label="Say this" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h2 style={h3}>Say this</h2>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {SCRIPT_TABS.map((t) => {
            const on = session.script === t.key;
            return (
              <button key={t.key} onClick={() => { onUpdate({ ...session, script: t.key }); setCopied(false); }} aria-pressed={on}
                style={{ borderRadius: 14, minHeight: 44, padding: "0 12px", fontSize: 13, fontWeight: 600, cursor: "pointer", border: `1px solid ${on ? D.ink : D.control}`, background: on ? D.ink : "transparent", color: on ? D.bg : D.ink }}>
                {t.label}
              </button>
            );
          })}
        </div>
        <div style={{ padding: 16, background: D.ink, color: D.bg, display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, fontSize: 19, lineHeight: 1.4, fontWeight: 500 }}>{say[session.script]}</p>
          <button onClick={copy} style={{ borderRadius: 14, alignSelf: "flex-start", minHeight: 44, padding: "0 14px", border: `1px solid ${D.bg}`, background: "transparent", color: D.bg, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </section>

      {/* Before you sign */}
      <section aria-label="Before you sign" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h2 style={{ ...h3, marginBottom: 4 }}>Before you sign</h2>
        {CHECKS.map((t, k) => {
          const on = Boolean(session.checks[k]);
          return (
            <button key={k} role="checkbox" aria-checked={on} onClick={() => onUpdate({ ...session, checks: { ...session.checks, [k]: !on } })}
              style={{ ...cardS, display: "flex", gap: 12, alignItems: "flex-start", padding: 12, textAlign: "left", cursor: "pointer", fontFamily: "inherit", minHeight: 48 }}>
              <span aria-hidden="true" style={{ flexShrink: 0, width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700, boxSizing: "border-box", ...(on ? { background: D.success, color: D.bg, border: `2px solid ${D.success}` } : { border: `2px solid ${D.ink2}`, color: "transparent" }) }}>✓</span>
              <span style={{ fontSize: 14, lineHeight: 1.45, ...(on ? { color: D.ink2, textDecoration: "line-through" } : {}) }}>{t}</span>
            </button>
          );
        })}
      </section>

      {/* The rest of their test-drive list: options they really have. */}
      {onDrives && (
        <section aria-label="Your other options" style={{ borderTop: `1px solid ${D.rule}`, paddingTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: D.ink2 }}>ALSO ON YOUR LIST</div>
          {others.length ? others.map((d) => (
            <div key={d.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
              <span style={{ minWidth: 0 }}>{d.title}{d.dealer ? <span style={{ color: D.ink2 }}> · {d.dealer}</span> : null}</span>
              <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{fmt(d.price)}</span>
            </div>
          )) : <div style={{ fontSize: 13, color: D.ink2 }}>Drove something else you liked? Add it. Real options are your best leverage.</div>}
          <button onClick={onDrives} style={btnGhost}>Your test drives</button>
        </section>
      )}

      {/* Their paperwork goes through the decoder */}
      <section aria-label="Their quote" style={{ borderTop: `1px solid ${D.rule}`, paddingTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: D.ink2 }}>THEY HANDED YOU A QUOTE?</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onPhoto} style={{ ...btnGhost, flex: 1 }}>Photograph it</button>
          <button onClick={onType} style={{ ...btnGhost, flex: 1 }}>Type it in</button>
        </div>
      </section>

      {!ending ? (
        <button onClick={() => setEnding(true)} style={{ ...btnGhost, marginTop: 4 }}>End this session</button>
      ) : (
        <section aria-label="How did it go?" style={{ ...cardS, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
          <h2 style={h3}>How did it go?</h2>
          <button onClick={() => onEnd("bought")} style={btnLight}>I bought it</button>
          <button onClick={() => onEnd("walked")} style={btnGhost}>I walked away</button>
          <button onClick={() => onEnd("later")} style={btnGhost}>Still deciding. End for now</button>
          <button onClick={() => setEnding(false)} style={{ ...btnGhost, border: "none", color: D.link }}>Keep the session going</button>
        </section>
      )}
    </div>
  );
}
