# STATUS

*Frissítve: 2026. december 28. · CLAUDE.md 74. verzió*

## Mi készült el

- `docs/tervek/szerver.md` 1. lépése: `docker-compose.local.yml` (adatbázis, alkalmazás, Ikarus-frissítés, mentés), a közös részek a `docker-compose.base.yml`-ben. Egyetlen parancs az üzemeltetéshez: `ops\laptop.cmd` (frissítés, mentés, visszaállítás, betöltés, naplók), a meglévő szkriptekre építve.
- Kipróbálva a fejlesztői gépen, külön példányban, kitalált járatlistával: telepítés üres adatbázissal, admin, 63 kitalált ember, 54 járat; a Ryanair létrejött, és minden járata taskot kapott; belépés az otthoni hálózati címen; frissítés új verzióra; mentés, próba-visszaállítás, visszaállítás; a leállított frissítő magától újraindult.

## Állapot

- Utolsó kód-commit: `feat: run the continuous test on a laptop with Docker Compose`.
- Tesztek: 1213 zöld, az elkészült image-ben is; tsc, lint és build tiszta.
- Az Ikarus-frissítés a valós forrással, az előkitöltés a valós mentéssel, a szerkesztő és a zárolás hosszú érintése valódi telefonon még nem futott. Az adatbázisos részekre nincs automatikus teszt, csak kézi próba.

## Eltérések a leírástól

- Az adatok egy közös mappában vannak (`DATA_DIR` a `.env`-ben, a külön merevlemezen): `mentes`, `ikarus` és `betoltes` (a kitöltött Excel-fájlok és a régi Ikarus-mentés helye). A terv csak a mentés és a pillanatképek helyét írta.
- A visszaállítás idejére a laptopon az Ikarus-frissítés is leáll.
- A frissítés, ha a Docker nem fut, azonnal megáll; korábban mentés nélkül töltötte volna le az új verziót.
- A már lefutott migrációk megjegyzései a régi `docs/tervek/` fájlokra mutatnak; lefutott migráció nem módosítható.

## Kérdések a tervezéshez

- nincs új

## Következő lépés

- `docs/tervek/szerver.md` 2. lépése: README, „Szerver a saját laptopon”.
- A projekt gazdájáé: a légitársaság-sablon kitöltése, és a Ryanair szakaszainak összekötése a mérföldkövekkel (addig nem látszik tényleges sáv).
