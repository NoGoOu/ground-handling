# STATUS

*Frissítve: 2026. december 26. · CLAUDE.md 68. verzió*

## Mi készült el

- `docs/tervek/feladat-idovonal.md` 2a. lépése: a Ryanair a projekt gazdájának idejeivel és szakaszaival indul a demo adatokban, az Ikarus-importnál és az Adminban felvett Ryanair-sablonnál is (`lib/timeline/starter.ts`). Az adatmigráció (`20261226200000_ryanair_template`) csak a pontosan demo értékű Ryanair-sablont állítja át, és oda ír szakaszokat, ahol még nincs.

## Állapot

- Utolsó kód-commit: `feat: start Ryanair with its own times and segments`.
- Tesztek: 956 zöld; tsc, lint és build tiszta. A migráció a fejlesztői adatbázison lefutott.
- Az Ikarus-frissítés a valós forrással és Raspberry Pi-n még nem futott.

## Eltérések a leírástól

- A csak érkezési vagy csak indulási részből álló Ryanair-sablon csak a saját esetének szakaszait kapja (a terv erre nem tér ki).

## Kérdések a tervezéshez

- Nincs.

## Következő lépés

- `docs/tervek/feladat-szabalyok.md` 1. lépése (a terv jóváhagyva).
