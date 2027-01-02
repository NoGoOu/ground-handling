# Terv: a szerver a projekt gazdájának régi laptopján

**Állapot:** ez épül most, a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 28.): a Raspberry Pi kimarad, az egész rendszer a régi ASUS laptopján fut.

**Cél:** az alkalmazás éjjel-nappal fusson helyi teszt módban (`docs/spec/uzemeltetes.md`, „Üzemmódok”), valós, folyamatosan frissülő járatokkal, a kitalált személyzettel (`docs/spec/kitalalt-szemelyzet.md`), a havi beosztás-készítővel és a kiosztóval. Csak a projekt gazdája nézi. A fejlesztés az új laptopon marad; az ASUS csak futtat.

## A gép

- 4 mag, 24 GB memória, SSD (rendszer) és külön 1 TB-os merevlemez. Windows 11 Pro; a Windows és minden más marad rajta. Az image helyben épül, külön építőgép nem kell.
- **Ismert gond:** a gép néha nem indul el. Ezért ne kelljen újraindítani, és a mentésből egy másik gépen is gyorsan újra lehessen indítani mindent.

## Összeállítás

Megépült: `docs/spec/uzemeltetes.md`, „Szerver a saját laptopon”.

## Első feltöltés

1. Admin létrehozása; a helyi teszt módban nincs demo adat.
2. A korábbi Ikarus-mentés beolvasása, ha megvan a gépen, majd átállás a folyamatos frissítésre (README, „Folyamatos Ikarus-frissítés”).
3. A személyzet betöltése a projekt gazdájának fájljából.
4. A havi beosztás elkészítése és publikálása, a havi menet és a kiosztó bekapcsolása.

A betöltő parancsok a konténerben is futtathatók legyenek (Node telepítése nélkül), a repón kívüli fájlokkal.

## A pillanatképek megőrzése

Megépült: `docs/spec/jaratrend-import.md`, „Folyamatos frissítés”.

## Publikálás visszavonása a tesztben

A januári beosztás a járatok beolvasása előtt készült, ezért napközben üres, csak az éjszakai kötelező létszám van benne (2027. január 2-i képek: napi csúcs 28 fő, nappal 0 beosztott). A publikált nap zárolt, ezért a tesztben kell egy mód az újrakezdésre.

- **Csak fejlesztői és helyi teszt módban** (`docs/spec/uzemeltetes.md`, „Üzemmódok”). Éles módban a gomb nem látszik, és a szerver is megtagadja; ott a publikált beosztás zárolt marad (`docs/spec/beosztas.md`, „Beosztás rétegei”).
- **Gomb a „Havi beosztás” oldalon**, a választott hónapra, a tervezés és a publikálás jogával, megerősítéssel: a hónap holnaptól hátralévő napjainak publikálását vonja vissza. A mai és a múltbeli nap nem változik; az este kezdődő műszak a kezdete napjához tartozik.
- **Mit tesz, egy tranzakcióban:**
  - ezeknek a napoknak a publikált és valós műszakjai törlődnek, a kézzel módosítottak is (a megerősítés kiírja, hány műszak);
  - a publikálás időszaka a mai napig rövidül, vagy törlődik, ha egésze a jövőben van; más hónap napjait nem érinti;
  - a napok nem számítanak kézzel tervezettnek, így a „Futtatás most” újra elkészíti őket;
  - a havi menet nem publikálja magától újra: a hónapot a tervező publikálja.
- A kiosztó a saját jövőbeli kiosztásait a következő körben rendezi; a kézi kiosztáshoz nem nyúl, az ütközésként látszik.

**Munkaszüneti nap mint minta** (feltevés): a beosztás-készítő a jövőbeli nap járatait a legutóbbi azonos napból veszi (`docs/spec/beosztas-keszito.md`, „A beosztás elkészítése”). Ha az munkaszüneti nap volt (pl. január 1.), lépjen egy héttel tovább vissza, kivéve, ha a 8 héten belül csak ilyen napon volt járat. Ha a tervezett nap maga is munkaszüneti nap, a mostani szabály marad.

## A mintanap

A beosztás-készítő a jövőbeli napot egy múltbeli azonos nap járataiból számolja (`docs/spec/beosztas-keszito.md`, „A beosztás elkészítése”). Az ASUS-on a korábbi mentés 2026. szeptember 28-tól október 28-ig tart, a folyamatos frissítés december 28-án indult; a 8 hetes visszatekintés ezért nem éri el a korábbi mentést, és a nappali helyek üresek maradnak.

- **Visszatekintés:** 8 hét helyett 16 (helyőrző).
- **Hiányos nap** (pl. a gyűjtés aznap indult, vagy állt a gép) csak akkor minta, ha nincs más: hiányos, ha a járatainak száma a 16 héten belüli legforgalmasabb azonos napénak 60%-a alatt van (helyőrző). Sorrend: teljes nap, hiányos nap, munkaszüneti nap; ezeken belül a legfrissebb.
- **Régi járatok a mostani szabályokkal:** a feladatszabályok módosítása a már elindult járatokhoz nem nyúl (`docs/spec/feladat-szabalyok.md`, „Kiértékelés”), így a mintanapokon a régi szabály szerinti taskok maradnak. Egy parancs a fejlesztői és a helyi teszt módban egy megadott naptól újraértékeli az el nem kezdett taskú múltbeli járatokat is (próbafuttatás alapból, `--apply`-ra ír; csak darabszámokat ír ki). A taskok múltbeli kiosztása nem akadálya az újraértékelésnek: a már nem szükséges task a mintába nem számít.

## Lépésterv

1. Kész: összeállítás és parancsok.
2. Kész: README.
3. Folyamatban: a rendszer az ASUS-on fut; a folyamatos frissítés a valós forrással megy, a személyzet és a feladatszabályok bent vannak. A korábbi Ikarus-mentés is be van olvasva. Hátravan a január újratervezése (3b., 3c.).
3a. Kész: a pillanatképek megőrzése; az ASUS-ra az `ops\laptop.cmd update` viszi fel.
3b. **Ez épül most:** a publikálás visszavonása a tesztben és a munkaszüneti nap kihagyása a mintából (fent), tesztekkel; README.
3c. **Ez következik, még a január újratervezése előtt:** a mintanap (fent), tesztekkel; README.
4. Kész: finomítások (`docs/spec/kioszto.md`, `docs/spec/beosztas-keszito.md`).
5. Egy hét futás után: a kiosztatlan részek, a lefedettség, a hiányzó órák és a hibák áttekintése; STATUS.md.
