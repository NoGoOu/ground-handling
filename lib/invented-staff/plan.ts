import type { Employment, ShiftPreference, WorkRhythm } from "@/generated/prisma/enums";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { defaultValidUntil } from "@/lib/qualifications";
import { fillCycles, fillNames, fillTeams, FULL_TIME_HOURS, inventedQualifications, inventedRecord, officeWeek } from "./generate";
import { STAFF_SHEETS, type FixedDay, type QualificationRow, type StaffProblem, type StaffRead, type StaffSheet } from "./sheets";

// What the staff will be: the workbook checked, and what it leaves empty made
// up (docs/tervek/pi-teszt.md, "2. Kitalált személyzet"). Pure.

const t = messages.inventedStaff;
const e = t.errors;
const w = t.warnings;

export interface StaffMember {
  code: string;
  name: string;
  team: string;
  leader: boolean;
  employment: Employment;
  weeklyHours: number;
  rhythm: WorkRhythm;
  /** Null with a fixed week. */
  cycleStart: string | null;
  /** Empty with a cycle. */
  fixedDays: FixedDay[];
  preference: ShiftPreference | null;
  note: string | null;
}

export interface StaffRecord {
  person: string;
  qualification: string;
  completedOn: string;
  validUntil: string | null;
  validUntilManual: boolean;
}

export interface StaffPlan {
  members: StaffMember[];
  /** To make or to update; the ones the system has on its own are not here. */
  qualifications: QualificationRow[];
  /** The training that gives each qualification of the records, by code; null: whichever there is. */
  trainings: Map<string, string | null>;
  records: StaffRecord[];
  /** From the workbook, or made up. */
  recordsFrom: "file" | "generated";
}

/** What the system has now. */
export interface CurrentStaff {
  /** The invented people by code; the made-up values stay as they are. */
  people: ReadonlyMap<string, { name: string; team: string | null; leader: boolean; cycleStart: string | null }>;
  /** Of everyone else. */
  realNames: ReadonlySet<string>;
  realUsernames: ReadonlySet<string>;
  realTeams: ReadonlySet<string>;
  qualifications: readonly { code: string; name: string; validityMonths: number | null; invented: boolean }[];
  trainings: readonly { name: string; qualification: string | null }[];
}

/** The invented people sign in with nothing; the user name only tells who they are. */
export const USERNAME_PREFIX = "kit.";
export const usernameOf = (code: string) => USERNAME_PREFIX + code.toLowerCase();

/** In the order of the workbook. */
const inOrder = (a: StaffProblem, b: StaffProblem) => (a.sheet && b.sheet ? STAFF_SHEETS.indexOf(a.sheet) - STAFF_SHEETS.indexOf(b.sheet) : 0) || (a.row ?? 0) - (b.row ?? 0);

export interface PlanResult {
  /** With an error nothing may be written. */
  errors: StaffProblem[];
  warnings: StaffProblem[];
  /** Null with an error. */
  plan: StaffPlan | null;
}

export function planStaff(read: StaffRead, current: CurrentStaff, today: string, warningDays: number): PlanResult {
  const { people, fixedDays, qualifications, records } = read.sheets;
  const errors = [...read.problems];
  const warnings: StaffProblem[] = [];
  const problem = (sheet: StaffSheet, row: object, message: string): StaffProblem => ({ sheet, row: read.rowOf.get(row) ?? null, message });
  const error = (sheet: StaffSheet, row: object, message: string) => errors.push(problem(sheet, row, message));
  const warn = (sheet: StaffSheet, row: object, message: string) => warnings.push(problem(sheet, row, message));
  const once = <T extends object>(sheet: StaffSheet, rows: readonly T[], nameOf: (row: T) => string) => {
    const seen = new Set<string>();
    for (const row of rows) {
      const name = nameOf(row);
      if (seen.has(name)) error(sheet, row, fmt(e.duplicate, { name }));
      seen.add(name);
    }
    return seen;
  };
  // A row that could not be read is told by itself; what refers to it is not.
  const badRows = (sheet: StaffSheet) => read.problems.some((p) => p.sheet === sheet || p.sheet === null);

  // The people.
  if (people.length === 0 && !badRows("people")) errors.push({ sheet: null, row: null, message: e.noPeople });
  const codes = once("people", people, (p) => p.code);
  const byCode = new Map(people.map((p) => [p.code, p]));
  const anyTeam = people.some((p) => p.team !== null);
  const leaders = new Map<string, string>();
  const names = new Set<string>();
  for (const p of people) {
    if (current.realUsernames.has(usernameOf(p.code))) error("people", p, fmt(e.realUsername, { name: usernameOf(p.code) }));
    if (p.employment === "FULL_TIME" && p.weeklyHours !== null && p.weeklyHours !== FULL_TIME_HOURS) error("people", p, fmt(e.fullTimeHours, { hours: FULL_TIME_HOURS }));
    if (p.employment === "PART_TIME" && (p.weeklyHours === null || p.weeklyHours >= FULL_TIME_HOURS)) error("people", p, fmt(e.partTimeHours, { hours: FULL_TIME_HOURS }));
    if (p.rhythm === "FIXED" && p.cycleStart !== null) error("people", p, e.cycleOnFixed);
    if (p.team === null && anyTeam) error("people", p, e.teamMissing);
    if (p.team !== null && current.realTeams.has(p.team)) error("people", p, fmt(e.realTeam, { name: p.team }));
    if (p.leader && p.team === null && !anyTeam) error("people", p, e.leaderWithoutTeam);
    if (p.leader && p.team !== null) {
      if (leaders.has(p.team)) error("people", p, fmt(e.twoLeaders, { team: p.team }));
      leaders.set(p.team, p.code);
    }
    if (p.name !== null) {
      if (current.realNames.has(p.name)) warn("people", p, fmt(w.name, { name: p.name }));
      if (names.has(p.name)) warn("people", p, fmt(w.sameName, { name: p.name }));
      names.add(p.name);
    }
  }

  // The fixed weeks.
  once("fixedDays", fixedDays, (d) => `${d.person} · ${t.values.weekdays[d.weekday - 1]}`);
  for (const d of fixedDays) {
    if (d.start === d.end) error("fixedDays", d, e.sameTime);
    if (!codes.has(d.person)) {
      if (!badRows("people")) error("fixedDays", d, fmt(e.unknownPerson, { code: d.person }));
    } else if (byCode.get(d.person)!.rhythm !== "FIXED") error("fixedDays", d, fmt(e.fixedOnCycle, { code: d.person }));
  }
  if (fixedDays.length > 0) {
    const has = new Set(fixedDays.map((d) => d.person));
    for (const p of people) if (p.rhythm === "FIXED" && !has.has(p.code) && !badRows("fixedDays")) error("people", p, e.noFixedDays);
  }

  // The qualifications: the ones of the system stay as they are.
  const catalog = qualifications.length > 0 || records.length > 0 || badRows("qualifications") ? qualifications : inventedQualifications();
  once("qualifications", catalog, (q) => q.code);
  const real = new Map(current.qualifications.filter((q) => !q.invented).map((q) => [q.code, q]));
  const trainingName = (q: QualificationRow) => q.training ?? fmt(t.generated.training, { name: q.name });
  const newNames = new Map<string, string>();
  const newTrainings = new Map<string, string>();
  for (const q of catalog) {
    const own = real.get(q.code);
    if (own && (own.name !== q.name || own.validityMonths !== q.validityMonths) && qualifications.length > 0) warn("qualifications", q, fmt(w.realQualification, { code: q.code }));
    const sameName = !own && (newNames.has(q.name) || current.qualifications.some((c) => c.name === q.name && c.code !== q.code));
    if (sameName) error("qualifications", q, fmt(e.qualificationName, { name: q.name }));
    newNames.set(q.name, q.code);
    if (own && q.training === null) continue;
    const training = trainingName(q);
    const taken = current.trainings.find((c) => c.name === training);
    if (newTrainings.has(training) || (taken && taken.qualification !== q.code)) error("qualifications", q, fmt(e.trainingName, { name: training }));
    newTrainings.set(training, q.code);
  }

  // The records.
  const months = new Map(current.qualifications.map((q) => [q.code, q.validityMonths]));
  for (const q of catalog) if (!real.has(q.code)) months.set(q.code, q.validityMonths);
  once("records", records, (r) => `${r.person} · ${r.qualification}`);
  for (const r of records) {
    if (!codes.has(r.person) && !badRows("people")) error("records", r, fmt(e.unknownPerson, { code: r.person }));
    if (!months.has(r.qualification) && !badRows("qualifications")) error("records", r, fmt(e.unknownQualification, { code: r.qualification }));
    if (r.completedOn > today) error("records", r, e.futureDay);
    if (r.validUntil !== null && r.validUntil < r.completedOn) error("records", r, e.validBeforeDay);
  }
  if (errors.length > 0) return { errors: errors.sort(inOrder), warnings, plan: null };

  // What is left empty.
  const nameOf = fillNames(people, current);
  const teamOf = fillTeams(people, current);
  const cycleOf = fillCycles(people, current, today);
  for (const p of people) {
    const team = teamOf.get(p.code)!;
    if (leaders.has(team)) continue;
    const members = people.filter((x) => teamOf.get(x.code) === team);
    const leader = members.find((x) => current.people.get(x.code)?.leader && current.people.get(x.code)?.team === team) ?? members[0];
    leaders.set(team, leader.code);
    if (anyTeam) warn("people", leader, fmt(w.noLeader, { team, code: leader.code }));
  }
  const members = people.map((p): StaffMember => {
    const weeklyHours = p.weeklyHours ?? FULL_TIME_HOURS;
    const own = fixedDays.filter((d) => d.person === p.code).map(({ weekday, start, end }) => ({ weekday, start, end }));
    return {
      code: p.code,
      name: nameOf.get(p.code)!,
      team: teamOf.get(p.code)!,
      leader: leaders.get(teamOf.get(p.code)!) === p.code,
      employment: p.employment,
      weeklyHours,
      rhythm: p.rhythm,
      cycleStart: p.rhythm === "FIXED" ? null : cycleOf.get(p.code)!,
      fixedDays: p.rhythm !== "FIXED" ? [] : own.length > 0 ? own.sort((a, b) => a.weekday - b.weekday) : officeWeek(weeklyHours),
      preference: p.preference,
      note: p.note,
    };
  });

  const trainings = new Map<string, string | null>(catalog.map((q) => [q.code, real.has(q.code) && q.training === null ? null : trainingName(q)]));
  for (const r of records) if (!trainings.has(r.qualification)) trainings.set(r.qualification, null);
  return {
    errors,
    warnings,
    plan: {
      members,
      qualifications: catalog.filter((q) => !real.has(q.code)),
      trainings,
      recordsFrom: records.length > 0 ? "file" : "generated",
      records:
        records.length > 0
          ? records.map((r) => ({
              person: r.person,
              qualification: r.qualification,
              completedOn: r.completedOn,
              validUntil: r.validUntil ?? defaultValidUntil(r.completedOn, months.get(r.qualification)!),
              validUntilManual: r.validUntil !== null,
            }))
          : members.flatMap((m) =>
              catalog.flatMap((q) => inventedRecord({ person: m.code, qualification: q.code, validityMonths: months.get(q.code)! }, today, warningDays) ?? []),
            ),
    },
  };
}
