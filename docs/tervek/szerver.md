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

A projekt gazdája kérte (2026. december 28.): a folyamatos frissítés minden letöltött járatlistát őrizzen meg, amíg ő le nem állítja; később tesztadatnak kellenek.

- **Nincs automatikus törlés:** a 60 napos megőrzés megszűnik. Törölni csak a projekt gazdája töröl, kézzel.
- **A teljes lista** marad meg, ahogy a forrás adta, a nem kezelt légitársaságokkal együtt.
- **Tömörítés:** a lezárt napok pillanatképei tömörítve (gzip) állnak, egyenként. Tömörítéskor az eredeti csak akkor törlődik, ha a tömörített visszaolvasva azonos vele. Az import, a riport, az előkitöltés és az újraindulás utáni visszaolvasás a tömörítettet és a tömörítetlent is olvassa.
- **Hely:** az Admin oldal frissítés-kártyája mutatja az első megőrzött napot, a pillanatképek számát és méretét, és figyelmeztet, ha a merevlemezen kevés a hely (a meglévő 80%-os határ). Tele lemeznél a járatok frissítése tovább megy; csak a pillanatkép marad ki, látható hibával.
- **Saját mappa:** a jelölőfájl szabálya marad.
- **Használat tesztadatként:** az `ikarus-import` a frissítés mappájából is beolvas egy választott időszakot (`--from`, `--to`). Az adat a repóba és a tesztekbe ettől sem kerülhet.
- **Leállítás:** az `IKARUS_URL` kiürítésével; a mentett pillanatképek megmaradnak.

## Lépésterv

1. Kész: összeállítás és parancsok.
2. Kész: README.
3. Folyamatban: a rendszer az ASUS-on fut; hátravan az első feltöltés (fent) és a folyamatos frissítés első próbája a valós forrással (munkahelyi engedéllyel).
3a. **Sürgős:** a pillanatképek megőrzése (fent), tesztekkel; README. A frissítés közben is fut: az első 60 napon a mostani kód sem töröl semmit.
4. Kész: finomítások (`docs/spec/kioszto.md`, `docs/spec/beosztas-keszito.md`).
5. Egy hét futás után: a kiosztatlan részek, a lefedettség, a hiányzó órák és a hibák áttekintése; STATUS.md.
