# STATUS

*Frissítve: 2026. december 27. · CLAUDE.md 68. verzió*

## Mi készült el

- `docs/tervek/pi-teszt.md` 2. lépése: a kitalált személyzet (`scripts/invented-staff.ts`): beolvasás a kitöltött `szemelyzet.xlsx`-ből soronkénti hibákkal, a hiányzó rész vagy fájl nélkül az egész generálása, véletlen szabadságkérések 3 hónapra, eltávolítás. Használata a `README.md`-ben.
- `docs/tervek/feladat-idovonal.md` minden lépése (Ryanair induló sablonja, szerkesztő, megjelenítés, egy járat szakaszainak átállítása).
- `docs/tervek/feladat-szabalyok.md` mind a 6 lépése. Kezelt légitársaság: a Ryanair és a kitalált Demo Fapados.

## Állapot

- Utolsó kód-commit: `feat: remove the invented staff`.
- Tesztek: 1075 zöld; tsc, lint és build tiszta. A migrációk a fejlesztői adatbázison lefutottak.
- A szerkesztőt és az idővonalat böngészőben próbáltam ki, telefonméretben is; valódi telefonon még nem.
- A személyzet betöltését, újratöltését és eltávolítását egy eldobható másolaton próbáltam ki: eltávolítás után csak a várt eltérések maradtak. Automatikus teszt csak a tiszta függvényekre van; az adatbázisos részre (a demo ügynökök inaktiválása, az eltávolítás) nincs. A fejlesztői adatbázisba nem töltöttem személyzetet.
- Az Ikarus-frissítés a valós forrással és Raspberry Pi-n, az előkitöltés a valós mentéssel még nem futott.

## A `docs/spec/`-be írandó

- `jaratok.md`, „Feladattípusok”: a taskok szabályokból készülnek (feltételek, első illő sor, létszám és sorszám, elsődleges, tartalék elsődleges figyelmeztetéssel); a kezelt részek és naplózásuk; az újraértékelés esetei, „nem szükséges” állapot, visszaállás; a járatok task nélkül a napi lista alján.
- `jaratok.md`, „Sablon és mérföldkövek”: a sablon a készletből és az időkből áll össze; a módosítás új sablonváltozatot ad, az elkezdett és a lezárt task a sajátjával marad (eddig minden nem lezárt taskra hatott); légitársaságonkénti sablonszerkesztő nincs.
- `jaratok.md`, `tervezo.md`, `beosztas.md`: ugyanazon a járaton két task akkor sem lehet egy emberé, ha a feladattípusuk azonos.
- `jaratrend-import.md`: a nem kezelt légitársaságok kihagyása; az előkitöltés (`scripts/ikarus-prefill.ts`).
- `kepzes.md`: a követelmény a szabályból és a légitársaság idejéből jön.
- `jaratok.md`, „Sablon és mérföldkövek”: a szakaszok és a szerkesztőjük; mentéskor csak a módosított ablakérték kerül a légitársaság idejéhez, a többi a szabályé marad; a már elavult alapra épülő mentést a rendszer elutasítja.
- `jaratok.md`, „Nézetek”, és `beosztas.md`, „Sávos idősoros nézet”: az idővonal a task nézetben és a doboz részletezőjében. Az összekötött szakasz tényleges sávja a rögzítésekből jön; ha csak a kezdete van meg, a mostani időpontig tart.
- `jaratok.md`: egy járat szakaszai (a task saját másolata; `Task.segments`, napló: `TaskTimelineChange`). Az összekötött vég is kaphat saját tervezett időt, a tényleges ideje a mérföldkőé marad.
- Új rész: a beállítás Excelben (a Feladatszabályok és az Idők lap a teljes lista, a többi lapról semmi nem törlődik).

## Eltérések a leírástól

- A dolgozó beállításai és a szabadságkérés adatmodellje a `docs/tervek/beosztas-keszito.md` 1. lépéséből előrejött, mert a kitalált személyzet betöltéséhez már kell. A felületük, a TRN-kötés, a munkajogi beállítások és az új szünetszabály a Pi-teszt 3. lépésében marad.
- A légitársaság-beállításokhoz nem kellett új kód: a feladatszabályok Excel-beolvasása megépült.
- Az üresen hagyott név, csapat és cikluskezdet cellánként is generálódik, nem csak üres lapnál. A fájlban lévő név valódiságát a rendszer nem tudja ellenőrizni: csak a már meglévő felhasználók nevével egyezőre figyelmeztet.
- A szerkesztő helye a Feladatszabályok „Idők” sora, mert a sablon admin felületét a feladatszabályok kiváltották.
- Másik légitársaságra váltáskor a járat taskjai nem törlődnek és készülnek újra, hanem a szabályok szerint változnak, a kiosztás megmarad.
- A járatrend-import a nem kezelt légitársaság új járatait hagyja ki; a már bent lévő járatait tovább követi.
- A „különböző ember” szabály a kiosztóban a Pi-teszt 4. lépésével épül, mert a kiosztó még nincs meg.
- Rögzített rész nem vehető ki a kezelt részek közül. Szabály, amelyhez task tartozik, nem törlődik, csak kikapcsol.
- A szakaszok nincsenek az Excelben: meglévő sornál megmaradnak, új Ryanair-sor az induló szakaszokat kapja.
- Egy konkrét járat szakaszainak átállítása nem szerepelt a lépéstervben; a 4. lépéssel épült meg. Csak a kezdet és a vég állítható, begépelve; hozzáadni, törölni és húzni itt nem lehet. Az átállított task a sablon módosítása után is a saját szakaszaival marad, a „Vissza a sablonhoz” gombig.
- Ha a késés a kezdetet a rögzített vég mögé viszi, a szakasz nem a kezdetén, hanem a rögzített végén nulla hosszú, mert az óra szerinti idő nem mozdulhat.
- A sávos nézetnek nem volt részletezője: a dobozra kattintás eddig a taskot nyitotta meg, most a részleteket, onnan vezet link a taskhoz. Aki a taskot nem nyithatja meg (pl. a tervező), a panelen csak a tervet látja, a rögzített időket nem.
- Összekötött vég nem húzható. Áthelyezéskor az alszakaszok a szakasszal mozognak, átméretezéskor nem; a szakaszukból kilóghatnak, csak az ablak a határ.
- Másolni az „Idők” lap meglévő soraira lehet; az ablakok négy értéke csak külön kérésre megy át.
- A fejléc menüje keskeny képernyőn több sorba törik (eddig az oldalt szélesítette, és a szerkesztő telefonon nem fért ki).
- A csak érkezési vagy csak indulási részből álló Ryanair-sablon csak a saját esetének szakaszait kapja.

## Kérdések a tervezéshez

- Megerősítendő helyőrzők: a generált jogosítások aránya (80% érvényes, 8% hamarosan lejár, 6% lejárt, 6% hiányzik); a szabadságkérések 90%-a jóváhagyott, a többi elutasított; a havi 2 nap naptári nap, júniusban, júliusban, augusztusban és decemberben több.
- Az Excel-sablon mintasorai még a régi időket mutatják (5/15/40). Frissítsük a mostaniakra (20/20/60)?
- Megerősítendő helyőrző: vegyes légitársaságnál az ismeretlen géptípus utasjáratnak számít.
- Megerősítendő helyőrző: hosszú fordulónál, ha az elsődleges task két ügynöke közül bármelyiknek nincs meg a jogosítása, az hiánynak számít; kiosztás nélkül nem.
- Megerősítendő helyőrzők: a kész szakaszok színei, és az új szakasz 10 perces hossza.
- A régi `AirlineTaskType` és `TaskRequirement` táblát már csak a demo adatok és a szkriptek írják. Törölhetők egy későbbi migrációban?

## Következő lépés

- `docs/tervek/pi-teszt.md` 3. lépése: az automatikus havi beosztás-készítő (`docs/tervek/beosztas-keszito.md`), és a szimuláció TRN-rekordja. A projekt gazdájáé közben: a személyzet- és a légitársaság-sablon kitöltése. A tervezésé: az idővonal működésének átírása a `docs/spec/`-be.
- A Ryanair szakaszaiból egy sincs mérföldkőhöz kötve, ezért tényleges sáv addig nem látszik, amíg a projekt gazdája össze nem köti őket.
