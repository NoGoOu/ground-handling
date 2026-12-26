-- Ryanair starts with the owner's times and segments
-- (docs/tervek/feladat-idovonal.md, "Ryanair induló sablonja"). Data only.

-- Only a template still at the demo values: one set by hand is left alone.
-- Completed tasks keep their own snapshot.
UPDATE "TurnaroundTemplate" t SET
  "beforeArrivalMinutes" = 20,
  "afterArrivalMinutes" = 25,
  "beforeDepartureMinutes" = 60,
  "afterDepartureMinutes" = 20,
  "minBreakMinutes" = 60
FROM "Airline" a
WHERE a."id" = t."airlineId" AND a."iataCode" = 'FR'
  AND t."minTurnaroundMinutes" = 25
  AND t."beforeArrivalMinutes" = 5
  AND t."afterArrivalMinutes" = 15
  AND t."beforeDepartureMinutes" = 45
  AND t."afterDepartureMinutes" = 15
  AND t."minBreakMinutes" = 15;

-- The segments, in the cases the template's parts can give, where it has none
-- yet. The same list as in lib/timeline/starter.ts; its test compares the two.
INSERT INTO "TemplateSegment"
  ("id", "templateId", "case", "order", "name", "startAnchor", "startOffsetMinutes", "endAnchor", "endOffsetMinutes")
SELECT gen_random_uuid()::text, t."id", s."case"::"SegmentCase", s."order", s."name",
  s."startAnchor"::"MilestoneAnchor", s."startOffset", s."endAnchor"::"MilestoneAnchor", s."endOffset"
FROM "TurnaroundTemplate" t
JOIN "Airline" a ON a."id" = t."airlineId" AND a."iataCode" = 'FR'
CROSS JOIN (VALUES
  ('TURNAROUND', 1, 'Előkészület', 'ARRIVAL', -20, 'ARRIVAL', -10),
  ('TURNAROUND', 2, 'Kiutazás', 'ARRIVAL', -10, 'ARRIVAL', -4),
  ('TURNAROUND', 3, 'Tartalék', 'ARRIVAL', -4, 'ARRIVAL', 0),
  ('TURNAROUND', 4, 'Kiszállítás', 'ARRIVAL', 0, 'ARRIVAL', 10),
  ('TURNAROUND', 5, 'Tankolás', 'ARRIVAL', 4, 'ARRIVAL', 14),
  ('TURNAROUND', 6, 'Beszállítás', 'ARRIVAL', 10, 'DEPARTURE', 0),
  ('TURNAROUND', 7, 'Pushback', 'DEPARTURE', 0, 'DEPARTURE', 5),
  ('TURNAROUND', 8, 'Visszaút', 'DEPARTURE', 5, 'DEPARTURE', 10),
  ('TURNAROUND', 9, 'Papírmunka', 'DEPARTURE', 10, 'DEPARTURE', 17),
  ('TURNAROUND', 10, 'Tartalék', 'DEPARTURE', 17, 'DEPARTURE', 20),
  ('ARRIVAL_ONLY', 1, 'Előkészület', 'ARRIVAL', -20, 'ARRIVAL', -10),
  ('ARRIVAL_ONLY', 2, 'Kiutazás', 'ARRIVAL', -10, 'ARRIVAL', -4),
  ('ARRIVAL_ONLY', 3, 'Tartalék', 'ARRIVAL', -4, 'ARRIVAL', 0),
  ('ARRIVAL_ONLY', 4, 'Kiszállítás', 'ARRIVAL', 0, 'ARRIVAL', 10),
  ('ARRIVAL_ONLY', 5, 'Visszaút', 'ARRIVAL', 10, 'ARRIVAL', 15),
  ('ARRIVAL_ONLY', 6, 'Papírmunka', 'ARRIVAL', 15, 'ARRIVAL', 22),
  ('ARRIVAL_ONLY', 7, 'Tartalék', 'ARRIVAL', 22, 'ARRIVAL', 25),
  ('DEPARTURE_ONLY', 1, 'Előkészület', 'DEPARTURE', -60, 'DEPARTURE', -50),
  ('DEPARTURE_ONLY', 2, 'Kiutazás', 'DEPARTURE', -50, 'DEPARTURE', -44),
  ('DEPARTURE_ONLY', 3, 'Tankolás', 'DEPARTURE', -44, 'DEPARTURE', -30),
  ('DEPARTURE_ONLY', 4, 'Beszállítás', 'DEPARTURE', -30, 'DEPARTURE', 0),
  ('DEPARTURE_ONLY', 5, 'Pushback', 'DEPARTURE', 0, 'DEPARTURE', 5),
  ('DEPARTURE_ONLY', 6, 'Visszaút', 'DEPARTURE', 5, 'DEPARTURE', 10),
  ('DEPARTURE_ONLY', 7, 'Papírmunka', 'DEPARTURE', 10, 'DEPARTURE', 17),
  ('DEPARTURE_ONLY', 8, 'Tartalék', 'DEPARTURE', 17, 'DEPARTURE', 20)
) AS s("case", "order", "name", "startAnchor", "startOffset", "endAnchor", "endOffset")
WHERE NOT EXISTS (SELECT 1 FROM "TemplateSegment" x WHERE x."templateId" = t."id")
  AND (t."arrivalPart" OR s."case" = 'DEPARTURE_ONLY')
  AND (t."departurePart" OR s."case" = 'ARRIVAL_ONLY');
