# STATUS

*Frissítve: 2026. december 26. · CLAUDE.md 63. verzió*

## Mi készült el

- Ütemterv 1. pont (hivatkozások), 1. lépés: a megjegyzések a leírás fájljára és szakaszára mutatnak a kódban, a tesztekben (a nevükben is), a szkriptekben, a Docker-, env- és shell-fájlokban és a sémában. Az időszámítási szabályokra „time rule N” hivatkozik (`docs/spec/jaratok.md`).
- 2. lépés: a README „Mit tud” része rövid lista a `docs/spec/` fájljaira, a „Felépítés” a `docs/` szerkezetét is mutatja.
- 4. lépés: a `docs/tervek/hivatkozasok.md` törölve. (A 3. lépés kimaradt, lásd lent.)
- Külön: csomagfrissítés (`b8ddef9`): Next.js 16.5.3 és a sérülékeny csomagok. A 24 figyelmeztetésből 4 magas maradt (prisma, @prisma/config, effect, mysql2); ezekhez Prisma 8 kell.

## Állapot

- Utolsó commit: `215765e` (docs: point code comments and the README to docs/spec and docs/tervek), utána csak ez a fájl és a tervfájl törlése.
- Tesztek: 902 zöld; tsc, lint és build tiszta.
- A működés nem változott: a megjegyzések nélküli összevetésben csak 50 tesztnév és 3 súgószöveg tér el.

## Eltérések a leírástól

- A már lefutott migrációk (`prisma/migrations/`, 13 fájl) megjegyzései a régiek maradtak: ha egy lefutott migráció szövege változik, a `prisma migrate dev` az adatbázis teljes törlését kéri (kipróbálva; a `migrate deploy`-t nem érinti).
- Az alapértékek egy helyre vonása (a terv 3. lépése) nem készült el, mert kódot is érint, ez a feladat pedig csak megjegyzést és dokumentációt változtathatott.
- Az `Admin → Beállítások` három súgószövegéből kikerült a „(6. / 11. / 12. mérföldkő)” utalás (`lib/messages/hu.ts`).

## Kérdések a tervezéshez

- Alapértékek: a séma `@default` értékei a kódban is szerepelnek (`lib/settings.ts`, `lib/planning/settings.ts`, `lib/turnaround.ts`, `lib/exams/defaults.ts`). Melyik legyen a forrás, és mikor készüljön el? Ha a kód, a sémából a `@default` kikerül, és ehhez migráció kell.
- A `CLAUDE.md` ütemtervének 1. pontja és a `docs/tervek/pi-teszt.md` 3. sora még a törölt `docs/tervek/hivatkozasok.md`-re mutat.
- Prisma 8: mikor frissítsünk rá (a maradék 4 figyelmeztetés miatt)?

## Következő lépés

- Ütemterv 2. pont: folyamatos teszt valós járatokkal egy Raspberry Pi-n (`docs/tervek/pi-teszt.md`), az 1. lépéssel. A 2. lépése előtt a feladatszabályok és a feladat idővonala.
