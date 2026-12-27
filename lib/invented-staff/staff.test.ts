import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { statusOn } from "@/lib/qualifications";
import type { Cell } from "@/lib/sheets/columns";
import { gridsOf } from "@/lib/sheets/workbook";
import { addDays } from "@/lib/time";
import { CYCLE_DAYS, FAMILY_NAMES, inventedPeople, inventedRecord, STAFF_SIZE, STATUS_SHARES, worksOn } from "./generate";
import { planStaff, type CurrentStaff } from "./plan";
import { parseDay, parseTime, readStaff, staffProblemText, STAFF_COLUMNS, type StaffSheet } from "./sheets";

// The invented staff (docs/tervek/pi-teszt.md, "2. Kitalált személyzet"). The
// samples are made up.

const t = messages.inventedStaff;
const e = t.errors;
const TODAY = "2026-12-27";
const WARNING = 30;
const NOTHING: CurrentStaff = { people: new Map(), realNames: new Set(), realUsernames: new Set(), realTeams: new Set(), qualifications: [], trainings: [] };

/** A sheet from rows by column key. */
const sheet = (key: StaffSheet, rows: Record<string, Cell>[]) => ({
  name: t.sheets[key],
  rows: [STAFF_COLUMNS[key].map((c) => c.header), ...rows.map((row) => STAFF_COLUMNS[key].map((c) => row[c.key] ?? null))],
});
type Rows = Partial<Record<StaffSheet, Record<string, Cell>[]>>;
const read = (rows: Rows) => readStaff((Object.keys(rows) as StaffSheet[]).map((key) => sheet(key, rows[key]!)));
const plan = (rows: Rows, current: Partial<CurrentStaff> = {}) => planStaff(read(rows), { ...NOTHING, ...current }, TODAY, WARNING);
const errorsOf = (rows: Rows, current: Partial<CurrentStaff> = {}) => plan(rows, current).errors.map(staffProblemText);

describe("the staff workbook", () => {
  it("fits the template of the repository, whose sample rows are left out", () => {
    const { sheets, problems } = readStaff(gridsOf(new Uint8Array(readFileSync("docs/sablonok/szemelyzet.xlsx")))!);
    expect(problems).toEqual([]);
    expect(Object.values(sheets).flat()).toEqual([]);
  });

  it("reads days and times as Excel keeps them and as they are written", () => {
    expect(["46357", "2026-12-01", "2026. 12. 1.", "2026.12.01"].map(parseDay)).toEqual(Array(4).fill("2026-12-01"));
    expect(["2026-02-30", "tegnap", "12", "2026-12"].map(parseDay)).toEqual([null, null, null, null]);
    expect(["0.375", "09:00", "9:00", "0.2916666666666667", "24:00", "1", "0"].map(parseTime)).toEqual([540, 540, 540, 420, 0, 0, 0]);
    expect(["9", "25:00", "09:60", "reggel"].map(parseTime)).toEqual([null, null, null, null]);
  });

  it("tells every problem of a row with its place", () => {
    const { problems } = read({
      people: [{ code: "B-1" }, { code: "Á 1", employment: "Fél", cycleStart: "holnap" }],
      fixedDays: [{ person: "B-1", weekday: "hétfő", start: 0.25, end: "x" }],
    });
    expect(problems.map(staffProblemText)).toEqual([
      `Személyzet, 3. sor: ${fmt(e.personCode, { column: "Azonosító" })}`,
      `Személyzet, 3. sor: „Foglalkoztatás”: ezek közül választható: Teljes, Rész`,
      `Személyzet, 3. sor: ${fmt(e.day, { column: "Ciklus kezdete" })}`,
      `Fix beosztás, 2. sor: ${fmt(e.time, { column: "Vége" })}`,
    ]);
  });

  it("refuses what does not fit together", () => {
    const person = { code: "B-1" };
    expect(errorsOf({ people: [] })).toEqual([e.noPeople]);
    expect(errorsOf({ people: [person, { code: "b-1" }] })).toEqual([`Személyzet, 3. sor: ${fmt(e.duplicate, { name: "B-1" })}`]);
    expect(errorsOf({ people: [{ ...person, employment: "Teljes", weeklyHours: 30 }] })[0]).toContain(fmt(e.fullTimeHours, { hours: 40 }));
    expect(errorsOf({ people: [{ ...person, employment: "Rész" }] })[0]).toContain(fmt(e.partTimeHours, { hours: 40 }));
    expect(errorsOf({ people: [{ ...person, rhythm: "Fix", cycleStart: "2026-12-01" }] })[0]).toContain(e.cycleOnFixed);
    expect(errorsOf({ people: [{ ...person, team: "Kék" }, { code: "B-2" }] })[0]).toContain(e.teamMissing);
    expect(errorsOf({ people: [{ ...person, team: "Kék", leader: "igen" }, { code: "B-2", team: "Kék", leader: "igen" }] })[0]).toContain(fmt(e.twoLeaders, { team: "Kék" }));
    const day = { weekday: "Kedd", start: "08:00", end: "16:00" };
    expect(errorsOf({ people: [person], fixedDays: [{ person: "B-1", ...day }] })[0]).toContain(fmt(e.fixedOnCycle, { code: "B-1" }));
    expect(errorsOf({ people: [{ ...person, rhythm: "Fix" }], fixedDays: [{ person: "B-9", ...day }] })).toHaveLength(2);
    expect(errorsOf({ people: [person], records: [{ person: "B-1", qualification: "NINCS", completedOn: "2026-01-01" }] })[0]).toContain(fmt(e.unknownQualification, { code: "NINCS" }));
    const qualifications = [{ code: "HDS", name: "HDS", validityMonths: 24 }];
    expect(errorsOf({ people: [person], qualifications, records: [{ person: "B-1", qualification: "hds", completedOn: addDays(TODAY, 1) }] })[0]).toContain(e.futureDay);
    expect(errorsOf({ people: [person], qualifications: [...qualifications, { code: "HDS2", name: "HDS" }] })[0]).toContain(fmt(e.qualificationName, { name: "HDS" }));
  });

  it("does not take over what is not invented", () => {
    const people = [{ code: "B-1", name: "Minta Béla", team: "Kék" }];
    expect(errorsOf({ people }, { realTeams: new Set(["Kék"]) })[0]).toContain(fmt(e.realTeam, { name: "Kék" }));
    expect(errorsOf({ people }, { realUsernames: new Set(["kit.b-1"]) })[0]).toContain(fmt(e.realUsername, { name: "kit.b-1" }));
    // The name of a real user is only told: the system cannot know who is meant.
    expect(plan({ people }, { realNames: new Set(["Minta Béla"]) }).warnings[0].message).toBe(fmt(t.warnings.name, { name: "Minta Béla" }));

    const real = { code: "HDS", name: "HDS kezelő", validityMonths: 12, invented: false };
    const kept = plan({ people, qualifications: [{ code: "HDS", name: "HDS", validityMonths: 24 }], records: [{ person: "B-1", qualification: "HDS", completedOn: "2026-06-30" }] }, { qualifications: [real] });
    expect(kept.plan!.qualifications).toEqual([]);
    expect(kept.plan!.records[0].validUntil).toBe("2027-06-30");
    expect(kept.warnings.map((x) => x.message)).toContain(fmt(t.warnings.realQualification, { code: "HDS" }));
  });

  it("keeps what is given, and works out the end of validity unless it is given", () => {
    const result = plan({
      people: [
        { code: "B-1", name: "Próba Bea", team: "Kék", leader: "igen", employment: "Rész", weeklyHours: 30, rhythm: "Fix", preference: "Nincs" },
        { code: "B-2", name: "Próba Ede", team: "Kék", cycleStart: 46357, preference: "Éjszakás" },
      ],
      fixedDays: [
        { person: "B-1", weekday: "Szerda", start: "22:00", end: "06:00" },
        { person: "B-1", weekday: "Hétfő", start: 0.375, end: 0.625 },
      ],
      qualifications: [{ code: "PRM", name: "Mozgáskorlátozott utasok", validityMonths: 24, training: "PRM képzés" }],
      records: [
        { person: "B-1", qualification: "PRM", completedOn: "2025-02-28" },
        { person: "B-2", qualification: "PRM", completedOn: "2025-02-28", validUntil: "2026-12-31" },
      ],
    });
    expect(result.warnings).toEqual([]);
    const [bea, ede] = result.plan!.members;
    expect(bea).toMatchObject({ leader: true, weeklyHours: 30, cycleStart: null, preference: null });
    expect(bea.fixedDays).toEqual([{ weekday: 1, start: 540, end: 900 }, { weekday: 3, start: 1320, end: 360 }]);
    expect(ede).toMatchObject({ leader: false, weeklyHours: 40, cycleStart: "2026-12-01", preference: "NIGHT", fixedDays: [] });
    expect(result.plan!.records.map((r) => [r.validUntil, r.validUntilManual])).toEqual([["2027-02-28", false], ["2026-12-31", true]]);
    expect(result.plan!.trainings.get("PRM")).toBe("PRM képzés");
  });
});

describe("what is left empty", () => {
  const people = Array.from({ length: 20 }, (_, i) => ({ code: `B-${i + 1}` }));

  it("is made up for the people of the workbook, nobody is added to them", () => {
    const { plan: made, errors } = plan({ people });
    expect(errors).toEqual([]);
    expect(made!.members.map((m) => m.code)).toEqual(people.map((p) => p.code));
    expect(new Set(made!.members.map((m) => m.name)).size).toBe(20);
    expect(new Set(made!.members.map((m) => m.team)).size).toBe(3);
    expect(made!.recordsFrom).toBe("generated");
  });

  it("stays as it was made when the workbook is loaded again", () => {
    const first = plan({ people }).plan!;
    const known = new Map(first.members.map((m) => [m.code, m]));
    const later = planStaff(read({ people: [...people.slice(1), { code: "B-99" }] }), { ...NOTHING, people: known }, addDays(TODAY, 3), WARNING).plan!;
    for (const m of later.members.filter((x) => x.code !== "B-99")) {
      const { name, team, cycleStart } = known.get(m.code)!;
      expect(m).toMatchObject({ name, team, cycleStart });
    }
  });

  it("gives a team a leader, and says so when the teams were given", () => {
    const { plan: made, warnings } = plan({ people: [{ code: "B-1", team: "Kék" }, { code: "B-2", team: "Kék" }] });
    expect(made!.members.map((m) => m.leader)).toEqual([true, false]);
    expect(warnings.map((x) => x.message)).toEqual([fmt(t.warnings.noLeader, { team: "Kék", code: "B-1" })]);
  });
});

describe("a whole made-up staff", () => {
  const { plan: made, errors, warnings } = planStaff(inventedPeople(), NOTHING, TODAY, WARNING);
  const { members, records, qualifications } = made!;

  it("has the owner's numbers and one leader in each team", () => {
    expect([errors, warnings]).toEqual([[], []]);
    expect(members).toHaveLength(STAFF_SIZE);
    const teams = Map.groupBy(members, (m) => m.team);
    expect(teams.size).toBe(8);
    for (const team of teams.values()) {
      expect(team.length).toBeGreaterThanOrEqual(7);
      expect(team.filter((m) => m.leader)).toHaveLength(1);
    }
  });

  it("has invented names only, none of a real user", () => {
    expect(new Set(members.map((m) => m.name)).size).toBe(STAFF_SIZE);
    for (const m of members) expect(FAMILY_NAMES as readonly string[]).toContain(m.name.split(" ")[0]);
    const taken = members[0].name;
    const again = planStaff(inventedPeople(), { ...NOTHING, realNames: new Set([taken]) }, TODAY, WARNING).plan!;
    expect(again.members.map((m) => m.name)).not.toContain(taken);
  });

  it("is mostly full time in the 3-2 rhythm, with a few of the others", () => {
    const share = (is: (m: (typeof members)[number]) => boolean) => members.filter(is).length / members.length;
    for (const few of [share((m) => m.employment === "PART_TIME"), share((m) => m.rhythm === "FIXED")]) {
      expect(few).toBeGreaterThan(0);
      expect(few).toBeLessThan(0.25);
    }
    expect(share((m) => m.preference === null)).toBeGreaterThan(0);
    expect(new Set(members.map((m) => m.preference)).size).toBe(5);
  });

  it("has about as many people working on every day, whatever the size", () => {
    const spread = (people: typeof members) => {
      const cycling = people.filter((m) => m.cycleStart !== null);
      const counts = Array.from({ length: CYCLE_DAYS }, (_, i) => cycling.filter((m) => worksOn(m.cycleStart!, addDays("2027-03-01", i))).length);
      return Math.max(...counts) - Math.min(...counts);
    };
    expect(spread(members)).toBeLessThanOrEqual(1);
    for (let size = 1; size <= 80; size++) expect(spread(planStaff(inventedPeople(size), NOTHING, TODAY, WARNING).plan!.members)).toBeLessThanOrEqual(1);
  });

  it("holds the qualifications in about the planned shares", () => {
    const pairs = members.length * qualifications.length;
    const count = (status: string) => records.filter((r) => statusOn(r, TODAY, WARNING) === status).length / pairs;
    expect(Math.abs(count("VALID") - STATUS_SHARES.VALID)).toBeLessThan(0.05);
    expect(Math.abs(count("EXPIRING") - STATUS_SHARES.EXPIRING)).toBeLessThan(0.04);
    expect(Math.abs(count("EXPIRED") - STATUS_SHARES.EXPIRED)).toBeLessThan(0.04);
    expect(Math.abs(1 - records.length / pairs - STATUS_SHARES.MISSING)).toBeLessThan(0.04);
    expect(records.every((r) => r.completedOn <= TODAY)).toBe(true);
  });

  it("gives a record only as valid as the qualification allows", () => {
    for (let i = 0; i < 300; i++) {
      for (const validityMonths of [1, 6, 24, null]) {
        const record = inventedRecord({ person: `X-${i}`, qualification: "PRM", validityMonths }, "2028-02-29", WARNING);
        if (!record) continue;
        expect(record.completedOn <= "2028-02-29").toBe(true);
        expect(record.validUntil === null).toBe(validityMonths === null);
      }
    }
  });
});
