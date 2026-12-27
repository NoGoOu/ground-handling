import { describe, expect, it } from "vitest";
import { messages } from "@/lib/messages";
import { parseLocalDateTime } from "@/lib/time";
import { adHocSchema, type AdHocFormInput } from "@/lib/validation/adhoc";
import { fieldErrors } from "@/lib/validation/form";

const valid: AdHocFormInput = {
  name: " Raktár ",
  description: "",
  taskTypeId: "type",
  start: "2027-01-12T10:00",
  end: "2027-01-12T11:30",
  travelBeforeMinutes: "",
  travelAfterMinutes: "",
  headcount: "1",
  location: "",
  flightId: "",
  agentId: "",
  requires: [],
};
const errorsOf = (change: Partial<AdHocFormInput>) => {
  const parsed = adHocSchema.safeParse({ ...valid, ...change });
  return parsed.success ? {} : fieldErrors(parsed.error);
};

describe("the form of an ad hoc task", () => {
  it("reads the times and leaves the empty fields out", () => {
    expect(adHocSchema.parse(valid)).toEqual({
      name: "Raktár",
      description: null,
      taskTypeId: "type",
      start: parseLocalDateTime("2027-01-12T10:00"),
      end: parseLocalDateTime("2027-01-12T11:30"),
      travelBeforeMinutes: 0,
      travelAfterMinutes: 0,
      headcount: 1,
      location: null,
      flightId: null,
      agentId: null,
      requires: [],
    });
  });

  it("takes each qualification once", () => {
    expect(adHocSchema.parse({ ...valid, requires: ["a", "b", "a"] }).requires).toEqual(["a", "b"]);
  });

  it("may reach over midnight, but not over a day", () => {
    expect(errorsOf({ start: "2027-01-12T23:00", end: "2027-01-13T02:00" })).toEqual({});
    expect(Object.keys(errorsOf({ end: "2027-01-13T10:01" }))).toEqual(["end"]);
  });

  it("refuses what makes no sense", () => {
    expect(errorsOf({ name: "  " })).toEqual({ name: messages.adHoc.errors.name });
    expect(errorsOf({ end: "2027-01-12T10:00" })).toEqual({ end: messages.adHoc.errors.endBeforeStart });
    expect(Object.keys(errorsOf({ travelBeforeMinutes: "-5" }))).toEqual(["travelBeforeMinutes"]);
    for (const headcount of ["", "0", "21", "1.5"]) expect(Object.keys(errorsOf({ headcount }))).toEqual(["headcount"]);
  });
});
