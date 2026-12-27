import { describe, expect, it } from "vitest";
import { adHocWindow, afterStep, hasStarted, momentsOf, placeChange, placeLabel } from "@/lib/adhoc";
import { buildBoard, type BoardSegment, type BoardTask } from "@/lib/board";
import { staffingDay } from "@/lib/staffing/day";
import { demandWindows } from "@/lib/staffing/demand";
import { parseLocalDateTime } from "@/lib/time";

const at = (local: string) => parseLocalDateTime(local)!;
const times = (start: string, end: string, travelBeforeMinutes = 0, travelAfterMinutes = 0) => ({
  start: at(start),
  end: at(end),
  travelBeforeMinutes,
  travelAfterMinutes,
});

describe("the occupancy window of an ad hoc task", () => {
  it("is the work itself without travel", () => {
    expect(adHocWindow(times("2027-01-12T10:00", "2027-01-12T11:30"))).toEqual({
      part: "WHOLE",
      start: at("2027-01-12T10:00"),
      end: at("2027-01-12T11:30"),
    });
  });

  it("is wider by the travel there and back", () => {
    const window = adHocWindow(times("2027-01-12T10:00", "2027-01-12T11:30", 15, 20));
    expect([window.start, window.end]).toEqual([at("2027-01-12T09:45"), at("2027-01-12T11:50")]);
  });

  it("may reach over midnight", () => {
    const window = adHocWindow(times("2027-01-12T23:30", "2027-01-13T00:30", 45, 0));
    expect([window.start, window.end]).toEqual([at("2027-01-12T22:45"), at("2027-01-13T00:30")]);
  });
});

describe("the places of an ad hoc task", () => {
  const place = (number: number, agentId: string | null = null) => ({ number, agentId });

  it("are numbered only when there are more", () => {
    expect(placeLabel("Raktár", 1, 1)).toBe("Raktár");
    expect(placeLabel("Raktár", 2, 3)).toBe("Raktár 2");
  });

  it("grow with the lowest free numbers", () => {
    expect(placeChange([], 2)).toEqual({ add: [1, 2], remove: [] });
    expect(placeChange([place(1), place(3)], 4)).toEqual({ add: [2, 4], remove: [] });
  });

  it("shrink from the free ones, then from the end", () => {
    const places = [place(1), place(2, "anna"), place(3, "bela"), place(4)];
    expect(placeChange(places, 3).remove.map((p) => p.number)).toEqual([4]);
    expect(placeChange(places, 1).remove.map((p) => p.number)).toEqual([4, 1, 3]);
    expect(placeChange(places, 4)).toEqual({ add: [], remove: [] });
  });
});

describe("the status of a place", () => {
  it("goes by the buttons, which record the time", () => {
    expect(afterStep("PLANNED", "start")).toEqual({ status: "IN_PROGRESS", moment: "START" });
    expect(afterStep("IN_PROGRESS", "finish")).toEqual({ status: "COMPLETED", moment: "END" });
  });

  it("does not skip a step", () => {
    expect(afterStep("PLANNED", "finish")).toBeNull();
    expect(afterStep("IN_PROGRESS", "start")).toBeNull();
    expect(afterStep("COMPLETED", "finish")).toBeNull();
    expect(afterStep("PLANNED", "back")).toBeNull();
  });

  it("goes back one step without recording", () => {
    expect(afterStep("COMPLETED", "back")).toEqual({ status: "IN_PROGRESS", moment: null });
    expect(afterStep("IN_PROGRESS", "back")).toEqual({ status: "PLANNED", moment: null });
  });

  it("tells which times count", () => {
    expect([momentsOf("PLANNED"), momentsOf("IN_PROGRESS"), momentsOf("COMPLETED")]).toEqual([[], ["START"], ["START", "END"]]);
  });

  it("locks the whole task once anyone has started", () => {
    expect(hasStarted([{ status: "PLANNED" }, { status: "PLANNED" }])).toBe(false);
    expect(hasStarted([{ status: "PLANNED" }, { status: "IN_PROGRESS" }])).toBe(true);
  });
});

describe("an ad hoc task on the band view and in the staffing demand", () => {
  const window = adHocWindow(times("2027-01-12T10:00", "2027-01-12T11:00", 15, 15));
  const box = (id: string, agentId: string | null): BoardTask => ({
    id,
    adHocId: "task",
    taskTypeCode: "ADHOC",
    flightLabel: "Raktár",
    stand: "–",
    status: "PLANNED",
    late: null,
    type: null,
    arrivalAgentId: agentId,
    departureAgentId: null,
    windows: [window],
  });
  const flight: BoardTask = {
    ...box("flight", "anna"),
    adHocId: undefined,
    flightId: "f1",
    type: "QUICK",
    windows: [{ part: "WHOLE", start: at("2027-01-12T11:10"), end: at("2027-01-12T12:00") }],
  };
  const shift: BoardSegment = {
    id: "s",
    userId: "anna",
    start: at("2027-01-12T06:00"),
    end: at("2027-01-12T14:00"),
    typeName: "Műszak",
    operative: true,
    createBlock: false,
    travelBeforeMinutes: 0,
    travelAfterMinutes: 0,
    location: null,
    description: null,
  };
  const agents = [{ id: "anna", name: "Anna" }];

  it("conflicts with a flight through its travel back", () => {
    const board = buildBoard({ tasks: [box("p1", "anna"), flight], segments: [shift], agents });
    expect(board.lanes[0].boxes.map((b) => [b.taskId, b.adHocId ?? null, b.conflicts])).toEqual([
      ["p1", "task", ["OVERLAP"]],
      ["flight", null, ["OVERLAP"]],
    ]);
  });

  it("waits among the unassigned without an agent", () => {
    const board = buildBoard({ tasks: [box("p1", null)], segments: [shift], agents });
    expect(board.unassigned.map((b) => b.taskId)).toEqual(["p1"]);
  });

  it("counts once for each person, under its own task type", () => {
    const windows = demandWindows([
      { taskType: "ADHOC", windows: [window] },
      { taskType: "ADHOC", windows: [window] },
      { taskType: "GOU", windows: flight.windows },
    ]);
    const bands = staffingDay("2027-01-12", windows, [], null).bands;
    const band = (time: string) => bands.find((b) => b.start.getTime() === at(`2027-01-12T${time}`).getTime())!;
    expect([band("09:30").total, band("09:45").total, band("11:00").total]).toEqual([0, 2, 3]);
    expect(band("11:00").byType).toEqual({ ADHOC: 2, GOU: 1 });
  });

  it("counts on both days over midnight", () => {
    const night = demandWindows([{ taskType: "ADHOC", windows: [adHocWindow(times("2027-01-12T23:30", "2027-01-13T00:30"))] }]);
    const busy = (day: string) => staffingDay(day, night, [], null).bands.filter((b) => b.total > 0).length;
    expect([busy("2027-01-12"), busy("2027-01-13")]).toEqual([2, 2]);
  });
});
