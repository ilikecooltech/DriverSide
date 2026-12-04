import React from "react";
import { C, mono, heading, sans } from "../theme.js";
import { C_HEX as H } from "../theme.js";

/* Desktop breakpoint hook — the app is mobile-first; ≥900px widens the
   shell and switches the Garage to a two-column grid. */
/* Any media query as state. */
export function useMedia(query) {
  const [on, setOn] = React.useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  React.useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = (e) => setOn(e.matches);
    mq.addEventListener("change", fn);
    setOn(mq.matches);
    return () => mq.removeEventListener("change", fn);
  }, [query]);
  return on;
}

/* Three layouts, picked by screen and by job:
   phone (under 600px) — one column, bottom tab bar, the at-the-dealer posture;
   tablet (600–1023px) — wider column, bottom tab bar still (it's a touch screen);
   laptop (1024px and up) — side nav, and research screens (Start, Shop)
   open into two columns because that's where people sit and compare. */
export const WIDE_QUERY = "(min-width: 1024px)";
export const useWide = () => useMedia(WIDE_QUERY);
export const useTablet = () => useMedia("(min-width: 600px)");
/* The column width when there is no side nav. */
export const columnMax = (tablet) => (tablet ? 820 : 520);

export function useDesktop() {
  const [desktop, setDesktop] = React.useState(
    () => typeof window !== "undefined" && window.matchMedia("(min-width: 900px)").matches
  );
  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    const fn = (e) => setDesktop(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);
  return desktop;
}

/* Verdict chip — always carries text, never color alone. */
/* ── Missing-photo cartoon ────────────────────────────────────────────
   A grey box that says NO PHOTO reads like the app is broken. A car with
   a face reads like the listing is. The joke is aimed at the dealer who
   couldn't be bothered to photograph a $30,000 vehicle — which is the
   side of the table we're on — never at the shopper looking at it.

   Dry, not zany: this sits next to a price and a match score, and it has
   to survive being seen twenty times in one scroll. */
export const MISSING_PHOTO_LINES = [
  "No photo. The dealer took the day off.",
  "Camera shy. Or the dealer is.",
  "Not pictured. Still very much a car.",
  "The dealer skipped the photo. Bold.",
  "Somebody forgot to take the picture.",
  "Photo missing. Ask them why.",
  "No glamour shot for this one.",
  "Trust us, it has wheels.",
];

/* Keyed off the vehicle so a card keeps its line across re-renders and
   re-ranks, and two cards on screen rarely wear the same one. Stable by
   construction — a random pick would flicker on every render. */
export function missingPhotoLine(seed) {
  const s = String(seed || "");
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return MISSING_PHOTO_LINES[h % MISSING_PHOTO_LINES.length];
}

/* Side-view cartoon car: one big eye in the window, a small frown at the
   bumper, and a dashed frame standing in for the photo nobody took.
   Inline SVG on purpose — no asset to 404, and it inherits the palette. */
function MissingPhotoArt({ line }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "absolute", inset: 0, display: "flex",
        flexDirection: "column", alignItems: "center", justifyContent: "center",
        gap: 14, padding: "0 16px", textAlign: "center",
      }}
    >
      <svg viewBox="0 0 132 62" width="172" height="81" role="presentation" focusable="false">
        {/* the photo that isn't there */}
        <rect x="1" y="1" width="130" height="60" fill="none" stroke={H.dash}
              strokeWidth="1.5" strokeDasharray="5 4" opacity="0.55" />
        {/* road */}
        <line x1="18" y1="50" x2="114" y2="50" stroke={H.dash} strokeWidth="1.5" opacity="0.7" />
        {/* body + cabin */}
        <path d="M24 44 L24 34 Q24 30 29 29 L44 29 L54 20 Q56 18 60 18 L82 18 Q86 18 88 21 L95 29 L106 31 Q110 32 110 36 L110 44 Z"
              fill={H.card} stroke={H.inkSoft} strokeWidth="2" strokeLinejoin="round" />
        {/* windows */}
        <path d="M57 27 L64 21 L74 21 L74 27 Z" fill={H.neutralTint} stroke={H.inkSoft} strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M78 27 L78 21 L83 21 L88 27 Z" fill={H.neutralTint} stroke={H.inkSoft} strokeWidth="1.5" strokeLinejoin="round" />
        {/* the eye — this is the whole joke */}
        <circle cx="65" cy="25" r="3.6" fill="#fff" stroke={H.ink} strokeWidth="1.2" />
        <circle cx="66.2" cy="25.6" r="1.7" fill={H.ink} />
        {/* small unimpressed mouth near the bumper */}
        <path d="M98 39 Q102 36.5 106 39" fill="none" stroke={H.inkSoft} strokeWidth="1.6" strokeLinecap="round" />
        {/* wheels */}
        <circle cx="41" cy="44" r="7" fill={H.card} stroke={H.inkSoft} strokeWidth="2" />
        <circle cx="41" cy="44" r="2.2" fill={H.dash} />
        <circle cx="92" cy="44" r="7" fill={H.card} stroke={H.inkSoft} strokeWidth="2" />
        <circle cx="92" cy="44" r="2.2" fill={H.dash} />
      </svg>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: C.inkSoft, lineHeight: 1.35, maxWidth: 240 }}>
        {line}
      </div>
    </div>
  );
}

/* ── Vehicle photo ────────────────────────────────────────────────────
   A results card is a row of numbers until you can see the car, so the
   photo carries real weight — but only MarketCheck's cached copy is
   trustworthy enough to render (see cachedPhoto in api/shop.js).

   Three states, one fixed box: the frame reserves its space from the
   first paint at a constant 16:10, so a photo arriving late never
   reflows the list under the reader's thumb. No src, or a src that
   fails, settles on the same quiet placeholder rather than a broken
   image — sample inventory has no photos at all, and that has to look
   deliberate. Decorative-but-named: the alt text is the vehicle, since
   that is what the picture is of. */
export function VehicleImage({ src, alt, ratio = "16 / 10" }) {
  const [state, setState] = React.useState(src ? "loading" : "empty");

  // A new card can reuse this slot as the list re-ranks.
  React.useEffect(() => { setState(src ? "loading" : "empty"); }, [src]);

  const frame = {
    position: "relative",
    width: "100%",
    aspectRatio: ratio,
    background: C.neutralTint,
    borderBottom: `1px solid ${C.line}`,
    overflow: "hidden",
  };

  return (
    <div style={frame}>
      {state === "loading" && (
        <div
          aria-hidden="true"
          style={{
            position: "absolute", inset: 0, display: "flex",
            alignItems: "center", justifyContent: "center",
            fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em",
            color: C.dash,
          }}
        >
          LOADING…
        </div>
      )}
      {state === "empty" && <MissingPhotoArt line={missingPhotoLine(alt)} />}
      {src && (
        <img
          src={src}
          alt={alt || ""}
          loading="lazy"
          decoding="async"
          onLoad={() => setState("ready")}
          onError={() => setState("empty")}
          style={{
            position: "absolute", inset: 0,
            width: "100%", height: "100%",
            objectFit: "cover", display: "block",
            opacity: state === "ready" ? 1 : 0,
            transition: "opacity 160ms ease-out",
          }}
        />
      )}
    </div>
  );
}

export function Chip({ verdict }) {
  const m = {
    green: { bg: C.greenBg, fg: C.green, t: "FAIR" },
    amber: { bg: C.amberBg, fg: C.amber, t: "CHECK" },
    red: { bg: C.redBg, fg: C.red, t: "FLAG" },
  }[verdict];
  return (
    <span style={{ borderRadius: 99, background: m.bg, color: m.fg, fontFamily: sans, fontSize: 12.5, fontWeight: 700, letterSpacing: "0.05em", padding: "4px 10px", whiteSpace: "nowrap" }}>
      {m.t}
    </span>
  );
}

/* Uppercase section kicker, in Barlow (was monospace: read as a
   typewriter receipt and slowed scanning). */
export function Kicker({ color = C.inkSoft, style, children }) {
  /* 12px floor for every label (was 10px): these carry the numbers that
     matter, and small spaced capitals are the hardest text to read. */
  return (
    <div style={{ fontFamily: sans, fontSize: 12.5, letterSpacing: "0.05em", color, fontWeight: 700, textTransform: "uppercase", ...style }}>
      {children}
    </div>
  );
}

/* An error that belongs to one field: sits under it, announced when it
   appears, linked with aria-describedby, and marked with an icon so it is
   never color alone (WCAG 3.3.1, 4.1.3, 1.4.1). Pair with
   aria-invalid={Boolean(error)} aria-describedby={id} on the field. */
export function FieldError({ id, children, dark = false }) {
  if (!children) return null;
  return (
    <div id={id} role="alert" style={{ display: "flex", gap: 8, alignItems: "flex-start", color: dark ? "#F08C7E" : C.red, fontSize: 14, fontWeight: 600, lineHeight: 1.45 }}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{ flex: "none", marginTop: 2 }}>
        <circle cx="8" cy="8" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 4v5M8 11.2v.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <span>{children}</span>
    </div>
  );
}

/* Blueprint registration marks — 11×11 "+" at each corner, offset −6px. */
export function Corners({ color = "rgba(22,35,59,0.55)" }) {
  const mark = (pos) => (
    <span key={Object.keys(pos).join()} aria-hidden="true" style={{ position: "absolute", width: 11, height: 11, ...pos }}>
      <span style={{ position: "absolute", left: 5, top: 0, width: 1, height: "100%", background: color }} />
      <span style={{ position: "absolute", top: 5, left: 0, width: "100%", height: 1, background: color }} />
    </span>
  );
  return (
    <>
      {mark({ top: -6, left: -6 })}
      {mark({ top: -6, right: -6 })}
      {mark({ bottom: -6, left: -6 })}
      {mark({ bottom: -6, right: -6 })}
    </>
  );
}

/* The one solid primary button per screen: ink, rounded, Barlow Condensed. */
export function PrimaryBtn({ onClick, children, height = 48, style }) {
  const [hover, setHover] = React.useState(false);
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{ borderRadius: 12, minHeight: height, border: "none", background: hover ? C.accentHover : C.accent, color: "#fff", fontFamily: heading, fontWeight: 600, fontSize: 17, letterSpacing: "0.03em", cursor: "pointer", width: "100%", ...style }}
    >
      {children}
    </button>
  );
}

/* Text-only secondary action. */
export function GhostBtn({ onClick, children, style }) {
  return (
    <button onClick={onClick} style={{ minHeight: 44, border: "none", background: "none", color: C.accentText, fontSize: 13, fontWeight: 700, cursor: "pointer", width: "100%", ...style }}>
      {children}
    </button>
  );
}

/* Expandable verdict line — 48px row, real button with aria-expanded. */
export function DecodeLine({ line, chip, open, onToggle }) {
  const chipMap = { FLAG: { bg: C.redBg, fg: C.red }, CHECK: { bg: C.amberBg, fg: C.amber } };
  const { bg, fg } = chipMap[chip];
  return (
    <div style={{ borderBottom: `1px dashed ${C.line}` }}>
      <button
        onClick={onToggle}
        aria-expanded={open}
        style={{ width: "100%", minHeight: 48, background: "none", border: "none", display: "flex", alignItems: "center", gap: 10, cursor: "pointer", color: C.ink, padding: "4px 0", textAlign: "left" }}
      >
        <span style={{ background: bg, color: fg, fontFamily: mono, fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", padding: "4px 8px", whiteSpace: "nowrap" }}>{chip}</span>
        <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{line.name}</span>
        <span style={{ fontFamily: mono, fontSize: 14, fontWeight: 700 }}>{"$" + line.amt.toLocaleString()}</span>
        <span aria-hidden="true" style={{ fontFamily: mono, color: C.inkSoft, width: 12, textAlign: "center" }}>{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div style={{ padding: "0 0 12px", fontSize: 13, lineHeight: 1.5, color: C.inkSoft }}>
          <span style={{ fontWeight: 700, color: fg }}>{line.short}. </span>
          {line.why}
        </div>
      )}
    </div>
  );
}

/* Slider with the number beside it. Drag for the ballpark, type the
   exact figure, or nudge with − / + when `nudge` is on (for numbers that
   need to land exactly, like a filter). `value` may be "" (not set yet):
   the thumb then sits greyed at `rest` and the number shows a dash until
   they touch it, so nothing is invented. */
export function Slider({ id, label, value, min, max, step = 1, onChange, format, hint, pre, suf, decimal = false, rest, nudge = false, typeable = true, dark = false }) {
  const T = dark ? { ink: "#EEF1F5", soft: "#A9B4C4", line: "#2A3649", box: "#0F1826", btn: "#1A2536" } : { ink: C.ink, soft: C.inkSoft, line: C.line, box: C.card, btn: C.paper };
  const unset = value === "" || value === null || value === undefined;
  const numVal = unset ? (rest ?? min) : Number(value);
  const clamped = Math.min(max, Math.max(min, Number.isFinite(numVal) ? numVal : min));
  const fill = ((clamped - min) / (max - min || 1)) * 100;
  const decimals = decimal ? (String(step).split(".")[1] || "").length : 0;
  const emit = (n) => onChange(decimal ? Number(n).toFixed(decimals) : String(Math.round(n)));
  const shown = unset ? "" : format ? format(Number(value)) : String(value);
  const nbtn = { width: 44, height: 44, flexShrink: 0, border: `1px solid ${T.line}`, background: T.btn, fontSize: 18, fontWeight: 700, cursor: "pointer", color: T.ink };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <label htmlFor={id} style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3, flex: 1, minWidth: 0, color: T.ink }}>{label}</label>
        {typeable ? (
          <span style={{ display: "flex", alignItems: "center", gap: 3, minHeight: 44, padding: "0 10px", border: `1.5px solid ${T.line}`, background: T.box, maxWidth: "52%" }}>
            {pre && <span style={{ color: T.soft, fontSize: 14 }}>{pre}</span>}
            <input
              aria-label={`${label}, exact`}
              value={unset ? "" : value}
              onChange={(e) => onChange(e.target.value.replace(decimal ? /[^0-9.]/g : /\D/g, ""))}
              inputMode={decimal ? "decimal" : "numeric"}
              placeholder="—"
              style={{ width: `${Math.max(3, String(unset ? "" : value).length + 1)}ch`, minWidth: "3ch", maxWidth: "9ch", minHeight: 40, border: "none", background: "transparent", fontFamily: mono, fontSize: 16, fontWeight: 800, color: T.ink, textAlign: "right" }}
            />
            {suf && <span style={{ color: T.soft, fontSize: 12.5, whiteSpace: "nowrap" }}>{suf}</span>}
          </span>
        ) : (
          <span style={{ fontFamily: mono, fontSize: 16, fontWeight: 800, whiteSpace: "nowrap", color: T.ink }}>{shown || "—"}</span>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {nudge && <button type="button" onClick={() => emit(Math.max(min, clamped - step))} aria-label={`Lower ${label}`} style={nbtn}>−</button>}
        <input
          id={id}
          type="range"
          className={`ds-range${dark ? " ds-dark" : ""}${unset ? " ds-unset" : ""}`}
          min={min} max={max} step={step}
          value={clamped}
          onChange={(e) => emit(Number(e.target.value))}
          aria-valuetext={shown || "not set"}
          style={{ "--fill": `${unset ? 0 : fill}%`, flex: 1, minWidth: 0 }}
        />
        {nudge && <button type="button" onClick={() => emit(Math.min(max, clamped + step))} aria-label={`Raise ${label}`} style={nbtn}>+</button>}
      </div>
      {hint && <span style={{ fontSize: 12, color: T.soft, lineHeight: 1.4 }}>{hint}</span>}
    </div>
  );
}

/* − / + stepper row (44px targets). Kept at the dealer's table on purpose:
   exact $250 moves with one thumb beat dragging while someone watches. */
export function StepperRow({ label, value, fmt, onDown, onUp, stepLabel }) {
  const btn = { width: 44, height: 44, border: `1px solid ${C.line}`, background: C.paper, fontSize: 18, fontWeight: 700, cursor: "pointer", color: C.ink };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      <span style={{ flex: 1, fontSize: 13, fontWeight: 700 }}>{label}</span>
      <button onClick={onDown} aria-label={`Lower ${label.toLowerCase()} ${stepLabel}`} style={btn}>−</button>
      <span style={{ fontFamily: mono, fontSize: 15, fontWeight: 800, width: 74, textAlign: "center" }}>{fmt(value)}</span>
      <button onClick={onUp} aria-label={`Raise ${label.toLowerCase()} ${stepLabel}`} style={btn}>+</button>
    </div>
  );
}
