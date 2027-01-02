# STATUS

*Frissítve: 2027. január 2. · CLAUDE.md 81. verzió*

## Mi készült el

- `docs/tervek/szerver.md` 1. lépése: `docker-compose.local.yml` négy szolgáltatással, a közös részek a `docker-compose.base.yml`-ben, és egyetlen parancs: `ops\laptop.cmd`. 2. lépése: README, „Szerver a saját laptopon”. Külön példányban, kitalált járatlistával kipróbálva: telepítés, betöltés, frissítés, mentés, visszaállítás, átköltözés.
- 4. lépése, finomítások:
  - Kiosztó: ha egy részre nincs jelölt, egy saját kiosztás áthelyezésével szabadít fel embert, a naplóban „csere” okkal. Ad hoc feladatért járatos taskot is mozgathat, ha azt más azonnal átveszi (a projekt gazdájának döntése, 2026. december 28.). Egy szimulált napon 49 járattal 7, 98 járattal 13 csere volt; zárolt vagy elkezdett részhez nem nyúlt, a reggel kiosztatlan részek száma 2-ről 1-re, illetve 5-ről 3-ra csökkent.
  - TRN nap csak az általános munkarend munkanapjára kerül, naponta legfeljebb 6 emberrel, a legrégebben lejárt kerül előre.
  - A dolgozó a „Beosztásom” oldalon visszavonhatja az el nem bírált szabadságkérését.
  - A taskra mutató link csak annak látszik, aki megnyithatja (képzési folyamat, járatlista, sávos nézet).
- 3a. lépése: minden letöltött pillanatkép megmarad, a lezárt napokéi tömörítve; tárhely és figyelmeztetés az Admin oldalon.
- 3b. lépése: a „Havi beosztás” oldalon fejlesztői és helyi teszt módban visszavonható a hónap holnaptól hátralévő napjainak publikálása; a beosztás-készítő munkaszüneti napot csak akkor vesz mintának, ha más nincs. Az adatbázis másolatán végigpróbálva: publikálás, kézi módosítás, visszavonás, újrafuttatás, újrapublikálás, éles módú tiltás.
- 3c. lépése: a mintanap 16 hétre visszamenőleg, a hiányos napok a teljesek mögött, a munkaszüneti napok leghátul; a már nem szükséges task a mintába nem számít. A múltbeli járatokat a `run task-rules reevaluate --from <nap>` parancs igazítja a mostani szabályokhoz. Az adatbázis másolatán, 688 kitalált járattal kipróbálva: próbafuttatás, írás, ismételt futás (már nem változtat), beosztás-készítés, éles módú tiltás.
- 3. lépése folyamatban: az ASUS-on a valós forrással fut, a korábbi Ikarus-mentés is be van olvasva; hátravan a január újratervezése.
- Javítva: a felhasználónév kisbetűvel tárolódik, de a belépés eddig megkülönböztette a nagybetűt.

## Állapot

- Utolsó kód-commit: `feat: bring past flights to the task rules of now`.
- Tesztek: 1247 zöld; tsc, lint és build tiszta. Új migráció nincs.
- Az előkitöltés a valós mentéssel, a szerkesztő és a zárolás hosszú érintése valódi telefonon még nem futott. Az adatbázisos részekre nincs automatikus teszt, csak kézi próba.

## Eltérések a leírástól

- A mintanapnál a „járatok száma” minden nem törölt járat, a task nélküli is; az éjszakázó járat mindkét napján számít. A legforgalmasabb napba a munkaszüneti nap is beleszámít.
- Az újraértékelő parancs a megadott naptól minden el nem kezdett járatot megnéz, a jövőbelieket is. Az utólag létrejött múltbeli task kiosztatlan, ezért a múltbeli napok létszámigénye változhat.
- A mintanapnál az áthelyezett pihenőnap nem számít munkaszüneti napnak; a beállításokban felvett munkaszüneti nap igen, az áthelyezett munkanap nem.
- A visszavont hónapot a havi menet lezártnak veszi: nemcsak nem publikálja, a tervezetét sem készíti el magától; azt a tervező futtatja.
- A több hónapra szóló publikálás kettéválik, a többi hónap napjai publikálva maradnak. A visszavont napok kiszámolt helyei is törlődnek, hogy az áttekintés ne mutasson elavult számokat.
- A kiosztó csak az aktuális napot rendezi, ezért egy későbbi nap kiosztásai nem a következő körben, hanem azon a napon kerülnek sorra (a terv „a következő körben” írja).
- A már lefutott migrációk megjegyzései a régi `docs/tervek/` fájlokra mutatnak; lefutott migráció nem módosítható.

## Kérdések a tervezéshez

- Ha egy szabály az ügynök hiányzó jogosításától függ, a múltbeli, kiosztott napon létrejött plusz task a mintába is beszámít; a `docs/spec/feladat-szabalyok.md` szerint a tervező úgy számol, mintha nem kellene. Kimaradjon a mintából?

## Következő lépés

- `docs/tervek/szerver.md` 3. lépése az ASUS-on: frissítés, a múltbeli járatok újraértékelése, a január visszavonása, újrafuttatása és publikálása.
- A projekt gazdájáé: a légitársaság-sablon kitöltése, és a Ryanair szakaszainak összekötése a mérföldkövekkel.
