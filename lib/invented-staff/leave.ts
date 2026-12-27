import { addMonths, daysBetween } from "@/lib/qualifications";
import { addDays } from "@/lib/time";
import { between, randomOf } from "./random";

// Leave the simulation asks for in the name of the invented staff
// (docs/tervek/pi-teszt.md, "2. Kitalált személyzet"). A person's month always
// comes out the same, whenever it is made. Every number is a placeholder. Pure.

export interface Leave {
  firstDay: string;
  /** Included. */
  lastDay: string;
  approved: boolean;
}

/** Days per person and month, on the average of a year. */
export const LEAVE_DAYS_PER_MONTH = 2;
export const APPROVED_SHARE = 0.9;
/** How much more leave a month has than the average, by month number; the other months share what is left of the year. */
const BUSY_MONTHS: Readonly<Record<number, number>> = { 6: 1.5, 7: 2, 8: 2, 12: 1.75 };
const busy = Object.values(BUSY_MONTHS);
const QUIET_MONTH = (12 - busy.reduce((a, b) => a + b, 0)) / (12 - busy.length);

/** One or two weeks at once; the rest is one to three days. */
const LONG = { min: 7, max: 14, chance: 0.05 };
const SHORT = { min: 1, max: 3, tries: 2 };
const middle = ({ min, max }: { min: number; max: number }) => (min + max) / 2;
/** The chance of each short leave, so that the average comes out. */
const SHORT_CHANCE = (LEAVE_DAYS_PER_MONTH - LONG.chance * middle(LONG)) / (SHORT.tries * middle(SHORT));

export const monthFactor = (month: number) => BUSY_MONTHS[month] ?? QUIET_MONTH;

/** A person's leave in a month ("YYYY-MM"); none overlaps or touches another, and none leaves the month. */
export function leaveOfMonth(code: string, month: string): Leave[] {
  const random = randomOf(`leave ${code} ${month}`);
  const first = `${month}-01`;
  const days = daysBetween(first, addMonths(first, 1));
  const factor = monthFactor(Number(month.slice(5)));
  const lengths = [
    ...(random() < LONG.chance * factor ? [between(random, LONG.min, LONG.max)] : []),
    ...Array.from({ length: SHORT.tries }, () => (random() < SHORT_CHANCE * factor ? between(random, SHORT.min, SHORT.max) : 0)).filter((n) => n > 0),
  ];
  const leave: Leave[] = [];
  for (const length of lengths) {
    const approved = random() < APPROVED_SHARE;
    const free = Array.from({ length: days - length + 1 }, (_, i) => ({ firstDay: addDays(first, i), lastDay: addDays(first, i + length - 1) })).filter((x) =>
      leave.every((other) => x.lastDay < addDays(other.firstDay, -1) || x.firstDay > addDays(other.lastDay, 1)),
    );
    leave.push({ ...free[between(random, 0, free.length - 1)], approved });
  }
  return leave.sort((a, b) => a.firstDay.localeCompare(b.firstDay));
}

/** How many months ahead leave is made: the roster is made for the next month (docs/tervek/beosztas-keszito.md, "A beosztás elkészítése"). */
export const LEAVE_MONTHS = 3;

/** The months after the one of the day. */
export function leaveMonths(today: string, count: number = LEAVE_MONTHS): string[] {
  const first = `${today.slice(0, 7)}-01`;
  return Array.from({ length: count }, (_, i) => addMonths(first, i + 1).slice(0, 7));
}
