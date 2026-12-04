import React from "react";
import { C, mono, heading, sans } from "../theme.js";
import { RoadIcon } from "./RoadIcons.jsx";

/* Phase 0: the Road. Five chapters over the tools we already have:
   Dream it (Shop + goal), Find it (Garage + price watch), Fund it (rate
   and budget tools), Win it (dealer mode), Drive it (ahead).

   Every status comes from roadChapters() in data/road.js, which reads
   real app state only. Each card opens the existing screen that does that
   chapter's work. The highlighted card is the one guided next step; the
   bottom nav and the toolbox link below the road are the wheel. */

const TONE = {
  done: { ring: C.green, fill: C.greenBg, icon: C.green, text: C.green, mark: "✓ " },
  in_progress: { ring: C.amber, fill: C.amberBg, icon: C.amber, text: C.amber, mark: "● " },
  ahead: { ring: C.dash, fill: C.card, icon: C.inkSoft, text: C.inkSoft, mark: "" },
};

export function Road({ momentTitle, startedLabel, chapters, position, onOpen, onDrive, onChangeMoment }) {
  return (
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
      <div style={{ padding: "16px 16px 6px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.accentText }}>
            {[momentTitle?.toUpperCase(), startedLabel ? `STARTED ${startedLabel.toUpperCase()}` : null].filter(Boolean).join(" · ")}
          </span>
          {onChangeMoment && (
            <button
              onClick={onChangeMoment}
              aria-label="Change what's changing in your life"
              style={{ minHeight: 44, minWidth: 44, padding: "0 4px", margin: "-10px -4px", background: "none", border: "none", color: C.accentText, fontFamily: sans, fontSize: 13, fontWeight: 700, textDecoration: "underline", cursor: "pointer" }}
            >
              Change
            </button>
          )}
        </div>
        <h1 style={{ fontFamily: heading, fontWeight: 700, fontSize: 28, lineHeight: 1.1, margin: "4px 0 0" }}>
          The road to your next chapter.
        </h1>
        <p style={{ color: C.inkSoft, fontSize: 14, lineHeight: 1.5, margin: "6px 0 0" }}>{position.sentence}</p>
      </div>

      <ol style={{ listStyle: "none", margin: 0, padding: "14px 16px 8px" }}>
        {chapters.map((ch, i) => {
          const isNext = position.next === ch.key;
          const tone = TONE[ch.status] || TONE.ahead;
          const last = i === chapters.length - 1;
          return (
            <li key={ch.key} style={{ display: "flex", gap: 13, position: "relative", paddingBottom: last ? 0 : 20 }}>
              {!last && (
                <span
                  aria-hidden="true"
                  style={{ position: "absolute", left: 16, top: 36, bottom: 0, width: 2, background: ch.status === "done" ? C.greenFill : C.line }}
                />
              )}
              <span
                aria-hidden="true"
                className={isNext && ch.status !== "done" ? "ds-pulse" : undefined}
                style={{
                  width: 34, height: 34, borderRadius: "50%", flexShrink: 0, boxSizing: "border-box", zIndex: 1,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  border: `2px solid ${isNext ? C.amber : tone.ring}`, background: isNext ? C.amberBg : tone.fill,
                  color: isNext ? C.amber : tone.icon,
                }}
              >
                <RoadIcon name={ch.key} size={17} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <h2 style={{ fontFamily: heading, fontWeight: 700, fontSize: 20, margin: 0 }}>{ch.title}</h2>
                  <span style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: tone.text }}>
                    <span aria-hidden="true">{tone.mark}</span>{ch.stLabel}{isNext ? " · UP NEXT" : ""}
                  </span>
                </div>
                <p style={{ fontSize: 13.5, color: C.inkSoft, fontStyle: "italic", lineHeight: 1.45, margin: "2px 0 0" }}>{ch.feel}</p>
                {ch.dest && (
                  <button
                    onClick={() => onOpen(ch)}
                    style={{ borderRadius: 14, 
                      width: "100%", marginTop: 8, textAlign: "left", cursor: "pointer", fontFamily: sans, color: C.ink,
                      background: C.card, padding: "11px 12px", minHeight: 44, display: "block",
                      border: isNext ? `2px solid ${C.amber}` : `1px solid ${C.line}`,
                    }}
                  >
                    <span style={{ display: "block", fontSize: 14, lineHeight: 1.5 }}>{ch.line}</span>
                    {ch.status === "done" && ch.milestone && (
                      <span style={{ display: "flex", gap: 7, alignItems: "center", marginTop: 8, paddingTop: 8, borderTop: `1px dashed ${C.line}`, fontSize: 12.5, color: C.inkSoft }}>
                        <span aria-hidden="true" style={{ color: C.green, display: "flex" }}><RoadIcon name="win" size={14} /></span>
                        <span><b style={{ fontFamily: mono, fontSize: 12, color: C.green }}>MILESTONE</b> · {ch.milestone}</span>
                      </span>
                    )}
                    <span style={{ display: "flex", justifyContent: isNext ? "space-between" : "flex-end", gap: 8, flexWrap: "wrap", marginTop: 8, fontFamily: sans, fontSize: 12.5, letterSpacing: "0.05em", color: C.accentText, fontWeight: 700 }}>
                      {isNext && ch.nextLine && <span>NEXT: {ch.nextLine}</span>}
                      <span>{ch.cta} <span aria-hidden="true">→</span></span>
                    </span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <p style={{ fontSize: 13, color: C.inkSoft, lineHeight: 1.6, margin: 0, padding: "10px 16px 24px", borderTop: `1px solid ${C.line}` }}>
        Rather take the wheel?{" "}
        <button
          onClick={onDrive}
          style={{ background: "none", border: "none", font: "inherit", color: C.accentText, fontWeight: 700, cursor: "pointer", textDecoration: "underline", display: "inline-block", padding: "13px 4px", margin: "-13px -4px" }}
        >
          I&apos;ll drive: open the toolbox <span aria-hidden="true">→</span>
        </button>
      </p>
    </div>
  );
}
