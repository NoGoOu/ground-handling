# STATUS

*Frissítve: 2026. december 27. · CLAUDE.md 68. verzió*

## Mi készült el

- `docs/tervek/feladat-idovonal.md` 3. lépése (szerkesztő), 3/4. rész: a Feladatszabályok „Idők” soraiból nyíló idővonal: húzás, átméretezés, az ablak széle, hozzáadás, adatlap, visszavonás, mentés; telefonról és billentyűzetről is. Hátravan a bontás, az összekötés és a másolás.
- Ugyanennek 2a. lépése: a Ryanair induló sablonja.
- `docs/tervek/feladat-szabalyok.md` mind a 6 lépése: adatmodell, kiértékelés, újraértékelés, importok, Excel és Admin-felület. Kezelt légitársaság: a Ryanair és a kitalált Demo Fapados.

## Állapot

- Utolsó kód-commit: `feat: drag the segments and the windows of a timeline`.
- Tesztek: 1025 zöld; tsc, lint és build tiszta. A migrációk a fejlesztői adatbázison lefutottak.
- Az Ikarus-frissítés a valós forrással és Raspberry Pi-n, az előkitöltés a valós mentéssel még nem futott.

## A `docs/spec/`-be írandó

- `jaratok.md`, „Feladattípusok”: a taskok szabályokból készülnek (feltételek, első illő sor, létszám és sorszám, elsődleges, tartalék elsődleges figyelmeztetéssel); a kezelt részek és naplózásuk; az újraértékelés esetei, „nem szükséges” állapot, visszaállás; a járatok task nélkül a napi lista alján.
- `jaratok.md`, „Sablon és mérföldkövek”: a sablon a készletből és az időkből áll össze; a módosítás új sablonváltozatot ad, az elkezdett és a lezárt task a sajátjával marad (eddig minden nem lezárt taskra hatott); légitársaságonkénti sablonszerkesztő nincs.
- `jaratok.md`, `tervezo.md`, `beosztas.md`: ugyanazon a járaton két task akkor sem lehet egy emberé, ha a feladattípusuk azonos.
- `jaratrend-import.md`: a nem kezelt légitársaságok kihagyása; az előkitöltés (`scripts/ikarus-prefill.ts`).
- `kepzes.md`: a követelmény a szabályból és a légitársaság idejéből jön.
- Új rész: a beállítás Excelben (a Feladatszabályok és az Idők lap a teljes lista, a többi lapról semmi nem törlődik).

## Eltérések a leírástól

- A szerkesztő helye a Feladatszabályok „Idők” sora, mert a sablon admin felületét a feladatszabályok kiváltották.
- Másik légitársaságra váltáskor a járat taskjai nem törlődnek és készülnek újra, hanem a szabályok szerint változnak, a kiosztás megmarad.
- A járatrend-import a nem kezelt légitársaság új járatait hagyja ki; a már bent lévő járatait tovább követi.
- A „különböző ember” szabály a kiosztóban a Pi-teszt 4. lépésével épül, mert a kiosztó még nincs meg.
- Rögzített rész nem vehető ki a kezelt részek közül. Szabály, amelyhez task tartozik, nem törlődik, csak kikapcsol.
- A szakaszok nincsenek az Excelben: meglévő sornál megmaradnak, új Ryanair-sor az induló szakaszokat kapja.
- A csak érkezési vagy csak indulási részből álló Ryanair-sablon csak a saját esetének szakaszait kapja.

## Kérdések a tervezéshez

- Az Excel-sablon mintasorai még a régi időket mutatják (5/15/40). Frissítsük a mostaniakra (20/20/60)?
- Megerősítendő helyőrző: vegyes légitársaságnál az ismeretlen géptípus utasjáratnak számít.
- Megerősítendő helyőrző: hosszú fordulónál, ha az elsődleges task két ügynöke közül bármelyiknek nincs meg a jogosítása, az hiánynak számít; kiosztás nélkül nem.
- A régi `AirlineTaskType` és `TaskRequirement` táblát már csak a demo adatok és a szkriptek írják. Törölhetők egy későbbi migrációban?

## Következő lépés

- `docs/tervek/feladat-idovonal.md` 3. lépése: a szerkesztő. Közben a projekt gazdája kitöltheti a légitársaság-sablont.
