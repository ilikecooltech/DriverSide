import React, { useState, useRef, useEffect } from "react";
import { C, mono, sans } from "../theme.js";
import { sendOtp, verifyOtp, getSession, signInCopy, friendlySendError } from "../lib/supabase.js";
import { PrimaryBtn, GhostBtn, FieldError } from "./ui.jsx";

/* The account door, in one reusable piece: a field that takes an email
   (and a phone number too, once texts are switched on; see
   smsLoginEnabled), then a 6-digit code. Shared by the login screen
   and by the at-point-of-need sign-in prompt a guest hits, so there is
   exactly one implementation of "prove it's you" in the app.

   onDone() fires on a verified session (or on a simulated one when no
   Supabase keys are set, so the prototype still walks end to end). */

/* Pretty-prints the destination we sent the code to. */
export function prettyDest(kind, value) {
  if (kind !== "phone") return value;
  const d = String(value).replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) return `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  return value;
}

export function OtpForm({ onDone, sendLabel = "SEND MY CODE", autoFocus = false }) {
  const [step, setStep] = useState("identifier"); // identifier | code
  const [identifier, setIdentifier] = useState("");
  const [dest, setDest] = useState(null); // { kind, value, demo? } — what we sent to
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const codeRef = useRef(null);
  const copy = signInCopy();
  /* When something goes wrong, put focus back where the fix happens. */
  useEffect(() => {
    if (!error) return;
    if (step === "identifier") document.getElementById("ds-identifier")?.focus();
    else codeRef.current?.focus();
  }, [error]);
  /* Already signed in on this device? Don't ask for a code again (a
     second sign-in over a live session is what broke the demo login).
     Say so, and offer the way home. */
  const [existing, setExisting] = useState(null);
  useEffect(() => {
    let live = true;
    getSession().then((s) => { if (live && s?.user) setExisting(s); }).catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  /* Step 1 — send. One field takes either channel; the parse lives in
     lib/supabase.js so the phone/email rules stay testable. */
  const send = async (resend = false) => {
    setError(null);
    setNote(null);
    setBusy(resend ? "resend" : "send");
    try {
      const r = await sendOtp(identifier);
      if (r.kind === "invalid") { setError(r.reason); return; }
      setDest({ kind: r.kind, value: r.value, demo: Boolean(r.demo) });
      if (r.simulated) { onDone(); return; }
      if (r.demo) { setCode(""); setStep("code"); return; }
      if (r.error) { setError(friendlySendError(r)); return; }
      setCode("");
      setStep("code");
      if (resend) setNote("New code sent.");
    } catch {
      setError("Couldn't send the code. Try again.");
    } finally {
      setBusy(null);
    }
  };

  /* Step 2 — verify. A correct code returns a session; App also listens
     on onAuthStateChange, so this is belt-and-braces, not the only path. */
  const verify = async () => {
    setError(null);
    setNote(null);
    setBusy("verify");
    try {
      const r = await verifyOtp({ ...dest, token: code });
      if (r?.simulated) { onDone(); return; }
      if (r?.error) {
        setError(
          /expired|invalid/i.test(r.error.message || "")
            ? "That code didn't work. Check it, or send a new one."
            : r.error.message || "Couldn't verify that code."
        );
        return;
      }
      onDone(r.session || null);
    } catch {
      setError("Couldn't verify that code. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const field = { minHeight: 50, border: `1.5px solid ${C.line}`, background: C.card, padding: "0 14px", fontSize: 15, fontFamily: mono, color: C.ink, width: "100%", boxSizing: "border-box" };
  /* The error belongs to the field: under it, announced, linked. */
  const errorBox = <FieldError id="ds-otp-error">{error}</FieldError>;

  if (existing) {
    const u = existing.user || {};
    const who = u.name || (u.phone ? prettyDest("phone", u.phone) : u.email) || "your account";
    return (
      <div role="status" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ borderRadius: 14, background: C.greenBg, color: C.green, padding: "12px 14px", fontSize: 14, fontWeight: 700, lineHeight: 1.45 }}>
          You're already signed in as {who}.
        </div>
        <PrimaryBtn onClick={() => onDone(existing)} height={50}>GO TO MY HOME</PrimaryBtn>
      </div>
    );
  }

  if (step === "identifier")
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <label htmlFor="ds-identifier" style={{ fontFamily: sans, fontSize: 12.5, fontWeight: 600, letterSpacing: "0.05em", color: C.inkSoft }}>
          {copy.label}
        </label>
        <input
          id="ds-identifier"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !busy && send()}
          placeholder={copy.placeholder}
          type={copy.inputType}
          inputMode="email"
          autoComplete={copy.autoComplete}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "ds-otp-error" : undefined}
          style={field}
        />
        {errorBox}
        <PrimaryBtn onClick={() => send()} height={50}>
          {busy === "send" ? "SENDING…" : sendLabel}
        </PrimaryBtn>
      </div>
    );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontSize: 13, color: C.inkSoft, lineHeight: 1.5 }}>
        {dest?.demo ? "Demo account. Enter your demo code for" : "We sent a 6-digit code to"}{" "}
        <span style={{ fontFamily: mono, color: C.ink }}>{dest ? prettyDest(dest.kind, dest.value) : ""}</span>.
        {dest?.demo ? "" : dest?.kind === "email" ? " It expires in an hour. Not there? Check spam or promotions." : " It expires in a few minutes."}
      </div>
      <input
        ref={codeRef}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, dest?.demo ? 8 : 6))}
        onKeyDown={(e) => e.key === "Enter" && !busy && verify()}
        placeholder="123456"
        aria-label={dest?.demo ? "Demo code" : "6-digit code"}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "ds-otp-error" : undefined}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={dest?.demo ? 8 : 6}
        style={{ ...field, fontSize: 22, letterSpacing: "0.35em", textAlign: "center" }}
      />
      {errorBox}
      {note && (
        <div style={{ borderRadius: 14, background: C.greenBg, color: C.green, padding: "10px 12px", fontSize: 12.5, fontWeight: 600 }}>{note}</div>
      )}
      <PrimaryBtn onClick={verify} height={50}>
        {busy === "verify" ? "CHECKING…" : "VERIFY & SIGN IN"}
      </PrimaryBtn>
      <GhostBtn onClick={() => send(true)}>{busy === "resend" ? "Sending…" : "Send a new code"}</GhostBtn>
      <button
        onClick={() => { setStep("identifier"); setError(null); setNote(null); }}
        style={{ minHeight: 44, border: "none", background: "none", color: C.inkSoft, fontSize: 13, fontWeight: 700, cursor: "pointer" }}
      >
        ← {copy.changeLink}
      </button>
    </div>
  );
}
