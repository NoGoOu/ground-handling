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

## Még hátravan a mintanapból

A beosztás-készítő mintájába (`docs/spec/beosztas-keszito.md`, „A beosztás elkészítése”) az a task se számítson be, amely csak azért jött létre, mert a mintanap ügynökének hiányzott egy jogosítása. A tervezőre ugyanez a szabály érvényes (`docs/spec/feladat-szabalyok.md`, „Kiértékelés”, „Jogosítástól függő feltétel”).

## ATA és ATD a blokkidőből

A projekt gazdája jelezte (2027. január 2.): az import az `actualTime` mezőt veszi ATA-nak és ATD-nek, pedig az a földet érés, illetve a felszállás. A rendszerben az ATA az on-block, az ATD az off-block (`docs/spec/jaratok.md`). Egy lekérésen mérve a felszállás 4–16 perccel (jellemzően kb. 10) az off-block után, a földet érés 3–8 perccel az on-block előtt van.

- **Forrás:** a rekord `blockTime` mezője (`nn.hh.éééé óó:pp`, UTC, nappal együtt), érkezésnél és indulásnál is.
- **Ha a rekordban van `blockTime` mező, de üres:** nincs ATA, illetve ATD, akkor sem, ha az `actualTime` ki van töltve (a gép leszállt, de még nem állt be).
- **Ha a rekordban nincs ilyen mező** (a korábbi, félórás mentés): az `actualTime` marad, közelítésként.
- Ha egyszer megjelent, megmarad, mint eddig; a későbbi, eltérő érték felülírja. Az üzenetből jött ATA és ATD továbbra is erősebb.
- **A már beírt rossz értékek javítása:** a frissítés mappájának újra beolvasása (`ikarus-import --dir /ikarus --apply`) a folyamatos gyűjtés minden járatán kijavítja az ATA-t és az ATD-t, mert a pillanatképek a teljes rekordot őrzik. Amelyik Ikarusból jött érték az új szabály szerint üres, az törlődik; az üzenetből jött és a kézi érték nem.
- A tesztek kitalált mintája (`lib/ikarus/sample.fixture.ts`) kapja meg a mezőt, a mező nélküli régi alakra is legyen teszt.

## Lépésterv

1. Kész: összeállítás és parancsok.
2. Kész: README.
3. Folyamatban: a rendszer az ASUS-on fut; a folyamatos frissítés a valós forrással megy, a személyzet és a feladatszabályok bent vannak. A korábbi Ikarus-mentés is be van olvasva. Hátravan a január újratervezése.
3a. Kész: a pillanatképek megőrzése; az ASUS-ra az `ops\laptop.cmd update` viszi fel.
3b. Kész: a publikálás visszavonása a tesztben (`docs/spec/beosztas.md`, „Beosztás rétegei”).
3c. Kész: a mintanap és a régi járatok újraértékelése. Az ASUS-on hátravan: frissítés, újraértékelés, a január újratervezése.
3d. A jogosítás hiánya miatti task kihagyása a mintából (fent), teszttel; és a kód megjegyzései, amelyek még erre a tervre mutatnak (`A mintanap`, `Publikálás visszavonása a tesztben`), a `docs/spec/` új helyeire mutassanak. Nem sürgős.
3e. **Sürgős, ez épül most, a 3d. előtt:** ATA és ATD a blokkidőből (fent), tesztekkel; README.
4. Kész: finomítások (`docs/spec/kioszto.md`, `docs/spec/beosztas-keszito.md`).
5. Egy hét futás után: a kiosztatlan részek, a lefedettség, a hiányzó órák és a hibák áttekintése; STATUS.md.
