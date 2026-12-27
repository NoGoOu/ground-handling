import type { Employment, ShiftPreference, WorkRhythm } from "@/generated/prisma/enums";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { choice, entries, number, text, yesNo, type Column } from "@/lib/sheets/columns";
import { readTables, type SheetGrid, type TableProblem } from "@/lib/sheets/read";
import { parseLocalDate } from "@/lib/time";

// The sheets of the staff workbook (docs/sablonok/szemelyzet.xlsx,
// docs/tervek/pi-teszt.md, "2. Kitalált személyzet"). Pure.

const t = messages.inventedStaff;
const h = t.headers;

export interface PersonRow {
  code: string;
  /** Empty cells of the name, the team and the cycle are made up. */
  name: string | null;
  team: string | null;
  leader: boolean;
  employment: Employment;
  weeklyHours: number | null;
  rhythm: WorkRhythm;
  cycleStart: string | null;
  preference: ShiftPreference | null;
  note: string | null;
}

export interface FixedDay {
  /** 1 is Monday. */
  weekday: number;
  /** Minutes from midnight; an end not after the start is on the next day. */
  start: number;
  end: number;
}

export interface FixedDayRow extends FixedDay {
  person: string;
}

export interface QualificationRow {
  code: string;
  name: string;
  /** Null: it does not expire. */
  validityMonths: number | null;
  training: string | null;
}

export interface RecordRow {
  person: string;
  qualification: string;
  completedOn: string;
  /** Null: counted from the validity of the qualification. */
  validUntil: string | null;
}

export interface StaffSheets {
  people: PersonRow[];
  fixedDays: FixedDayRow[];
  qualifications: QualificationRow[];
  records: RecordRow[];
}

export type StaffSheet = keyof StaffSheets;
export type StaffProblem = TableProblem<StaffSheet>;

export interface StaffRead {
  /** A sheet without rows is an empty list. */
  sheets: StaffSheets;
  problems: StaffProblem[];
  rowOf: ReadonlyMap<object, number>;
}

const DAY_MS = 86_400_000;
/** Day 0 of Excel's calendar. */
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
/** 1954 to 2119: a number outside is not meant as a day. */
const EXCEL_DAYS = [20_000, 80_000] as const;
const DAY_MINUTES = 1440;

function parsed(key: string, header: string, parse: (text: string) => unknown, error: string, required = true): Column {
  return {
    ...text(key, header, { required }),
    read: (raw) => {
      if (!raw.trim()) return required ? { error: fmt(messages.ruleSheets.errors.required, { column: header }) } : { value: null };
      const value = parse(raw.trim());
      return value === null ? { error: fmt(error, { column: header }) } : { value };
    },
  };
}

/** A day as Excel stores it (a number), or written out. */
export function parseDay(raw: string): string | null {
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const days = Math.floor(Number(raw));
    return days >= EXCEL_DAYS[0] && days <= EXCEL_DAYS[1] ? new Date(EXCEL_EPOCH + days * DAY_MS).toISOString().slice(0, 10) : null;
  }
  const parts = /^(\d{4})[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})\.?$/.exec(raw);
  if (!parts) return null;
  const day = `${parts[1]}-${parts[2].padStart(2, "0")}-${parts[3].padStart(2, "0")}`;
  return parseLocalDate(day) ? day : null;
}

/** A time as Excel stores it (part of a day), or written out; minutes from midnight. */
export function parseTime(raw: string): number | null {
  const written = /^(\d{1,2}):(\d{2})(:00)?$/.exec(raw);
  const minutes = written ? (Number(written[2]) < 60 ? Number(written[1]) * 60 + Number(written[2]) : NaN) : Math.round(Number(raw) * DAY_MINUTES);
  // 24:00 is the midnight the day ends with.
  return minutes >= 0 && minutes <= DAY_MINUTES ? minutes % DAY_MINUTES : null;
}

const day = (key: string, header: string, required = true) => parsed(key, header, parseDay, t.errors.day, required);
const time = (key: string, header: string) => parsed(key, header, parseTime, t.errors.time);
const person = (key: string) => text(key, h.person, { max: 20, upper: true, check: [/^[A-Z0-9._-]+$/, t.errors.personCode] });
const qualification = (key: string, header: string) => text(key, header, { max: 12, upper: true, check: [/^[A-Z0-9-]+$/, t.errors.qualificationCode] });
const { NONE, ...preferences } = t.values.preference;

export const STAFF_COLUMNS: Record<StaffSheet, readonly Column[]> = {
  people: [
    person("code"),
    text("name", h.name, { required: false }),
    text("team", h.team, { max: 60, required: false }),
    yesNo("leader", h.leader, false),
    choice("employment", h.employment, entries(t.values.employment), "FULL_TIME"),
    number("weeklyHours", h.weeklyHours, 1, 48, null),
    choice("rhythm", h.rhythm, entries(t.values.rhythm), "THREE_TWO"),
    day("cycleStart", h.cycleStart, false),
    choice<ShiftPreference | null>("preference", h.preference, [...entries(preferences), [null, NONE]], null),
    text("note", h.note, { max: 500, required: false }),
  ],
  fixedDays: [
    person("person"),
    choice("weekday", h.weekday, t.values.weekdays.map((name, i) => [i + 1, name] as const)),
    time("start", h.start),
    time("end", h.end),
  ],
  qualifications: [
    qualification("code", h.qualification),
    text("name", h.name, { max: 80 }),
    number("validityMonths", h.validityMonths, 1, 600, null),
    text("training", h.training, { required: false }),
  ],
  records: [person("person"), qualification("qualification", h.recordQualification), day("completedOn", h.completedOn), day("validUntil", h.validUntil, false)],
};

export const STAFF_SHEETS = Object.keys(STAFF_COLUMNS) as StaffSheet[];
const TABLES = STAFF_SHEETS.map((key) => ({ key, name: t.sheets[key], columns: STAFF_COLUMNS[key] }));

export function readStaff(grids: readonly SheetGrid[]): StaffRead {
  const { rows, problems, rowOf } = readTables(TABLES, grids);
  return { sheets: { people: [], fixedDays: [], qualifications: [], records: [], ...(rows as Partial<StaffSheets>) }, problems, rowOf };
}

export function staffProblemText({ sheet, row, message }: StaffProblem): string {
  if (sheet === null) return message;
  const texts = messages.ruleSheets;
  return fmt(row === null ? texts.problemNoRow : texts.problem, { sheet: t.sheets[sheet], row: row ?? 0, message });
}
