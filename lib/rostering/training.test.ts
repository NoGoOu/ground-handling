import { describe, expect, it } from "vitest";
import type { PlanWindow } from "@/lib/planning/input";
import { DEFAULT_PLANNING_SETTINGS } from "@/lib/planning/settings";
import type { RosterPerson } from "@/lib/rostering/assign";
import { shiftAt } from "@/lib/rostering/daypart";
import type { CalendarDays } from "@/lib/rostering/holidays";
import { checkRoster } from "@/lib/rostering/labour";
import { makeRoster, type RosterInput } from "@/lib/rostering/roster";
import { DEFAULT_ROSTER_SETTINGS } from "@/lib/rostering/settings";
import { trainingDays, trainingGroups, type Renewal, type TrainingDay } from "@/lib/rostering/training";
import { addDays, formatTime } from "@/lib/time";

// The TRN days (docs/spec/beosztas-keszito.md, "TRN nap a lejáró jogosításhoz").

const settings = { dailyRestMinutes: 660, breakIsWork: true };
const all = Array.from({ length: 31 }, (_, i) => addDays("2027-01-01", i));
const period = { first: "2027-01-01", last: "2027-01-31", open: new Set(all) };

const person = (id: string, more: Partial<RosterPerson> = {}): RosterPerson => ({
  id,
  partTime: false,
  rhythm: { kind: "THREE_TWO", cycleStart: "2027-01-01" },
  preference: null,
  leaveDays: new Set(),
  committed: [],
  trainingDays: new Set(),
  targetMinutes: 160 * 60,
  qualificationsOn: () => new Set(),
  ...more,
});
const renewal = (id: string, validUntil: string, planned: string[] = []): Renewal => ({ qualificationId: id, trainingId: `t-${id}`, validUntil, planned });
const place = (renewals: Renewal[], more: Partial<RosterPerson> = {}, demand: (day: string) => number = () => 0) =>
  trainingDays({ people: [person("a", more)], renewalsOf: () => renewals, period, warningDays: 30, demand, calendar: new Map(), settings });

describe("what is due", () => {
  it("is what cannot wait for the next month", () => {
    const ids = (renewals: Renewal[]) => trainingGroups(renewals, period, 30).map((g) => g.map((r) => r.qualificationId));
    expect(ids([renewal("x", "2027-02-07")])).toEqual([["x"]]);
    expect(ids([renewal("x", "2027-02-08")])).toEqual([]);
    // Within 30 days of the first one they go together, even when it could wait.
    expect(ids([renewal("a", "2027-01-20"), renewal("b", "2027-02-19"), renewal("c", "2027-02-20")])).toEqual([["a", "b"]]);
    // All that has expired goes together, with what ends in the first 30 days.
    expect(ids([renewal("old", "2026-03-01"), renewal("older", "2025-01-01"), renewal("soon", "2027-01-31"), renewal("later", "2027-02-01")])).toEqual([
      ["old", "older", "soon"],
      ["later"],
    ]);
  });

  it("is not what already has its day", () => {
    expect(trainingGroups([renewal("x", "2027-01-20", ["2027-01-08"])], period, 30)).toEqual([]);
    expect(trainingGroups([renewal("x", "2027-01-20", ["2026-02-01"])], period, 30)).toHaveLength(1);
  });
});

describe("the day of the training", () => {
  it("is at least 7 days before the end, on a workday of the rhythm, when the flights need the fewest", () => {
    const quiet = (day: string) => (day === "2027-01-12" ? 1 : day === "2027-01-14" ? 0 : 5);
    const { days } = place([renewal("x", "2027-01-20")], {}, quiet);
    // The 14th is quieter, but too late and off the rhythm; the 12th is a workday (cycle from January 1).
    expect(days.map((d) => [d.shift.day, formatTime(d.shift.start), formatTime(d.shift.end), d.offRhythm])).toEqual([["2027-01-12", "09:00", "17:00", false]]);
    expect(days[0].trainingIds).toEqual(["t-x"]);
  });

  it("is the first possible one for an expired qualification", () => {
    // January 1 is a holiday, then comes a weekend.
    expect(place([renewal("x", "2026-12-01")]).days[0].shift.day).toBe("2027-01-04");
    expect(place([renewal("x", "2026-12-01")], { leaveDays: new Set(["2027-01-04", "2027-01-05"]) }).days[0].shift.day).toBe("2027-01-06");
    const night = shiftAt("2027-01-03", 19 * 60, 7 * 60);
    expect(place([renewal("x", "2026-12-01")], { committed: [night] }).days[0].shift.day).toBe("2027-01-05");
  });

  it("is as soon as possible when it is too late for a good one", () => {
    expect(place([renewal("x", "2027-01-05")]).days[0].shift.day).toBe("2027-01-04");
  });

  it("is told when there is none", () => {
    const { days, unplaced } = place([renewal("x", "2027-01-05")], { leaveDays: new Set(all) });
    expect(days).toEqual([]);
    expect(unplaced).toEqual([{ personId: "a", trainingIds: ["t-x"], validUntil: "2027-01-05" }]);
  });

  it("spreads the people", () => {
    const { days } = trainingDays({
      people: [person("a"), person("b"), person("c")],
      renewalsOf: () => [renewal("x", "2027-01-20")],
      period,
      warningDays: 30,
      demand: () => 3,
      calendar: new Map(),
      settings,
    });
    expect(new Set(days.map((d) => d.shift.day)).size).toBe(3);
  });

  it("is a workday of the general working order, an exchanged one too", () => {
    const on = (calendar: CalendarDays) =>
      trainingDays({ people: [person("a")], renewalsOf: () => [renewal("x", "2026-12-01")], period, warningDays: 30, demand: () => 0, calendar, settings }).days[0].shift.day;
    expect(on(new Map([["2027-01-02", "WORKDAY"]]))).toBe("2027-01-02");
    expect(on(new Map([["2027-01-04", "REST_DAY"]]))).toBe("2027-01-05");
  });

  it("takes at most 6 people a day, the longest expired first", () => {
    const ids = Array.from({ length: 14 }, (_, i) => String.fromCharCode(97 + i));
    const until = (id: string) => addDays("2026-12-01", -(id.charCodeAt(0) - 97));
    const run = (people: RosterPerson[], open = period.open) =>
      trainingDays({ people, renewalsOf: (id) => (ids.includes(id) ? [renewal("x", until(id))] : []), period: { ...period, open }, warningDays: 30, demand: () => 0, calendar: new Map(), settings });
    const on = (days: TrainingDay[], day: string) => days.filter((d) => d.shift.day === day).map((d) => d.personId).sort().join("");
    const { days, unplaced } = run(ids.map((id) => person(id)));
    expect([on(days, "2027-01-04"), on(days, "2027-01-05"), on(days, "2027-01-06")]).toEqual(["ijklmn", "cdefgh", "ab"]);
    expect(unplaced).toEqual([]);
    // Somebody already at training counts; who gets no place is told.
    const busy = person("z", { trainingDays: new Set(["2027-01-04"]) });
    const short = run([busy, ...ids.map((id) => person(id))], new Set(["2027-01-04"]));
    expect(on(short.days, "2027-01-04")).toBe("jklmn");
    expect(short.unplaced.map((u) => u.personId)).toEqual(["i", "h", "g", "f", "e", "d", "c", "b", "a"]);
  });
});

describe("the whole month", () => {
  const w = (id: string, day: string, from: number): PlanWindow => ({ id, taskId: id, part: "WHOLE", flightId: id, ...shiftAt(day, from, from + 60), requires: ["Q"] });
  const windows = new Map([addDays("2027-01-01", -1), ...all, "2027-02-01"].map((day) => [day, Array.from({ length: 24 }, (_, i) => w(`${day}-${i}`, day, 300 + i * 45))]));
  const people = [
    ...Array.from({ length: 20 }, (_, i) => person(`p${i}`, { qualificationsOn: () => new Set(["Q"]), rhythm: { kind: "THREE_TWO", cycleStart: addDays("2027-01-01", i % 5) }, leaveDays: new Set(i === 3 ? all.slice(9, 16) : []) })),
    person("fix", { qualificationsOn: () => new Set(["Q"]), rhythm: { kind: "FIXED", days: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: 480, end: 960 })) } }),
  ];
  const input: RosterInput = {
    ...period,
    people,
    renewalsOf: (id) => (id === "p1" || id === "fix" ? [renewal("Q", "2027-01-25")] : []),
    windows,
    minimums: DEFAULT_ROSTER_SETTINGS.minimums,
    labour: settings,
    planning: DEFAULT_PLANNING_SETTINGS,
    warningDays: 30,
    calendar: new Map(),
  };
  const roster = makeRoster(input);

  it("keeps the law for everyone, the training included", () => {
    for (const p of people) {
      const shifts = [...roster.slots.filter((s) => s.userId === p.id), ...roster.training.filter((t) => t.personId === p.id).map((t) => t.shift)];
      expect(checkRoster({ ...period, shifts, settings, partTime: false, leaveDays: p.leaveDays })).toEqual([]);
      expect(new Set(shifts.map((s) => s.day)).size).toBe(shifts.length);
      expect(shifts.some((s) => p.leaveDays.has(s.day))).toBe(false);
    }
  });

  it("has the training, the fixed days and the nights", () => {
    expect(roster.training.map((t) => t.personId).sort()).toEqual(["fix", "p1"]);
    // 21 weekdays: one is the training, and one is over the 160 hours.
    expect(roster.slots.filter((s) => s.kind === "FIXED")).toHaveLength(19);
    expect(roster.skipped).toEqual([{ personId: "fix", day: "2027-01-29", reason: "HOURS" }]);
    expect(roster.slots.filter((s) => s.kind === "MINIMUM" && s.userId)).toHaveLength(31 * 2 + 5);
  });

  it("counts the renewed qualification from the day after the training", () => {
    const only = (id: string) => makeRoster({ ...input, people: people.map((p) => (p.id === id ? { ...p, qualificationsOn: (day: string) => new Set(day <= "2027-01-25" ? ["Q"] : []) } : p)) });
    const after = (id: string, r = only(id)) => r.slots.some((s) => s.userId === id && s.day > "2027-01-25" && s.requires.length > 0);
    expect(after("p1")).toBe(true);
    expect(after("p2")).toBe(false);
  });

  it("writes only the open days", () => {
    const some = makeRoster({ ...input, open: new Set(all.slice(10)) });
    expect(some.slots.some((s) => s.day < "2027-01-11")).toBe(false);
    expect(some.training.some((t) => t.shift.day < "2027-01-11")).toBe(false);
  });

  it("is the same for the same input", () => {
    expect(makeRoster(input)).toEqual(roster);
  });
});
