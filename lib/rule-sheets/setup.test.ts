import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_TEMPLATE_PARAMS, DEMO_MILESTONES } from "@/lib/demo-template";
import { messages } from "@/lib/messages";
import { cellsOf, COLUMNS, readRow, type AirlineRow, type RuleRow, type SetRow, type Setup, type TimeRow } from "./columns";
import { changesOf, checkSetup, mergeSetup, problemText, readSheets, replaceRow, replaceSet } from "./setup";
import { readWorkbook, writeWorkbook } from "./workbook";

// docs/tervek/feladat-szabalyok.md, "Beolvasás Excelből". Made-up airlines.

const t = messages.ruleSheets;

const airline = (code: string, extra: Partial<AirlineRow> = {}): AirlineRow => ({ id: `a-${code}`, code, name: `${code} Air`, handling: "YES", character: "PAX", handledParts: "BOTH", note: null, ...extra });
const rule = (order: number, name: string, extra: Partial<RuleRow> = {}): RuleRow => ({
  id: `r-${name}`,
  order,
  name,
  active: true,
  airlines: ["*"],
  except: [],
  character: "ANY",
  stand: "ANY",
  missing: null,
  taskType: "RAMP",
  count: 1,
  isPrimary: false,
  parts: "BOTH",
  set: "Alap",
  ...DEFAULT_TEMPLATE_PARAMS,
  requiredArrival: [],
  requiredDeparture: [],
  note: null,
  ...extra,
});
const NONE = { minTurnaroundMinutes: null, beforeArrivalMinutes: null, afterArrivalMinutes: null, beforeDepartureMinutes: null, afterDepartureMinutes: null, minBreakMinutes: null };
const time = (code: string, extra: Partial<TimeRow> = {}): TimeRow => ({ id: `t-${code}`, airline: code, taskType: "RAMP", character: "ANY", set: null, ...NONE, requiredArrival: [], requiredDeparture: [], note: null, ...extra });
const fullSet: SetRow[] = DEMO_MILESTONES.map((m) => ({ set: "Alap", ...m }));
const departureSet: SetRow[] = [{ set: "Indulás", order: 1, code: "ATD", name: "ATD", anchor: "DEPARTURE", offsetMinutes: 0, required: true, part: "DEPARTURE_PART" }];

const setup = (extra: Partial<Setup> = {}): Setup => ({
  airlines: [airline("QQ"), airline("QX", { handling: "NO" })],
  rules: [
    rule(10, "Rampás", { isPrimary: true }),
    rule(20, "HDS", { taskType: "HDS", stand: "BRIDGE", except: ["QX"], parts: "DEPARTURE", set: "Indulás", requiredDeparture: ["HDS"] }),
  ],
  times: [time("QQ", { beforeArrivalMinutes: 15 })],
  stands: [{ code: "901", bridge: false, note: "kitalált" }],
  aircraftTypes: [{ code: "77F", cargo: true, note: null }],
  taskTypes: [
    { code: "HDS", name: "Beszállító" },
    { code: "RAMP", name: "Rampás" },
  ],
  sets: [...fullSet, ...departureSet],
  ...extra,
});
const QUALIFICATIONS = new Set(["HDS", "RMP-1"]);
const errorsOf = (value: Setup) => checkSetup(value, QUALIFICATIONS).errors.map(problemText);
const withoutIds = (value: unknown) => JSON.parse(JSON.stringify(value, (key, v) => (key === "id" ? undefined : v)));

describe("the workbook", () => {
  it("reads back what it wrote", () => {
    const read = readWorkbook(writeWorkbook(setup()));
    expect(read.problems).toEqual([]);
    expect(withoutIds(read.setup)).toEqual(withoutIds(setup()));
    expect(changesOf(setup(), mergeSetup(setup(), read.setup))).toEqual([]);
  });

  it("has the sheets and columns of the template the owner fills in", () => {
    const template = readWorkbook(readFileSync("docs/sablonok/legitarsasag-feladatok.xlsx"));
    // Its sample rows are left out; only the "ALAP" milestone set is not a sample.
    expect(template.problems).toEqual([]);
    expect(Object.keys(template.setup)).toEqual(["sets"]);
    expect(template.setup.sets!.every((row) => row.set === "ALAP")).toBe(true);
    expect(checkSetup({ ...setup(), sets: [...setup().sets, ...template.setup.sets!] }, QUALIFICATIONS).errors).toEqual([]);
  });

  it("tells every problem of every row", () => {
    const name = t.sheets.rules;
    const header = COLUMNS.rules.map((c) => c.header);
    const row = cellsOf("rules", rule(10, "Rampás"));
    const bad = COLUMNS.rules.map((c) => ({ ...row, order: "x", parts: "Fél", set: null })[c.key] ?? null);
    const { problems } = readSheets([{ name, rows: [header, [], bad] }]);
    expect(problems.map((p) => [p.row, p.message.split(":")[0]])).toEqual([
      [3, "„Sorrend”"],
      [3, "„Részek”"],
      [3, "„Mérföldkő-készlet”"],
    ]);
    expect(readSheets([{ name, rows: [["Sorrend"], [1]] }]).problems.length).toBe(COLUMNS.rules.length - 1);
    expect(readSheets([{ name: "Munka1", rows: [["a"], ["b"]] }]).problems[0].message).toBe(t.errors.noSheet);
    expect(readWorkbook(new TextEncoder().encode("PK nem excel")).problems).toHaveLength(1);
  });
});

describe("cells", () => {
  const read = (sheet: "airlines" | "stands", cells: Record<string, string>) => readRow(sheet, (c) => cells[c.key] ?? "");

  it("take the airline codes the flight numbers have: two characters, or three letters", () => {
    for (const code of ["w6", " WZZ "]) expect(read("airlines", { code, name: "X" })).toHaveProperty("row.code", code.trim().toUpperCase());
    for (const code of ["W", "W6Z", "WZZZ", "W-"]) expect(read("airlines", { code, name: "X" })).toHaveProperty("errors");
    expect(read("airlines", { code: "QQ", name: " " })).toHaveProperty("errors");
  });

  it("empty ones mean the default: a new airline is not handled, a stand is not known", () => {
    expect(read("airlines", { code: "QQ", name: "X" })).toEqual({ row: { code: "QQ", name: "X", handling: "NO", character: "PAX", handledParts: "BOTH", note: null } });
    expect(read("stands", { code: "9 01" })).toEqual({ row: { code: "901", bridge: null, note: null } });
  });
});

describe("the check of the whole", () => {
  it("lets a right one through", () => expect(checkSetup(setup(), QUALIFICATIONS)).toEqual({ errors: [], warnings: [] }));

  it("knows every code", () => {
    const errors = errorsOf(
      setup({
        rules: [rule(10, "A", { isPrimary: true, airlines: ["QQ", "XX"], missing: "NINCS" }), rule(20, "B", { taskType: "NEM", set: "Más" })],
        times: [time("YY", { set: "Más2", requiredArrival: ["NINCS2"] })],
      }),
    );
    for (const word of ["XX", "NINCS", "NEM", "Más", "YY", "Más2", "NINCS2"]) expect(errors.some((e) => e.endsWith(`: ${word}`))).toBe(true);
  });

  it("wants the parts of the set to be the parts of the rule, for an airline's own set too", () => {
    expect(errorsOf(setup({ rules: [rule(10, "A", { isPrimary: true, parts: "ARRIVAL" })], times: [] }))).toHaveLength(1);
    expect(errorsOf(setup({ times: [time("QQ", { set: "Indulás" })] }))).toHaveLength(1);
  });

  it("checks the milestone sets by the template rules", () => {
    const [error] = errorsOf(setup({ sets: [...fullSet.filter((m) => m.code !== "ATA"), ...departureSet] }));
    expect(error).toContain("ATA");
  });

  it("wants one primary task in every case of an airline we handle", () => {
    const only = (stand: RuleRow["stand"]) => setup({ rules: [rule(10, "A", { isPrimary: true, stand }), rule(20, "B")], times: [] });
    expect(errorsOf(only("ANY"))).toEqual([]);
    // The first rule that matches counts: with no bridge that is not a primary one.
    expect(errorsOf(only("BRIDGE"))).toEqual([expect.stringContaining(t.cases.noBridge)]);
    const mixed = setup({ airlines: [airline("QQ", { character: "MIXED" })], rules: [rule(10, "A", { isPrimary: true, character: "PAX" }), rule(20, "B")], times: [] });
    expect(errorsOf(mixed)).toEqual([expect.stringContaining(t.cases.cargo)]);
  });

  it("only warns when no rule gives a task", () => {
    const { errors, warnings } = checkSetup(setup({ rules: [], times: [] }), QUALIFICATIONS);
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(1);
  });

  it("finds what is there twice", () => {
    expect(errorsOf(setup({ stands: [{ code: "901", bridge: true, note: null }, { code: "901", bridge: false, note: null }] }))).toHaveLength(1);
    expect(errorsOf(setup({ rules: [rule(10, "A", { isPrimary: true }), rule(10, "B", { taskType: "HDS" })] }))).toHaveLength(1);
  });
});

describe("a workbook over what is set now", () => {
  it("is the whole list of the rules; one that tasks have is only switched off", () => {
    const read = { rules: [{ ...rule(5, "Rampás", { isPrimary: true }), id: undefined }] };
    const after = mergeSetup(setup(), read, new Set(["HDS"]));
    expect(after.rules.map((r) => [r.name, r.id, r.active])).toEqual([
      ["Rampás", "r-Rampás", true],
      ["HDS", "r-HDS", false],
    ]);
    expect(changesOf(setup(), after)).toEqual([{ sheet: "rules", added: [], changed: ["Rampás", "HDS"], removed: [], off: ["HDS"] }]);
    // The same file once more changes nothing.
    expect(changesOf(after, mergeSetup(after, read, new Set(["HDS"])))).toEqual([]);
    expect(changesOf(setup(), mergeSetup(setup(), read))[0].removed).toEqual(["HDS"]);
  });

  it("leaves the airlines and stands that are not in it, and an empty sheet changes nothing", () => {
    const after = mergeSetup(setup(), { airlines: [airline("QX", { id: undefined })], stands: [{ code: "902", bridge: true, note: null }] });
    expect(after.airlines.map((a) => [a.code, a.id, a.handling])).toEqual([["QQ", "a-QQ", "YES"], ["QX", "a-QX", "YES"]]);
    expect(after.stands.map((s) => s.code)).toEqual(["901", "902"]);
    expect(after.rules).toEqual(setup().rules);
  });
});

describe("an edit by hand", () => {
  it("puts a rule with a taken order before the one that has it", () => {
    const before = setup();
    const after = replaceRow(before, "rules", before.rules[1], { ...before.rules[1], order: 10 });
    expect(after.rules.map((r) => [r.name, r.order, r.id])).toEqual([["Rampás", 11, "r-Rampás"], ["HDS", 10, "r-HDS"]]);
    expect(replaceRow(before, "rules", null, rule(15, "Új", { id: "x" })).rules.map((r) => [r.order, r.id])).toEqual([[10, "r-Rampás"], [20, "r-HDS"], [15, undefined]]);
  });

  it("follows an airline's new code", () => {
    const before = setup();
    const after = replaceRow(before, "airlines", before.airlines[0], { ...before.airlines[0], code: "QZ" });
    expect(after.times[0].airline).toBe("QZ");
    expect(errorsOf(after)).toEqual([]);
  });

  it("follows a milestone set's new name, and numbers its rows again", () => {
    const after = replaceSet(setup(), "Indulás", [{ ...departureSet[0], set: "Csak indulás", order: 7 }]);
    expect(after.rules[1].set).toBe("Csak indulás");
    expect(after.sets.at(-1)).toMatchObject({ set: "Csak indulás", order: 1 });
    // One still in use cannot go.
    expect(errorsOf(replaceSet(setup(), "Indulás", []))).toHaveLength(1);
  });
});
