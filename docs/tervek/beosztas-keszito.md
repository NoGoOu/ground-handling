# Terv: automatikus havi beosztás-készítő

**Állapot:** a Pi-teszt 3. lépésében épül (`docs/tervek/pi-teszt.md`), a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 1.). A termék része, éles használatra is; a Pi-teszt a kitalált személyzettel próbálja ki.

**Cél:** a beosztás mindig egy hónapra előre elkészül, névvel együtt, a munkajogi keretek között. Szempontjai:

- a 3-2 ritmus;
- a fix beosztásúak;
- a teljes és részmunkaidő;
- az emberek napszak-preferenciája;
- a lejáró jogosítások TRN napjai;
- az egy napon dolgozók egyenletes terhelése.

A meglévő tervezőre (`docs/spec/tervezo.md`) és a beosztás rétegeire (`docs/spec/beosztas.md`) épül; a pozíciókat továbbra is a tervező számolja, ez a terv a nevek hozzárendelését automatizálja, egy hónapra.

## Munkajogi keretek

A Munka törvénykönyve (2012. évi I. törvény, Mt.) szerint, kollektív szerződés nélkül.

- **Csak az alapján dolgozunk, amit a törvény szövege mond;** ami a tevékenység besorolásán múlik (több műszakos vagy megszakítás nélküli-e a földi kiszolgálás), az feltevés, és munkajogásszal vagy a HR-rel ellenőrizendő (`docs/nyitott-kerdesek.md`).
- **Az alapértékek a szigorúbb (általános) szabályt követik.** Ahol a törvény a több műszakos tevékenységnél enyhébbet enged, az beállítás.

| Szabály | Érték | Forrás | Megvalósítás |
|---|---|---|---|
| Napi munkaidő | legalább 4 óra (részmunkaidőben kevesebb is), legfeljebb 12 óra | Mt. 99. § (1)–(2) a) | kemény korlát |
| Heti munkaidő | legfeljebb 48 óra, a munkaidőkeret átlagában | Mt. 99. § (2) b) | kemény korlát, a keret átlagában |
| Napi pihenőidő | legalább 11 óra; több műszakos vagy megszakítás nélküli tevékenységnél legalább 8 óra | Mt. 104. § (1)–(2) | kemény korlát, alapból 11 óra (beállítás) |
| Heti pihenőnap | hetente kettő, egyenlőtlenül is beosztható | Mt. 105. § (1) | a keret átlagában ellenőrizve |
| Egymás utáni munkanapok | egyenlőtlen beosztásnál hat egybefüggő munkanap után legalább egy pihenőnap | Mt. 105. § (2) | kemény korlát (a 3-2 ritmus eleve teljesíti) |
| Vasárnap | havonta legalább egy pihenőnap vasárnapra esik | Mt. 105. § | kemény korlát |
| Munkaközi szünet | 6 óra fölött 20 perc, 9 óra fölött további 25 perc, legalább 3, legfeljebb 6 óra munka után | Mt. 103. § | a műszak szünete ennek megfelelően |
| A beosztás közlése | legalább 168 órával (7 nappal) előre, legalább egy hétre | Mt. 97. § (4) | a havi előre publikálás teljesíti |
| A közölt beosztás módosítása | előre nem látható ok esetén legalább 96 órával előre | Mt. 97. § (5) | figyelmeztetés a valós réteg 96 órán belüli módosításakor |
| Munkaidőkeret | legfeljebb 4 hónap (16 hét); több műszakos, megszakítás nélküli tevékenységnél legfeljebb 6 hónap (26 hét) | Mt. 94. § | a keret hossza beállítás, alapból 1 hónap |

- A szünetszabály a tervezési beállításokban a mostani „20 perc 360 perc fölött” helyett: 20 perc 6 óra fölött, további 25 perc 9 óra fölött, a műszak kezdete után legkorábban 3, legkésőbb 6 órával. Ez a tervező meglévő számolását is érinti (`docs/spec/tervezo.md`, „Pozíció és műszak”, „Tervezési beállítások”).
- Az éjszakai munka (22:00–06:00) pótléka és az egészségügyi szabályai a beosztást nem korlátozzák; nem része ennek a tervnek.

## A dolgozó beállításai

A felhasználó adatlapján, az ügynököknél. Az Admin és a Tervező szerkeszti.

- **Foglalkoztatás:**
  - teljes munkaidő (heti 40 óra);
  - részmunkaidő, a heti órák számával (pl. 20, 30).
- **Ritmus:**
  - 3-2 (három munkanap, két pihenőnap), a ciklus kezdőnapjával, hogy az emberek ciklusai elcsússzanak egymáshoz képest, és minden nap nagyjából ugyanannyian dolgozzanak;
  - vagy fix beosztás: hetente ugyanazokon a napokon, ugyanabban az időben (pl. hétfőtől péntekig 08:00–16:00).
- **Napszak-preferencia** (opcionális): a műszak kezdete szerint. Helyőrző sávok:
  - délelőtt: 04:00–09:59;
  - napközben: 10:00–13:59;
  - este: 14:00–19:59;
  - éjszaka: 20:00–03:59.
- **Óraszám a keretben:**
  - teljes munkaidőben a keret munkanapjai × 8 óra (általános munkarend szerinti munkanapok, a munkaszüneti napok nélkül);
  - részmunkaidőben arányosan.

## A beosztás elkészítése

- Minden nap 03:00-kor (helyi idő) a beosztás-készítő kitölti a mától számított 30 napot (helyőrző): a még nem beosztott napokat megtervezi, a tervezetbe menti és publikálja. Így a beosztás mindig egy hónapra előre közölt.
- **Pozíciók:**
  - a tervező számolja a nap járataiból (`docs/spec/tervezo.md`);
  - a jövőbeli napokra még nincs járatlista (az AODB csak a következő órákat mutatja), ezért a legutóbbi azonos napra (az egy héttel korábbira) számol, és a járatrend-import, ha van, felülírja;
  - a nap tényleges járataihoz a kiosztó igazítja a munkát (`docs/tervek/pi-teszt.md`, 3. rész); a hiányt a létszámigény oldal mutatja.
- **Nevek:** naponként a pozíciókhoz rendel embereket.
  - Kemény korlátok:
    - a munkajogi keretek;
    - a fix beosztás;
    - a pozíció jogosítás-követelménye a nap dátumán (`docs/spec/kepzes.md`);
    - a már beosztott TRN nap.
  - Puha szempontok, csökkenő súllyal (helyőrző):
    1. a 3-2 ritmus;
    2. a keret óraszáma felé haladás;
    3. a napszak-preferencia.
  - Egy napon belül a terhelés kiegyenlítését a tervező végzi, mert a pozíciók foglaltsági percei már a kiegyenlítés után kerülnek az emberekhez. Ezen felül a hónap során a nagy és kis terhelésű pozíciók rotálnak az emberek között.
  - A hozzárendelés naponként súlyozott párosítás, determinisztikus eredménnyel.
- **Ha nem megy:**
  - ha egy pozícióhoz nincs olyan ember, aki minden kemény korlátnak megfelel, a pozíció név nélkül marad, és a tervezői nézet jelzi (okkal);
  - ha a 3-2 ritmustól el kell térni, a beosztás-készítő eltérhet, de jelzi, kinél és melyik napon.
- A kézzel már tervezett vagy publikált napokhoz nem nyúl. A tervező a tervezetet a publikálás előtt átírhatja, ha a beosztás-készítőt kikapcsolja, vagy a napot kézzel tervezi.

## TRN nap a lejáró jogosításhoz

- Ha egy ember jogosítása a tervezett időszakban lejár, a beosztás-készítő TRN napot tesz a beosztásába, hogy a lejárat előtt megújíthassa:
  - a lejárat előtt legalább 7 nappal (helyőrző), a „hamarosan lejár” időszakon belül;
  - ha lehet, a ritmusa szerinti munkanapjára, alacsony létszámigényű napra.
- A már lejárt jogosításhoz az első tervezhető napra kerül.
- A TRN nap egy nem operatív, blokként megjelenő műszakrész (`docs/spec/beosztas.md`), alapból 09:00–17:00 (helyőrző). A munkaidőbe beleszámít, a ritmusban munkanap.
- A TRN rész a képzéshez kötődik, amely a jogosítást adja; a „Beosztásom” és a naptár a képzés nevét mutatja.
- A TRN nap után a képzési rekordot továbbra is a koordinátor rögzíti (`docs/spec/kepzes.md`). A Pi-tesztben ezt a szimuláció teszi meg (`docs/tervek/pi-teszt.md`).

## Felület

- **Tervezői nézet, havi áttekintés:**
  - ember × nap;
  - a műszakok napszak szerint színezve, a TRN napok jelölve;
  - soronként a keret óraszáma és a teljesítés, a preferencia teljesülése és a ritmustól eltérések száma;
  - napi összesítés: hány pozíció, hány ember, név nélküli pozíciók.
- Ki- és bekapcsolás, „Futtatás most”.

## Lépésterv

1. Adatmodell és migráció:
   - a dolgozó beállításai (foglalkoztatás, ritmus és a ciklus kezdőnapja, fix beosztás, preferencia);
   - a TRN rész kötése képzéshez;
   - a munkajogi beállítások (napi pihenőidő, a keret hossza);
   - az új szünetszabály a tervezési beállításokban;
   - a meglévő működés változatlan.
2. Munkajogi ellenőrzés tiszta függvényként (`lib/rostering/`): napi és heti munkaidő a keret átlagában, napi pihenőidő, egymás utáni munkanapok, havi vasárnap, szünet. Tesztek a határesetekre (11 óra − 1 perc, 6. és 7. egymás utáni nap, hónap vasárnap nélkül, 12 óra fölötti műszak, óraátállítás éjszakája).
3. Hozzárendelés tiszta függvényként: kemény korlátok, súlyozott párosítás, 3-2 ritmus, fix beosztás, részmunkaidő, preferencia, óraszám, determinisztikus eredmény, okkal jelölt hiány és eltérés. Tesztek.
4. TRN nap: a lejárat előtti elhelyezés, a lejárt jogosítás, kötés a képzéshez. Tesztek.
5. Napi futás 03:00-kor: a 30 napos ablak kitöltése, mentés a tervezetbe, publikálás; a figyelmeztetés a valós réteg 96 órán belüli módosításakor.
6. Felület:
   - a dolgozó beállításai az adatlapon;
   - havi áttekintés;
   - ki- és bekapcsolás.
7. STATUS.md, a `docs/spec/`-be írandók jelzésével.
