import { listFlightChoices } from "@/lib/data/adhoc";
import { listTaskTypes } from "@/lib/data/task-types";
import { listQualifications } from "@/lib/data/training";
import { formatTime } from "@/lib/time";

/** What the form of an ad hoc task chooses from. */
export async function loadAdHocChoices(date: string, flightId: string | null) {
  const [taskTypes, flights, qualifications] = await Promise.all([listTaskTypes(), listFlightChoices(date, flightId), listQualifications(true)]);
  return {
    taskTypes: taskTypes.map((type) => ({ id: type.id, label: `${type.name} (${type.code})` })),
    flights: flights.map((flight) => ({ id: flight.id, label: `${formatTime(flight.at)} ${flight.label}` })),
    qualifications: qualifications.map((q) => ({ id: q.id, label: `${q.code} – ${q.name}` })),
  };
}

export type AdHocChoices = Awaited<ReturnType<typeof loadAdHocChoices>>;
