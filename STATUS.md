# STATUS

*Frissítve: 2026. december 27. · CLAUDE.md 72. verzió*

## Mi készült el

- `docs/tervek/beosztas-keszito.md` 7. lépése és próbája, ezzel a terv megépült, és mehet a `docs/spec/`-be: a kitalált emberek TRN napja után a szimuláció sikeres képzési rekordot rögzít (csak fejlesztői és helyi teszt módban, a futó alkalmazás 5 percenként nézi). A tervező kiegyenlítése gyorsabb lett, ugyanazzal az eredménnyel; a havi számítás napokra bontva fut, közben az alkalmazás válaszol.
- Próba egy eldobható másolaton, a betöltött 63 emberrel és kitalált Ryanair járatokkal: 0 munkajogi hiba, minden éjszakai minimum betöltve. Napi kb. 50 járattal egy hónap 3 mp, a forgó beosztásúak a keretük kb. 30%-át kapják (kevés a munka); háromszor ennyi járattal 9 mp, kb. 80%, és a műszakok 18%-a a dolgozó ritmusán kívül esik.
- `docs/tervek/beosztas-keszito.md` 6. lépése: a „Tervezés” alatt havi áttekintés (ember × nap, napi összesítés, név nélküli helyek okkal, „Futtatás most”, a havi menet ki- és bekapcsolása, publikálás), a beosztás-készítő beállításai és az áthelyezett napok listája; a dolgozó munkaideje és ritmusa az áttekintésből és a felhasználó adatlapjáról.
- `docs/tervek/beosztas-keszito.md` 1–5. lépése: adatmodell, munkaszüneti napok és szünetszabály; munkajogi ellenőrzés; a napi helyek és a nevek; TRN napok; szabadságkérés és a tervező döntése; a havi menet (tervezet 1-jén, publikálás 10-én 03:00-kor „Rendszer” néven, alapból kikapcsolva); a kézzel átírt napokhoz nem nyúl.
- A kitalált személyzet a projekt gazdájának fájljából betöltve a fejlesztői adatbázisba (63 ember, 8 csapat, 49 jogosítás, 2201 képzési rekord, 74 szabadságkérés).

## Állapot

- Utolsó kód-commit: `feat: training records of the simulation and a faster roster maker`.
- Tesztek: 1156 zöld; tsc, lint és build tiszta. A migrációk a fejlesztői adatbázison lefutottak, mentés után.
- A személyzet betöltésének, a beosztás-készítőnek és a szimulációnak az adatbázisos részére nincs automatikus teszt, csak kézi próba egy eldobható másolaton.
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
- A már lejárt jogosítások TRN napja mind ugyanarra az első tervezhető napra esik (üzembe helyezéskor sok ember egyszerre). Szét legyen-e osztva?
- Fix beosztású dolgozó munkaszüneti napon: most a saját rendje szerint dolgozik, és a kereten felüli napok a hónap végéről maradnak el, ahogy a terv írja. Inkább az ünnepnap maradjon el először?
- A nem éjszakai legkisebb létszám üres helyeinek ideje most a napszak kezdete + 8 óra. Jó így?
- A tervező és az oktatási koordinátor szerepkör a „Task megnyitása” linken 404-et kap (nincs task-megtekintési joga; régi működés). Kapjon jogot, vagy tűnjön el a link?
- Szabadság: a dolgozó visszavonhatja-e a kérését? Most nem; a tervező viszont a döntését később megváltoztathatja.
- A 2027-es munkarendi rendelet (áthelyezett munkanapok) még nem jelent meg, ezért a lista üres. Megjelenés után fel kell venni.

## Következő lépés

- `docs/tervek/adhoc-feladatok.md`, a Pi-teszt 4. lépése (automatikus kiosztó) előtt; terv-jóváhagyással.
- A projekt gazdájáé: a havi menet bekapcsolása („Tervezés” → „Havi beosztás”), amikor indulhat; alapból ki van kapcsolva.
- A projekt gazdájáé: a légitársaság-sablon kitöltése, és a Ryanair szakaszainak összekötése a mérföldkövekkel (addig nem látszik tényleges sáv).
