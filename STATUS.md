# STATUS

*Frissítve: 2026. december 26. · CLAUDE.md 64. verzió*

## Mi készült el

- `docs/tervek/feladat-idovonal.md` 1. lépése: a négy ablakérték a sémában, a számításban, a sablon űrlapján és a riportban; a szakaszok táblája; migráció (`20261226180000_task_windows`), amely a régi értékeket átszámolja, majd a három régi oszlopot törli.
- 2. lépése: a szakaszok számítása (`lib/timeline/segments.ts`): horgonyok, mérföldkőhöz kötés, megnyúló és nulla hosszú szakasz, óra szerinti idő, alszakaszok. A felületen még nem látszik (3–4. lépés).
- Az Ikarus-import és a folyamatos frissítés csak a Ryanair (FR) járatait veszi át (a projekt gazdájának döntése, 2026. december 26.).
- Teszt ellenőrzi, hogy a séma `@default` értékei egyeznek a kódbeli állandókkal.

## Állapot

- Utolsó kód-commit: `feat: calculate the segments of a task`.
- Tesztek: 945 zöld; tsc, lint és build tiszta. A migráció a fejlesztői adatbázison lefutott, a sablonok ablakai nem változtak (3000 véletlen járaton is összevetve a régi képlettel).
- Az Ikarus-frissítés a valós forrással és Raspberry Pi-n még nem futott.

## Eltérések a leírástól

- `docs/spec/jaratok.md` („Sablon és mérföldkövek”, 8. szabály, „Ügynök-foglaltság”): a `travelMinutes`, `postDepartureMinutes` és `departureReportMinutes` helyett a négy ablakérték. Az érkezési ablak vége már nem az utolsó érkezési mérföldkőtől függ.
- Az új sablon a Ryanair-értékekkel indul (20 / 25 / 60 / 20, legkisebb szünet 60). A demo sablon ablakai változatlanok (5 / 15 / 45 / 15, szünet 15).
- `docs/spec/jaratrend-import.md`, „Összefésülés”: nem minden járat kerül be, csak az FR; a többit az import kihagyja és megszámolja (`lib/ikarus/handled.ts`). Az importtal létrejövő légitársaság a Ryanair-időket kapja, nem a demo sablont.
- A lezárt taskok régi pillanatképe nem íródott át, a négy értéket beolvasáskor számoljuk ki belőle.

## Kérdések a tervezéshez

- Megerősítendő értelmezések a szakaszoknál: hosszú fordulónál a „csak érkezés” és a „csak indulás” szakaszai látszanak; az ablakból kilógó szakaszt az ablak szélén levágjuk és jelöljük, kivéve az óra szerint rögzített véget.

## Következő lépés

- `docs/tervek/feladat-szabalyok.md`, terv-jóváhagyás után; utána az idővonal 3. lépése (a szerkesztő).
