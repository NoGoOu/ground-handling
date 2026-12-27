// The limits of the Hungarian Labour Code (docs/tervek/beosztas-keszito.md,
// "Munkajogi keretek"), all in this one place, so a change of the law is one
// change here. Minutes, hours and days as named. Checked against the text in
// force on 14 November 2026; to be checked again every year.

export const LABOUR = {
  /** Mt. 99. § (1)–(2) a): the daily working time; part-time may be shorter. */
  minDailyMinutes: 4 * 60,
  maxDailyMinutes: 12 * 60,
  /** Mt. 99. § (2) b): in the average of the frame. */
  maxWeeklyMinutes: 48 * 60,
  /** Mt. 104. §: the daily rest, and what a multi-shift operation allows. */
  dailyRestMinutes: 11 * 60,
  reducedDailyRestMinutes: 8 * 60,
  twoRestsMinutes: 22 * 60,
  /** Mt. 105. § (1): rest days for every seven days, in the average of the frame. */
  weeklyRestDays: 2,
  /** Mt. 105. § (2). */
  maxConsecutiveDays: 6,
  /** Mt. 105. §: Sundays off in a month. */
  minFreeSundays: 1,
  /** Mt. 103. §: over `breakAfter` a break, over `extraBreakAfter` some more; when the first one may start. */
  breakMinutes: 20,
  breakAfterMinutes: 6 * 60,
  extraBreakMinutes: 25,
  extraBreakAfterMinutes: 9 * 60,
  breakEarliestMinutes: 3 * 60,
  breakLatestMinutes: 6 * 60,
  /** Mt. 97. § (4)–(5): telling the roster, and changing it. */
  publishAheadHours: 168,
  changeAheadHours: 96,
  /** Mt. 122. § (2): the workdays of a year given when the worker asks, in at most this many parts, asked this many days ahead. */
  ownLeaveDays: 7,
  ownLeaveParts: 2,
  leaveNoticeDays: 15,
  /** Mt. 94. §: the longest frame in months. */
  maxFrameMonths: 4,
  /** A full-time working day and week. */
  fullDayMinutes: 8 * 60,
  fullWeekHours: 40,
} as const;
