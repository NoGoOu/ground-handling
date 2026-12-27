# STATUS

*Frissítve: 2026. december 27. · CLAUDE.md 72. verzió*

## Mi készült el

- A feladatszabályokra és a feladat idővonalára mutató hivatkozások a kódban, a sémában és a tesztekben a `docs/spec/` fájljaira mutatnak, a mostani szakaszcímekkel. A működés nem változott.
- `docs/tervek/pi-teszt.md` 2. lépése: a kitalált személyzet betöltése és eltávolítása (`scripts/invented-staff.ts`, használata a `README.md`-ben).

## Állapot

- Utolsó kód-commit: `docs: point the comments at the specs of the task rules and the timeline`.
- Tesztek: 1075 zöld; tsc, lint és build tiszta. A migrációk a fejlesztői adatbázison lefutottak.
- A projekt gazdájának személyzet-fájlja hiba nélkül beolvasva (63 ember, 8 csapat, 49 jogosítás, 2201 képzési rekord, 74 szabadságkérés), és a fejlesztői adatbázisba betöltve, mentés után.
- A személyzet betöltésének adatbázisos részére nincs automatikus teszt, csak kézi próba egy eldobható másolaton.
- A szerkesztő és az idővonal valódi telefonon, az Ikarus-frissítés a valós forrással és Raspberry Pi-n, az előkitöltés a valós mentéssel még nem futott.

## Eltérések a leírástól

- Hat, már lefutott migráció megjegyzése a törölt `docs/tervek/feladat-*.md` fájlokra mutat. Lefutott migráció nem módosítható, ezért így marad.
- `docs/tervek/pi-teszt.md`, „2. Kitalált személyzet”: az üresen hagyott név, csapat és cikluskezdet cellánként is generálódik, nem csak üres lapnál. A név valódiságát a rendszer nem tudja ellenőrizni: csak a már meglévő felhasználók nevével egyezőre figyelmeztet.

## Kérdések a tervezéshez

- Nincs új.

## Következő lépés

- `docs/tervek/pi-teszt.md` 3. lépése: az automatikus havi beosztás-készítő (`docs/tervek/beosztas-keszito.md`), jóváhagyás után; és a szimuláció TRN-rekordja.
- A projekt gazdájáé: a légitársaság-sablon kitöltése, és a Ryanair szakaszainak összekötése a mérföldkövekkel (addig nem látszik tényleges sáv).
