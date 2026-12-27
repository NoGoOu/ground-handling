import { Prisma } from "@/generated/prisma/client";
import { reevaluateUpcoming } from "@/lib/data/task-rules";
import { deleteStoredFile } from "@/lib/data/training-files";
import { dayText, dayValue, qualificationRecords } from "@/lib/data/training";
import { prisma } from "@/lib/db";
import { leaveMonths, leaveOfMonth } from "@/lib/invented-staff/leave";
import { planStaff, usernameOf, USERNAME_PREFIX, type CurrentStaff, type StaffMember, type StaffPlan } from "@/lib/invented-staff/plan";
import type { StaffProblem, StaffRead } from "@/lib/invented-staff/sheets";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { AGENT_ROLE, BUILT_IN_ADMIN_ROLE } from "@/lib/permissions";
import { agentQualifications, type QualificationStatus } from "@/lib/qualifications";
import { BUD_STATION_ID } from "@/lib/stations";
import { getSettings } from "@/lib/settings";

// The database side of the invented staff (docs/tervek/pi-teszt.md, "2.
// Kitalált személyzet"), for scripts/invented-staff.ts. Never in production:
// the script refuses there.

type Tx = Prisma.TransactionClient;
const t = messages.inventedStaff;
/** The records this command made carry one of these notes; any other record of a person stays as it is. */
const OWN_NOTES: readonly string[] = [t.generated.recordNote, t.generated.fileNote];
const TIMEOUT = 120_000;

const codeOf = (username: string) => username.slice(USERNAME_PREFIX.length).toUpperCase();
const dayOrNull = (day: string | null) => (day === null ? null : dayValue(day));
const textOrNull = (date: Date | null | undefined) => (date ? dayText(date) : null);

/** Agents who are not invented; an admin stays able to sign in even as a member of a team. */
const OTHER_AGENTS: Prisma.UserWhereInput = {
  invented: false,
  active: true,
  teamId: { not: null },
  roles: { none: { role: { name: BUILT_IN_ADMIN_ROLE, builtIn: true } } },
};

async function loadCurrent(): Promise<CurrentStaff> {
  const [users, teams, qualifications, trainings] = await Promise.all([
    prisma.user.findMany({
      select: { username: true, name: true, invented: true, team: { select: { name: true, leader: { select: { username: true } } } }, workSettings: { select: { cycleStart: true } } },
    }),
    prisma.team.findMany({ where: { invented: false }, select: { name: true } }),
    prisma.qualification.findMany({ select: { code: true, name: true, validityMonths: true, invented: true } }),
    prisma.training.findMany({ select: { name: true, qualification: { select: { code: true } } } }),
  ]);
  const real = users.filter((u) => !u.invented);
  return {
    people: new Map(
      users
        .filter((u) => u.invented)
        .map((u) => [
          codeOf(u.username),
          { name: u.name, team: u.team?.name ?? null, leader: u.team?.leader.username === u.username, cycleStart: textOrNull(u.workSettings?.cycleStart) },
        ]),
    ),
    realNames: new Set(real.map((u) => u.name)),
    realUsernames: new Set(real.map((u) => u.username)),
    realTeams: new Set(teams.map((team) => team.name)),
    qualifications,
    trainings: trainings.map((training) => ({ name: training.name, qualification: training.qualification?.code ?? null })),
  };
}

export interface StaffCounts {
  people: { created: number; changed: number; unchanged: number; deactivated: number };
  paused: number;
  teams: { created: number; total: number };
  qualifications: { created: number; deactivated: number; total: number };
  records: { created: number; removed: number };
  states: Record<QualificationStatus, number>;
  leaves: { created: number; from: string; to: string };
}

export type StaffOutcome = { errors: StaffProblem[]; warnings: StaffProblem[]; counts: StaffCounts | null };

/** Whether people are loaded whom the given staff does not have: a made-up staff is never put beside them. */
export async function hasOtherStaff(read: StaffRead): Promise<boolean> {
  const other = await prisma.user.count({ where: { invented: true, active: true, username: { notIn: read.sheets.people.map((p) => usernameOf(p.code)) } } });
  return other > 0;
}

class DryRun extends Error {}

/** Loads the staff; without write everything happens but is taken back, so the counts are the real ones. */
export async function loadStaff(read: StaffRead, options: { userId: string; today: string; write: boolean }): Promise<StaffOutcome> {
  const { expiryWarningDays } = await getSettings();
  const { errors, warnings, plan } = planStaff(read, await loadCurrent(), options.today, expiryWarningDays);
  if (!plan) return { errors, warnings, counts: null };
  const counts = await inTransaction(options.write, (tx) => writeStaff(tx, plan, options.userId, options.today, expiryWarningDays));
  // A rule may depend on the qualifications of the agent (docs/spec/feladat-szabalyok.md, "Kiértékelés").
  if (options.write) await reevaluateUpcoming();
  return { errors, warnings, counts };
}

/** Without write everything is done and then taken back. */
async function inTransaction<T>(write: boolean, work: (tx: Tx) => Promise<T>): Promise<T> {
  let done: { result: T } | null = null;
  try {
    await prisma.$transaction(
      async (tx) => {
        done = { result: await work(tx) };
        if (!write) throw new DryRun();
      },
      { timeout: TIMEOUT },
    );
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
  }
  return done!.result;
}

async function writeStaff(tx: Tx, plan: StaffPlan, userId: string, today: string, warningDays: number): Promise<StaffCounts> {
  const { people, idOf } = await writePeople(tx, plan.members);
  const teams = await writeTeams(tx, plan.members, idOf);
  const paused = await tx.user.updateMany({ where: OTHER_AGENTS, data: { active: false, pausedByInvented: true } });
  const { trainingOf, ...qualifications } = await writeQualifications(tx, plan);
  const records = await writeRecords(tx, plan, idOf, trainingOf, userId);

  const ids = [...idOf.values()];
  const active = await tx.qualification.findMany({ where: { active: true, code: { in: [...plan.trainings.keys()] } } });
  const held = await qualificationRecords(ids, tx);
  const states: StaffCounts["states"] = { VALID: 0, EXPIRING: 0, EXPIRED: 0, MISSING: 0 };
  for (const id of ids) for (const { status } of agentQualifications(held.get(id) ?? [], active, today, warningDays).values()) states[status]++;
  const leaves = await writeLeave(tx, idOf, today);
  return { people, paused: paused.count, teams, qualifications, records, states, leaves };
}

/** The leave of the coming months; a leave that is there, made earlier or by hand, stays, and nothing is put over it. */
async function writeLeave(tx: Tx, idOf: ReadonlyMap<string, string>, today: string): Promise<StaffCounts["leaves"]> {
  const months = leaveMonths(today);
  const old = await tx.leaveRequest.findMany({ where: { userId: { in: [...idOf.values()] } }, select: { userId: true, firstDay: true, lastDay: true } });
  const now = new Date();
  const fresh = [...idOf].flatMap(([code, userId]) => {
    const own = old.filter((x) => x.userId === userId).map((x) => ({ first: dayText(x.firstDay), last: dayText(x.lastDay) }));
    return months
      .flatMap((month) => leaveOfMonth(code, month))
      .filter((x) => own.every((o) => x.lastDay < o.first || x.firstDay > o.last))
      .map((x) => ({
        userId,
        firstDay: dayValue(x.firstDay),
        lastDay: dayValue(x.lastDay),
        note: t.generated.leaveNote,
        status: x.approved ? ("APPROVED" as const) : ("REJECTED" as const),
        decidedAt: now,
      }));
  });
  await tx.leaveRequest.createMany({ data: fresh });
  return { created: fresh.length, from: months[0], to: months[months.length - 1] };
}

/** What of a person is stored, to tell whether anything changed. */
const settingsOf = (m: StaffMember) => ({
  employment: m.employment,
  weeklyHours: m.weeklyHours,
  rhythm: m.rhythm,
  cycleStart: m.cycleStart,
  preference: m.preference,
  note: m.note,
  fixedDays: m.fixedDays,
});

async function writePeople(tx: Tx, members: readonly StaffMember[]) {
  const rows = await tx.user.findMany({
    where: { invented: true },
    include: { team: { include: { leader: { select: { username: true } } } }, workSettings: { include: { fixedDays: { orderBy: { weekday: "asc" } } } } },
  });
  const old = new Map(rows.map((row) => [row.username, row]));
  const counts: StaffCounts["people"] = { created: 0, changed: 0, unchanged: 0, deactivated: 0 };
  const idOf = new Map<string, string>();
  // On the Pi the roles may have been renamed; the invented staff never signs in.
  const role = await tx.role.findUnique({ where: { name: AGENT_ROLE }, select: { id: true } });
  for (const m of members) {
    const username = usernameOf(m.code);
    const settings = settingsOf(m);
    const { fixedDays, cycleStart, ...plain } = settings;
    const data = { ...plain, cycleStart: dayOrNull(cycleStart) };
    const days = fixedDays.map((d) => ({ weekday: d.weekday, startMinutes: d.start, endMinutes: d.end }));
    const row = old.get(username);
    if (!row) {
      const created = await tx.user.create({
        data: {
          username,
          name: m.name,
          invented: true,
          defaultStationId: BUD_STATION_ID,
          roles: role ? { create: [{ roleId: role.id, stationId: BUD_STATION_ID }] } : undefined,
          workSettings: { create: { ...data, fixedDays: { create: days } } },
        },
        select: { id: true },
      });
      idOf.set(m.code, created.id);
      counts.created++;
      continue;
    }
    idOf.set(m.code, row.id);
    const w = row.workSettings;
    const before = w && {
      employment: w.employment,
      weeklyHours: w.weeklyHours,
      rhythm: w.rhythm,
      cycleStart: textOrNull(w.cycleStart),
      preference: w.preference,
      note: w.note,
      fixedDays: w.fixedDays.map((d) => ({ weekday: d.weekday, start: d.startMinutes, end: d.endMinutes })),
    };
    const same =
      row.active && row.name === m.name && row.team?.name === m.team && (row.team.leader.username === username) === m.leader && JSON.stringify(before) === JSON.stringify(settings);
    if (same) {
      counts.unchanged++;
      continue;
    }
    counts.changed++;
    await tx.user.update({ where: { id: row.id }, data: { name: m.name, active: true } });
    await tx.workSettings.upsert({ where: { userId: row.id }, create: { userId: row.id, ...data }, update: data });
    await tx.fixedWorkDay.deleteMany({ where: { userId: row.id } });
    await tx.fixedWorkDay.createMany({ data: days.map((d) => ({ userId: row.id, ...d })) });
  }
  const left = await tx.user.updateMany({ where: { invented: true, active: true, id: { notIn: [...idOf.values()] } }, data: { active: false } });
  counts.deactivated = left.count;
  return { people: counts, idOf };
}

async function writeTeams(tx: Tx, members: readonly StaffMember[], idOf: ReadonlyMap<string, string>): Promise<StaffCounts["teams"]> {
  const names = [...new Set(members.map((m) => m.team))];
  const had = await tx.team.count({ where: { name: { in: names } } });
  for (const name of names) {
    const own = members.filter((m) => m.team === name);
    const leaderId = idOf.get(own.find((m) => m.leader)!.code)!;
    const { id } = await tx.team.upsert({ where: { name }, create: { name, leaderId, invented: true }, update: { leaderId } });
    await tx.user.updateMany({ where: { id: { in: own.map((m) => idOf.get(m.code)!) } }, data: { teamId: id } });
  }
  // A team nobody is in any more, not even an inactive one.
  await tx.team.deleteMany({ where: { invented: true, name: { notIn: names }, members: { none: {} } } });
  return { created: names.length - had, total: names.length };
}

/** A rule, an airline's time or an ad hoc task that needs the qualification keeps it (docs/spec/feladat-szabalyok.md, "Adatok"). */
const UNUSED: Prisma.QualificationWhereInput = {
  requirements: { none: {} },
  ruleRequirements: { none: {} },
  timeRequirements: { none: {} },
  missingInRules: { none: {} },
  adHoc: { none: {} },
};

async function writeQualifications(tx: Tx, plan: StaffPlan) {
  let created = 0;
  let deactivated = 0;
  for (const q of plan.qualifications) {
    const had = await tx.qualification.findUnique({ where: { code: q.code }, select: { id: true } });
    if (!had) created++;
    const data = { name: q.name, validityMonths: q.validityMonths, active: true };
    await tx.qualification.upsert({ where: { code: q.code }, create: { code: q.code, ...data, invented: true }, update: data });
  }
  if (plan.qualifications.length > 0) {
    const left = await tx.qualification.updateMany({
      where: { invented: true, active: true, code: { notIn: [...plan.trainings.keys()] }, ...UNUSED },
      data: { active: false },
    });
    deactivated = left.count;
  }
  /** The training whose record gives a qualification, by the code of the qualification. */
  const trainingOf = new Map<string, { id: string; examPercent: number | null }>();
  for (const [code, wanted] of plan.trainings) {
    const qualification = await tx.qualification.findUniqueOrThrow({
      where: { code },
      select: { id: true, name: true, trainings: { orderBy: { createdAt: "asc" } } },
    });
    const { trainings } = qualification;
    let training = wanted === null ? trainings[0] : trainings.find((x) => x.name === wanted);
    const name = wanted ?? fmt(t.generated.training, { name: qualification.name });
    const renamed = trainings.find((x) => x.invented);
    if (!training && renamed) training = await tx.training.update({ where: { id: renamed.id }, data: { name } });
    training ??= await tx.training.create({ data: { name, qualificationId: qualification.id, invented: true } });
    trainingOf.set(code, { id: training.id, examPercent: training.hasExam ? (training.passPercent ?? 0) : null });
  }
  return { created, deactivated, total: plan.trainings.size, trainingOf };
}

async function writeRecords(
  tx: Tx,
  plan: StaffPlan,
  idOf: ReadonlyMap<string, string>,
  trainingOf: ReadonlyMap<string, { id: string; examPercent: number | null }>,
  userId: string,
): Promise<StaffCounts["records"]> {
  const fromFile = plan.recordsFrom === "file";
  const old = await tx.trainingRecord.findMany({
    where: { userId: { in: [...idOf.values()] } },
    select: { id: true, userId: true, completedOn: true, validUntil: true, note: true, trainingId: true, training: { select: { qualification: { select: { code: true } } } }, files: { select: { id: true } } },
  });
  const byKey = new Map<string, typeof old>();
  const keyOf = (person: string, code: string | undefined) => `${person} ${code}`;
  for (const record of old) {
    const key = keyOf(record.userId, record.training.qualification?.code);
    byKey.set(key, [...(byKey.get(key) ?? []), record]);
  }
  const kept = new Set<string>();
  const fresh: Prisma.TrainingRecordCreateManyInput[] = [];
  for (const r of plan.records) {
    const person = idOf.get(r.person)!;
    const training = trainingOf.get(r.qualification)!;
    const has = byKey.get(keyOf(person, r.qualification)) ?? [];
    // A made-up record is made once: a later one, such as a renewal, is not doubled.
    if (!fromFile && has.length > 0) {
      for (const record of has) kept.add(record.id);
      continue;
    }
    const same = has.find((record) => record.note === t.generated.fileNote && dayText(record.completedOn) === r.completedOn);
    const values = { trainingId: training.id, validUntil: dayOrNull(r.validUntil), validUntilManual: r.validUntilManual };
    if (same) {
      kept.add(same.id);
      if (textOrNull(same.validUntil) !== r.validUntil || same.trainingId !== training.id) await tx.trainingRecord.update({ where: { id: same.id }, data: values });
      continue;
    }
    fresh.push({
      ...values,
      userId: person,
      completedOn: dayValue(r.completedOn),
      examPercent: training.examPercent,
      passed: true,
      note: fromFile ? t.generated.fileNote : t.generated.recordNote,
      createdById: userId,
    });
  }
  // The workbook is the whole list; what others recorded, or attached a file to, stays.
  const gone = fromFile ? old.filter((record) => !kept.has(record.id) && OWN_NOTES.includes(record.note ?? "") && record.files.length === 0) : [];
  await tx.trainingRecord.deleteMany({ where: { id: { in: gone.map((record) => record.id) } } });
  await tx.trainingRecord.createMany({ data: fresh });
  return { created: fresh.length, removed: gone.length };
}

export interface RemovedCounts {
  people: number;
  teams: number;
  qualifications: number;
  /** Still invented, but something of the system's own needs them. */
  keptQualifications: string[];
  records: number;
  shifts: number;
  leaves: number;
  /** Flight parts and ad hoc places left without an agent. */
  assignments: number;
  resumed: number;
  /** Other users who were put in an invented team and are in none now. */
  teamless: string[];
}

/**
 * Takes the whole invented staff away: people, teams, qualifications,
 * trainings, records, settings, leave, roster, and their assignments. The
 * flights stay. Null when something is recorded in the name of one of them
 * that belongs to others (they cannot sign in, but an admin may have given one
 * a password): then nothing is removed.
 */
export async function removeStaff(write: boolean): Promise<RemovedCounts | null> {
  const files: string[] = [];
  try {
    const counts = await inTransaction(write, (tx) => deleteStaff(tx, files));
    if (write) {
      for (const key of files) await deleteStoredFile(key);
      await reevaluateUpcoming();
    }
    return counts;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") return null;
    throw error;
  }
}

async function deleteStaff(tx: Tx, files: string[]): Promise<RemovedCounts> {
  const people = await tx.user.findMany({ where: { invented: true }, select: { id: true } });
  const own = { in: people.map((p) => p.id) };
  const arrivals = await tx.task.updateMany({ where: { arrivalAgentId: own }, data: { arrivalAgentId: null, arrivalLocked: false } });
  const departures = await tx.task.updateMany({ where: { departureAgentId: own }, data: { departureAgentId: null, departureLocked: false } });
  const adHoc = await tx.adHocPlace.updateMany({ where: { agentId: own }, data: { agentId: null, locked: false } });

  // Their own training processes with what hangs on them; a trainee session goes with its process.
  const ofOwn = { process: { userId: own } };
  await tx.practicalExam.deleteMany({ where: ofOwn });
  await tx.ojtSession.deleteMany({ where: ofOwn });
  await tx.examAttempt.deleteMany({ where: ofOwn });
  await tx.trainingProcess.deleteMany({ where: { userId: own } });
  const stored = await tx.trainingFile.findMany({ where: { record: { userId: own }, storageKey: { not: null } }, select: { storageKey: true } });
  files.push(...stored.map((file) => file.storageKey!));
  const records = await tx.trainingRecord.deleteMany({ where: { userId: own } });

  const shifts = await tx.shift.deleteMany({ where: { userId: own } });
  // The places the roster maker calculated stay without a name; its notes on people go with them.
  await tx.rosterMonth.updateMany({ data: { notes: Prisma.DbNull } });
  const leaves = await tx.leaveRequest.deleteMany({ where: { userId: own } });
  const teamless = await tx.user.findMany({ where: { invented: false, team: { invented: true } }, select: { username: true }, orderBy: { username: "asc" } });
  await tx.user.updateMany({ where: { team: { invented: true } }, data: { teamId: null } });
  const teams = await tx.team.deleteMany({ where: { invented: true } });
  await tx.user.deleteMany({ where: { id: own } });

  // What someone else's record, process or sheet uses stays, and so does what a rule needs.
  await tx.training.deleteMany({ where: { invented: true, records: { none: {} }, processes: { none: {} }, examSheets: { none: {} }, criteria: { none: {} } } });
  const qualifications = await tx.qualification.deleteMany({ where: { invented: true, trainings: { none: {} }, ...UNUSED } });
  const kept = await tx.qualification.findMany({ where: { invented: true }, select: { code: true }, orderBy: { code: "asc" } });
  const resumed = await tx.user.updateMany({ where: { pausedByInvented: true }, data: { active: true, pausedByInvented: false } });
  return {
    people: people.length,
    teams: teams.count,
    qualifications: qualifications.count,
    keptQualifications: kept.map((q) => q.code),
    records: records.count,
    shifts: shifts.count,
    leaves: leaves.count,
    assignments: arrivals.count + departures.count + adHoc.count,
    resumed: resumed.count,
    teamless: teamless.map((u) => u.username),
  };
}
