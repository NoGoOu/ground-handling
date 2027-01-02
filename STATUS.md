# STATUS

*Frissítve: 2027. január 2. · CLAUDE.md 80. verzió*

## Mi készült el

- `docs/tervek/szerver.md` 1. lépése: `docker-compose.local.yml` négy szolgáltatással, a közös részek a `docker-compose.base.yml`-ben, és egyetlen parancs: `ops\laptop.cmd`. 2. lépése: README, „Szerver a saját laptopon”. Külön példányban, kitalált járatlistával kipróbálva: telepítés, betöltés, frissítés, mentés, visszaállítás, átköltözés.
- 4. lépése, finomítások:
  - Kiosztó: ha egy részre nincs jelölt, egy saját kiosztás áthelyezésével szabadít fel embert, a naplóban „csere” okkal. Ad hoc feladatért járatos taskot is mozgathat, ha azt más azonnal átveszi (a projekt gazdájának döntése, 2026. december 28.). Egy szimulált napon 49 járattal 7, 98 járattal 13 csere volt; zárolt vagy elkezdett részhez nem nyúlt, a reggel kiosztatlan részek száma 2-ről 1-re, illetve 5-ről 3-ra csökkent.
  - TRN nap csak az általános munkarend munkanapjára kerül, naponta legfeljebb 6 emberrel, a legrégebben lejárt kerül előre.
  - A dolgozó a „Beosztásom” oldalon visszavonhatja az el nem bírált szabadságkérését.
  - A taskra mutató link csak annak látszik, aki megnyithatja (képzési folyamat, járatlista, sávos nézet).
- 3a. lépése: minden letöltött pillanatkép megmarad, a lezárt napokéi tömörítve; tárhely és figyelmeztetés az Admin oldalon.
- 3b. lépése, első fele: a beosztás-készítő a jövőbeli nap mintájának munkaszüneti napot csak akkor vesz, ha a 8 héten belül máskor nem volt járat, vagy ha a tervezett nap maga is az.
- 3. lépése folyamatban: az ASUS-on a valós forrással fut; hátravan a korábbi Ikarus-mentés és a január újratervezése.
- Javítva: a felhasználónév kisbetűvel tárolódik, de a belépés eddig megkülönböztette a nagybetűt.

## Állapot

- Utolsó kód-commit: `feat: a holiday stands for another day only when nothing else can`.
- Tesztek: 1234 zöld; tsc, lint és build tiszta. Az új migráció (`ikarus_snapshots`) a fejlesztői adatbázison lefutott.
- Az előkitöltés a valós mentéssel, a szerkesztő és a zárolás hosszú érintése valódi telefonon még nem futott. Az adatbázisos részekre nincs automatikus teszt, csak kézi próba.

## Eltérések a leírástól

- A mintanapnál az áthelyezett pihenőnap nem számít munkaszüneti napnak; a beállításokban felvett munkaszüneti nap igen, az áthelyezett munkanap nem.
- A már lefutott migrációk megjegyzései a régi `docs/tervek/` fájlokra mutatnak; lefutott migráció nem módosítható.

## Kérdések a tervezéshez

- nincs új

## Következő lépés

- `docs/tervek/szerver.md` 3b. lépésének második fele: a publikálás visszavonása.
- A projekt gazdájáé: a légitársaság-sablon kitöltése, és a Ryanair szakaszainak összekötése a mérföldkövekkel.
