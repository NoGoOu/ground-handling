// The values of the dispatcher (docs/tervek/pi-teszt.md, "3. Automatikus
// kiosztó"); most are placeholders (docs/nyitott-kerdesek.md, "Helyőrző
// értékek"). Percentages are whole numbers.

export const DISPATCH = {
  /** The daily run, and the start of the day it works on: Budapest time. */
  dayStartHour: 3,
  /** Between two rounds during the day. */
  roundMinutes: 5,
  /** During the day only a difference of at least this many percentage points is evened out. */
  balanceSpread: 15,
  /** A part starting sooner is not moved for balance. */
  balanceLeadMinutes: 30,
  /** A shift covered more than this is overloaded, less than that idle. */
  overloadedPercent: 90,
  idlePercent: 30,
} as const;
