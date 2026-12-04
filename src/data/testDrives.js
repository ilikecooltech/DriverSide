/* The test-drive companion: what a buyer keeps while they're at a dealer
   and before anyone talks numbers.

   Each car they drive gets saved with how it felt (stars and quick
   notes), the price on it, and the dealer. The list order is their
   ranking, and the top of it is where the deal starts. Pure functions so
   the ranking rules are tested rather than trusted; the list itself lives
   in App state, on the phone, and syncs with an account like the Garage. */

export const DRIVES_CAP = 20;

/* Things worth noticing on a drive. Short, tappable, and the same
   human questions the rest of the app asks: does it fit our life, is it
   easy to live with. Kept as keys so the labels can change freely. */
export const DRIVE_TAGS = [
  { key: "comfy", label: "Comfortable" },
  { key: "controls", label: "Easy controls" },
  { key: "seats", label: "Car seats fit" },
  { key: "visibility", label: "Good visibility" },
  { key: "quiet", label: "Quiet ride" },
  { key: "power", label: "Enough power" },
  { key: "space", label: "Room for our stuff" },
  { key: "ac", label: "AC keeps up" },
];

/* What to try on the drive. A short list they can glance at between
   turns, not a form. */
export const DRIVE_CHECKS = [
  "Merge onto a highway and listen at 60 mph.",
  "Brake firmly once in an empty lot.",
  "Park it and back it up using only the mirrors and camera.",
  "Change the AC and the radio without looking down.",
  "Pair your phone and make a call.",
  "If you use a car seat, bring it and put it in.",
  "Sit in every seat you'll actually use, including the back.",
];

const title = (c) => c.title || [c.year, c.make, c.model, c.trim].filter(Boolean).join(" ");
const keyOf = (d) => (d.carId ? `car:${d.carId}` : `t:${title(d).toLowerCase()}|${(d.dealer || "").toLowerCase()}`);

/* A drive from a Garage car or a car typed in at the lot. */
export function newDrive(car = {}, { price, dealer, now = Date.now() } = {}) {
  const p = Number(price ?? car.price);
  return {
    id: `d${now}${Math.random().toString(36).slice(2, 6)}`,
    carId: car.id || null,
    title: title(car),
    year: car.year ? Number(car.year) : null,
    make: car.make || "",
    model: car.model || "",
    trim: car.trim || "",
    vin: car.vin || null,
    miles: car.miles || null,
    dealer: (dealer ?? car.dealer ?? "").trim(),
    price: p > 0 ? p : null,
    stars: 0,
    tags: [],
    note: "",
    at: now,
  };
}

/* New drives go under the ones already ranked, so a fresh car never
   jumps ahead of a pick the buyer already made. Driving the same car
   twice updates it in place instead of adding a copy. */
export function addDrive(list = [], drive) {
  const l = Array.isArray(list) ? list : [];
  if (!drive) return l;
  const k = keyOf(drive);
  const i = l.findIndex((d) => keyOf(d) === k);
  if (i >= 0) {
    const next = [...l];
    next[i] = { ...l[i], price: drive.price ?? l[i].price, dealer: drive.dealer || l[i].dealer, at: drive.at };
    return next;
  }
  return [...l, drive].slice(-DRIVES_CAP);
}

export function updateDrive(list = [], id, patch) {
  return list.map((d) => (d.id === id ? { ...d, ...patch } : d));
}

export function removeDrive(list = [], id) {
  return list.filter((d) => d.id !== id);
}

export function rateDrive(list = [], id, stars) {
  const s = Math.max(0, Math.min(5, Math.round(Number(stars) || 0)));
  return updateDrive(list, id, { stars: s });
}

export function toggleTag(list = [], id, tag) {
  return list.map((d) => {
    if (d.id !== id) return d;
    const tags = d.tags || [];
    return { ...d, tags: tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag] };
  });
}

/* Move one place up (-1) or down (+1). The ends stay put. */
export function moveDrive(list = [], id, dir) {
  const i = list.findIndex((d) => d.id === id);
  const j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/* Rank by stars, highest first. Stable, so cars with the same stars keep
   the order the buyer gave them. */
export function rankByStars(list = []) {
  return list.map((d, i) => [d, i]).sort((a, b) => (b[0].stars || 0) - (a[0].stars || 0) || a[1] - b[1]).map(([d]) => d);
}

/* The car the deal starts on: the top of their ranking. */
export function topPick(list = []) {
  return list.length ? list[0] : null;
}

/* The shape a dealer session starts from (see newSession in dealer.js). */
export function driveToCar(d) {
  return {
    id: d.carId || d.id,
    title: d.title,
    year: d.year, make: d.make, model: d.model, trim: d.trim || "",
    price: d.price || null,
    dealer: d.dealer || "",
    miles: d.miles || null,
    vin: d.vin || null,
  };
}

/* The other cars on their list while they negotiate one: a reminder they
   have options, and the honest version of "I'm looking at others". Only
   cars with a price, best ranked first. */
export function alternatives(list = [], session) {
  const sid = session?.car?.id;
  return list.filter((d) => d.price && (d.carId || d.id) !== sid).slice(0, 2);
}

/* One line for the card: the tags they tapped, in words. */
export function tagLine(d) {
  const labels = DRIVE_TAGS.filter((t) => (d.tags || []).includes(t.key)).map((t) => t.label);
  return labels.join(" · ");
}
