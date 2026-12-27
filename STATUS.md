# STATUS

*Frissítve: 2026. december 27. · CLAUDE.md 72. verzió*

## Mi készült el

- `docs/tervek/pi-teszt.md` 5. lépésének első fele: a zárolás, a beállítás és a kiosztási napló adatmodellje; a kézi kiosztás magától zárol, és az eddigi kiosztások is zároltak. A felületen még nem látszik.
- `docs/tervek/pi-teszt.md` 4. lépése: a kiosztó számítása (`lib/dispatch/`), tesztekkel; még semmi nem hívja.
- `docs/tervek/adhoc-feladatok.md` 1–4. lépése: adatmodell, jogosultság, foglaltság, ütközés és létszámigény; létrehozás, módosítás, törlés, napló, a nap listája; doboz a sávos nézeten, kézi kiosztás; „Kezdés”/„Kész” és időjavítás az ügynöknél; „Beosztásom”. Mehet a `docs/spec/`-be: `jaratok.md` (vagy új fájl), `beosztas.md`, `letszamigeny.md`, `jogosultsag.md`. A kiosztóval jön: az automatikus kiosztás, a lefedettség, és a kiosztatlanság oka a listán.
- `docs/tervek/beosztas-keszito.md` megépült, és mehet a `docs/spec/`-be: adatmodell, szünetszabály, munkajogi ellenőrzés, a napi helyek és a nevek, TRN napok, szabadságkérés, havi menet (alapból kikapcsolva), felület, és a szimuláció képzési rekordja a TRN nap után (csak fejlesztői és helyi teszt módban).
- A beosztás-készítő próbája egy eldobható másolaton, a betöltött 63 emberrel és kitalált Ryanair járatokkal: 0 munkajogi hiba, minden éjszakai minimum betöltve. Napi kb. 50 járattal egy hónap 3 mp, a forgó beosztásúak a keretük kb. 30%-át kapják (kevés a munka); háromszor ennyi járattal 9 mp, kb. 80%, és a műszakok 18%-a a dolgozó ritmusán kívül esik.
- A kitalált személyzet a projekt gazdájának fájljából betöltve a fejlesztői adatbázisba (63 ember, 8 csapat, 49 jogosítás, 2201 képzési rekord, 74 szabadságkérés).

## Állapot

- Utolsó kód-commit: `feat: data model and locks of the automatic dispatcher`.
- Tesztek: 1209 zöld; tsc, lint és build tiszta. A migrációk a fejlesztői adatbázison lefutottak, mentés után.
- A személyzet betöltésének, a beosztás-készítőnek, a szimulációnak és az ad hoc feladatoknak az adatbázisos részére nincs automatikus teszt, csak kézi próba egy eldobható másolaton.
- A szerkesztő és az idővonal valódi telefonon, az Ikarus-frissítés a valós forrással és Raspberry Pi-n, az előkitöltés a valós mentéssel még nem futott.

## Eltérések a leírástól

- `docs/tervek/adhoc-feladatok.md`, „Lépésterv” 1.: az ad hoc feladat külön táblákban van, nem a járatos task egyik fajtája (a projekt gazdája jóváhagyta). A járatos task minden sorához járat és sablon kell, és sok fájl épít erre; a kettő a foglaltsági ablaknál találkozik.
- `docs/spec/tervezo.md`, „Pozíció és műszak”, „Tervezési beállítások”: a szünet szabálya megváltozott (20 perc 6 óra fölött, további 25 perc 9 óra fölött, a 3. és a 6. óra között kezdve; a további rész egyben vagy később, külön is kiadható). A már kiszámolt tervek a régi szabállyal maradtak.
- Hat, már lefutott migráció megjegyzése a törölt `docs/tervek/feladat-*.md` fájlokra mutat. Lefutott migráció nem módosítható, ezért így marad.
- `docs/tervek/beosztas-keszito.md`, „Ha nem megy”: a név nélküli helyeket és okukat a havi áttekintés mutatja, nem a napi tervezői nézet, mert a beosztás-készítő helyei nem tartoznak egy tervhez.
- `docs/tervek/pi-teszt.md`, „2. Kitalált személyzet”: az üresen hagyott név, csapat és cikluskezdet cellánként is generálódik, nem csak üres lapnál. A név valódiságát a rendszer nem tudja ellenőrizni: csak a már meglévő felhasználók nevével egyezőre figyelmeztet.
- Ad hoc feladat, amit a terv nem ír ki: ha egy ember már elkezdte, az egész feladat zárolt (idő, létszám, követelmény, törlés); a „Mégsem kezdődött el” feloldja, a rögzített idő megmarad. A tervező és a havi beosztás-készítő nem számol az ad hoc feladatokkal.

## Kérdések a tervezéshez

- A munkaközi szünet beleszámít-e a munkaidőbe? Most igen, mert a személyzet-fájl heti 40 órája 5 × 09:00–17:00. Beállítás; a törvény alapesetben nem számítja bele, a HR-rel egyeztetendő.
- A szabadság napja a keretben: az általános munkarend szerinti munkanapjai számítanak, napi 8 órával (részmunkaidőben arányosan), hétvégén és ünnepen 0. Így egy végig szabadságos hónap pont a keret óraszáma. Jó így?
- TRN nap: a képzés másnapjától a megújuló jogosítás érvényesnek számít a tervezésben, a sikeres rekord nélkül is. A már lejárt jogosítás napja szó szerint az első tervezhető nap, akkor is, ha az hétvége vagy ünnep (pl. január 1.). Csak munkanapra kerüljön?
- A már lejárt jogosítások TRN napja mind ugyanarra az első tervezhető napra esik (üzembe helyezéskor sok ember egyszerre). Szét legyen-e osztva?
- Fix beosztású dolgozó munkaszüneti napon: most a saját rendje szerint dolgozik, és a kereten felüli napok a hónap végéről maradnak el, ahogy a terv írja. Inkább az ünnepnap maradjon el először?
- A nem éjszakai legkisebb létszám üres helyeinek ideje most a napszak kezdete + 8 óra. Jó így?
- A tervező és az oktatási koordinátor szerepkör a „Task megnyitása” linken 404-et kap (nincs task-megtekintési joga; régi működés). Kapjon jogot, vagy tűnjön el a link?
- Szabadság: a dolgozó visszavonhatja-e a kérését? Most nem; a tervező viszont a döntését később megváltoztathatja.
- A 2027-es munkarendi rendelet (áthelyezett munkanapok) még nem jelent meg, ezért a lista üres. Megjelenés után fel kell venni.

## Következő lépés

- `docs/tervek/pi-teszt.md` 5. lépése: a kiosztó futása a szerveren és a naplója.
- A projekt gazdájáé: a havi menet bekapcsolása („Tervezés” → „Havi beosztás”), amikor indulhat; alapból ki van kapcsolva.
- A projekt gazdájáé: a légitársaság-sablon kitöltése, és a Ryanair szakaszainak összekötése a mérföldkövekkel (addig nem látszik tényleges sáv).
