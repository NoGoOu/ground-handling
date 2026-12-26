import { notFound } from "next/navigation";
import { MissingBadge } from "@/components/badges";
import { DelayCodeReference } from "@/components/delay-code-reference";
import { estimateText } from "@/components/estimate-note";
import { delayCodeReference } from "@/lib/data/delay-documents";
import { currentSlots } from "@/lib/data/slots";
import { listAirlineOptions } from "@/lib/data/task-types";
import { prisma } from "@/lib/db";
import { flightLabel } from "@/lib/flight";
import { messages } from "@/lib/messages";
import { fmt } from "@/lib/messages/format";
import { canManageFlights } from "@/lib/permissions";
import { requireCapability } from "@/lib/session";
import { formatDateTime, toLocalDateTimeInput } from "@/lib/time";
import type { Part } from "@/lib/turnaround";
import { recordDelay, setPartCancelled, updateFlight } from "../../actions";
import { FlightForm } from "../../flight-form";
import { CancelToggle, DelayForm } from "./delay-forms";

const t = messages.flightForm;
const person = { select: { name: true } } as const;

export default async function EditFlightPage(props: PageProps<"/flights/[id]/edit">) {
  await requireCapability(canManageFlights);
  const { id } = await props.params;
  const [flight, airlines, events] = await Promise.all([
    prisma.flight.findUnique({
      where: { id },
      include: {
        etaRecordedBy: person,
        etdRecordedBy: person,
        arrivalCancelledBy: person,
        departureCancelledBy: person,
        airline: { select: { id: true, name: true, iataCode: true } },
      },
    }),
    listAirlineOptions(),
    prisma.flightEvent.findMany({
      where: { flightId: id },
      include: { createdBy: person },
      orderBy: { createdAt: "desc" },
    }),
  ]);
  if (!flight) notFound();
  // The slot offers its target off-block for the ETD (docs/spec/uzenetek.md,
  // "Slotüzenetek (SAM, SRM)").
  const slot = flight.std ? (await currentSlots([flight.id])).get(flight.id) : undefined;

  // The delay codes to look up while the delay is recorded (docs/spec/uzenetek.md, "Késéskód").
  const reference = await delayCodeReference(flight.airlineId);

  const input = (d: Date | null) => (d ? toLocalDateTimeInput(d) : "");
  const current = (time: Date | null, info: Parameters<typeof estimateText>[0]) =>
    time ? fmt(messages.delay.current, { time: formatDateTime(time), info: estimateText(info) }) : messages.delay.none;

  // Only the parts the flight has can be cancelled or restored (time rule 11).
  const parts: { part: Part; cancelled: boolean; by: string | null; at: Date | null }[] = [];
  if (flight.sta) {
    parts.push({
      part: "ARRIVAL_PART",
      cancelled: flight.arrivalCancelled,
      by: flight.arrivalCancelledBy?.name ?? null,
      at: flight.arrivalCancelledAt,
    });
  }
  if (flight.std) {
    parts.push({
      part: "DEPARTURE_PART",
      cancelled: flight.departureCancelled,
      by: flight.departureCancelledBy?.name ?? null,
      at: flight.departureCancelledAt,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">
          {t.editTitle}: {flightLabel(flight)}
        </h1>
        <div>
          <MissingBadge arrival={flight.arrivalMissing} departure={flight.departureMissing} />
        </div>
        {(flight.ata || flight.atd) && (
          <p className="text-sm text-neutral-600">
            {fmt(t.systemTimes, {
              ata: flight.ata ? formatDateTime(flight.ata) : t.none,
              atd: flight.atd ? formatDateTime(flight.atd) : t.none,
            })}
          </p>
        )}
        <p className="text-sm text-neutral-600">{t.estimatesHint}</p>
      </div>

      <FlightForm
        action={updateFlight.bind(null, flight.id)}
        airlines={
          // The flight's own airline stays selectable even when we do not handle it.
          airlines.some((airline) => airline.id === flight.airline.id)
            ? airlines
            : [{ id: flight.airline.id, label: `${flight.airline.name} (${flight.airline.iataCode})` }, ...airlines]
        }
        submitLabel={messages.form.save}
        initial={{
          airlineId: flight.airlineId,
          inboundFlightNumber: flight.inboundFlightNumber ?? "",
          outboundFlightNumber: flight.outboundFlightNumber ?? "",
          stand: flight.stand ?? "",
          sta: input(flight.sta),
          std: input(flight.std),
          origin: flight.origin ?? "",
          destination: flight.destination ?? "",
          arrivalRegistration: flight.arrivalRegistration ?? "",
          departureRegistration: flight.departureRegistration ?? "",
          handledParts: flight.handledParts ?? "",
          arrivalFlightDate: flight.arrivalFlightDate ? flight.arrivalFlightDate.toISOString().slice(0, 10) : "",
          departureFlightDate: flight.departureFlightDate ? flight.departureFlightDate.toISOString().slice(0, 10) : "",
        }}
      />

      <section className="flex max-w-2xl flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold">{messages.delay.title}</h2>
        <p className="text-sm text-neutral-600">{messages.delay.hint}</p>
        <dl className="grid gap-1 text-sm sm:grid-cols-[4rem_1fr]">
          {flight.sta && (
            <>
              <dt className="text-neutral-500">{messages.times.eta}</dt>
              <dd>
                {current(flight.eta, {
                  source: flight.etaSource,
                  note: flight.etaNote,
                  by: flight.etaRecordedBy,
                  at: flight.etaRecordedAt,
                })}
              </dd>
            </>
          )}
          {flight.std && (
            <>
              <dt className="text-neutral-500">{messages.times.etd}</dt>
              <dd>
                {current(flight.etd, {
                  source: flight.etdSource,
                  note: flight.etdNote,
                  by: flight.etdRecordedBy,
                  at: flight.etdRecordedAt,
                })}
              </dd>
            </>
          )}
        </dl>
        <DelayCodeReference flightId={flight.id} airlineName={flight.airline.name} reference={reference} />
        <DelayForm
          action={recordDelay.bind(null, flight.id)}
          withEta={!!flight.sta && !flight.arrivalCancelled}
          withEtd={!!flight.std && !flight.departureCancelled}
          slotTarget={slot ? { input: toLocalDateTimeInput(slot.targetOffBlock), shown: formatDateTime(slot.targetOffBlock) } : null}
        />
      </section>

      <section className="flex max-w-2xl flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold">{messages.cancel.title}</h2>
        <p className="text-sm text-neutral-600">{messages.cancel.hint}</p>
        <ul className="flex flex-col gap-3">
          {parts.map(({ part, cancelled, by, at }) => (
            <li key={part} className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col">
                <span className="font-medium">{messages.part[part]}</span>
                <span className={`text-sm ${cancelled ? "text-red-700" : "text-neutral-600"}`}>
                  {!cancelled
                    ? messages.cancel.active
                    : by && at
                      ? fmt(messages.cancel.cancelledBy, { name: by, time: formatDateTime(at) })
                      : fmt(messages.cancel.partCancelled, { part: messages.part[part] })}
                </span>
              </div>
              <CancelToggle action={setPartCancelled.bind(null, flight.id, part, !cancelled)} cancelled={cancelled} />
            </li>
          ))}
        </ul>
      </section>

      <section className="flex max-w-2xl flex-col gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="font-semibold">{messages.events.title}</h2>
        {events.length === 0 ? (
          <p className="text-sm text-neutral-600">{messages.events.empty}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-neutral-100 text-sm">
            {events.map((event) => (
              <li key={event.id} className="flex flex-col gap-0.5 py-2">
                <span>
                  <span className="font-medium">{messages.events.kind[event.kind]}</span>
                  {event.part && <> · {messages.part[event.part]}</>}
                  <span className="text-neutral-500">
                    {" "}
                    · {event.createdBy?.name ?? messages.events.byMessage}, {formatDateTime(event.createdAt)}
                  </span>
                </span>
                {event.kind === "DELAY" && (
                  <span className="text-neutral-600">
                    {fmt(messages.events.estimates, {
                      eta: event.eta ? formatDateTime(event.eta) : t.none,
                      etd: event.etd ? formatDateTime(event.etd) : t.none,
                    })}
                    {event.note && <> · {event.note}</>}
                  </span>
                )}
                {event.kind === "ACTUAL" && (event.ata || event.atd) && (
                  <span className="text-neutral-600">
                    {fmt(messages.events.actual, {
                      label: event.ata ? "ATA" : "ATD",
                      time: formatDateTime((event.ata ?? event.atd)!),
                    })}
                    {event.note === "COR" && <> · {messages.flightMessages.correction}</>}
                  </span>
                )}
                {event.kind === "REGISTRATION" && event.registration && (
                  <span className="text-neutral-600">
                    {fmt(messages.events.registration, { registration: event.registration })}
                  </span>
                )}
                {event.kind === "HANDLED_PARTS" && (
                  <span className="text-neutral-600">
                    {event.handledParts ? messages.handledParts.values[event.handledParts] : messages.handledParts.airlineDefault}
                  </span>
                )}
                {event.kind === "DELAY_CODES" && event.note && <span className="text-neutral-600">{event.note}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
