import { describe, expect, it } from "vitest";
import { handledLegs } from "./handled";
import { mergeSnapshots } from "./merge";
import { sampleRecord, sampleSnapshotText } from "./sample.fixture";
import { parseSnapshot } from "./snapshot";

describe("the handled airlines", () => {
  it("are the ones taken in: other flights are left out and counted", () => {
    const arrivals = [sampleRecord({ id: 1, flightNumber: "FR9001" }), sampleRecord({ id: 2, flightNumber: "QQ1" }), sampleRecord({ id: 3, flightNumber: "QQX12" })];
    const parsed = parseSnapshot(sampleSnapshotText(arrivals, [sampleRecord({ id: 4, flightNumber: "FR9002" })]), new Date("2026-10-01T06:10:00Z"));
    if (!parsed.ok) throw new Error(parsed.error);
    const { legs } = mergeSnapshots([parsed.snapshot]);
    const handled = handledLegs(legs, (airline) => airline === "FR");
    expect(handled.legs.map((leg) => leg.flightNumber).sort()).toEqual(["FR9001", "FR9002"]);
    expect(handled.skipped).toBe(2);
    expect(handledLegs(legs, (airline) => airline === "QQ").legs.map((leg) => leg.aodbId)).toEqual([2]);
  });
});
