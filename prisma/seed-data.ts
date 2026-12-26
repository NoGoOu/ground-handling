import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES, DEMO_TEMPLATE_PARAMS } from "@/lib/demo-template";
import { localToUtc, parseLocalDate } from "@/lib/time";
import { RYANAIR_CODE } from "@/lib/timeline/starter";
import type { MilestoneDef } from "@/lib/turnaround";

// Demo data for one day. Pure, so it can be tested without a database.

export const DEMO_PASSWORD = "demo1234";

export const SEED_USERS = [
  { username: "admin", name: "Admin Adél", roles: ["Admin"], agent: false },
  { username: "vezeto", name: "Vezető Viktor", roles: ["Műszakvezető"], agent: false },
  { username: "tervezo", name: "Tervező Tamás", roles: ["Tervező"], agent: false },
  // Kiss Péter also mentors trainees (docs/spec/kepzes.md, "On the job gyakorlás (OJT)").
  { username: "ugynok1", name: "Kiss Péter", roles: ["Ügynök", "Mentor"], agent: true },
  { username: "ugynok2", name: "Nagy Eszter", roles: ["Ügynök"], agent: true },
  { username: "koordinator", name: "Oktató Olga", roles: ["Oktatási koordinátor"], agent: false },
  { username: "vizsgaztato", name: "Vizsga Vera", roles: ["Vizsgáztató"], agent: false },
  // The technical staff: ground equipment and faults (docs/spec/eszkozok.md).
  { username: "muszaki", name: "Műszaki Márton", roles: ["Műszaki"], agent: false },
] as const;

/** Every agent belongs to a team; the shift lead leads the demo team. */
export const SEED_TEAM = { name: "Demo csapat", leader: "vezeto" } as const;

export type SeedUsername = (typeof SEED_USERS)[number]["username"];

export const SEED_AIRLINE = { name: "Demo Fapados", iataCode: "ZZ" };
export const SEED_TEMPLATE = { name: "Alap", ...DEMO_TEMPLATE_PARAMS };
/**
 * The airline of the schedule import sample (README), with its own times
 * (docs/tervek/feladat-idovonal.md, "Ryanair induló sablonja") and the demo milestones.
 */
export const SEED_IMPORT_AIRLINE = { name: "Ryanair", iataCode: RYANAIR_CODE };
export const SEED_IMPORT_TEMPLATE = { name: "Alap", ...DEFAULT_TEMPLATE_PARAMS };
export const SEED_MILESTONES = DEMO_MILESTONES;

/**
 * A second task type of the demo airline (docs/spec/jaratok.md,
 * "Feladattípusok"), so that several tasks per flight can be tried. A
 * placeholder, departure part only: the real GOU and HDS templates come from
 * the owner of the project.
 */
export const SEED_PLACEHOLDER_TASK_TYPE = { name: "Helyőrző", code: "HLY" };
export const SEED_PLACEHOLDER_TEMPLATE = {
  name: "Helyőrző",
  arrivalPart: false,
  departurePart: true,
  ...DEMO_TEMPLATE_PARAMS,
};
export const SEED_PLACEHOLDER_MILESTONES: Omit<MilestoneDef, "id">[] = [
  { order: 1, code: "START", name: "Kezdés", anchor: "DEPARTURE", offsetMinutes: -20, required: true, part: "DEPARTURE_PART" },
  { order: 2, code: "ATD", name: "Off-block (ATD)", anchor: "DEPARTURE", offsetMinutes: 0, required: true, part: "DEPARTURE_PART" },
];

export interface SeedFlight {
  /** Null on a departure-only flight (time rule 11). */
  inboundFlightNumber: string | null;
  /** Null on an arrival-only flight (time rule 11). */
  outboundFlightNumber: string | null;
  stand: string;
  sta: Date | null;
  eta: Date | null;
  std: Date | null;
  etd: Date | null;
  ata: Date | null;
  atd: Date | null;
  status: "PLANNED" | "IN_PROGRESS" | "COMPLETED";
  arrivalAgent: SeedUsername | null;
  departureAgent: SeedUsername | null;
  /** Agent records by milestone code. */
  records: { code: string; time: Date; by: SeedUsername }[];
  /** Source note of the ETA/ETD, recorded with "Késés rögzítése" by the shift lead. */
  estimateNote?: string;
  /**
   * Where the arrival comes from and where the departure goes
   * (docs/spec/uzenetek.md, "Slotüzenetek (SAM, SRM)": slot messages match by
   * it).
   */
  origin: string | null;
  destination: string | null;
}

/** "HH:MM" on the given Budapest day → UTC instant. */
function localTimeOn(localDate: string) {
  const day = parseLocalDate(localDate);
  if (!day) throw new Error(`Invalid seed date: ${localDate}`);
  return (hhmm: string) => {
    const [hour, minute] = hhmm.split(":").map(Number);
    return localToUtc(day.year, day.month, day.day, hour, minute);
  };
}

export function buildSeedFlights(localDate: string): SeedFlight[] {
  const at = localTimeOn(localDate);
  const recordsBy = (by: SeedUsername, entries: [string, string][]) =>
    entries.map(([code, hhmm]) => ({ code, time: at(hhmm), by }));

  return [
    {
      // Quick turnaround, completed, with ATA/ATD from the external system
      // that differ from the agent's own records.
      inboundFlightNumber: "ZZ1101",
      outboundFlightNumber: "ZZ1102",
      origin: "FRA",
      destination: "STN",
      stand: "31",
      sta: at("07:30"),
      eta: null,
      std: at("07:55"),
      etd: null,
      ata: at("07:34"),
      atd: at("08:01"),
      status: "COMPLETED",
      arrivalAgent: "ugynok1",
      departureAgent: "ugynok1",
      records: recordsBy("ugynok1", [
        ["ATA", "07:35"],
        ["FRONT_DOOR_OPEN", "07:35"],
        ["BACK_DOOR_OPEN", "07:36"],
        ["FIRST_PAX_OUT", "07:37"],
        ["LAST_PAX_OUT", "07:45"],
        ["FIRST_PAX_IN", "07:50"],
        ["LAST_PAX_IN", "07:55"],
        ["CABIN_DOOR_CLOSE", "07:57"],
        ["ALL_DOOR_CLOSE", "07:59"],
        ["ATD", "08:00"],
      ]),
    },
    {
      // Long turnaround with two agents.
      inboundFlightNumber: "ZZ1203",
      outboundFlightNumber: "ZZ1204",
      origin: "STN",
      destination: "IST",
      stand: "33",
      sta: at("10:00"),
      eta: at("10:10"),
      estimateNote: "email a légitársaságtól",
      std: at("12:30"),
      etd: null,
      ata: null,
      atd: null,
      status: "PLANNED",
      arrivalAgent: "ugynok1",
      departureAgent: "ugynok2",
      records: [],
    },
    {
      // Quick turnaround overlapping the next one.
      inboundFlightNumber: "ZZ1305",
      outboundFlightNumber: "ZZ1306",
      origin: "CHQ",
      destination: "CHQ",
      stand: "35",
      sta: at("16:00"),
      eta: null,
      std: at("16:30"),
      etd: null,
      ata: null,
      atd: null,
      status: "PLANNED",
      arrivalAgent: "ugynok2",
      departureAgent: "ugynok2",
      records: [],
    },
    {
      // Quick turnaround overlapping the previous one, not yet assigned.
      inboundFlightNumber: "ZZ1407",
      outboundFlightNumber: "ZZ1408",
      origin: "BVA",
      destination: "BVA",
      stand: "37",
      sta: at("16:20"),
      eta: null,
      std: at("17:00"),
      etd: at("17:10"),
      estimateNote: "telefon a légitársaságtól",
      ata: null,
      atd: null,
      status: "PLANNED",
      arrivalAgent: null,
      departureAgent: null,
      records: [],
    },
    {
      // Departure-only: the aircraft stayed here overnight (time rule 11).
      inboundFlightNumber: null,
      outboundFlightNumber: "ZZ1612",
      origin: null,
      destination: "STN",
      stand: "42",
      sta: null,
      eta: null,
      std: at("07:00"),
      etd: null,
      ata: null,
      atd: null,
      status: "PLANNED",
      arrivalAgent: null,
      departureAgent: "ugynok1",
      records: [],
    },
    {
      // Arrival-only: the aircraft stays here (time rule 11).
      inboundFlightNumber: "ZZ1511",
      outboundFlightNumber: null,
      origin: "STN",
      destination: null,
      stand: "41",
      sta: at("13:30"),
      eta: null,
      std: null,
      etd: null,
      ata: null,
      atd: null,
      status: "PLANNED",
      arrivalAgent: "ugynok2",
      departureAgent: null,
      records: [],
    },
  ];
}
