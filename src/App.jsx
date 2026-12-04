import React, { useEffect, useRef, useState } from "react";
import { C, D, mono, heading, sans } from "./theme.js";
import { MOCK_DEAL } from "./data/decode.js";
import { toGarageItem } from "./data/shopping.js";
import { dropDemoImports } from "./data/connections.js";
import { loadState, saveState, clearState } from "./lib/storage.js";
import { initAnalytics, track, identify, resetIdentity } from "./lib/analytics.js";
import { getSession, signOut, onAuthChange, authConfigured } from "./lib/supabase.js";
import { loadCloud, saveCloud, mergeStates, makeSaver, claimPasses, hasGuestData, exportMyData, deleteMyAccount, signOutEverywhere } from "./lib/cloud.js";
import { useDesktop, useWide, useTablet, PrimaryBtn } from "./components/ui.jsx";
import { Start } from "./components/Start.jsx";
import { BottomNav, SideNav, NAV_HEIGHT, isDealerSessionLive } from "./components/BottomNav.jsx";
import { Tools } from "./components/Tools.jsx";
import { ShareSheet } from "./components/ShareSheet.jsx";
import { Onboarding } from "./components/Onboarding.jsx";
import { Shop } from "./components/Shop.jsx";
import { Garage } from "./components/Garage.jsx";
import { fetchValue } from "./components/OwnedValue.jsx";
import { loanAmount } from "./data/owned.js";
import { VehicleDetail } from "./components/VehicleDetail.jsx";
import { CaptureFlow } from "./components/CaptureFlow.jsx";
import { ManualEntry } from "./components/ManualEntry.jsx";
import { Decoder } from "./components/Decoder.jsx";
import { Paywall, PassActive, PassAnchor } from "./components/Paywall.jsx";
import { activationTag, isComped, passLabel, canGift, canRefund, activePriceCents, valueReceipt } from "./data/pass.js";
import { ModeSwitch, PrepMode, TableMode } from "./components/Modes.jsx";
import { Walked, Receipt, FreshStart } from "./components/Outcomes.jsx";
import { Profile } from "./components/Profile.jsx";
import { SignInPrompt } from "./components/SignInPrompt.jsx";
import { requiresAccount } from "./lib/account.js";
import { useNavHistory } from "./lib/navHistory.js";
import { useGasPrice } from "./lib/gas.js";
import { useApproxLocation } from "./lib/location.js";
import { DealerHome, DealerLive } from "./components/Dealer.jsx";
import { newSession } from "./data/dealer.js";
import { driveToCar, alternatives, updateDrive } from "./data/testDrives.js";
import { DealStrip } from "./components/DealStrip.jsx";
import { announce } from "./lib/announce.js";
import { screenTitle as pageTitle, focusMainHeading } from "./lib/screen.js";
import { AskButton, AskSheet, useAskOn } from "./components/AskSheet.jsx";
import { BrandOpening } from "./components/Brand.jsx";
import { LifeMoments } from "./components/LifeMoments.jsx";
import { Road } from "./components/Road.jsx";
import { entryRoute, chooseMoment, momentByKey, roadChapters, roadPosition, recordSessionEnd, startedLabel, situationByKey } from "./data/road.js";

/* Three stages, in the order a buyer actually moves through them:
     Shop    — match and value against their stated goal
     Garage  — the shortlist, their ranking, from every source
     Dealer  — the decoder, the modes, and how it ended
   Profile lives in the top bar, reachable from anywhere. */

const DEFAULT_SETUP = {
  zip: "77471", radius: 100,
  apr: 7.2, term: 60,
  tradeCar: "", tradeValue: 0, tradePayoff: 0,
};

const CONTEXT = {
  start: "START", moments: "GUIDE ME", shop: "SHOP", garage: "GARAGE", dealer: "AT THE DEALER", tools: "TOOLS",
  home: "DEALER MODE", live: "DEALER MODE · LIVE",
  capture: "AT THE DEALER", manual: "MANUAL ENTRY", decoder: "DEAL DECODER",
  paywall: "DEAL PASS", modes: "MODE", prep: "PREP MODE · TONIGHT",
  table: "TABLE MODE · ONE HAND", walked: "WATCHING · DAY 2",
  receipt: "SIGNED · THE RECEIPT", freshstart: "FRESH START · YOUR PLAN",
};

/* The share target (public/manifest.webmanifest) opens the app as
   GET /?title=&text=&url= . Read it once, then take it off the address
   bar so a refresh doesn't add the car again. */
function readShared() {
  if (typeof window === "undefined") return null;
  try {
    const q = new URLSearchParams(window.location.search);
    if (!["title", "text", "url"].some((k) => q.has(k))) return null;
    const text = [q.get("title"), q.get("text"), q.get("url")].filter(Boolean).join(" ").trim();
    window.history.replaceState(null, "", window.location.pathname);
    return text || null;
  } catch {
    return null;
  }
}

export default function App() {
  const persisted = typeof window !== "undefined" ? loadState() : {};
  /* Phase 0: where this visit starts. First-timers get the brand
     opening; a live dealer session goes straight back in; someone on the
     guided road lands on it; everyone else gets Start, as before. */
  const [entry] = useState(() => entryRoute(persisted));

  const [auth, setAuth] = useState(entry.screen === "app" ? "guest" : null);
  /* Which front door shows before entering: "brand" | "moments" | "start". */
  const [front, setFront] = useState(entry.screen === "brand" ? "brand" : "start");
  const [userName, setUserName] = useState(null);
  const [booted, setBooted] = useState(false);
  /* The signed-in account, and whether its data is in step with the cloud
     (see lib/cloud.js). Guests and demo sign-ins stay "off". */
  const [account, setAccount] = useState(null);
  const [sync, setSync] = useState({ status: "off" });
  const syncUser = useRef(null);
  const cloudReady = useRef(false);
  const saverRef = useRef(null);

  const [onboarded, setOnboarded] = useState(Boolean(persisted.archetypeKey));
  const [archetype, setArchetype] = useState(persisted.archetype || null);
  const [setup, setSetup] = useState({ ...DEFAULT_SETUP, ...(persisted.setup || {}) });
  /* dropDemoImports clears sample cars left by the retired Connect buttons. */
  const [cars, setCars] = useState(dropDemoImports(persisted.cars));
  /* Cars the buyer already owns. Kept apart from the shopping list (no
     price, no match score) but compared against it everywhere. */
  const [owned, setOwned] = useState(persisted.owned || []);
  /* The life moment the Road started from ({ key, at }), and the dealer
     sessions that have ended, so the Road can say a visit happened. */
  const [lifeMoment, setLifeMoment] = useState(momentByKey(persisted.lifeMoment?.key) ? persisted.lifeMoment : null);
  const [dealHistory, setDealHistory] = useState(Array.isArray(persisted.dealHistory) ? persisted.dealHistory : []);
  /* The situation picked on Start (replace / add / first), while its
     moment step is open. Saved with the moment once they pick one. */
  const [situationKey, setSituationKey] = useState(persisted.lifeMoment?.situation || null);
  /* The cars they test drove at the dealer, ranked (see data/testDrives.js).
     The top of this list is where a dealer session starts. */
  const [testDrives, setTestDrives] = useState(Array.isArray(persisted.testDrives) ? persisted.testDrives : []);
  /* A listing shared in from another app (Android share sheet, see
     public/manifest.webmanifest): opens the Garage's paste box with it. */
  const [sharedLink, setSharedLink] = useState(() => readShared());
  const [linkNonce, setLinkNonce] = useState(0);

  const [tab, setTab] = useState(entry.tab || "shop");
  /* "Help me pick?" sheet: null, or where it was opened from. */
  const [sharing, setSharing] = useState(null);
  /* Which calculator (or advice stage) Tools is showing. Lives here so
     Back and the phone's back button move through it like any screen. */
  const [toolsView, setToolsView] = useState({ calc: null, stage: "before" });
  /* Cars whose price the buyer asked us to watch. Alerts need an account
     (something has to reach them with the app closed), so adding one goes
     through requireAccount("alerts"). */
  const [watching, setWatching] = useState(persisted.watching || []);
  const [showProfile, setShowProfile] = useState(false);
  const [editingGoal, setEditingGoal] = useState(false);

  /* The vehicle page sits over Shop or the Garage rather than replacing
     it, so closing it puts the buyer back on the same card with the same
     filters. `shopListings` is the result set it prices against. */
  const [vehicle, setVehicle] = useState(null);
  /* Ask: on only when the server has a key (see server/ask.mjs). */
  const askOn = useAskOn();
  const [askOpen, setAskOpen] = useState(false);
  const [shopListings, setShopListings] = useState([]);
  const [atVehicle, setAtVehicle] = useState(null);
  const vehicleCache = useRef({});
  const openVehicle = (v) => {
    vehicleCache.current[v.id] = v;
    setVehicle(v);
    track("vehicle_viewed", { vehicle: [v.year, v.make, v.model].join(" "), photos: v.photos?.length || (v.image ? 1 : 0), from: tab });
  };

  /* Dealer mode: a live session for the car they're standing next to.
     Survives a refresh or a locked phone until they end it. */
  const [dealerSession, setDealerSession] = useState(persisted.dealerSession || null);
  const [startingSession, setStartingSession] = useState(false);
  const [dealView, setDealView] = useState(persisted.dealerSession ? "live" : "home");
  const [deal, setDeal] = useState(null);
  const [median, setMedian] = useState(null);
  const [mode, setMode] = useState("prep");
  const [decodeCount, setDecodeCount] = useState(0);
  /* The pass is an object now, not a boolean: a comped pass and a paid
     pass unlock the same things but must never look or report the same.
     Older devices stored `hasPass: true`, so that migrates to a paid
     pass rather than silently logging someone out of what they bought. */
  const [pass, setPass] = useState(
    persisted.pass || (persisted.hasPass ? { active: true, tag: "paid_full", at: null, depth: 0 } : null)
  );
  const [passBusy, setPassBusy] = useState(null);
  const [passError, setPassError] = useState(null);
  const hasPass = Boolean(pass?.active);
  const [gate, setGate] = useState({ context: "scripts", back: "decoder", after: null });

  const desktop = useDesktop();
  const wide = useWide();
  const tablet = useTablet();

  const nav = useNavHistory({
    active: Boolean(auth),
    snapshot: {
      tab,
      dealView: tab === "dealer" ? dealView : null,
      profile: showProfile,
      vehicleId: vehicle && (tab === "shop" || tab === "garage") ? vehicle.id : null,
      toolsCalc: tab === "tools" ? toolsView.calc : null,
    },
    restore: (s) => {
      setTab(s.tab);
      if (s.dealView) setDealView(s.dealView);
      setShowProfile(Boolean(s.profile));
      setVehicle(s.vehicleId ? vehicleCache.current[s.vehicleId] || null : null);
      if (s.tab === "tools") setToolsView((v) => ({ ...v, calc: s.toolsCalc || null }));
      setEditingGoal(false);
    },
  });

  /* A phone-OTP user has no email, so the greeting falls back to the last
     four digits — "Hi 4567" beats "Hi null".

     Called both on boot and when a guest signs in mid-session. It only
     ever adds: no local state is cleared here, so a guest who signs in
     keeps their garage, goal and setup. Only handleSignOut clears. */
  const adoptSession = (user) => {
    setAuth("account");
    const label = user.name
      ? user.name
      : user.email
        ? user.email.split("@")[0]
        : user.phone
          ? user.phone.replace(/\D/g, "").slice(-4)
          : null;
    setUserName(label);
    setAccount({ id: user.id, email: user.email || null, phone: user.phone || null, demo: Boolean(user.demo) });
    /* Analytics get the account's random id only, never an email or
       phone number. Demo sign-ins are tagged so they never count. */
    identify(user.id, { demo: Boolean(user.demo) });
    startCloud(user);
  };

  /* Bring the account's saved garage and setup onto this phone, join in
     anything built here as a guest, and from then on keep the two in
     step. Runs once per account per visit. */
  const startCloud = async (user) => {
    if (!authConfigured || user.demo || !user.id || syncUser.current === user.id) return;
    syncUser.current = user.id;
    cloudReady.current = false;
    setSync({ status: "loading" });
    const r = await loadCloud(user.id);
    if (syncUser.current !== user.id) return; // signed out meanwhile
    if (!r.ok) {
      syncUser.current = null;
      setSync({ status: "error" });
      return;
    }
    const local = loadState();
    const merged = mergeStates(local, r.state);
    setArchetype(merged.archetype);
    setOnboarded(Boolean(merged.archetypeKey));
    setSetup({ ...DEFAULT_SETUP, ...merged.setup });
    setCars(dropDemoImports(merged.cars));
    setOwned(merged.owned);
    setWatching(merged.watching);
    setDealerSession(merged.dealerSession);
    if (merged.lifeMoment) setLifeMoment(merged.lifeMoment);
    setDealHistory(merged.dealHistory || []);
    setTestDrives(merged.testDrives || []);
    if (merged.pass) setPass(merged.pass);
    saverRef.current = makeSaver((st) => saveCloud(user.id, st));
    cloudReady.current = true;
    const saved = await saveCloud(user.id, merged);
    setSync(saved.ok ? { status: "saved", at: Date.now() } : { status: "error" });
    claimPasses();
    if (hasGuestData(local) && hasGuestData(r.state)) track("account_merged", {});
  };

  /* Forget the account on this phone: stop syncing, clear what's here. */
  const stopCloud = () => {
    saverRef.current?.cancel?.();
    saverRef.current = null;
    syncUser.current = null;
    cloudReady.current = false;
    setAccount(null);
    setSync({ status: "off" });
  };

  /* Arriving from the share sheet is entering the app: land in the Garage
     with the link, as a guest if they've never been here. */
  useEffect(() => {
    if (!sharedLink) return;
    setTab("garage");
    setAuth((a) => a || "guest");
    track("link_shared_in", {});
  }, []);

  useEffect(() => {
    initAnalytics();
    getSession().then((s) => {
      if (s?.user) adoptSession(s.user);
      setBooted(true);
    });
    // Catches the OTP verify and the magic-link return trip.
    return onAuthChange((session) => {
      if (session?.user) adoptSession(session.user);
    });
  }, []);

  // Everything the buyer builds survives a refresh.
  useEffect(() => {
    const snapshot = { archetype, archetypeKey: archetype?.key || null, setup, cars, owned, pass, watching, dealerSession, lifeMoment, dealHistory, testDrives };
    saveState(snapshot);
    /* Signed in: the account gets the same copy, a beat later. Never
       before the account's own data has been merged in. */
    if (cloudReady.current && saverRef.current) {
      setSync((s) => (s.status === "saving" ? s : { ...s, status: "saving" }));
      saverRef.current(snapshot).then((r) => r && setSync(r.ok ? { status: "saved", at: Date.now() } : { status: "error" }));
    }
  }, [archetype, setup, cars, owned, pass, watching, dealerSession, lifeMoment, dealHistory, testDrives]);

  // This week's gas price near their ZIP, for the calculators and the Garage.
  // GPS once they allow it, their ZIP until then.
  const loc = useApproxLocation();
  const gas = useGasPrice(setup.zip || "77471", loc.coords);

  /* Tools writes single fields; the profile sheet writes the whole setup.
     Both merge, so neither wipes what the other saved. */
  const saveSetup = (patch) => setSetup((prev) => ({ ...prev, ...patch }));

  /* Where a Start door or a plan step lands. */
  const goDest = (dest) => {
    if (dest?.tab === "profile") { setShowProfile(true); return; }
    setVehicle(null);
    if (dest?.tab) setTab(dest.tab);
    if (dest?.dealView) setDealView(dest.dealView);
    if (dest?.tab === "tools") setToolsView({ calc: dest.toolsCalc || null, stage: dest.toolsStage || "before" });
  };

  /* A door press is the whole entry: become a guest, and land where they
     said they were. `profile` is the interim home for "getting my money
     ready" until Phase 2 builds the Finance tab — APR, term and trade
     already live on the setup sheet, so it is a real destination. */
  const enterFromStart = (dest) => {
    setAuth("guest");
    track("auth_completed", { kind: "guest", configured: authConfigured });
    track("start_door_opened", { dest: dest?.tab || "shop" });
    goDest(dest);
  };

  /* ---- Phase 0: the brand opening and the life moment ---- */
  const markBrandSeen = () => saveState({ brandSeen: true });
  const openMoments = () => {
    if (!auth) { setFront("moments"); return; }
    setVehicle(null); setShowProfile(false); setTab("moments");
  };
  /* The one starting question, from the front door or the app's Start.
     A situation with one moment (first car) picks it at once; the rest
     open their moment step. */
  const openSituation = (key) => {
    const s = situationByKey(key);
    if (!s) return;
    track("situation_chosen", { situation: key, from: auth ? "start" : "front" });
    if (s.moments.length === 1) { pickMoment(s.moments[0], key); return; }
    setSituationKey(key);
    openMoments();
  };
  const openToolbox = () => {
    if (!auth) { setFront("start"); return; }
    setVehicle(null); setShowProfile(false); setTab("start");
  };
  const pickMoment = (key, situation = situationKey) => {
    const next = chooseMoment({ archetype }, key, Date.now(), situation);
    if (!next.lifeMoment) return;
    setLifeMoment(next.lifeMoment);
    setArchetype(next.archetype);
    setOnboarded(Boolean(next.archetype?.key));
    if (!auth) {
      setAuth("guest");
      track("auth_completed", { kind: "guest", configured: authConfigured });
    }
    setVehicle(null); setShowProfile(false); setEditingGoal(false);
    setTab("road");
    track("life_moment_chosen", { moment: key, situation: next.lifeMoment.situation || null, seeded: next.archetype?.source === "moment" ? next.archetype.key : null });
  };

  const handleSignOut = async () => {
    stopCloud();
    await signOut();
    resetIdentity();
    clearState();
    setAuth(null); setShowProfile(false); setTab("shop");
    setOnboarded(false); setArchetype(null); setCars([]); setOwned([]); setWatching([]);
    setSetup(DEFAULT_SETUP); setDeal(null); setDealView("home"); setDealerSession(null);
    setDecodeCount(0); setPass(null);
    setLifeMoment(null); setSituationKey(null); setDealHistory([]); setTestDrives([]); setFront("start");
  };

  /* Account controls (Profile). */
  const handleSignOutEverywhere = async () => {
    await signOutEverywhere();
    await handleSignOut();
    announce("Signed out on every device.");
  };
  const handleDeleteAccount = async () => {
    const r = await deleteMyAccount();
    if (!r.ok) return { ok: false };
    track("account_deleted", {});
    await handleSignOut();
    announce("Your account and everything in it is deleted.");
    return { ok: true };
  };
  const handleDownload = async () => {
    const data = await exportMyData({ userId: account?.id, email: account?.email });
    /* Signed in without the cloud (or before the setup ran): give them
       what's on this phone, so the button always does something. */
    if (!data.saved) data.saved = loadState();
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = "buynotsold-my-data.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      announce("Your data is downloading.");
    } catch {
      announce("Couldn't start the download on this device.");
    }
  };

  /* ---- garage ---- */
  const addCar = (item, src) => {
    const car = item.title ? item : toGarageItem(item, src);
    setCars((prev) => (prev.some((c) => c.id === car.id) ? prev : [...prev, car]));
    announce(`Saved ${car.title} to your Garage.`);
    track("vehicle_saved", { vehicle: car.title, price: car.price, source: car.src });
  };
  const removeCar = (id) => {
    const gone = cars.find((c) => c.id === id);
    setCars((prev) => prev.filter((c) => c.id !== id));
    if (gone) announce(`Removed ${gone.title} from your Garage.`);
  };
  const addOwned = (car) => {
    setOwned((prev) => (prev.some((c) => c.id === car.id) ? prev : [...prev, car]));
    /* Estimate its value right away, so it's ready as the baseline. */
    if (!car.value) fetchValue(car, setup.zip).then((v) => setOwnedValue(car.id, v)).catch(() => {});
    track("owned_car_added", { vehicle: car.title, has_mpg: Boolean(car.stats?.mpgCity), has_safety: Boolean(car.stats?.safety?.overall) });
  };
  const removeOwned = (id) => setOwned((prev) => prev.filter((c) => c.id !== id));
  /* What an owned car is worth: from the market, or the buyer's own number. */
  const setOwnedValue = (id, value) => {
    setOwned((prev) => prev.map((c) => (c.id === id ? { ...c, value } : c)));
    if (value?.mid) track("owned_car_valued", { source: value.source, listings: value.count || 0 });
  };
  const setOwnedLoan = (id, amount) => {
    const loanPayoff = loanAmount(amount);
    setOwned((prev) => prev.map((c) => (c.id === id ? { ...c, loanPayoff } : c)));
    /* Keep the trade-in on file in step if this car is it. */
    const car = owned.find((c) => c.id === id);
    if (car && setup.tradeCar === car.title && loanPayoff != null) saveSetup({ tradePayoff: loanPayoff });
    track("owned_car_loan_set", { paid_off: loanPayoff === 0 });
  };
  /* "Use as my trade-in": the trade calculators already read setup. */
  const useAsTrade = (car) => {
    if (!car?.value?.mid) return;
    saveSetup({ tradeCar: car.title, tradeValue: car.value.mid, ...(car.loanPayoff != null ? { tradePayoff: car.loanPayoff } : {}) });
    announce(`${car.title} is set as your trade-in at $${car.value.mid.toLocaleString()}.`);
    track("owned_car_set_as_trade", { source: car.value.source });
  };
  /* Looked-up stats are saved with the car, owned or shopping. */
  const setCarStats = (id, stats) => {
    const merge = (list) => list.map((c) => (c.id === id ? { ...c, stats: { ...(c.stats || {}), ...stats } } : c));
    setCars(merge); setOwned(merge);
  };
  const rankCar = (from, to) =>
    setCars((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
      track("garage_reranked", { from, to });
      return next;
    });

  /* ---- dealer mode ---- */
  const startFromDrive = (d) => {
    track("deal_started_from_drive", { rank: testDrives.findIndex((x) => x.id === d.id) + 1, drives: testDrives.length, stars: d.stars || 0, has_price: Boolean(d.price) });
    startSession(driveToCar(d));
  };
  const saveDriveToGarage = (d) => {
    const car = toGarageItem({ ...driveToCar(d), id: d.id }, "TEST DRIVE");
    addCar(car);
    setTestDrives((l) => updateDrive(l, d.id, { carId: car.id }));
  };
  const setDrives = (next) => {
    if (next.length > testDrives.length) track("test_drive_saved", { drives: next.length });
    setTestDrives(next);
  };
  const startSession = async (car) => {
    /* Starting on another car while one is live keeps the first in the
       history as "still deciding" rather than dropping it. */
    if (dealerSession) setDealHistory((h) => recordSessionEnd(h, dealerSession, "later"));
    setStartingSession(true);
    let market = null;
    try {
      const q = new URLSearchParams({ zip: setup.zip || "77471", radius: "100", year: String(car.year || ""), make: car.make || "", model: car.model || "", trim: car.trim || "" });
      market = await fetch(`/api/market?${q}`).then((r) => r.json());
    } catch { /* no market: the session still runs on their numbers */ }
    const s = newSession(car, market);
    setDealerSession(s);
    setStartingSession(false);
    setVehicle(null); setShowProfile(false);
    setTab("dealer"); setDealView("live");
    track("dealer_session_started", { vehicle: s.car.title, has_fair: Boolean(s.fair) });
  };
  const endSession = (outcome) => {
    track("dealer_session_ended", { outcome, rounds: dealerSession?.rounds?.length || 0 });
    setDealHistory((h) => recordSessionEnd(h, dealerSession, outcome));
    setDealerSession(null);
    if (outcome === "bought") goDest({ tab: "tools", toolsStage: "after" });
    else if (outcome === "walked") { setTab("garage"); setDealView("home"); }
    else setDealView("home");
  };
  const typeFromSession = () => {
    const c = dealerSession?.car;
    const last = dealerSession?.rounds?.length ? dealerSession.rounds[dealerSession.rounds.length - 1].amount : c?.price;
    setAtVehicle(c ? { year: c.year, make: c.make, model: c.model, trim: c.trim || "", zip: setup.zip, asking: last } : null);
    setDealView("manual");
  };

  /* ---- adding from any site ---- */
  const openPasteLink = () => { setShowProfile(false); setVehicle(null); setTab("garage"); setLinkNonce(Date.now()); track("paste_link_opened", { from: showProfile ? "profile" : tab }); };

  /* ---- the account ask, at the point of need ----
     Guests get the whole app. When they reach for the one or two things a
     phone alone can't do, requireAccount puts the code screen in front of
     them and then puts them back exactly where they were. `requiresAccount`
     is the single table in lib/account.js, so switching a capability on
     later (deal pass, once subscriptions land) needs no change here. */
  const [signInAsk, setSignInAsk] = useState(null); // { capability, after }

  const requireAccount = (capability, after = null) => {
    if (auth === "account" || !requiresAccount(capability)) { after?.(); return true; }
    setSignInAsk({ capability, after });
    track("account_gate_hit", { capability });
    return false;
  };

  /* Home is a navigation, not a reset.

     It closes whatever is layered on top — the profile sheet, the goal
     editor, the account ask — and lands on Start. It deliberately does
     not touch `deal`, `dealView`, the garage or the setup, so a decode
     left mid-session is exactly where it was when you come back to the
     Dealer tab (the same way the bottom bar already behaves). Closing the
     goal editor is what "Keep my current goal" does: the saved goal is
     untouched, only the unsaved answers in flight go. */
  /* Home is the Road for anyone on it, Start for everyone else. */
  const homeTab = lifeMoment ? "road" : "start";
  const goHome = () => {
    setVehicle(null);
    setShowProfile(false);
    setEditingGoal(false);
    setSignInAsk(null);
    setToolsView((v) => ({ ...v, calc: null }));
    setTab(homeTab);
    track("nav_home", { to: homeTab, from: tab });
  };
  /* Before entering, the front door's home is the brand opening. */
  const goFront = () => { setFront("brand"); track("nav_home", { to: "brand", from: front }); };

  /* ---- the Deal Pass ----

     Guest-first is the hard constraint: buying must work with no account,
     so the pass is device-bound and lives in the same local store as the
     garage. An account signed in later adopts it; nothing here asks for
     one.

     Every activation is tagged paid_full / paid_founding / comped_<batch>
     and carries `comped` explicitly, because the whole point of launching
     with a paywall is measuring willingness to pay — a comped activation
     counted as a conversion would make that number a lie. */
  const activatePass = ({ kind, batch, depth = 0, context }) => {
    const tag = activationTag({ kind, batch });
    const next = { active: true, tag, at: Date.now(), depth, giftCode: null, giftedAt: null, refundedAt: null };
    setPass(next);
    track("pass_activated", {
      tag,
      comped: isComped(tag),
      batch: batch || null,
      priceCents: kind === "comped" ? 0 : activePriceCents(),
      context: context || gate.context,
      leverage,
      onTheTable: valueReceipt(deal, median).total,
    });
    return next;
  };

  const callPass = async (params) => {
    const q = new URLSearchParams(params);
    const r = await fetch(`/api/pass?${q}`, { method: "POST" });
    return r.json().catch(() => null);
  };

  const buyPass = async () => {
    setPassError(null);
    setPassBusy("buy");
    try {
      const r = await callPass({ action: "checkout" });
      /* Live mode hands back a hosted Stripe Checkout URL — card details
         never touch this app. Test mode returns no URL and the flow
         completes locally so the rest of it stays exercisable. */
      if (r?.url) { window.location.href = r.url; return; }
      if (!r?.ok) { setPassError("Checkout is unavailable right now. Try again in a moment."); return; }
      activatePass({ kind: "paid" });
    } catch {
      setPassError("Checkout is unavailable right now. Try again in a moment.");
    } finally {
      setPassBusy(null);
    }
  };

  const redeemPass = async (code) => {
    setPassError(null);
    if (!String(code || "").trim()) { setPassError("ENTER A CODE FIRST"); return; }
    setPassBusy("redeem");
    try {
      const r = await callPass({ action: "redeem", code: String(code).trim().toUpperCase() });
      if (!r?.ok) {
        /* One message for every failure — a caller must not be able to
           tell a wrong code from an expired or spent one. */
        setPassError("CODE NOT RECOGNIZED — CODES ARE SINGLE-USE AND EXPIRE");
        track("promo_rejected", {});
        return;
      }
      const depth = r.batch === "GIFT" ? 1 : 0;
      activatePass({ kind: "comped", batch: r.batch, depth });
    } catch {
      setPassError("CODE NOT RECOGNIZED — CODES ARE SINGLE-USE AND EXPIRE");
    } finally {
      setPassBusy(null);
    }
  };

  const giftPass = async () => {
    if (!canGift(pass)) return;
    setPassBusy("gift");
    try {
      const r = await callPass({ action: "gift", depth: String(pass.depth ?? 0) });
      if (!r?.ok) return;
      setPass((p) => ({ ...p, giftCode: r.code, giftedAt: Date.now() }));
      /* writeText rejects asynchronously, so this needs a .catch and not
         a try/catch — a blocked clipboard must not surface as an unhandled
         rejection. The code is on screen either way. */
      navigator.clipboard?.writeText(r.code)?.catch(() => {});
      track("gift_code_minted", { tag: pass.tag, depth: r.depth });
    } finally {
      setPassBusy(null);
    }
  };

  const refundPass = async () => {
    if (!canRefund(pass)) return;
    setPassBusy("refund");
    try {
      const r = await callPass({ action: "refund" });
      if (!r?.ok) return;
      /* The promise is the refund, not the removal: taking the money back
         does not take the words back mid-negotiation. */
      setPass((p) => ({ ...p, refundedAt: Date.now() }));
      track("pass_refunded", { tag: pass.tag, priceCents: activePriceCents() });
    } finally {
      setPassBusy(null);
    }
  };

  /* ── the paywall's one mount point ──────────────────────────────────
     Every route to the paywall goes through here, so moving where it
     lives is a change to the callers and not to the paywall.

     Two callers today:
       - the FRONT ANCHOR (Start screen, and the teaser above the dealer
         flow) — awareness, deep-linked from outside the deal
       - the SCRIPTS STEP, after the free anchor script — the conversion
         point, where money is actually asked for
     `backTab` exists because the anchor can be pressed from a tab that
     is not Dealer, and "Not now" has to put people back where they were. */
  const openPassFrom = (context, { backTab = null, back = null, after = null } = {}) => {
    setGate({ context, back: back || (deal ? "decoder" : "capture"), after, backTab });
    setShowProfile(false);
    setTab("dealer");
    setDealView("paywall");
    track("paywall_viewed", {
      context,
      leverage,
      onTheTable: valueReceipt(deal, median).total,
      hasDeal: Boolean(deal),
    });
  };

  const closePaywall = () => {
    if (gate.backTab) { setTab(gate.backTab); setDealView(deal ? "decoder" : "capture"); return; }
    setDealView(gate.back || (deal ? "decoder" : "capture"));
  };

  /* ---- deal flow ---- */
  /* In-deal gates (the scripts step, the second decode) route through the
     same entry as the front anchor, so there is exactly one place that
     decides what the paywall is and where it sits. */
  const openPaywall = (context, back, after = null) => {
    track("gate_hit", { context });
    openPassFrom(context, { back, after });
  };
  const startDecode = (d) => {
    const withPre = { ...d, preApproval: { apr: setup.apr, term: setup.term } };
    const isRedecode = deal && d.vehicle === deal.vehicle;
    setDeal(withPre);
    setDecodeCount((n) => n + 1);
    setDealView("decoder");
    track(isRedecode ? "quote_redecoded" : "quote_decoded", {
      /* No vehicle string: on a typed quote it is the buyer's own input. */
      source: d === MOCK_DEAL ? "demo" : "manual",
      leverage: d.junkTotal + d.taxError,
      has_trade: d.trade.offer > 0, underwater: d.negEq > 0,
    });
  };
  const requestNewQuote = () => {
    if (decodeCount >= 1 && !hasPass) openPaywall("second-decode", dealView, "capture");
    else setDealView("capture");
  };
  const goOutcome = (k) => {
    setDealView(k);
    track(k === "walked" ? "outcome_walked" : "outcome_signed");
  };

  const leverage = deal ? deal.junkTotal + deal.taxError : null;
  const archetypeKey = archetype?.key || null;

  /* ---- gates before the main app ----

     Phase 1: the Start screen is the only thing between arriving and
     working. Picking a door enters as a guest and lands on that surface —
     there is no account step and no interstitial in between.

     Onboarding now gates Shop alone. Shop ranks against a stated goal so
     it genuinely needs one; the Garage, the decoder and the setup sheet do
     not, and making someone answer five questions to photograph a
     worksheet they are holding would be exactly the funnel this screen
     exists to remove. Anyone who reaches Shop later still gets asked. */
  /* Name the screen, and on every change after the first, move focus to
     its main heading so a screen reader says where you landed (WCAG 2.4.2,
     2.4.3). Runs after the new screen has rendered. */
  const DEALER_NAMES = { home: "At the dealer", live: "At the dealer", capture: "Photograph the quote", manual: "Type in the quote", decoder: "Your quote, decoded", paywall: "Deal Pass" };
  const screenName = !auth ? { brand: "The other sticker", moments: "What's changing" }[front] || "Start"
    : (tab === "shop" && !onboarded) || editingGoal ? "Your goal"
    : signInAsk ? "Sign in"
    : showProfile ? "Profile"
    : vehicle && (tab === "shop" || tab === "garage") ? [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(" ")
    : tab === "tools" ? (toolsView.calc ? "Calculator" : "Tools")
    : tab === "dealer" ? DEALER_NAMES[dealView] || "At the dealer"
    : { start: "Start", shop: "Shop", garage: "Garage", road: "Your road", moments: "What's changing" }[tab] || "BuyNotSold";
  const firstScreen = useRef(true);
  useEffect(() => {
    document.title = pageTitle(screenName);
    if (firstScreen.current) { firstScreen.current = false; return; }
    const t = setTimeout(() => focusMainHeading(), 30);
    return () => clearTimeout(t);
  }, [screenName, tab, dealView, showProfile, Boolean(vehicle), toolsView.calc, front]);

  /* The Road, from real state (see roadChapters). */
  const chapters = roadChapters({ lifeMoment, archetype, cars, watching, setup, dealerSession, dealHistory, hasDeal: Boolean(deal) });
  const position = roadPosition(chapters);
  const roadSummary = lifeMoment
    ? { moment: momentByKey(lifeMoment.key)?.title, number: position.number, chapter: chapters.find((c) => c.key === position.next)?.title || null }
    : null;

  if (!auth && front === "brand")
    return (
      <Shell desktop={desktop} wide={wide} tablet={tablet} context="">
        <BrandOpening
          onStart={() => { markBrandSeen(); setFront("start"); track("brand_cta", { choice: "start" }); }}
          onDealer={() => { markBrandSeen(); track("brand_cta", { choice: "dealer" }); enterFromStart({ tab: "dealer", dealView: "home" }); }}
        />
      </Shell>
    );

  if (!auth && front === "moments")
    return (
      <Shell desktop={desktop} wide={wide} tablet={tablet} context="" onHome={goFront}>
        <LifeMoments
          current={lifeMoment?.key || null}
          situation={situationKey} onSituation={openSituation}
          owned={owned} gas={gas} zip={setup.zip || "77471"} onAddOwned={addOwned}
          onOwnedValue={setOwnedValue} onOwnedLoan={setOwnedLoan} onUseAsTrade={useAsTrade} tradeCar={setup.tradeCar || ""}
          onPick={(k) => pickMoment(k)}
          onSkip={() => { setFront("start"); track("moments_skipped"); }}
          onBack={() => setFront("start")}
        />
      </Shell>
    );

  if (!auth)
    return (
      /* No label at top right here. "SIGN IN" read as a second account
         CTA competing with the quiet line at the bottom, and "START" sat
         alone where Profile goes on every other screen, so it looked like a
         button that did nothing. The page heading already says where you are. */
      <Shell desktop={desktop} wide={wide} tablet={tablet} context="" onHome={goFront}>
        <Start
          cars={cars}
          owned={owned}
          archetypeName={archetype?.name || null}
          setup={setup}
          hasPass={hasPass}
          /* From the front door the pass anchor is also a way in: enter as
             a guest first, exactly as pressing a door does, or the paywall
             has nothing to mount on and the tap does nothing. */
          onOpenPass={() => {
            setAuth("guest");
            track("auth_completed", { kind: "guest", configured: authConfigured });
            openPassFrom("front-anchor", { backTab: "start" });
          }}
          dealerSession={dealerSession}
          road={roadSummary}
          onSituation={openSituation}
          onEnter={(dest) => enterFromStart(dest)}
          onSignedIn={(session) => {
            if (session?.user) adoptSession(session.user);
            else setAuth("account");
            track("auth_completed", { kind: "account", configured: authConfigured });
          }}
        />
      </Shell>
    );

  if ((tab === "shop" && !onboarded) || editingGoal)
    return (
      <Shell desktop={desktop} wide={wide} tablet={tablet} context="YOUR GOAL" onHome={goHome}>
        <Onboarding
          /* Only cancellable when a goal already exists — otherwise there
             is nothing to fall back to and Shop has nothing to rank. */
          onCancel={onboarded ? () => setEditingGoal(false) : undefined}
          onConfirm={(arch, key) => {
            setArchetype({ ...arch, key });
            setOnboarded(true);
            setEditingGoal(false);
            setTab("shop");
            track("onboarding_completed", { archetype: arch.name });
          }}
        />
      </Shell>
    );

  /* Sits in front of the app, not at the front door: the guest is
     already inside and goes back to what they were doing either way. */
  if (signInAsk)
    return (
      <Shell desktop={desktop} wide={wide} tablet={tablet} context="SIGN IN" onHome={goHome}>
        <SignInPrompt
          capability={signInAsk.capability}
          onSignedIn={(session) => {
            /* onAuthChange normally flips auth to "account" for us, but it
               never fires with no Supabase keys set — and the gate would
               then re-ask forever. Adopt the session here when we have one
               and fall back to a bare flip when we don't, so the prototype
               converts too. Either way this only adds: nothing the guest
               built is cleared. */
            if (session?.user) adoptSession(session.user);
            else setAuth("account");
            track("account_gate_converted", { capability: signInAsk.capability });
            const after = signInAsk.after;
            setSignInAsk(null);
            after?.();
          }}
          onClose={() => {
            track("account_gate_dismissed", { capability: signInAsk.capability });
            setSignInAsk(null);
          }}
        />
      </Shell>
    );

  const dv = tab === "dealer" ? dealView : tab;
  const inVehicle = Boolean(vehicle) && (tab === "shop" || tab === "garage");

  /* Back names where it goes, and only shows on screens that sit on top
     of something. Tab roots don't get one: the bottom bar is how you move
     between them. The phone's own back button works everywhere (see
     useNavHistory). */
  const backTarget = nav.back();
  const showBack = Boolean(backTarget) && (inVehicle || showProfile || tab === "moments" || (tab === "tools" && Boolean(toolsView.calc)) || (tab === "dealer" && (!["capture", "decoder", "home", "live"].includes(dealView) || (Boolean(dealerSession) && ["capture", "decoder"].includes(dealView)))));
  /* Dealer mode is the brand at night: the whole Dealer tab goes dark,
     from picking the car through the decoder and the outcome screens. */
  const dark = tab === "dealer" && !showProfile;

  const dealerSessionActive = isDealerSessionLive(deal, dealView);

  /* The screen's name in the top bar. Screens that sit on top of a tab
     name themselves, so Back plus title always says where you are and
     where you'll land. */
  const screenTitle = showProfile ? "PROFILE"
    : inVehicle ? "CAR DETAILS"
    : tab === "tools" && toolsView.calc ? "CALCULATOR"
    : tab === "road" ? `CH. ${position.number} OF 5`
    : CONTEXT[dv] || "";

  return (
    <Shell
      dark={dark}
      desktop={desktop}
      wide={wide}
      tablet={tablet}
      /* Research screens use the room; dealer and forms stay readable. */
      width={!showProfile && ["start", "road", "shop", "garage", "tools"].includes(tab) ? 1180 : 860}
      onHome={goHome}
      /* Back lives in the top bar, where the wordmark sits on tab roots,
         and names where it goes. The Start tab is the way home from there. */
      back={showBack ? { label: backLabel(backTarget), onClick: nav.goBack } : null}
      /* Your deal follows the buyer while a dealer session is open. */
      strip={dealerSession && !showProfile && ["shop", "garage", "tools", "road"].includes(tab) && (
        <DealStrip
          session={dealerSession}
          onOpen={() => { setVehicle(null); setTab("dealer"); setDealView("live"); track("deal_strip_opened", { from: tab }); }}
        />
      )}
      masthead={
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {tab === "dealer" && dealView === "decoder" && (
            <>
              <button onClick={requestNewQuote} style={mastBtn}>+ NEW QUOTE</button>
              <button onClick={() => { setDealView("modes"); track("mode_switch_opened"); }} style={mastBtn}>MODES</button>
            </>
          )}
          {!(tab === "dealer" && dealView === "decoder") && (
            <span style={{ fontFamily: mono, fontSize: 12, letterSpacing: "0.08em", color: dark ? D.ink2 : C.inkSoft }}>
              {screenTitle}{hasPass && tab === "dealer" ? " · DEAL PASS" : ""}
            </span>
          )}
          <button
            onClick={() => setShowProfile(!showProfile)}
            aria-label="Profile"
            style={{
              display: "flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 12px", borderRadius: 12,
              border: `1.5px solid ${dark ? D.rule : showProfile ? C.accent : C.ink}`,
              background: dark ? "transparent" : showProfile ? C.accentTint : C.card,
              cursor: "pointer", color: dark ? D.ink : C.ink,
            }}
          >
            <span style={{ fontFamily: heading, fontWeight: 600, fontSize: 13 }}>
              {auth === "guest" ? "G" : (userName || "D")[0].toUpperCase()}
            </span>
            <span style={{ fontFamily: mono, fontSize: 12, letterSpacing: "0.08em", color: dark ? D.ink2 : C.inkSoft }}>PROFILE</span>
          </button>
        </div>
      }
      bottomNav={
        <BottomNav
          tablet={tablet}
          /* The Road and the moment question are the guided side of
             home, so Start stays lit on them. */
          tab={showProfile ? null : ["road", "moments"].includes(tab) ? "start" : tab}
          desktop={desktop}
          /* Real state, not decoration: the dot means a decode is open and
             has not reached an outcome yet. */
          dealerLive={dealerSessionActive || Boolean(dealerSession)}
          dark={dark}
          onGo={(k) => {
            setVehicle(null);
            if (k === "tools") setToolsView((v) => ({ ...v, calc: null }));
            setShowProfile(false);
            setTab(k);
            if (k === "dealer") setDealView(dealerSession ? "live" : deal ? dealView : "home");
            track("nav_tab", { tab: k });
          }}
        />
      }
      sideNav={wide ? (
        <SideNav
          /* The Road and the moment question are the guided side of
             home, so Start stays lit on them. */
          tab={showProfile ? null : ["road", "moments"].includes(tab) ? "start" : tab}
          brand={<Wordmark onHome={goHome} dark={dark} />}
          /* Real state, not decoration: the dot means a decode is open and
             has not reached an outcome yet. */
          dealerLive={dealerSessionActive || Boolean(dealerSession)}
          dark={dark}
          onGo={(k) => {
            setVehicle(null);
            if (k === "tools") setToolsView((v) => ({ ...v, calc: null }));
            setShowProfile(false);
            setTab(k);
            if (k === "dealer") setDealView(dealerSession ? "live" : deal ? dealView : "home");
            track("nav_tab", { tab: k });
          }}
        />
      ) : null}
      ask={askOn && (
        <>
          <AskButton dark={dark} desktop={desktop} wide={wide} tablet={tablet} onOpen={() => { setAskOpen(true); track("ask_opened", { screen: showProfile ? "profile" : tab }); }} />
          <AskSheet
            open={askOpen}
            onClose={() => setAskOpen(false)}
            desktop={desktop}
            screen={showProfile ? "profile" : tab}
            setup={setup}
            session={dealerSession}
            deal={tab === "dealer" ? deal : null}
            car={vehicle}
            garageCount={cars.length}
            hasPass={hasPass}
            onSeePass={() => { setAskOpen(false); openPassFrom("ask", { backTab: tab }); }}
          />
        </>
      )}
    >
      {showProfile ? (
        <Profile
          name={userName} isGuest={auth === "guest"}
          archetypeName={archetype?.name} setup={setup}
          onPasteLink={openPasteLink}
          onSaveSetup={(s) => { saveSetup({ ...s, aprSet: true }); track("setup_updated"); }}
          onEditGoal={() => { setShowProfile(false); setEditingGoal(true); }}
          onSignOut={handleSignOut} onBack={() => setShowProfile(false)} hideBack={showBack}
          account={account} sync={sync} cloudOn={authConfigured}
          onSignOutEverywhere={handleSignOutEverywhere} onDeleteAccount={handleDeleteAccount} onDownload={handleDownload}
          onRequireAccount={requireAccount}
        />
      ) : (
        <>
          {/* Start is a destination now, not just the front door. Its doors
              move between tabs instead of entering the app. */}
          {sharing && <ShareSheet cars={cars} drives={testDrives} from={sharing} onClose={() => setSharing(null)} />}
          {tab === "start" && (
            <Start
              cars={cars}
              owned={owned}
              archetypeName={archetype?.name || null}
              setup={setup}
              hasPass={hasPass}
              onOpenPass={() => openPassFrom("front-anchor", { backTab: "start" })}
              signedIn={auth === "account"}
              userName={userName && !/^\d+$/.test(userName) ? userName : null}
              watchingCount={watching.length}
              hasDeal={Boolean(deal)}
              dealerSession={dealerSession}
              road={roadSummary}
              onGuide={() => { setTab("road"); track("road_opened", { from: "start" }); }}
              onSituation={openSituation}
              onEnter={(dest) => {
                goDest(dest);
                track("start_door_opened", { dest: dest?.tab || "shop" });
              }}
              onSignedIn={(session) => {
                if (session?.user) adoptSession(session.user);
                else setAuth("account");
              }}
            />
          )}

          {tab === "road" && (
            <Road
              momentTitle={momentByKey(lifeMoment?.key)?.title || null}
              startedLabel={startedLabel(lifeMoment?.at)}
              chapters={chapters}
              position={position}
              onOpen={(ch) => { goDest(ch.dest); track("road_chapter_opened", { chapter: ch.key, status: ch.status, next: position.next === ch.key }); }}
              onDrive={() => { setTab("start"); track("road_toolbox_opened"); }}
              onChangeMoment={() => setTab("moments")}
            />
          )}

          {tab === "moments" && (
            <LifeMoments
              current={lifeMoment?.key || null}
              situation={situationKey} onSituation={openSituation}
              owned={owned} gas={gas} zip={setup.zip || "77471"} onAddOwned={addOwned}
              onOwnedValue={setOwnedValue} onOwnedLoan={setOwnedLoan} onUseAsTrade={useAsTrade} tradeCar={setup.tradeCar || ""}
              onPick={(k) => pickMoment(k)}
              onSkip={() => { setTab("start"); track("moments_skipped"); }}
              onBack={() => setTab(lifeMoment ? "road" : "start")}
            />
          )}

          {tab === "tools" && (
            <Tools
              setup={setup}
              cars={cars}
              owned={owned}
              gas={gas}
              loc={loc}
              zip={setup.zip || "77471"}
              onCarStats={setCarStats}
              signedIn={auth === "account"}
              view={toolsView}
              onView={(v) => { setToolsView(v); if (v.calc) track("tool_opened", { calc: v.calc }); }}
              onSaveSetup={saveSetup}
              onOpenCar={(id) => { const c = cars.find((x) => x.id === id); if (c) { setTab("garage"); openVehicle(c); } }}
            />
          )}

          {(tab === "shop" || tab === "garage") && (
            <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
              {tab === "shop" && (
                <Shop
                  archetypeKey={archetypeKey} archetypeName={archetype?.name}
                  setup={setup} savedIds={cars.map((c) => c.id)}
                  onSave={(v) => addCar(v, "SHOPPED")}
                  onOpenGoal={() => setEditingGoal(true)}
                  onOpen={openVehicle}
                  onResults={setShopListings}
                />
              )}
              {tab === "garage" && (
                <Garage
                  cars={cars} archetypeKey={archetypeKey} archetypeName={archetype?.name}
                  onAdd={addCar} onRemove={removeCar} onRank={rankCar}
                  sharedLink={sharedLink} onSharedLinkUsed={() => setSharedLink(null)} openLinkNonce={linkNonce} onLinkOpened={() => setLinkNonce(0)}
                  owned={owned} onAddOwned={addOwned} onRemoveOwned={removeOwned} onCarStats={setCarStats} gas={gas} loc={loc} zip={setup.zip || "77471"}
                  onOwnedValue={setOwnedValue} onOwnedLoan={setOwnedLoan} onUseAsTrade={useAsTrade} tradeCar={setup.tradeCar || ""}
                  onShop={() => setTab("shop")}
                  onOpen={openVehicle}
                  watchingIds={watching}
                  onShare={() => { setSharing("garage"); track("share_sheet_opened", { from: "garage" }); }}
                  onOpenDecode={() => { setTab("dealer"); setDealView(deal ? "decoder" : "capture"); }}
                />
              )}
              {inVehicle && (
                <div style={{ position: "absolute", inset: 0, background: C.paper, display: "flex", flexDirection: "column", zIndex: 2 }}>
                  <VehicleDetail
                    vehicle={vehicle}
                    listings={shopListings.length ? shopListings : cars}
                    zip={setup.zip}
                    saved={cars.some((c) => c.id === vehicle.id)}
                    onSave={(v) => addCar(v, tab === "garage" ? "GARAGE" : "SHOPPED")}
                    watching={watching.includes(vehicle.id)}
                    onWatch={(v) => {
                      if (watching.includes(v.id)) { setWatching((w) => w.filter((x) => x !== v.id)); track("price_watch_stopped"); return; }
                      requireAccount("alerts", () => {
                        setWatching((w) => (w.includes(v.id) ? w : [...w, v.id]));
                        addCar(v, tab === "garage" ? "GARAGE" : "SHOPPED");
                        track("price_watch_started", { vehicle: [v.year, v.make, v.model].join(" ") });
                      });
                    }}
                    onShared={(kind, result) => track("shared", { kind, result })}
                    onAtDealer={(v) => {
                      setAtVehicle({ year: v.year, make: v.make, model: v.model, trim: v.trim || "", zip: setup.zip, asking: v.price });
                      track("at_dealer_from_vehicle", { vehicle: [v.year, v.make, v.model].join(" ") });
                      startSession(v);
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {/* The front anchor again, where the offer is concrete: a guest
              actually working a sheet sees what the pass is before the
              scripts step asks for it. Not shown once passed, and not on
              the paywall itself. */}
          {tab === "dealer" && !hasPass && ["capture", "manual", "decoder"].includes(dealView) && (
            <PassAnchor
              variant="dealer"
              receiptTotal={valueReceipt(deal, median).total}
              onOpen={() => openPassFrom("front-anchor-dealer", { back: dealView })}
            />
          )}

          {tab === "dealer" && dealView === "home" && (
            <DealerHome cars={cars} drives={testDrives} onDrives={setDrives} starting={startingSession} onStart={startFromDrive}
              onSaveToGarage={saveDriveToGarage} liveSession={dealerSession} onResume={() => setDealView("live")}
              onPhoto={() => setDealView("capture")} onType={() => { setAtVehicle(null); setDealView("manual"); }}
              onShare={() => { setSharing("dealer"); track("share_sheet_opened", { from: "dealer" }); }} />
          )}
          {tab === "dealer" && dealView === "live" && dealerSession && (
            <DealerLive session={dealerSession} zip={setup.zip || "77471"} apr={setup.aprSet ? setup.apr : null}
              onUpdate={setDealerSession} onEnd={endSession}
              others={alternatives(testDrives, dealerSession)} onDrives={() => setDealView("home")}
              onPhoto={() => setDealView("capture")} onType={typeFromSession} />
          )}
          {tab === "dealer" && dealView === "live" && !dealerSession && (
            <DealerHome cars={cars} drives={testDrives} onDrives={setDrives} starting={startingSession} onStart={startFromDrive}
              onSaveToGarage={saveDriveToGarage} liveSession={dealerSession} onResume={() => setDealView("live")}
              onPhoto={() => setDealView("capture")} onType={() => { setAtVehicle(null); setDealView("manual"); }}
              onShare={() => { setSharing("dealer"); track("share_sheet_opened", { from: "dealer" }); }} />
          )}
          {tab === "dealer" && dealView === "capture" && (
            <CaptureFlow
              onSeeDecode={() => startDecode(MOCK_DEAL)}
              onManual={() => {
                if (decodeCount >= 1 && !hasPass) openPaywall("second-decode", "capture", "manual");
                else setDealView("manual");
              }}
            />
          )}
          {tab === "dealer" && dealView === "manual" && (
            <ManualEntry onDecode={startDecode} onBack={() => setDealView("capture")} initial={atVehicle} />
          )}
          {tab === "dealer" && dealView === "decoder" && deal && (
            <Decoder
              deal={deal} hasPass={hasPass}
              onGate={(ctx) => openPaywall(ctx, "decoder")}
              onMedian={setMedian}
              onFreshStart={() => { setDealView("freshstart"); track("freshstart_viewed", { gap: deal.negEq }); }}
            />
          )}
          {tab === "dealer" && dealView === "decoder" && !deal && (
            <CaptureFlow onSeeDecode={() => startDecode(MOCK_DEAL)} onManual={() => setDealView("manual")} />
          )}
          {tab === "dealer" && dealView === "paywall" && (
            hasPass ? (
              <div style={{ flex: 1, overflowY: "auto", padding: 16, minHeight: 0 }}>
                <PassActive
                  pass={pass}
                  label={passLabel(pass)}
                  giftCode={pass.giftCode}
                  canGift={canGift(pass)}
                  canRefund={canRefund(pass)}
                  busy={passBusy}
                  onGift={giftPass}
                  onRefund={refundPass}
                />
                <PrimaryBtn onClick={() => setDealView(gate.after || gate.back || "decoder")} height={50}>
                  BACK TO MY SHEET →
                </PrimaryBtn>
              </div>
            ) : (
              <Paywall
                deal={deal} median={median} context={gate.context}
                busy={passBusy} error={passError}
                onBuy={buyPass}
                onRedeem={redeemPass}
                onClose={closePaywall}
              />
            )
          )}
          {tab === "dealer" && dealView === "modes" && deal && (
            <ModeSwitch mode={mode} setMode={setMode}
              onOpen={(m) => { setDealView(m); track("mode_opened", { mode: m }); }}
              onOutcome={goOutcome} />
          )}
          {tab === "dealer" && dealView === "prep" && deal && (
            <PrepMode deal={deal} median={median} onTable={() => { setMode("table"); setDealView("table"); track("mode_opened", { mode: "table" }); }} />
          )}
          {tab === "dealer" && dealView === "table" && deal && (
            <TableMode deal={deal} median={median} onFullDecode={() => setDealView("decoder")} />
          )}
          {tab === "dealer" && dealView === "walked" && deal && (
            <Walked deal={deal} median={median} onGarage={() => { setTab("garage"); setDealView("decoder"); }} />
          )}
          {tab === "dealer" && dealView === "receipt" && deal && (
            <Receipt deal={deal} median={median} onDone={() => { track("refi_watch_set"); setShowProfile(true); setDealView("decoder"); }} />
          )}
          {tab === "dealer" && dealView === "freshstart" && deal && (
            <FreshStart deal={deal} onStart={() => { track("freshstart_plan_started", { gap: deal.negEq }); setTab("garage"); setDealView("decoder"); }} />
          )}
        </>
      )}
    </Shell>
  );
}

const mastBtn = { fontFamily: mono, fontSize: 12, letterSpacing: "0.08em", color: C.accentText, background: "none", border: `1px solid ${C.line}`, padding: "5px 8px", cursor: "pointer" };

/* The masthead, the Start screen and the bottom bar are one system: card
   surfaces with hairline rules bracketing the paper content between them,
   heading type for names, mono micro-labels for state.

   The wordmark is the home control when `onHome` is given — a real button
   with an accessible name, so it is reachable by keyboard and announced
   as "BuyNotSold, home" rather than read as decoration. Inside the app it
   goes to the buyer's home (the Road, or Start); on the front door it goes
   back to the brand opening. Only the brand opening itself, already the
   front page, shows it as plain text.

   The name is two colors: "Buy" in ink, "NotSold" in the brand green
   (the dark-mode green on a dark bar). One word to a screen reader. */
function Wordmark({ onHome, dark = false }) {
  const type = { fontFamily: heading, fontWeight: 600, fontSize: 19, letterSpacing: "0.01em", color: dark ? D.ink : C.ink };
  const name = <span>Buy<span style={{ color: dark ? D.success : C.green }}>NotSold</span></span>;
  /* Not a link on the brand opening (you're already there), but the same mark
     and spacing as everywhere else. */
  if (!onHome)
    return (
      <span style={{ ...type, display: "inline-flex", alignItems: "center", gap: 7 }}>
        <span aria-hidden="true" style={{ width: 7, height: 7, background: C.accent, display: "block", flexShrink: 0 }} />
        {name}
      </span>
    );
  return (
    <button
      onClick={onHome}
      aria-label="BuyNotSold — home"
      style={{
        ...type,
        background: "none",
        border: "none",
        /* Padding buys the 44px hit area the wordmark's cap height cannot;
           the negative margin gives the header its spacing back. */
        padding: "12px 8px 12px 0",
        margin: "-12px 0",
        cursor: "pointer",
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 7, height: 7, background: C.accent, display: "block", flexShrink: 0 }}
      />
      {name}
    </button>
  );
}

/* What a Back button says, from the history entry it returns to. */
function backLabel(s) {
  if (!s) return "Back";
  if (s.profile) return "Profile";
  if (s.vehicleId) return "Car";
  if (s.toolsCalc) return "Calculator";
  const names = { start: "Start", shop: "Shop", garage: "Garage", tools: "Tools", road: "Your road", moments: "Life moment" };
  if (s.tab === "dealer") return { home: "At the dealer", live: "Your session", capture: "At the dealer", decoder: "Your decode", manual: "Manual entry", modes: "Modes", prep: "Prep", table: "Table" }[s.dealView] || "Dealer";
  return names[s.tab] || "Back";
}

function BackButton({ label, onClick, dark = false }) {
  return (
    <button
      onClick={onClick}
      aria-label={`Back to ${label}`}
      style={{
        display: "inline-flex", alignItems: "center", gap: 4, minWidth: 0,
        /* Same trick as the wordmark: padding buys the 44px hit area, the
           negative margin keeps the bar's height. */
        padding: "12px 8px 12px 0", margin: "-12px 0",
        border: "none", background: "none", cursor: "pointer",
        color: dark ? D.link : C.accentText, fontSize: 15, fontWeight: 700, fontFamily: sans,
        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
      }}
    >
      <span aria-hidden="true" style={{ fontSize: 24, lineHeight: 1, marginTop: -2 }}>‹</span> {label}
    </button>
  );
}

function Shell({ masthead, tabs, bottomNav, sideNav, back, strip, ask, context, children, desktop, wide = false, tablet = desktop, width = 1180, onHome, dark = false }) {
  const bg = dark ? D.bg : C.paper, bar = dark ? D.card : C.card, rule = dark ? D.rule : C.line;
  /* Laptop: side nav + a content area as wide as the screen needs
     (`width` per screen). Phone and tablet: one column and the bottom bar. */
  const nav = wide ? null : bottomNav;
  const header = (
    <header style={{ display: "contents" }}>
      {/* Same height on every screen (the Profile button sets it), so
          the bar doesn't jump when there's nothing on the right. */}
      <div style={{ minHeight: 71, boxSizing: "border-box", padding: wide ? "13px 28px" : "13px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, background: bar, borderBottom: `1px solid ${rule}` }}>
        {back ? <BackButton label={back.label} onClick={back.onClick} dark={dark} /> : wide && sideNav ? <span /> : <Wordmark onHome={onHome} dark={dark} />}
        {masthead || (
          <span style={{ fontFamily: mono, fontSize: 12, letterSpacing: "0.06em", color: dark ? D.ink2 : C.inkSoft }}>{context || ""}</span>
        )}
      </div>
      {strip}
      {tabs}
    </header>
  );
  const main = (
    <main id="ds-main" tabIndex={-1} style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
      {wide ? <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, width: "100%", maxWidth: width, margin: "0 auto" }}>{children}</div> : children}
    </main>
  );
  if (wide)
    return (
      <div className={dark ? "ds-dark" : undefined} style={{ background: bg, height: "100vh", display: "flex", fontFamily: sans, color: dark ? D.ink : C.ink }}>
        <a className="ds-skip" href="#ds-main">Skip to content</a>
        {sideNav}
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: 0 }}>
          {header}
          {main}
        </div>
        <div id="ds-announce" role="status" aria-live="polite" className="ds-sr" />
        {ask}
      </div>
    );
  return (
    <div className={dark ? "ds-dark" : undefined} style={{ background: desktop ? (dark ? "#0A111C" : "#EFEEE8") : bg, height: "100vh", display: "flex", justifyContent: "center", fontFamily: sans, color: dark ? D.ink : C.ink }}>
      <div style={{ width: "100%", maxWidth: tablet ? 820 : 520, background: bg, display: "flex", flexDirection: "column", minHeight: 0, borderLeft: `1px solid ${rule}`, borderRight: `1px solid ${rule}`, boxShadow: desktop ? "0 0 24px rgba(22,35,59,0.06)" : "none", paddingBottom: nav ? `calc(${NAV_HEIGHT + (ask ? 64 : 0)}px + env(safe-area-inset-bottom))` : 0 }}>
        <a className="ds-skip" href="#ds-main">Skip to content</a>
        {header}
        {main}
        {/* Spoken confirmations (see lib/announce.js). */}
        <div id="ds-announce" role="status" aria-live="polite" className="ds-sr" />
        {/* The nav is fixed, so the column reserves its height rather than
            letting content scroll underneath it. */}
        {nav}
        {ask}
      </div>
    </div>
  );
}
