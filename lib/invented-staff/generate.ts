import type { ShiftPreference } from "@/generated/prisma/enums";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { addMonths, daysBetween, defaultValidUntil, type QualificationStatus } from "@/lib/qualifications";
import { addDays } from "@/lib/time";
import type { CurrentStaff, StaffRecord } from "./plan";
import { between, randomOf } from "./random";
import type { FixedDay, PersonRow, QualificationRow, StaffRead } from "./sheets";

// What the staff workbook leaves empty, made up (docs/tervek/pi-teszt.md,
// "2. Kitalált személyzet"). The same input gives the same people. Pure.

const t = messages.inventedStaff;

/** The owner's numbers: 63 agents in 8 groups. */
export const STAFF_SIZE = 63;
export const TEAM_SIZE = 8;
export const FULL_TIME_HOURS = 40;
/** Three working days and two days off. */
export const CYCLE_DAYS = 5;
export const CYCLE_WORK_DAYS = 3;

/** Words of an airport for family names, so that no real person can be meant. */
export const FAMILY_NAMES = [
  "Szélzsák", "Kifutó", "Légcsavar", "Futómű", "Rámpa", "Poggyász", "Horizont", "Jetsugár", "Vezérsík", "Csűrőlap",
  "Hangár", "Gurulóút", "Vontató", "Targonca", "Rakodó", "Fékpofa", "Radar", "Torony", "Utashíd", "Tartály",
  "Magasság", "Hátszél", "Tolóerő", "Fékszárny",
] as const;
export const GIVEN_NAMES = [
  "Anna", "Bence", "Csilla", "Dániel", "Emese", "Ferenc", "Gréta", "Hunor", "Ilona", "János", "Kata", "Levente",
  "Márta", "Norbert", "Orsolya", "Pál", "Réka", "Sándor", "Tímea", "Ubul", "Vera", "Zalán", "Zsófia", "Ábel",
] as const;

const SHARE_PART_TIME = 0.12;
const SHARE_FIXED = 0.1;
const PREFERENCES: readonly (ShiftPreference | null)[] = ["MORNING", "MORNING", "DAYTIME", "AFTERNOON", "AFTERNOON", "NIGHT", "NIGHT", null, null, null];

/** Without a workbook: people with their settings; the rest is filled in as for a workbook. */
export function inventedPeople(size: number = STAFF_SIZE): StaffRead {
  const people = Array.from({ length: size }, (_, i): PersonRow => {
    const code = `K-${String(i + 1).padStart(3, "0")}`;
    const random = randomOf(`person ${code}`);
    const partTime = random() < SHARE_PART_TIME;
    const fixed = random() < SHARE_FIXED;
    return {
      code,
      name: null,
      team: null,
      leader: false,
      employment: partTime ? "PART_TIME" : "FULL_TIME",
      weeklyHours: partTime ? (random() < 0.5 ? 30 : 20) : null,
      rhythm: fixed ? "FIXED" : "THREE_TWO",
      cycleStart: null,
      preference: fixed ? null : PREFERENCES[between(random, 0, PREFERENCES.length - 1)],
      note: null,
    };
  });
  return { sheets: { people, fixedDays: [], qualifications: [], records: [] }, problems: [], rowOf: new Map() };
}

/** Monday to Friday from 08:00, for as long as the weekly hours make it. */
export function officeWeek(weeklyHours: number): FixedDay[] {
  const start = 8 * 60;
  const end = start + Math.round((weeklyHours * 60) / 5);
  return [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start, end }));
}

type Known = Pick<CurrentStaff, "people" | "realNames" | "realTeams">;

export function fillNames(people: readonly PersonRow[], current: Known): Map<string, string> {
  const names = new Map<string, string>();
  const taken = new Set([...current.realNames, ...people.flatMap((p) => p.name ?? [])]);
  const keep = (code: string, name: string) => {
    names.set(code, name);
    taken.add(name);
  };
  for (const p of people) if (p.name !== null) names.set(p.code, p.name);
  for (const p of people) {
    const old = current.people.get(p.code)?.name;
    if (p.name === null && old && !taken.has(old)) keep(p.code, old);
  }
  const all = FAMILY_NAMES.length * GIVEN_NAMES.length;
  for (const p of people) {
    if (names.has(p.code)) continue;
    const first = between(randomOf(`name ${p.code}`), 0, all - 1);
    for (let i = 0; ; i++) {
      const at = (first + i) % all;
      const name = `${FAMILY_NAMES[Math.floor(at / GIVEN_NAMES.length)]} ${GIVEN_NAMES[at % GIVEN_NAMES.length]}`;
      // With every name taken a number tells them apart.
      const free = i < all ? name : `${name} ${Math.floor(i / all) + 1}`;
      if (taken.has(free)) continue;
      keep(p.code, free);
      break;
    }
  }
  return names;
}

/** The given teams; when nobody has one, teams of about the same size. */
export function fillTeams(people: readonly PersonRow[], current: Known): Map<string, string> {
  if (people.some((p) => p.team !== null)) return new Map(people.map((p) => [p.code, p.team!]));
  const count = Math.max(1, Math.ceil(people.length / TEAM_SIZE));
  const sizes = new Map(Array.from({ length: count }, (_, i) => [teamName(i), 0]));
  const teams = new Map<string, string>();
  const put = (code: string, team: string) => {
    teams.set(code, team);
    sizes.set(team, sizes.get(team)! + 1);
  };
  for (const p of people) {
    const old = current.people.get(p.code)?.team;
    if (old && (sizes.get(old) ?? TEAM_SIZE) < TEAM_SIZE) put(p.code, old);
  }
  for (const p of people) if (!teams.has(p.code)) put(p.code, [...sizes].reduce((a, b) => (b[1] < a[1] ? b : a))[0]);
  return teams;
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const teamName = (i: number) =>
  fmt(t.generated.team, { letter: LETTERS[i % LETTERS.length] + (i < LETTERS.length ? "" : String(Math.floor(i / LETTERS.length) + 1)) });

/** The day of the cycle (0 is the first working day) that a person is on. */
export const cycleDay = (cycleStart: string, day: string) => (((daysBetween(cycleStart, day) % CYCLE_DAYS) + CYCLE_DAYS) % CYCLE_DAYS);
export const worksOn = (cycleStart: string, day: string) => cycleDay(cycleStart, day) < CYCLE_WORK_DAYS;

/** The empty cycle starts, so that about as many people work on every day; those with the same preference are spread too. */
export function fillCycles(people: readonly PersonRow[], current: Known, today: string): Map<string, string> {
  const starts = Array.from({ length: CYCLE_DAYS }, (_, i) => addDays(today, i));
  /** People by the day of the cycle they are on, and people at work by day. */
  const begun = starts.map(() => 0);
  const load = starts.map(() => 0);
  const cycles = new Map<string, string>();
  const put = (code: string, start: string) => {
    cycles.set(code, start);
    begun[cycleDay(today, start)]++;
    starts.forEach((day, i) => (load[i] += worksOn(start, day) ? 1 : 0));
  };
  const cycling = people.filter((p) => p.rhythm === "THREE_TWO");
  for (const p of cycling) {
    const known = p.cycleStart ?? current.people.get(p.code)?.cycleStart;
    if (known) put(p.code, known);
  }
  /** How uneven the days would be with one more person. */
  const uneven = (start: string) => starts.reduce((sum, day, i) => sum + (load[i] + (worksOn(start, day) ? 1 : 0)) ** 2, 0);
  const better = (a: string, b: string) => begun[cycleDay(today, a)] - begun[cycleDay(today, b)] || uneven(a) - uneven(b);
  const rest = cycling.filter((p) => !cycles.has(p.code)).sort((a, b) => (a.preference ?? "").localeCompare(b.preference ?? ""));
  for (const p of rest) put(p.code, starts.reduce((best, start) => (better(start, best) < 0 ? start : best)));
  return cycles;
}

const INVENTED_VALIDITY_MONTHS = 24;

export function inventedQualifications(): QualificationRow[] {
  return Object.entries(t.generated.qualifications).map(([code, name]) => ({ code, name, validityMonths: INVENTED_VALIDITY_MONTHS, training: null }));
}

/** How the generated qualifications stand, in shares of 1 (placeholders). */
export const STATUS_SHARES: Record<QualificationStatus, number> = { VALID: 0.8, EXPIRING: 0.08, EXPIRED: 0.06, MISSING: 0.06 };
/** Addition of months at the end of a month may take this many days. */
const MONTH_END = 3;

/** One qualification of a person; null when it is missing. One that does not expire is valid or missing. */
export function inventedRecord(
  { person, qualification, validityMonths }: { person: string; qualification: string; validityMonths: number | null },
  today: string,
  warningDays: number,
): StaffRecord | null {
  const random = randomOf(`record ${person} ${qualification}`);
  let draw = random();
  let status: QualificationStatus = "VALID";
  for (const [key, share] of Object.entries(STATUS_SHARES) as [QualificationStatus, number][]) {
    status = key;
    if (draw < share) break;
    draw -= share;
  }
  if (status === "MISSING") return null;
  if (validityMonths === null) {
    return { person, qualification, completedOn: addDays(today, -between(random, 1, 1000)), validUntil: null, validUntilManual: false };
  }
  const longest = daysBetween(today, addMonths(today, validityMonths)) - MONTH_END;
  const shortest = Math.min(warningDays + MONTH_END + 1, longest);
  const left =
    status === "EXPIRED" ? -between(random, 1, 60) : status === "EXPIRING" ? between(random, Math.min(MONTH_END, warningDays), warningDays) : between(random, shortest, longest);
  const completedOn = addMonths(addDays(today, left), -validityMonths);
  return { person, qualification, completedOn, validUntil: defaultValidUntil(completedOn, validityMonths), validUntilManual: false };
}
