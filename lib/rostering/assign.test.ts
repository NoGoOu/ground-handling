import { describe, expect, it } from "vitest";
import { assignNames, fixedShifts, isRhythmDay, type RosterPerson } from "@/lib/rostering/assign";
import { daypartOf, daypartOfMinutes, defaultShift, moveDays, shiftAt } from "@/lib/rostering/daypart";
import { checkRoster, lengthOf, workMinutesOf } from "@/lib/rostering/labour";
import { cheapestMatching } from "@/lib/rostering/matching";
import { DEFAULT_ROSTER_SETTINGS } from "@/lib/rostering/settings";
import { buildSlots, moveWindows, type Slot } from "@/lib/rostering/slots";
import { DEFAULT_PLANNING_SETTINGS } from "@/lib/planning/settings";
import type { PlanWindow } from "@/lib/planning/input";
import { addDays, formatTime, parseLocalDateTime, toLocalDate } from "@/lib/time";

// The roster maker (docs/tervek/beosztas-keszito.md, "A beosztás elkészítése").
// Every person and flight is made up.

const settings = { dailyRestMinutes: 660, breakIsWork: true };
const january = { first: "2027-01-01", last: "2027-01-31" };
const range = (first: string, last: string) => {
  const days: string[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
};
const all = range(january.first, january.last);

const person = (id: string, more: Partial<RosterPerson> = {}): RosterPerson => ({
  id,
  partTime: false,
  rhythm: { kind: "THREE_TWO", cycleStart: "2027-01-01" },
  preference: null,
  leaveDays: new Set(),
  committed: [],
  trainingDays: new Set(),
  targetMinutes: 160 * 60,
  qualificationsOn: () => new Set(["Q"]),
  ...more,
});

let number = 0;
function slot(day: string, from: number, to: number, more: Partial<Slot> = {}): Slot {
  const shift = shiftAt(day, from * 60, (to % 24) * 60);
  return { ...shift, number: ++number, kind: "FLIGHTS", daypart: daypartOf(shift.start), windows: [], requires: [], busyMinutes: 0, personId: null, ...more };
}
const byDay = (slots: Slot[]) => {
  const map = new Map<string, Slot[]>();
  for (const s of slots) map.set(s.day, [...(map.get(s.day) ?? []), s]);
  return map;
};
const names = (slots: Slot[], people: RosterPerson[]) => assignNames({ ...january, slots: byDay(slots), people, settings });

describe("the cheapest matching", () => {
  it("takes the smallest sum, not the first best", () => {
    expect(cheapestMatching([[1, 2], [1, 9]], 100)).toEqual([1, 0]);
  });

  it("leaves a row empty when nothing fits or it is cheaper", () => {
    expect(cheapestMatching([[null, null], [5, null]], 100)).toEqual([null, 0]);
    expect(cheapestMatching([[7]], 6)).toEqual([null]);
    expect(cheapestMatching([], 6)).toEqual([]);
    expect(cheapestMatching([[]], 6)).toEqual([null]);
  });

  it("equals the best of every permutation on small tables", () => {
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let round = 0; round < 200; round++) {
      const table = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => (random() < 0.3 ? null : Math.floor(random() * 50) - 10)));
      const total = (choice: (number | null)[]) => choice.reduce<number>((sum, c, r) => sum + (c === null ? 30 : table[r][c]!), 0);
      let best = Infinity;
      const search = (row: number, used: Set<number>, sum: number) => {
        if (row === 3) return void (best = Math.min(best, sum));
        search(row + 1, used, sum + 30);
        table[row].forEach((c, i) => c !== null && !used.has(i) && search(row + 1, new Set([...used, i]), sum + c));
      };
      search(0, new Set(), 0);
      expect(total(cheapestMatching(table, 30))).toBe(best);
    }
  });
});

describe("the parts of the day", () => {
  it("go by the nearest band", () => {
    expect([4 * 60, 7 * 60, 8 * 60, 11 * 60 + 30, 17 * 60 + 30, 21 * 60, 0].map(daypartOfMinutes)).toEqual(["MORNING", "MORNING", "DAYTIME", "DAYTIME", "NIGHT", "NIGHT", "MORNING"]);
  });

  it("the usual night is 19:00–07:00, never over 12 hours", () => {
    const night = defaultShift("2027-01-05", "NIGHT");
    expect([formatTime(night.start), formatTime(night.end), toLocalDate(night.end)]).toEqual(["19:00", "07:00", "2027-01-06"]);
    // The clocks go back in the night of October 30.
    const autumn = defaultShift("2027-10-30", "NIGHT");
    expect([formatTime(autumn.end), lengthOf(autumn)]).toEqual(["06:00", 720]);
  });

  it("moves a time by days on the wall clock", () => {
    const before = parseLocalDateTime("2027-03-22T05:00")!;
    expect(moveDays(before, 7)).toEqual(parseLocalDateTime("2027-03-29T05:00"));
  });
});

describe("the names", () => {
  it("follow the 3-2 rhythm when they can", () => {
    // Two people, one place a day; the cycles are two days apart, so one of them is always in.
    const people = [person("a"), person("b", { rhythm: { kind: "THREE_TWO", cycleStart: "2027-01-03" } })];
    const result = names(all.map((day) => slot(day, 8, 16)), people);
    expect(result.every((s) => s.userId !== null)).toBe(true);
    expect(result.filter((s) => s.offRhythm)).toEqual([]);
  });

  it("leave it only when a place would stay empty, and tell", () => {
    const result = names(all.slice(0, 5).map((day) => slot(day, 8, 16)), [person("a")]);
    expect(result.map((s) => [s.userId, s.offRhythm])).toEqual([["a", false], ["a", false], ["a", false], ["a", true], ["a", true]]);
  });

  it("never break a hard limit", () => {
    const people = Array.from({ length: 6 }, (_, i) => person(`p${i}`, { rhythm: { kind: "THREE_TWO", cycleStart: addDays("2027-01-01", i) } }));
    const result = names(all.flatMap((day) => [slot(day, 5, 15), slot(day, 13, 23), slot(day, 19, 31, { kind: "MINIMUM" }), slot(day, 9, 19)]), people);
    for (const p of people) {
      const shifts = result.filter((s) => s.userId === p.id);
      expect(checkRoster({ ...january, shifts, settings, partTime: false })).toEqual([]);
      expect(shifts.reduce((sum, s) => sum + workMinutesOf(s, settings), 0)).toBeLessThanOrEqual(p.targetMinutes);
    }
    // Not enough people: some places stay empty, with the reasons of all six.
    const empty = result.filter((s) => !s.userId);
    expect(empty.length).toBeGreaterThan(0);
    for (const s of empty) expect(Object.values(s.reasons).reduce((a, b) => a + b, 0)).toBe(6);
  });

  it("respect the qualification of the day, the leave and the training", () => {
    const day = "2027-01-01";
    const needs = slot(day, 8, 16, { requires: ["Q"] });
    const cases: [Partial<RosterPerson>, string][] = [
      [{ qualificationsOn: (d) => new Set(d < day ? ["Q"] : []) }, "QUALIFICATION"],
      [{ leaveDays: new Set([day]) }, "LEAVE"],
      [{ trainingDays: new Set([day]), committed: [shiftAt(day, 540, 1020)] }, "TRAINING"],
      [{ rhythm: { kind: "FIXED", days: [] } }, "FIXED_RHYTHM"],
      [{ targetMinutes: 479 }, "HOURS"],
    ];
    for (const [more, reason] of cases) expect(names([needs], [person("a", more)])[0]).toMatchObject({ userId: null, reasons: { [reason]: 1 } });
    expect(names([needs], [person("a")])[0].userId).toBe("a");
  });

  it("fill the fewest people of the night before a place of the flights", () => {
    const result = names([slot("2027-01-01", 8, 16), slot("2027-01-01", 19, 31, { kind: "MINIMUM" })], [person("a")]);
    expect(result.map((s) => s.userId)).toEqual([null, "a"]);
  });

  it("give the preferred part of the day", () => {
    const people = [person("a", { preference: "AFTERNOON" }), person("b", { preference: "MORNING" })];
    const result = names(all.slice(0, 3).flatMap((day) => [slot(day, 5, 13), slot(day, 14, 22)]), people);
    expect(result.map((s) => s.userId)).toEqual(["b", "a", "b", "a", "b", "a"]);
  });

  it("even out the hours with the long and the short shifts", () => {
    const people = [person("a"), person("b")];
    const result = names(all.flatMap((day) => (isRhythmDay(people[0].rhythm, day) ? [slot(day, 6, 18), slot(day, 9, 14)] : [])), people);
    const hours = people.map((p) => result.filter((s) => s.userId === p.id).reduce((sum, s) => sum + lengthOf(s) / 60, 0));
    expect(Math.abs(hours[0] - hours[1])).toBeLessThanOrEqual(7);
  });

  it("give a part-time worker fewer hours, and shifts under four hours only to one", () => {
    const short = slot("2027-01-01", 8, 11);
    expect(names([short], [person("a"), person("b", { partTime: true, targetMinutes: 80 * 60 })])[0].userId).toBe("b");
    const people = [person("a"), person("b", { partTime: true, targetMinutes: 80 * 60 })];
    const result = names(all.flatMap((day) => (isRhythmDay(people[0].rhythm, day) ? [slot(day, 6, 14), slot(day, 9, 17)] : [])), people);
    expect(result.filter((s) => s.userId === "b")).toHaveLength(10);
  });

  it("share the missing hours in proportion when there is little work", () => {
    // One place of eight hours a day for three people, one of them half time.
    const people = [person("a", { partTime: true, targetMinutes: 80 * 60 }), person("b"), person("c")];
    const result = names(all.map((day) => slot(day, 8, 16)), people.map((p) => ({ ...p, rhythm: { kind: "THREE_TWO", cycleStart: p.id === "a" ? "2027-01-01" : p.id === "b" ? "2027-01-02" : "2027-01-04" } })));
    const count = (id: string) => result.filter((s) => s.userId === id).length;
    expect(count("a")).toBeGreaterThanOrEqual(5);
    expect(count("a")).toBeLessThanOrEqual(8);
    expect(Math.abs(count("b") - count("c"))).toBeLessThanOrEqual(2);
  });

  it("do not depend on the order of the people", () => {
    const people = Array.from({ length: 5 }, (_, i) => person(`p${i}`, { rhythm: { kind: "THREE_TWO", cycleStart: addDays("2027-01-01", i) } }));
    const slots = all.flatMap((day) => [slot(day, 5, 14), slot(day, 14, 23)]);
    expect(names(slots, [...people].reverse())).toEqual(names(slots, people));
  });
});

describe("a fixed worker", () => {
  const weekdays = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: 540, end: 1020 }));
  const open = new Set(all);

  it("works the same days and times, but the leave", () => {
    const { shifts, skipped } = fixedShifts(person("f", { rhythm: { kind: "FIXED", days: weekdays }, targetMinutes: 1000 * 60, leaveDays: new Set(["2027-01-05"]) }), { ...january, open }, settings);
    expect(shifts).toHaveLength(20);
    expect(shifts.map((s) => s.day)).not.toContain("2027-01-05");
    expect(skipped).toEqual([]);
  });

  it("leaves out the end of the month when the hours run out", () => {
    const days = weekdays.map((d) => ({ ...d, end: 840 }));
    const { shifts, skipped } = fixedShifts(person("f", { partTime: true, rhythm: { kind: "FIXED", days }, targetMinutes: 80 * 60 }), { ...january, open }, settings);
    expect(shifts).toHaveLength(16);
    expect(skipped.map((s) => `${s.day} ${s.reason}`)).toEqual(["2027-01-25", "2027-01-26", "2027-01-27", "2027-01-28", "2027-01-29"].map((d) => `${d} HOURS`));
  });
});

describe("the places of a day", () => {
  const w = (id: string, day: string, from: number, to: number, requires: string[] = []): PlanWindow => {
    const { start, end } = shiftAt(day, from, to % 1440);
    return { id, taskId: id, part: "WHOLE", flightId: id, start, end, requires };
  };
  const build = (windows: PlanWindow[], more = {}) => {
    const map = new Map<string, PlanWindow[]>();
    for (const x of windows) map.set(toLocalDate(x.start), [...(map.get(toLocalDate(x.start)) ?? []), x]);
    return buildSlots({
      first: "2027-01-04",
      last: "2027-01-10",
      windows: map,
      fixed: new Map(),
      staffing: () => ({ agents: Array.from({ length: 9 }, () => new Set(["Q"])) }),
      minimums: DEFAULT_ROSTER_SETTINGS.minimums,
      settings: DEFAULT_PLANNING_SETTINGS,
      ...more,
    });
  };

  it("has two people every night and three from Sunday to Monday, without any flight", () => {
    const slots = build([]);
    expect([...slots.values()].map((list) => list.length)).toEqual([2, 2, 2, 2, 2, 2, 3]);
    expect(slots.get("2027-01-04")!.every((s) => s.kind === "MINIMUM" && s.daypart === "NIGHT" && formatTime(s.start) === "19:00")).toBe(true);
  });

  it("gives the flights of the night to them, also after midnight and before the first day", () => {
    const slots = build([w("early", "2027-01-04", 60, 120), w("late", "2027-01-04", 1300, 1360), w("dawn", "2027-01-05", 180, 240), w("noon", "2027-01-05", 700, 760)]);
    expect(slots.get("2027-01-04")!.flatMap((s) => s.windows.map((x) => x.id)).sort()).toEqual(["dawn", "late"]);
    expect(slots.get("2027-01-05")!.filter((s) => s.kind === "FLIGHTS").map((s) => s.windows.map((x) => x.id))).toEqual([["noon"]]);
  });

  it("opens more places when the night is too busy for its fewest people", () => {
    const busy = Array.from({ length: 4 }, (_, i) => w(`n${i}`, "2027-01-04", 1300, 1360));
    const night = build(busy).get("2027-01-04")!;
    expect(night.filter((s) => s.daypart === "NIGHT")).toHaveLength(4);
    expect(night.flatMap((s) => s.windows)).toHaveLength(4);
  });

  it("adds the missing people of another part of the day", () => {
    const slots = build([w("m", "2027-01-04", 300, 360)], { minimums: [{ weekday: 1, daypart: "MORNING", people: 2 }] });
    expect(slots.get("2027-01-04")!.map((s) => [s.kind, s.daypart])).toEqual([["MINIMUM", "MORNING"], ["FLIGHTS", "MORNING"]]);
    expect(slots.get("2027-01-05")).toEqual([]);
  });

  it("builds the rest around the fixed workers, by their qualifications", () => {
    const fixed = (qualifications: string[]) => new Map([["2027-01-04", [{ personId: "f", ...shiftAt("2027-01-04", 540, 1020), qualifications: new Set(qualifications) }]]]);
    const windows = [w("a", "2027-01-04", 600, 660, ["Q"])];
    const can = build(windows, { minimums: [], fixed: fixed(["Q"]) }).get("2027-01-04")!;
    expect(can).toHaveLength(1);
    expect(can[0]).toMatchObject({ kind: "FIXED", personId: "f", busyMinutes: 60 });
    const cannot = build(windows, { minimums: [], fixed: fixed([]) }).get("2027-01-04")!;
    expect(cannot.map((s) => [s.kind, s.windows.length])).toEqual([["FIXED", 0], ["FLIGHTS", 1]]);
  });

  it("covers every window once, but the dawn of the first day, which is the night before's", () => {
    const windows = range("2027-01-04", "2027-01-10").flatMap((day, d) => Array.from({ length: 30 }, (_, i) => w(`${d}-${i}`, day, 240 + i * 38, 240 + i * 38 + 55, ["Q"])));
    const dawn = ["0-0", "0-1", "0-2", "0-3"];
    const slots = [...build(windows).values()].flat();
    expect(slots.flatMap((s) => s.windows.map((x) => x.id)).sort()).toEqual(windows.map((x) => x.id).filter((id) => !dawn.includes(id)).sort());
  });

  it("moves the windows of an earlier week", () => {
    const [moved] = moveWindows([w("a", "2027-01-04", 600, 660)], 21);
    expect([toLocalDate(moved.start), formatTime(moved.start), formatTime(moved.end)]).toEqual(["2027-01-25", "10:00", "11:00"]);
  });
});
