import { addMinutes, diffMinutes, type Anchor, type Timeline } from "@/lib/turnaround";
import { formatClock, formatRelative, type TimeForm } from "./time-text";

// The marks above the timeline of the segment editor
// (docs/tervek/feladat-idovonal.md, "Szerkesztő (a sablon admin felületén)"). Pure.

export interface Tick {
  at: Date;
  label: string;
}

const STEPS = [5, 10, 15, 30, 60, 120, 240];
const MOST = 9;

/**
 * Round clock times, or round distances from the anchors: from the arrival up
 * to the departure, from the departure after it.
 */
export function rulerTicks(timeline: Pick<Timeline, "arrivalAnchor" | "departureAnchor">, start: Date, end: Date, form: TimeForm): Tick[] {
  const step = STEPS.find((s) => diffMinutes(end, start) / s <= MOST) ?? STEPS[STEPS.length - 1];
  const from = (zero: Date, low: Date, high: Date, label: (time: Date, minutes: number) => string): Tick[] => {
    const ticks: Tick[] = [];
    for (let minutes = Math.ceil(diffMinutes(low, zero) / step) * step; minutes <= diffMinutes(high, zero); minutes += step) {
      const at = addMinutes(zero, minutes);
      ticks.push({ at, label: label(at, minutes) });
    }
    return ticks;
  };
  if (form === "clock") return from(new Date(0), start, end, formatClock);
  const { arrivalAnchor: arrival, departureAnchor: departure } = timeline;
  const told = (anchor: Anchor) => (_: Date, minutes: number) => formatRelative(anchor, minutes);
  if (!arrival || !departure) return from((arrival ?? departure)!, start, end, told(arrival ? "ARRIVAL" : "DEPARTURE"));
  return [
    ...from(arrival, start, departure, told("ARRIVAL")).filter(({ at }) => diffMinutes(departure, at) > step / 2),
    ...from(departure, departure, end, told("DEPARTURE")),
  ];
}
