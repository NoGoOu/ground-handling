import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { loadRuleBook } from "@/lib/data/rule-book";
import { applyTaskRules } from "@/lib/data/task-rules";
import { releaseForPairing } from "@/lib/data/dispatch-log";
import { listTaskViews } from "@/lib/data/tasks";
import { prisma } from "@/lib/db";
import { isFor, isHandled } from "@/lib/task-rules/evaluate";
import { aircraftTypeOf, type AirlineInfo, type ExistingFlight, type ImportDiff } from "@/lib/import/diff";
import type { ImportMapping } from "@/lib/import/mapping";
import { isOperational } from "@/lib/import/operational";
import type { ImportedTurnaround } from "@/lib/import/pairing";
import type { StoredProfile } from "@/lib/import/profiles";
import { readFile, tableFrom } from "@/lib/import/read";
import { mappingSchema } from "@/lib/validation/import";

// Uploaded schedule files live in the database between the steps of the
// import (sheet, header, mapping, dry run, save), for a day at most.

const UPLOAD_LIFETIME_MS = 24 * 60 * 60 * 1000;

/** An upload is only visible to the user who uploaded it. */
export async function findUpload(id: string, userId: string) {
  return prisma.importUpload.findFirst({ where: { id, createdById: userId } });
}

export async function saveUpload(userId: string, fileName: string, content: Uint8Array<ArrayBuffer>) {
  // Housekeeping: nobody finishes an import a day later.
  await prisma.importUpload.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - UPLOAD_LIFETIME_MS) } } });
  return prisma.importUpload.create({
    data: { fileName, size: content.byteLength, content, createdById: userId },
    select: { id: true },
  });
}

/** Saved profiles with a valid mapping, by name. */
export async function listProfiles(): Promise<StoredProfile[]> {
  const rows = await prisma.importProfile.findMany({
    select: { id: true, name: true, headerFingerprint: true, mapping: true },
    orderBy: { name: "asc" },
  });
  return rows.flatMap((row) => {
    const mapping = mappingSchema.safeParse(row.mapping);
    return mapping.success ? [{ ...row, mapping: mapping.data }] : [];
  });
}

/** Saves under the name: a new profile, or the one with that name updated. */
export async function saveProfile(userId: string, name: string, mapping: ImportMapping, fingerprint: string) {
  const data = { headerFingerprint: fingerprint, mapping: mapping as unknown as Prisma.InputJsonValue };
  return prisma.importProfile.upsert({
    where: { name },
    create: { name, ...data, createdById: userId },
    update: data,
    select: { id: true },
  });
}

/** The table an import works on: the user's upload, its sheet, below its header row. */
export async function loadUploadTable(uploadId: string, userId: string, sheetName: string, headerRow: number) {
  const upload = await findUpload(uploadId, userId);
  if (!upload) return null;
  const parsed = readFile(upload.fileName, upload.content);
  const sheet = parsed.sheets.find((s) => s.name === sheetName);
  if (!sheet) return null;
  return { upload, table: tableFrom(sheet.rows, headerRow - 1) };
}

const dateText = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/**
 * The flights an import may touch: those with an STA or STD in the window.
 * "Operational" is what keeps a flight's pairing fixed
 * (docs/spec/jaratrend-import.md, "Érvényesség és felülírás"): records,
 * estimates, actuals, cancellations, agents, or any entry in the flight's log
 * (a cancellation that was restored, for instance).
 */
/**
 * The flights with an STA or STD in the window, as the dry run compares them.
 * For the Ikarus import, what it wrote itself is not operational data.
 */
export async function loadExistingFlights(
  window: { start: Date; end: Date },
  { ikarus = false }: { ikarus?: boolean } = {},
): Promise<ExistingFlight[]> {
  const within = { gte: window.start, lt: window.end };
  const flights = await prisma.flight.findMany({
    where: { OR: [{ sta: within }, { std: within }] },
    select: {
      id: true,
      airline: { select: { iataCode: true } },
      inboundFlightNumber: true,
      outboundFlightNumber: true,
      arrivalFlightDate: true,
      departureFlightDate: true,
      origin: true,
      destination: true,
      sta: true,
      std: true,
      eta: true,
      etd: true,
      ata: true,
      atd: true,
      etaSource: true,
      etdSource: true,
      arrivalAodbId: true,
      departureAodbId: true,
      arrivalCancelled: true,
      departureCancelled: true,
      aircraftType: true,
      aircraftConfig: true,
      arrivalRegistration: true,
      departureRegistration: true,
      importProfileId: true,
      source: true,
      _count: { select: { events: true } },
      tasks: { select: { id: true, status: true, arrivalAgentId: true, departureAgentId: true, arrivalLocked: true, departureLocked: true, _count: { select: { records: true } } } },
    },
  });
  // Only the dispatcher's own assignments need it.
  const own = ikarus ? flights.flatMap((f) => f.tasks.filter((t) => (t.arrivalAgentId && !t.arrivalLocked) || (t.departureAgentId && !t.departureLocked)).map((t) => t.id)) : [];
  const now = new Date();
  const begun = new Set((await listTaskViews(own)).filter((view) => view.timeline.shape.windows.some((window) => window.start <= now)).map((view) => view.id));
  return flights.map((flight) => ({
    id: flight.id,
    airline: flight.airline.iataCode,
    inboundFlightNumber: flight.inboundFlightNumber,
    outboundFlightNumber: flight.outboundFlightNumber,
    arrivalFlightDate: dateText(flight.arrivalFlightDate),
    departureFlightDate: dateText(flight.departureFlightDate),
    origin: flight.origin,
    destination: flight.destination,
    sta: flight.sta,
    std: flight.std,
    aircraftType: flight.aircraftType,
    aircraftConfig: flight.aircraftConfig,
    arrivalRegistration: flight.arrivalRegistration,
    departureRegistration: flight.departureRegistration,
    importProfileId: flight.importProfileId,
    source: flight.source,
    arrivalAodbId: flight.arrivalAodbId,
    departureAodbId: flight.departureAodbId,
    operational: isOperational(
      {
        ...flight,
        events: flight._count.events,
        tasks: flight.tasks.map((task) => ({ ...task, begun: task.status !== "PLANNED" || begun.has(task.id), records: task._count.records })),
      },
      { ikarus },
    ),
  }));
}

export async function loadAirlines(): Promise<AirlineInfo[]> {
  const book = await loadRuleBook();
  const airlines = await prisma.airline.findMany({ select: { id: true, iataCode: true, handling: true } });
  return airlines.map((a) => ({
    id: a.id,
    code: a.iataCode,
    hasRules: book.rules.some((rule) => rule.active && isFor(rule, a.id)),
    handles: (aircraftType) => isHandled(a.handling, book.isCargo({ airlineId: a.id, aircraftType })),
  }));
}

const flightDate = (date: string) => new Date(`${date}T00:00:00Z`);

/**
 * The schedule fields of a turnaround: the only fields an import writes
 * (docs/spec/jaratrend-import.md, "Érvényesség és felülírás").
 */
function scheduleData(turnaround: ImportedTurnaround) {
  const { arrival, departure } = turnaround;
  return {
    inboundFlightNumber: arrival?.flightNumber ?? null,
    sta: arrival?.sta ?? null,
    origin: arrival?.origin ?? null,
    arrivalFlightDate: arrival ? flightDate(arrival.flightDate) : null,
    outboundFlightNumber: departure?.flightNumber ?? null,
    std: departure?.std ?? null,
    destination: departure?.destination ?? null,
    departureFlightDate: departure ? flightDate(departure.flightDate) : null,
    aircraftType: aircraftTypeOf(turnaround),
    aircraftConfig: departure?.aircraftConfig ?? arrival?.aircraftConfig ?? null,
    // Only when the file gives one (docs/spec/uzenetek.md, "Párosítás a járattal").
    ...(arrival?.registration ? { arrivalRegistration: arrival.registration } : {}),
    ...(departure?.registration ? { departureRegistration: departure.registration } : {}),
  };
}

// A flight giving up a part loses what belongs to it. Its estimate and actual
// are only ever there on an Ikarus flight: the schedule import re-pairs only
// flights without them.
const NO_ARRIVAL = {
  inboundFlightNumber: null,
  sta: null,
  origin: null,
  arrivalFlightDate: null,
  arrivalRegistration: null,
  arrivalAodbId: null,
  eta: null,
  etaSource: null,
  etaNote: null,
  etaRecordedById: null,
  etaRecordedAt: null,
  ata: null,
};
const NO_DEPARTURE = {
  outboundFlightNumber: null,
  std: null,
  destination: null,
  departureFlightDate: null,
  departureRegistration: null,
  departureAodbId: null,
  etd: null,
  etdSource: null,
  etdNote: null,
  etdRecordedById: null,
  etdRecordedAt: null,
  atd: null,
};

/**
 * What the Ikarus import writes on a flight besides the schedule
 * (docs/spec/jaratrend-import.md, "Mit ír a járatra"): the stand, the estimates
 * and actuals, the AODB ids.
 */
export type FlightExtra = Partial<
  Pick<
    Prisma.FlightCreateManyInput,
    | "stand"
    | "eta"
    | "etaSource"
    | "etaNote"
    | "etaRecordedById"
    | "etaRecordedAt"
    | "etd"
    | "etdSource"
    | "etdNote"
    | "etdRecordedById"
    | "etdRecordedAt"
    | "ata"
    | "atd"
    | "arrivalAodbId"
    | "departureAodbId"
  >
>;

export interface ImportSummary {
  new: number;
  changed: number;
  repaired: number;
  merged: number;
  unchanged: number;
  conflicts: number;
  errors: number;
  unpaired: number;
  missing: number;
  /** Not in the runs from before the rules. */
  unhandled?: number;
  filteredRows: number;
  totalRows: number;
}

/**
 * Writes an import as the dry run decided it, in one transaction: re-paired
 * flights first give up the legs they lose, then every matched flight gets its
 * schedule fields, the new flights are created with their tasks, and the
 * missing markers are set. Estimates, actuals, delays, cancellations,
 * assignments, stands and templates are never touched, except what `extra`
 * gives: the Ikarus import's own fields, per turnaround (the flight's id, or
 * null for a new flight). On an unchanged flight, null there means nothing
 * to write.
 */
export async function applyImport({
  userId,
  diff,
  profileId,
  fileName,
  fileSize,
  period,
  summary,
  extra,
}: {
  userId: string;
  diff: ImportDiff;
  profileId: string | null;
  fileName: string;
  fileSize: number;
  period: { start: string; end: string };
  summary: ImportSummary;
  extra?: FlightExtraOf;
}): Promise<string> {
  return prisma.$transaction(
    async (tx) => {
      const run = await tx.importRun.create({
        data: {
          profileId,
          fileName,
          fileSize,
          rangeStart: flightDate(period.start),
          rangeEnd: flightDate(period.end),
          summary: summary as unknown as Prisma.InputJsonValue,
          createdById: userId,
        },
        select: { id: true },
      });

      await writeDiff(tx, { diff, profileId, runId: run.id, extra });
      return run.id;
    },
    // A full season is thousands of flights.
    { timeout: 120_000, maxWait: 10_000 },
  );
}

type FlightExtraOf = (turnaround: ImportedTurnaround, flightId: string | null) => FlightExtra | null;

/**
 * Writes only what the dry run found different, without an entry in the import
 * log: the continuous Ikarus refresh, every few minutes
 * (docs/spec/jaratrend-import.md, "Folyamatos frissítés"). Nothing at all is
 * written when nothing changed.
 */
export async function applyRefresh({ diff, profileId, extra }: { diff: ImportDiff; profileId: string | null; extra: FlightExtraOf }): Promise<void> {
  const entries = diff.entries.filter(
    (e) => e.kind === "new" || e.kind === "changed" || (e.kind === "unchanged" && extra(e.turnaround, e.flightId) !== null),
  );
  if (entries.length === 0) return;
  await prisma.$transaction((tx) => writeDiff(tx, { diff: { entries, missing: [], present: [] }, profileId, runId: null, extra }), {
    timeout: 120_000,
    maxWait: 10_000,
  });
}

/** The writes of an import, in its transaction; without a run nothing is marked missing. */
async function writeDiff(
  tx: Prisma.TransactionClient,
  { diff, profileId, runId, extra }: { diff: ImportDiff; profileId: string | null; runId: string | null; extra?: FlightExtraOf },
): Promise<void> {
  const imported = { source: "IMPORT" as const, ...(profileId ? { importProfileId: profileId } : {}) };
  const found = { arrivalMissing: false, departureMissing: false, missingImportRunId: null };

  // 0. A merge deletes the one-sided flight that gives its leg away (its task goes with it).
  const mergedAway = diff.entries.flatMap((e) => (e.kind === "changed" && e.merges ? [e.merges] : []));
  await releaseForPairing(tx, [
    ...mergedAway.map((flightId) => ({ flightId, parts: ["ARRIVAL_PART", "DEPARTURE_PART"] as const })),
    ...diff.entries.flatMap((e) =>
      e.kind === "changed" && e.repair
        ? [
            { flightId: e.flightId, parts: [e.kept === "ARRIVAL_PART" ? ("DEPARTURE_PART" as const) : ("ARRIVAL_PART" as const)] },
            ...(e.takesDepartureOf ? [{ flightId: e.takesDepartureOf, parts: ["DEPARTURE_PART" as const] }] : []),
          ]
        : [],
    ),
  ]);
  if (mergedAway.length > 0) await tx.flight.deleteMany({ where: { id: { in: mergedAway } } });

  // 1. A re-paired flight gives up the leg it loses, so another flight may take it.
  for (const entry of diff.entries) {
    if (entry.kind !== "changed" || !entry.repair) continue;
    await tx.flight.update({
      where: { id: entry.flightId },
      data: entry.kept === "ARRIVAL_PART" ? NO_DEPARTURE : NO_ARRIVAL,
    });
    if (entry.takesDepartureOf) await tx.flight.update({ where: { id: entry.takesDepartureOf }, data: NO_DEPARTURE });
  }

  // 2. Matched flights: the schedule fields, the profile, and "found again".
  for (const entry of diff.entries) {
    if (entry.kind !== "changed") continue;
    await tx.flight.update({
      where: { id: entry.flightId },
      data: { ...scheduleData(entry.turnaround), ...imported, ...found, ...extra?.(entry.turnaround, entry.flightId) },
    });
  }
  const unchanged: string[] = [];
  for (const entry of diff.entries) {
    if (entry.kind !== "unchanged") continue;
    const own = extra?.(entry.turnaround, entry.flightId);
    if (own) await tx.flight.update({ where: { id: entry.flightId }, data: { ...own, ...imported, ...found } });
    else unchanged.push(entry.flightId);
  }
  if (unchanged.length > 0) {
    await tx.flight.updateMany({ where: { id: { in: unchanged } }, data: { ...imported, ...found } });
  }

  // 3. New flights. The ids are made here, to evaluate their tasks by.
  const created = diff.entries.flatMap((e) =>
    e.kind === "new" ? [{ id: randomUUID(), entry: e }] : [],
  );
  if (created.length > 0) {
    await tx.flight.createMany({
      data: created.map(({ id, entry }) => ({
        id,
        airlineId: entry.airlineId,
        ...scheduleData(entry.turnaround),
        ...extra?.(entry.turnaround, null),
        ...imported,
      })),
    });
  }

  // 4. The tasks of every flight written, by the rules
  // (docs/spec/feladat-szabalyok.md, "Kiértékelés").
  const same = new Set(unchanged);
  const written = diff.entries.flatMap((e) => {
    if (e.kind === "changed") return [e.flightId, ...(e.takesDepartureOf ? [e.takesDepartureOf] : [])];
    return e.kind === "unchanged" && !same.has(e.flightId) ? [e.flightId] : [];
  });
  await applyTaskRules(tx, [...new Set([...written, ...created.map(({ id }) => id)])]);

  // 5. "Az utolsó importból hiányzik": marked, never deleted or cancelled.
  for (const part of ["ARRIVAL_PART", "DEPARTURE_PART"] as const) {
    const ids = diff.missing.filter((m) => m.parts.includes(part)).map((m) => m.flightId);
    if (ids.length > 0) {
      await tx.flight.updateMany({
        where: { id: { in: ids } },
        data: {
          ...(part === "ARRIVAL_PART" ? { arrivalMissing: true } : { departureMissing: true }),
          missingImportRunId: runId,
        },
      });
    }
  }
  if (diff.present.length > 0) {
    await tx.flight.updateMany({ where: { id: { in: diff.present } }, data: found });
  }
}

/** The import log, newest first. */
export async function listImportRuns(limit = 10) {
  const runs = await prisma.importRun.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      createdAt: true,
      fileName: true,
      rangeStart: true,
      rangeEnd: true,
      summary: true,
      createdBy: { select: { name: true } },
      profile: { select: { name: true } },
    },
  });
  return runs.map((run) => ({ ...run, summary: run.summary as unknown as ImportSummary }));
}

export async function findImportRun(id: string) {
  const run = await prisma.importRun.findUnique({ where: { id }, select: { id: true, summary: true } });
  return run && { id: run.id, summary: run.summary as unknown as ImportSummary };
}

/** Flights marked "az utolsó importból hiányzik", for the planner to decide on. */
export async function listMissingFlights() {
  return prisma.flight.findMany({
    where: { OR: [{ arrivalMissing: true }, { departureMissing: true }] },
    orderBy: [{ sta: "asc" }, { std: "asc" }],
    select: {
      id: true,
      inboundFlightNumber: true,
      outboundFlightNumber: true,
      sta: true,
      std: true,
      origin: true,
      destination: true,
      arrivalMissing: true,
      departureMissing: true,
      missingImportRun: { select: { createdAt: true, fileName: true } },
    },
  });
}
