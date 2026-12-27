import { describe, expect, it } from "vitest";
import { rulerTicks } from "./ruler";
import { parseClock } from "./time-text";

const at = (clock: string) => parseClock(clock)!;
const labels = (...args: Parameters<typeof rulerTicks>) => rulerTicks(...args).map((tick) => tick.label);

describe("the marks above the timeline", () => {
  const flight = { arrivalAnchor: at("12:00"), departureAnchor: at("12:25") };

  it("count from the arrival, then from the departure, without crowding it", () => {
    expect(labels(flight, at("11:35"), at("12:50"), "relative")).toEqual(["É−20", "É−10", "É", "É+10", "I", "I+10", "I+20"]);
  });

  it("are round clock times", () => {
    expect(labels({ ...flight, arrivalAnchor: at("12:03") }, at("11:38"), at("12:53"), "clock")).toEqual(["11:40", "11:50", "12:00", "12:10", "12:20", "12:30", "12:40", "12:50"]);
  });

  it("count from the one anchor there is, and get sparser on a long flight", () => {
    expect(labels({ arrivalAnchor: null, departureAnchor: at("12:25") }, at("11:20"), at("12:50"), "relative")).toEqual(["I−60", "I−50", "I−40", "I−30", "I−20", "I−10", "I", "I+10", "I+20"]);
    expect(labels({ arrivalAnchor: null, departureAnchor: at("12:25") }, at("08:00"), at("12:50"), "relative")).toHaveLength(5);
  });
});
