import { describe, it, expect } from "vitest";
import { newDrive, addDrive, updateDrive, removeDrive, rateDrive, toggleTag, moveDrive, rankByStars, topPick, driveToCar, alternatives, tagLine, DRIVES_CAP } from "../../src/data/testDrives.js";
import { newSession } from "../../src/data/dealer.js";
import { mergeStates, hasGuestData } from "../../src/lib/cloud.js";
import { isFirstVisit } from "../../src/data/road.js";

const crv = { id: "g1", title: "2021 Honda CR-V EX", year: 2021, make: "Honda", model: "CR-V", trim: "EX", price: 24500, dealer: "Gillman Honda" };
const rav = { year: 2022, make: "Toyota", model: "RAV4", trim: "XLE", price: 27900 };

describe("test drives", () => {
  it("saves a Garage car with its link, price and dealer", () => {
    const d = newDrive(crv, { now: 1 });
    expect(d).toMatchObject({ carId: "g1", title: "2021 Honda CR-V EX", price: 24500, dealer: "Gillman Honda", stars: 0, tags: [], at: 1 });
  });

  it("saves a typed-in car with no price yet", () => {
    const d = newDrive({ year: 2022, make: "Toyota", model: "RAV4" }, { now: 2 });
    expect(d).toMatchObject({ carId: null, title: "2022 Toyota RAV4", price: null });
  });

  it("adds new drives at the bottom so an existing pick stays on top", () => {
    let l = addDrive([], newDrive(crv, { now: 1 }));
    l = addDrive(l, newDrive(rav, { now: 2 }));
    expect(topPick(l).title).toBe("2021 Honda CR-V EX");
    expect(l).toHaveLength(2);
  });

  it("driving the same car again updates it instead of adding a copy", () => {
    let l = addDrive([], newDrive(crv, { now: 1 }));
    l = rateDrive(l, l[0].id, 4);
    l = addDrive(l, newDrive(crv, { price: 23900, now: 5 }));
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ price: 23900, stars: 4, at: 5 });
  });

  it("caps the list", () => {
    let l = [];
    for (let i = 0; i < DRIVES_CAP + 3; i++) l = addDrive(l, newDrive({ year: 2020, make: "Mk", model: `M${i}` }, { now: i }));
    expect(l).toHaveLength(DRIVES_CAP);
  });

  it("rates, tags, notes and removes", () => {
    let l = addDrive([], newDrive(crv, { now: 1 }));
    const id = l[0].id;
    l = rateDrive(l, id, 9);
    expect(l[0].stars).toBe(5);
    l = toggleTag(toggleTag(l, id, "quiet"), id, "seats");
    expect(tagLine(l[0])).toBe("Car seats fit · Quiet ride");
    l = toggleTag(l, id, "quiet");
    expect(l[0].tags).toEqual(["seats"]);
    l = updateDrive(l, id, { note: "Road noise on 59" });
    expect(l[0].note).toBe("Road noise on 59");
    expect(removeDrive(l, id)).toEqual([]);
  });

  it("moves a car up or down the ranking, and the ends stay put", () => {
    let l = [newDrive(crv, { now: 1 }), newDrive(rav, { now: 2 })];
    expect(moveDrive(l, l[0].id, -1)).toBe(l);
    l = moveDrive(l, l[1].id, -1);
    expect(topPick(l).title).toBe("2022 Toyota RAV4 XLE");
  });

  it("ranks by stars, keeping their order for ties", () => {
    const a = { ...newDrive(crv, { now: 1 }), stars: 3 };
    const b = { ...newDrive(rav, { now: 2 }), stars: 5 };
    const c = { ...newDrive({ year: 2020, make: "Mazda", model: "CX-5" }, { now: 3 }), stars: 3 };
    expect(rankByStars([a, b, c]).map((d) => d.at)).toEqual([2, 1, 3]);
  });

  it("starts a dealer session on the car and price they drove", () => {
    const d = { ...newDrive(rav, { dealer: "Sterling McCall", now: 1 }), price: 27250 };
    const s = newSession(driveToCar(d), null, 10);
    expect(s.car).toMatchObject({ title: "2022 Toyota RAV4 XLE", price: 27250, dealer: "Sterling McCall" });
    expect(s.rounds[0]).toMatchObject({ amount: 27250, label: "Their ask" });
  });

  it("lists the other priced cars as options during a deal", () => {
    const a = newDrive(crv, { now: 1 });
    const b = newDrive(rav, { now: 2 });
    const c = newDrive({ year: 2020, make: "Mazda", model: "CX-5" }, { now: 3 });
    const s = newSession(driveToCar(a), null);
    expect(alternatives([a, b, c], s).map((d) => d.title)).toEqual(["2022 Toyota RAV4 XLE"]);
  });

  it("syncs with an account and counts as returning-visitor data", () => {
    const d = newDrive(crv, { now: 1 });
    expect(mergeStates({ testDrives: [d] }, {}).testDrives).toEqual([d]);
    expect(hasGuestData({ testDrives: [d] })).toBe(true);
    expect(isFirstVisit({ testDrives: [d] })).toBe(false);
  });
});
