// The list of permissions lives in code (docs/spec/jogosultsag.md, "Szerepkörök
// és jogosultsági rendszer"). Roles and individual grants in the database point
// at these keys.

export const SCOPES = ["SELF", "TEAM", "ALL"] as const;
export type Scope = (typeof SCOPES)[number];

/** Wider scopes come later in SCOPES; the widest grant wins. */
export function widerScope(a: Scope, b: Scope): Scope {
  return SCOPES.indexOf(a) >= SCOPES.indexOf(b) ? a : b;
}

export const SCOPE_LABELS: Record<Scope, string> = {
  SELF: "Saját",
  TEAM: "Csapat",
  ALL: "Összes",
};

interface PermissionInfo {
  label: string;
  /** Whether a scope (own / team / all) is meaningful for this permission. */
  scoped: boolean;
  group: string;
}

export const PERMISSIONS = {
  TASK_VIEW: { label: "Taskok megtekintése", scoped: true, group: "Taskok" },
  TASK_RECORD: { label: "Mérföldkő rögzítése", scoped: true, group: "Taskok" },
  TASK_STATUS: { label: "Task státuszának váltása", scoped: true, group: "Taskok" },
  TASK_ASSIGN: { label: "Task kiosztása", scoped: true, group: "Taskok" },
  // Work not tied to a flight (docs/tervek/adhoc-feladatok.md, "Ki hozhatja létre").
  AD_HOC_MANAGE: { label: "Ad hoc feladat létrehozása", scoped: false, group: "Taskok" },
  FLIGHT_MANAGE: { label: "Járatok kezelése", scoped: false, group: "Járatok" },
  SCHEDULE_IMPORT: { label: "Járatrend importálása", scoped: false, group: "Járatok" },
  BOARD_VIEW: { label: "Sávos nézet megtekintése", scoped: false, group: "Beosztás" },
  ROSTER_VIEW: { label: "Beosztás megtekintése", scoped: true, group: "Beosztás" },
  ROSTER_DRAFT: { label: "Beosztás tervezése", scoped: false, group: "Beosztás" },
  ROSTER_PUBLISH: { label: "Beosztás publikálása", scoped: false, group: "Beosztás" },
  ROSTER_ACTUAL_EDIT: { label: "Valós beosztás szerkesztése", scoped: false, group: "Beosztás" },
  SEGMENT_TYPE_MANAGE: { label: "Műszakrész-típusok kezelése", scoped: false, group: "Beosztás" },
  PLANNING: { label: "Tervezés", scoped: false, group: "Beosztás" },
  STAFFING_VIEW: { label: "Létszámigény megtekintése", scoped: false, group: "Beosztás" },
  TRAINING_MANAGE: { label: "Képzések kezelése", scoped: false, group: "Képzések" },
  TRAINING_VIEW: { label: "Képzési adatok megtekintése", scoped: true, group: "Képzések" },
  // E-exams, on the job training and release (docs/spec/kepzes.md, "Jogosultságok").
  EXAM_EDIT: { label: "Vizsgák szerkesztése", scoped: false, group: "Képzések" },
  MENTORING: { label: "Mentorálás", scoped: false, group: "Képzések" },
  EXAMINING: { label: "Vizsgáztatás", scoped: false, group: "Képzések" },
  RELEASE: { label: "Kibocsátás", scoped: false, group: "Képzések" },
  // Ground equipment and faults (docs/spec/eszkozok.md).
  EQUIPMENT_MANAGE: { label: "Eszközök kezelése", scoped: false, group: "Eszközök" },
  FAULT_MANAGE: { label: "Hibajegyek kezelése", scoped: false, group: "Eszközök" },
  FAULT_REPORT: { label: "Hiba jelentése", scoped: false, group: "Eszközök" },
  FAULT_VIEW: { label: "Hibajegyek megtekintése", scoped: true, group: "Eszközök" },
  MESSAGE_VIEW: { label: "Üzenetek megtekintése", scoped: true, group: "Üzenetek" },
  MESSAGE_RECORD: { label: "Üzenetek rögzítése", scoped: false, group: "Üzenetek" },
  MESSAGE_SEND: { label: "Üzenetek küldése", scoped: true, group: "Üzenetek" },
  MESSAGING_SETTINGS: { label: "Üzenetküldés beállításai", scoped: false, group: "Üzenetek" },
  USER_MANAGE: { label: "Felhasználók kezelése", scoped: false, group: "Adminisztráció" },
  ROLE_MANAGE: { label: "Szerepkörök kezelése", scoped: false, group: "Adminisztráció" },
  TEAM_MANAGE: { label: "Csapatok kezelése", scoped: false, group: "Adminisztráció" },
  AIRLINE_MANAGE: { label: "Légitársaságok és sablonok kezelése", scoped: false, group: "Adminisztráció" },
  SETTINGS_MANAGE: { label: "Beállítások kezelése", scoped: false, group: "Adminisztráció" },
} as const satisfies Record<string, PermissionInfo>;

export type Permission = keyof typeof PERMISSIONS;

export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && value in PERMISSIONS;
}

export function isScope(value: unknown): value is Scope {
  return typeof value === "string" && (SCOPES as readonly string[]).includes(value);
}

/** Permissions grouped for the admin matrix, in catalog order. */
export function permissionGroups(): { group: string; permissions: Permission[] }[] {
  const groups: { group: string; permissions: Permission[] }[] = [];
  for (const key of PERMISSION_KEYS) {
    const { group } = PERMISSIONS[key];
    const existing = groups.find((g) => g.group === group);
    if (existing) existing.permissions.push(key);
    else groups.push({ group, permissions: [key] });
  }
  return groups;
}

/** The default roles the seed and the migration create. */
export const BUILT_IN_ADMIN_ROLE = "Admin";
/** The default role that keeps the trainings (docs/spec/kepzes.md, "Jogosultságok"). */
export const TRAINING_COORDINATOR_ROLE = "Oktatási koordinátor";
/** The default roles of mentoring and examining (docs/spec/kepzes.md, "Jogosultságok"). */
export const MENTOR_ROLE = "Mentor";
export const EXAMINER_ROLE = "Vizsgáztató";
/** The default role of the technical staff (docs/spec/eszkozok.md, "Jogosultságok"). */
export const TECHNICIAN_ROLE = "Műszaki";

/** The default role of those who work on the flights. */
export const AGENT_ROLE = "Ügynök";

export const DEFAULT_ROLES: { name: string; builtIn: boolean; permissions: Partial<Record<Permission, Scope>> }[] = [
  {
    name: BUILT_IN_ADMIN_ROLE,
    builtIn: true,
    permissions: Object.fromEntries(PERMISSION_KEYS.map((key) => [key, "ALL"])) as Record<Permission, Scope>,
  },
  {
    name: "Tervező",
    builtIn: false,
    permissions: {
      BOARD_VIEW: "ALL",
      ROSTER_VIEW: "ALL",
      ROSTER_DRAFT: "ALL",
      ROSTER_PUBLISH: "ALL",
      ROSTER_ACTUAL_EDIT: "ALL",
      SEGMENT_TYPE_MANAGE: "ALL",
      SCHEDULE_IMPORT: "ALL",
      PLANNING: "ALL",
      // The staffing demand against the actual roster (docs/spec/letszamigeny.md, "Jogosultság").
      STAFFING_VIEW: "ALL",
      // Anyone may report a fault (docs/spec/eszkozok.md, "Hibajegy").
      FAULT_REPORT: "ALL",
    },
  },
  {
    name: "Műszakvezető",
    builtIn: false,
    permissions: {
      TASK_VIEW: "ALL",
      TASK_RECORD: "ALL",
      TASK_STATUS: "ALL",
      TASK_ASSIGN: "ALL",
      AD_HOC_MANAGE: "ALL",
      FLIGHT_MANAGE: "ALL",
      BOARD_VIEW: "ALL",
      ROSTER_VIEW: "ALL",
      ROSTER_ACTUAL_EDIT: "ALL",
      STAFFING_VIEW: "ALL",
      // The shift lead leads the team: its members' training data (docs/spec/kepzes.md, "Nézetek").
      TRAINING_VIEW: "TEAM",
      // Messages (docs/spec/uzenetek.md, "Jogosultságok").
      MESSAGE_VIEW: "ALL",
      MESSAGE_RECORD: "ALL",
      MESSAGE_SEND: "ALL",
      // Every fault and the state of the equipment (docs/spec/eszkozok.md, "Jogosultságok").
      FAULT_REPORT: "ALL",
      FAULT_VIEW: "ALL",
    },
  },
  {
    name: TRAINING_COORDINATOR_ROLE,
    builtIn: false,
    permissions: {
      TRAINING_MANAGE: "ALL",
      TRAINING_VIEW: "ALL",
      // E-exams, examining and release (docs/spec/kepzes.md, "Jogosultságok").
      EXAM_EDIT: "ALL",
      EXAMINING: "ALL",
      RELEASE: "ALL",
      FAULT_REPORT: "ALL",
    },
  },
  {
    name: MENTOR_ROLE,
    builtIn: false,
    permissions: { MENTORING: "ALL", FAULT_REPORT: "ALL" },
  },
  {
    name: EXAMINER_ROLE,
    builtIn: false,
    permissions: { EXAMINING: "ALL", FAULT_REPORT: "ALL" },
  },
  {
    name: TECHNICIAN_ROLE,
    builtIn: false,
    permissions: { EQUIPMENT_MANAGE: "ALL", FAULT_MANAGE: "ALL", FAULT_REPORT: "ALL", FAULT_VIEW: "ALL" },
  },
  {
    name: AGENT_ROLE,
    builtIn: false,
    permissions: {
      TASK_VIEW: "SELF",
      TASK_RECORD: "SELF",
      TASK_STATUS: "SELF",
      TRAINING_VIEW: "SELF",
      // The messages of the flights of their tasks, sending on their own part
      // (docs/spec/uzenetek.md, "Jogosultságok").
      MESSAGE_VIEW: "SELF",
      MESSAGE_SEND: "SELF",
      // Reporting faults and seeing their own (docs/spec/eszkozok.md, "Hibajegy").
      FAULT_REPORT: "ALL",
      FAULT_VIEW: "SELF",
      // Their own published and actual roster (docs/spec/beosztas.md, "Az
      // ügynök saját beosztása és a naptár").
      ROSTER_VIEW: "SELF",
    },
  },
];
