import "dotenv/config";
import bcrypt from "bcryptjs";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { AD_HOC_TASK_TYPE, BASE_TASK_TYPE } from "@/lib/data/task-types";
import { processText } from "@/lib/data/messages";
import * as storage from "@/lib/data/storage";
import { deleteStoredFile, storeFile } from "@/lib/data/training-files";
import { DEFAULT_PLANNING_SETTINGS } from "@/lib/planning/settings";
import { NETLINE_FINGERPRINT, NETLINE_MAPPING, NETLINE_PROFILE_NAME } from "@/lib/import/netline";
import { messages } from "@/lib/messages";
import { seedAllowed } from "@/lib/ops/config";
import { syncAirlineRules } from "@/lib/data/task-rules";
import { DEFAULT_ROLES } from "@/lib/permissions";
import { SETTINGS_ID } from "@/lib/settings";
import { BUD_STATION_ID } from "@/lib/stations";
import { templateSnapshotJson } from "@/lib/snapshot";
import { starterSegments } from "@/lib/timeline/starter";
import { BOTH_PARTS } from "@/lib/turnaround";
import { localDayRange, addDays, toLocalDate } from "@/lib/time";
import {
  buildSeedFlights,
  DEMO_PASSWORD,
  SEED_AIRLINE,
  SEED_IMPORT_AIRLINE,
  SEED_IMPORT_TEMPLATE,
  SEED_MILESTONES,
  SEED_PLACEHOLDER_MILESTONES,
  SEED_PLACEHOLDER_TASK_TYPE,
  SEED_PLACEHOLDER_TEMPLATE,
  SEED_TEMPLATE,
  SEED_TEAM,
  SEED_USERS,
} from "./seed-data";
import {
  SEED_PUBLICATION_DAYS,
  SEED_SEGMENT_TYPES,
  SEED_SHIFTS,
  segmentTimes,
} from "./seed-roster";
import {
  buildSeedRecords,
  SEED_COURSES,
  SEED_FILE_NAME,
  SEED_QUALIFICATIONS,
  SEED_REQUIREMENTS,
  seedCertificatePdf,
} from "./seed-training";
import { seedEquipment } from "./seed-equipment-run";
import { seedExams } from "./seed-exams-run";
import {
  buildSeedMessages,
  SEED_ADDRESSES,
  SEED_AIRPORTS,
  SEED_DELAY_CODES,
  SEED_DELAY_DOCUMENT,
  SEED_SENDER,
  seedDelayCodePdf,
} from "./seed-messages";

// Usage: tsx prisma/seed.ts [--if-empty]
// Replaces all data with the demo data set for today (Europe/Budapest).
// With --if-empty it does nothing when the database already has users.

async function main() {
  // The demo data replaces every row, so production refuses it
  // (docs/spec/uzemeltetes.md, "Telepítés").
  if (!seedAllowed(process.env)) throw new Error(messages.ops.seedRefused);
  if (process.argv.includes("--if-empty") && (await prisma.user.count()) > 0) {
    console.log("Seed skipped: the database already has data.");
    return;
  }

  const localDate = toLocalDate(new Date());
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  // The files of the records the seed replaces go from the disk too.
  const oldFiles = await prisma.trainingFile.findMany({ where: { storageKey: { not: null } }, select: { storageKey: true } });
  // So do the equipment documents and the fault photos (docs/spec/eszkozok.md, "Hibajegy").
  const oldEquipmentFiles = await prisma.equipmentDocument.findMany({ where: { storageKey: { not: null } }, select: { storageKey: true } });
  const oldFaultPhotos = await prisma.faultPhoto.findMany({ select: { storageKey: true } });
  // So do the airlines' delay code documents (docs/spec/uzenetek.md, "Késéskód").
  const oldDocuments = await prisma.delayCodeDocument.findMany({ where: { storageKey: { not: null } }, select: { storageKey: true } });
  let certificateRecordId: string | null = null;
  let coordinatorId: string | null = null;

  await prisma.$transaction(async (tx) => {
    // Global settings: the defaults from the schema; the company's and BUD's
    // (docs/tervek/14-tobb-allomas.md).
    await tx.setting.upsert({ where: { id: SETTINGS_ID }, create: { id: SETTINGS_ID }, update: {} });
    await tx.stationSetting.upsert({ where: { stationId: BUD_STATION_ID }, create: { stationId: BUD_STATION_ID }, update: {} });

    // Messages (docs/spec/uzenetek.md) point at users and flights.
    await tx.message.deleteMany();
    await tx.apiCallLog.deleteMany();
    await tx.apiKey.deleteMany();
    await tx.unsupportedMessageLog.deleteMany();
    await tx.addressBookEntry.deleteMany();
    await tx.delayCode.deleteMany();
    await tx.delayCodeDocument.deleteMany();
    // The airports of the stations stay (docs/tervek/14-tobb-allomas.md); the
    // others are the seed's.
    await tx.airport.deleteMany({ where: { station: null } });
    await tx.plan.deleteMany();
    // The ad hoc tasks (docs/tervek/adhoc-feladatok.md) point at users and task types.
    await tx.adHocTask.deleteMany();
    // The sign-in log (docs/spec/uzemeltetes.md, "Biztonság") goes with the users.
    await tx.loginAttempt.deleteMany();
    // Ground equipment and faults (docs/spec/eszkozok.md) point at users.
    await tx.faultComment.deleteMany();
    await tx.faultPhoto.deleteMany();
    await tx.faultEvent.deleteMany();
    await tx.equipmentEvent.deleteMany();
    await tx.fault.deleteMany();
    await tx.equipmentValueLog.deleteMany();
    await tx.equipmentValue.deleteMany();
    await tx.equipmentDocument.deleteMany();
    await tx.equipment.deleteMany();
    await tx.equipmentField.deleteMany();
    await tx.equipmentType.deleteMany();
    // Exams, OJT and processes (docs/spec/kepzes.md, "Képzési folyamat") point
    // at trainings, tasks, records and users.
    await tx.practicalExam.deleteMany();
    await tx.ojtSession.deleteMany();
    await tx.examAttempt.deleteMany();
    await tx.trainingProcess.deleteMany();
    await tx.examSheet.deleteMany();
    await tx.examQuestion.deleteMany();
    await tx.practicalCriterion.deleteMany();
    // Training data (docs/spec/kepzes.md, "Követelmények"): records and their
    // file rows, trainings, requirements.
    await tx.trainingRecord.deleteMany();
    await tx.training.deleteMany();
    await tx.taskRequirement.deleteMany();
    await tx.shift.deleteMany();
    await tx.publication.deleteMany();
    await tx.segmentType.deleteMany();
    await tx.milestoneRecord.deleteMany();
    await tx.task.deleteMany();
    await tx.flight.deleteMany();
    await tx.importRun.deleteMany();
    await tx.importProfile.deleteMany();
    await tx.importUpload.deleteMany();
    // The task rules (docs/spec/feladat-szabalyok.md); the stands and aircraft
    // types are not demo data, but the demo replaces everything.
    await tx.taskRule.deleteMany();
    await tx.airlineTime.deleteMany();
    await tx.milestoneSet.deleteMany();
    await tx.stand.deleteMany();
    await tx.aircraftType.deleteMany();
    await tx.airlineTaskType.deleteMany();
    await tx.milestoneDefinition.deleteMany();
    await tx.turnaroundTemplate.deleteMany();
    await tx.airline.deleteMany();
    await tx.taskType.deleteMany();
    await tx.qualification.deleteMany();
    await tx.team.deleteMany();
    await tx.user.deleteMany();
    await tx.role.deleteMany();

    // Roles carry the permissions; the default set keeps the known behaviour.
    const roleIds = new Map<string, string>();
    for (const role of DEFAULT_ROLES) {
      const created = await tx.role.create({
        data: {
          name: role.name,
          builtIn: role.builtIn,
          permissions: {
            create: Object.entries(role.permissions).map(([permission, scope]) => ({ permission, scope })),
          },
        },
      });
      roleIds.set(role.name, created.id);
    }

    const users = new Map<string, string>();
    for (const user of SEED_USERS) {
      const created = await tx.user.create({
        data: {
          username: user.username,
          name: user.name,
          passwordHash,
          defaultStationId: BUD_STATION_ID,
          // An admin's roles are for every station, anyone else's for BUD
          // (docs/tervek/14-tobb-allomas.md).
          roles: {
            create: user.roles.map((name) => ({
              roleId: roleIds.get(name)!,
              stationId: (user.roles as readonly string[]).includes("Admin") ? null : BUD_STATION_ID,
            })),
          },
        },
      });
      users.set(user.username, created.id);
    }
    const userId = (username: string | null) => (username ? users.get(username)! : null);

    // Every agent belongs to a team, led by the shift lead.
    const team = await tx.team.create({
      data: { name: SEED_TEAM.name, leaderId: userId(SEED_TEAM.leader)! },
    });
    await tx.user.updateMany({
      where: { id: { in: SEED_USERS.filter((u) => u.agent).map((u) => userId(u.username)!) } },
      data: { teamId: team.id },
    });

    // Everything made before the task types (docs/spec/jaratok.md, "Feladattípusok") is "Alap".
    const baseType = await tx.taskType.create({ data: BASE_TASK_TYPE });
    await tx.taskType.create({ data: AD_HOC_TASK_TYPE });
    const airline = await tx.airline.create({ data: { ...SEED_AIRLINE, handling: "YES" } });
    const template = await tx.turnaroundTemplate.create({
      data: {
        ...SEED_TEMPLATE,
        airlineId: airline.id,
        taskTypeId: baseType.id,
        milestones: { create: SEED_MILESTONES },
      },
      include: { milestones: true },
    });
    const milestoneId = new Map(template.milestones.map((m) => [m.code, m.id]));
    const baseAirlineType = await tx.airlineTaskType.create({
      data: { airlineId: airline.id, taskTypeId: baseType.id, templateId: template.id, isPrimary: true },
    });
    // A second, placeholder task type, so several tasks per flight can be tried.
    const placeholderType = await tx.taskType.create({ data: SEED_PLACEHOLDER_TASK_TYPE });
    const placeholderTemplate = await tx.turnaroundTemplate.create({
      data: {
        ...SEED_PLACEHOLDER_TEMPLATE,
        airlineId: airline.id,
        taskTypeId: placeholderType.id,
        milestones: { create: SEED_PLACEHOLDER_MILESTONES },
      },
    });
    const placeholderAirlineType = await tx.airlineTaskType.create({
      data: { airlineId: airline.id, taskTypeId: placeholderType.id, templateId: placeholderTemplate.id },
    });

    // Trainings (docs/spec/kepzes.md): placeholder qualifications, trainings and
    // requirements, and records that show every status on the run day.
    const qualificationIds = new Map<string, string>();
    for (const qualification of SEED_QUALIFICATIONS) {
      const created = await tx.qualification.create({ data: qualification });
      qualificationIds.set(qualification.code, created.id);
    }
    const courseIds = new Map<string, string>();
    for (const { qualification, ...course } of SEED_COURSES) {
      const created = await tx.training.create({ data: { ...course, qualificationId: qualificationIds.get(qualification)! } });
      courseIds.set(course.name, created.id);
    }
    const airlineTypeIds = new Map([
      [baseType.code, baseAirlineType.id],
      [placeholderType.code, placeholderAirlineType.id],
    ]);
    for (const requirement of SEED_REQUIREMENTS) {
      const airlineTaskTypeId = airlineTypeIds.get(requirement.taskType);
      if (!airlineTaskTypeId) throw new Error(`Unknown seed task type: ${requirement.taskType}`);
      await tx.taskRequirement.create({
        data: { airlineTaskTypeId, part: requirement.part, qualificationId: qualificationIds.get(requirement.qualification)! },
      });
    }
    coordinatorId = userId("koordinator")!;
    for (const record of buildSeedRecords(localDate)) {
      const created = await tx.trainingRecord.create({
        data: {
          userId: userId(record.agent)!,
          trainingId: courseIds.get(record.course)!,
          completedOn: new Date(`${record.completedOn}T00:00:00Z`),
          examPercent: record.examPercent,
          passed: record.passed,
          validUntil: record.validUntil ? new Date(`${record.validUntil}T00:00:00Z`) : null,
          note: record.note,
          createdById: coordinatorId,
          updatedById: coordinatorId,
        },
      });
      if (record.withFile) certificateRecordId = created.id;
    }

    // The schedule import sample works right away: Ryanair with its own template
    // as its default, and the NetLine profile (README).
    const importAirline = await tx.airline.create({ data: { ...SEED_IMPORT_AIRLINE, handling: "YES" } });
    const importTemplate = await tx.turnaroundTemplate.create({
      data: {
        ...SEED_IMPORT_TEMPLATE,
        airlineId: importAirline.id,
        taskTypeId: baseType.id,
        milestones: { create: SEED_MILESTONES },
        segments: { create: starterSegments(importAirline.iataCode, BOTH_PARTS) },
      },
    });
    await tx.airlineTaskType.create({
      data: { airlineId: importAirline.id, taskTypeId: baseType.id, templateId: importTemplate.id, isPrimary: true },
    });
    for (const { id } of [airline, importAirline]) await syncAirlineRules(tx, id);
    // Messages (docs/spec/uzenetek.md, "Késéskód"): the default delay code
    // table with its IATA descriptions, and addresses nobody can receive at.
    await tx.delayCode.createMany({ data: [...SEED_DELAY_CODES] });
    const airlineIds = new Map([
      [airline.iataCode, airline.id],
      [importAirline.iataCode, importAirline.id],
    ]);
    await tx.addressBookEntry.createMany({
      data: SEED_ADDRESSES.map(({ airline: code, ...entry }) => ({ ...entry, airlineId: airlineIds.get(code)! })),
    });
    await tx.stationSetting.update({ where: { stationId: BUD_STATION_ID }, data: SEED_SENDER });
    await tx.airport.createMany({ data: [...SEED_AIRPORTS], skipDuplicates: true });

    await tx.importProfile.create({
      data: {
        name: NETLINE_PROFILE_NAME,
        headerFingerprint: NETLINE_FINGERPRINT,
        mapping: NETLINE_MAPPING as unknown as Prisma.InputJsonValue,
        createdById: userId("admin")!,
      },
    });

    // Roster: segment types, one published period and the actual layer.
    const segmentTypeIds = new Map<string, string>();
    for (const type of SEED_SEGMENT_TYPES) {
      const created = await tx.segmentType.create({ data: type });
      segmentTypeIds.set(created.code, created.id);
    }

    // Planning settings (docs/spec/tervezo.md, "Tervezési beállítások"): the
    // defaults, saving into the Műszak type.
    const planning = { ...DEFAULT_PLANNING_SETTINGS, segmentTypeId: segmentTypeIds.get("SHIFT") ?? null };
    await tx.planningSetting.upsert({ where: { stationId: BUD_STATION_ID }, create: { stationId: BUD_STATION_ID, ...planning }, update: planning });

    const publication = await tx.publication.create({
      data: {
        startDate: localDayRange(localDate).start,
        endDate: localDayRange(addDays(localDate, SEED_PUBLICATION_DAYS - 1)).start,
        publishedById: userId("tervezo")!,
      },
    });

    for (const shift of SEED_SHIFTS) {
      for (const layer of shift.layers) {
        await tx.shift.create({
          data: {
            userId: userId(shift.agent)!,
            layer,
            publicationId: layer === "PUBLISHED" ? publication.id : null,
            note: shift.note ?? null,
            segments: {
              create: shift.segments.map((segment) => ({
                ...segmentTimes(localDate, segment),
                segmentTypeId: segmentTypeIds.get(segment.typeCode)!,
                location: segment.location ?? null,
                description: segment.description ?? null,
                createBlock: segment.createBlock ?? false,
                travelBeforeMinutes: segment.travelBeforeMinutes ?? 0,
                travelAfterMinutes: segment.travelAfterMinutes ?? 0,
              })),
            },
          },
        });
      }
    }

    for (const flight of buildSeedFlights(localDate)) {
      const { status, arrivalAgent, departureAgent, records, estimateNote, ...flightData } = flight;
      // Estimates come from "Késés rögzítése": source, note, who and when, and a log entry.
      const lead = userId("vezeto")!;
      const now = new Date();
      const estimate = (value: Date | null) =>
        value ? { source: "MANUAL" as const, note: estimateNote ?? null, by: lead, at: now } : null;
      const eta = estimate(flightData.eta);
      const etd = estimate(flightData.etd);
      await tx.flight.create({
        data: {
          ...flightData,
          // The operating days messages are matched by (docs/spec/uzenetek.md,
          // "Párosítás a járattal"): the day of the scheduled time.
          arrivalFlightDate: flightData.sta ? new Date(`${toLocalDate(flightData.sta)}T00:00:00Z`) : null,
          departureFlightDate: flightData.std ? new Date(`${toLocalDate(flightData.std)}T00:00:00Z`) : null,
          etaSource: eta?.source,
          etaNote: eta?.note,
          etaRecordedById: eta?.by,
          etaRecordedAt: eta?.at,
          etdSource: etd?.source,
          etdNote: etd?.note,
          etdRecordedById: etd?.by,
          etdRecordedAt: etd?.at,
          events:
            eta || etd
              ? {
                  create: {
                    kind: "DELAY",
                    eta: flightData.eta,
                    etd: flightData.etd,
                    source: "MANUAL",
                    note: estimateNote ?? null,
                    createdById: lead,
                    createdAt: now,
                  },
                }
              : undefined,
          airlineId: airline.id,
          tasks: {
            create: [
              {
                taskTypeId: baseType.id,
                templateId: template.id,
                ruleId: baseAirlineType.id,
                isPrimary: true,
                status,
                arrivalAgentId: userId(arrivalAgent),
                departureAgentId: userId(departureAgent),
                arrivalLocked: !!arrivalAgent,
                departureLocked: !!departureAgent,
                templateSnapshot: status === "COMPLETED" ? templateSnapshotJson(template) : undefined,
                records: {
                  create: records.map((r) => ({
                    milestoneDefinitionId: milestoneId.get(r.code)!,
                    actualTime: r.time,
                    recordedById: userId(r.by)!,
                  })),
                },
              },
              // Every active task type of the airline gets a task
              // (docs/spec/jaratok.md, "Feladattípusok").
              { taskTypeId: placeholderType.id, templateId: placeholderTemplate.id, ruleId: placeholderAirlineType.id },
            ],
          },
        },
      });
    }
  });

  for (const file of oldFiles) await deleteStoredFile(file.storageKey!);
  if (certificateRecordId && coordinatorId) {
    const bytes = seedCertificatePdf();
    await prisma.trainingFile.create({
      data: {
        recordId: certificateRecordId,
        fileName: SEED_FILE_NAME,
        mimeType: "application/pdf",
        size: bytes.byteLength,
        storageKey: await storeFile(bytes, "application/pdf"),
        uploadedById: coordinatorId,
      },
    });
  }

  // The demo airline's own delay code document: a sample we made
  // (docs/spec/uzenetek.md, "Késéskód").
  for (const document of oldDocuments) await storage.deleteStoredFile("delay-codes", document.storageKey!);
  for (const document of oldEquipmentFiles) await storage.deleteStoredFile("equipment", document.storageKey!);
  for (const photo of oldFaultPhotos) await storage.deleteStoredFile("faults", photo.storageKey);
  {
    const bytes = seedDelayCodePdf();
    const admin = await prisma.user.findUniqueOrThrow({ where: { username: "admin" }, select: { id: true } });
    const documentAirline = await prisma.airline.findUniqueOrThrow({ where: { iataCode: SEED_DELAY_DOCUMENT.airline }, select: { id: true } });
    await prisma.delayCodeDocument.create({
      data: {
        airlineId: documentAirline.id,
        fileName: SEED_DELAY_DOCUMENT.fileName,
        size: bytes.byteLength,
        storageKey: await storage.storeFile("delay-codes", bytes, "application/pdf"),
        uploadedById: admin.id,
      },
    });
  }

  // Demo messages go through the same processing as pasted ones, by the shift lead.
  const lead = await prisma.user.findUniqueOrThrow({ where: { username: "vezeto" }, select: { id: true } });
  for (const message of buildSeedMessages(buildSeedFlights(localDate))) {
    await processText(message.text, {
      source: "MANUAL",
      receivedAt: message.receivedAt,
      userId: lead.id,
      apiKeyId: null,
      sourceNote: null,
    });
  }

  // E-exams, OJT and release (docs/spec/kepzes.md): on top of the flights and the training records.
  await seedExams(localDate);

  // Ground equipment and faults (docs/spec/eszkozok.md).
  await seedEquipment(localDate);

  console.log(`Seed done for ${localDate}. Users: ${SEED_USERS.map((u) => u.username).join(", ")} (password: ${DEMO_PASSWORD})`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
