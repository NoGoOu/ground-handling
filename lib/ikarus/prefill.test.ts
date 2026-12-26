import { describe, expect, it } from "vitest";
import { prefill } from "@/lib/ikarus/prefill";
import type { Setup } from "@/lib/rule-sheets/columns";
import { readWorkbook, writeWorkbook } from "@/lib/rule-sheets/workbook";

// Made-up airlines and stands (docs/spec/jaratrend-import.md, "Adatvédelem").

const current: Setup = {
  airlines: [{ id: "a1", code: "QQ", name: "Kitalált Air", handling: "YES", character: "PAX", handledParts: "BOTH", note: null }],
  rules: [],
  times: [],
  stands: [{ code: "901", bridge: true, note: null }],
  aircraftTypes: [],
  taskTypes: [],
  sets: [],
};
const leg = (airline: string, stand: string | null, aircraftType: string | null) => ({ airline, stand, aircraftType });

describe("the workbook filled in from the backup (docs/tervek/feladat-szabalyok.md)", () => {
  const { setup, info } = prefill(current, [
    leg("QQ", "901", "320"),
    leg("QX", "902", "77F"),
    leg("QX", "902", "77F"),
    leg("QX", "9 02", "320"),
    leg("?", "903", "XXX"),
    leg("QX", null, null),
  ]);

  it("keeps what is set and adds the airlines, not handled, by their flights", () => {
    expect(setup.airlines.map((a) => [a.code, a.name, a.handling])).toEqual([
      ["QX", "QX", "NO"],
      ["QQ", "Kitalált Air", "YES"],
    ]);
    expect(info.airlines!.get("QX")).toEqual({ flights: 4, types: "77F, 320" });
  });

  it("adds the stands and the aircraft types, without saying what they are", () => {
    expect(setup.stands).toEqual([
      { code: "902", bridge: null, note: null },
      { code: "901", bridge: true, note: null },
    ]);
    expect(info.stands!.get("902")).toEqual({ flights: 3, airlines: "QX" });
    expect(setup.aircraftTypes.map((type) => type.code)).toEqual(["320", "77F"]);
    expect(info.aircraftTypes!.get("320")).toEqual({ flights: 2, airlines: "QQ, QX" });
  });

  it("can be read back", () => {
    const { setup: read, problems } = readWorkbook(writeWorkbook(setup, info));
    expect(problems).toEqual([]);
    expect(read.airlines!.map((a) => a.code)).toEqual(["QX", "QQ"]);
    expect(read.stands).toEqual(setup.stands);
  });
});
