# STATUS

*Frissítve: 2026. december 27. · CLAUDE.md 72. verzió*

## Mi készült el

- `docs/tervek/beosztas-keszito.md` 6. lépése: a „Tervezés” alatt havi áttekintés (ember × nap, napi összesítés, név nélküli helyek okkal, „Futtatás most”, a havi menet ki- és bekapcsolása, publikálás), a beosztás-készítő beállításai és az áthelyezett napok listája; a dolgozó munkaideje és ritmusa az áttekintésből és a felhasználó adatlapjáról.
- `docs/tervek/beosztas-keszito.md` 5. lépése: szabadságkérés a „Beosztásom” nézetből és a tervező döntése (a saját 7 nap jelzésével); a havi menet (tervezet 1-jén, publikálás 10-én 03:00-kor „Rendszer” néven, kimaradás után bepótolva), alapból kikapcsolva; figyelmeztetés a valós réteg 96 órán belüli módosításakor. A kézzel átírt vagy a tervezőből mentett napokhoz a beosztás-készítő nem nyúl.
- `docs/tervek/beosztas-keszito.md` 4. lépése: a TRN napok elhelyezése és a teljes havi számítás tiszta függvényként, tesztekkel.
- `docs/tervek/beosztas-keszito.md` 3. lépése: a napi helyek (a fix beosztásúak és az éjszakai minimum köré) és a nevek hozzárendelése tiszta függvényként, tesztekkel.
- `docs/tervek/beosztas-keszito.md` 2. lépése: a munkajogi ellenőrzés tiszta függvényként (`lib/rostering/`), tesztekkel a határesetekre.
- `docs/tervek/beosztas-keszito.md` 1. lépése: az adatmodell (a műszakrész kötése képzésekhez, a munkajogi beállítások, a legkisebb létszám a hét napja és a napszak szerint, az áthelyezett munkanapok listája), a munkaszüneti napok számítása, és az új szünetszabály a tervezőben és a beállításaiban.
- A kitalált személyzet a projekt gazdájának fájljából betöltve a fejlesztői adatbázisba (63 ember, 8 csapat, 49 jogosítás, 2201 képzési rekord, 74 szabadságkérés).

## Állapot

- Utolsó kód-commit: `feat: monthly roster overview and the settings of the roster maker`.
- Tesztek: 1153 zöld; tsc, lint és build tiszta. A migrációk a fejlesztői adatbázison lefutottak, mentés után.
- A személyzet betöltésének adatbázisos részére nincs automatikus teszt, csak kézi próba egy eldobható másolaton.
- A szerkesztő és az idővonal valódi telefonon, az Ikarus-frissítés a valós forrással és Raspberry Pi-n, az előkitöltés a valós mentéssel még nem futott.

## Eltérések a leírástól

- `docs/spec/tervezo.md`, „Pozíció és műszak”, „Tervezési beállítások”: a szünet szabálya megváltozott (20 perc 6 óra fölött, további 25 perc 9 óra fölött, a 3. és a 6. óra között kezdve; a további rész egyben vagy később, külön is kiadható). A már kiszámolt tervek a régi szabállyal maradtak.
- Hat, már lefutott migráció megjegyzése a törölt `docs/tervek/feladat-*.md` fájlokra mutat. Lefutott migráció nem módosítható, ezért így marad.
- `docs/tervek/beosztas-keszito.md`, „Ha nem megy”: a név nélküli helyeket és okukat a havi áttekintés mutatja, nem a napi tervezői nézet, mert a beosztás-készítő helyei nem tartoznak egy tervhez.
- `docs/tervek/pi-teszt.md`, „2. Kitalált személyzet”: az üresen hagyott név, csapat és cikluskezdet cellánként is generálódik, nem csak üres lapnál. A név valódiságát a rendszer nem tudja ellenőrizni: csak a már meglévő felhasználók nevével egyezőre figyelmeztet.

## Kérdések a tervezéshez

- A munkaközi szünet beleszámít-e a munkaidőbe? Most igen, mert a személyzet-fájl heti 40 órája 5 × 09:00–17:00. Beállítás; a törvény alapesetben nem számítja bele, a HR-rel egyeztetendő.
- A szabadság napja a keretben: az általános munkarend szerinti munkanapjai számítanak, napi 8 órával (részmunkaidőben arányosan), hétvégén és ünnepen 0. Így egy végig szabadságos hónap pont a keret óraszáma. Jó így?
- TRN nap: a képzés másnapjától a megújuló jogosítás érvényesnek számít a tervezésben, a sikeres rekord nélkül is. A már lejárt jogosítás napja szó szerint az első tervezhető nap, akkor is, ha az hétvége vagy ünnep (pl. január 1.). Csak munkanapra kerüljön?
- Szabadság: a dolgozó visszavonhatja-e a kérését? Most nem; a tervező viszont a döntését később megváltoztathatja.
- A 2027-es munkarendi rendelet (áthelyezett munkanapok) még nem jelent meg, ezért a lista üres. Megjelenés után fel kell venni.

## Következő lépés

- `docs/tervek/beosztas-keszito.md` 7. lépése és próbája: a szimuláció képzési rekordja a TRN nap után, és a havi beosztás kipróbálása a betöltött személyzettel egy eldobható másolaton.
- A projekt gazdájáé: a légitársaság-sablon kitöltése, és a Ryanair szakaszainak összekötése a mérföldkövekkel (addig nem látszik tényleges sáv).
