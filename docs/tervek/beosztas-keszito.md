# Terv: automatikus havi beosztás-készítő

**Állapot:** a Pi-teszt 3. lépésében épül (`docs/tervek/pi-teszt.md`), a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 1.). A termék része, éles használatra is; a Pi-teszt a kitalált személyzettel próbálja ki.

**Cél:** a következő hónap beosztása minden hónap 10-éig elkészül és ki van küldve (publikálva), névvel együtt, a munkajogi keretek között. Szempontjai:

- a 3-2 ritmus;
- a fix beosztásúak;
- a teljes és részmunkaidő;
- az emberek napszak-preferenciája;
- a kért és jóváhagyott szabadság;
- a lejáró jogosítások TRN napjai;
- az egy napon dolgozók egyenletes terhelése.

A meglévő tervezőre (`docs/spec/tervezo.md`) és a beosztás rétegeire (`docs/spec/beosztas.md`) épül; a pozíciókat továbbra is a tervező számolja, ez a terv a nevek hozzárendelését automatizálja, egy hónapra.

## Munkajogi keretek

A Munka törvénykönyve (2012. évi I. törvény, Mt.) szerint, kollektív szerződés nélkül.

- **Csak az alapján dolgozunk, amit a törvény szövege mond;** ami a tevékenység besorolásán múlik (több műszakos vagy megszakítás nélküli-e a földi kiszolgálás), az feltevés, és munkajogásszal vagy a HR-rel ellenőrizendő (`docs/nyitott-kerdesek.md`).
- **Időállapot:** a táblázat a 2026. november 14-i szöveggel összevetve (Nemzeti Jogszabálytár, 2026. december 27.). A törvény módosítása napirenden van, ezért építés előtt és utána évente újra ellenőrizendő. A korlátok a kódban egy helyen állnak, hogy változáskor egyszerre módosuljanak.
- **Az alapértékek a szigorúbb (általános) szabályt követik.** Ahol a törvény a több műszakos tevékenységnél enyhébbet enged, az beállítás.

| Szabály | Érték | Forrás | Megvalósítás |
|---|---|---|---|
| Napi munkaidő | legalább 4 óra (részmunkaidőben kevesebb is), legfeljebb 12 óra | Mt. 99. § (1)–(2) a) | kemény korlát |
| Heti munkaidő | legfeljebb 48 óra, a munkaidőkeret átlagában | Mt. 99. § (2) b) | kemény korlát, a keret átlagában |
| Napi pihenőidő | legalább 11 óra; több műszakos vagy megszakítás nélküli tevékenységnél legalább 8 óra, de két egymást követő pihenőidő együtt legalább 22 óra | Mt. 104. § | kemény korlát, alapból 11 óra (beállítás) |
| Heti pihenőnap | hetente kettő, egyenlőtlenül is beosztható | Mt. 105. § (1) | a keret átlagában ellenőrizve |
| Egymás utáni munkanapok | egyenlőtlen beosztásnál hat egybefüggő munkanap után legalább egy pihenőnap | Mt. 105. § (2) | kemény korlát (a 3-2 ritmus eleve teljesíti) |
| Vasárnap | havonta legalább egy pihenőnap vasárnapra esik | Mt. 105. § | kemény korlát |
| Munkaközi szünet | 6 óra fölött 20 perc, 9 óra fölött további 25 perc, legalább 3, legfeljebb 6 óra munka után | Mt. 103. § | a műszak szünete ennek megfelelően |
| A beosztás közlése | legalább 168 órával (7 nappal) előre, legalább egy hétre | Mt. 97. § (4) | a 10-éig publikált következő hónap teljesíti |
| A közölt beosztás módosítása | előre nem látható ok esetén legalább 96 órával előre | Mt. 97. § (5) | figyelmeztetés a valós réteg 96 órán belüli módosításakor |
| Szabadság | évente 7 munkanapot a dolgozó kérésére kell kiadni, legfeljebb két részletben, ha a kérést legalább 15 nappal előre bejelentette (a munkaviszony első három hónapját kivéve); a kiadás időpontját legalább 15 nappal előre közölni kell | Mt. 122. § (2), (4) | a jóváhagyott szabadság kemény korlát; a 10-éig publikált következő hónap a 15 napot teljesíti |
| Rendkívüli munkaidő (túlóra) | évente legfeljebb 250 óra | Mt. 109. § | a beosztás-készítő túlórát nem tervez |
| Munkaszüneti napok | a törvényben felsoroltak, 2026-tól december 24. is (2026. évi LXXII. törvény) | Mt. 102. § | a keret óraszámából kimaradnak; karbantartható lista, az áthelyezett munkanapokkal együtt |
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
  - vagy fix beosztás: hetente ugyanazokon a napokon, ugyanabban az időben (pl. hétfőtől péntekig 08:00–16:00); ha a fix napok órái a hónapban a keret fölé mennének (részmunkaidős), a hónap végi napok közül annyi kimarad, hogy az óraszám kijöjjön.
- **Napszak-preferencia** (opcionális), a műszak kezdete szerint:
  - reggel: 04:00–05:59;
  - napközi: 09:00–10:59;
  - délutános: 13:00–15:59;
  - éjszakás: 18:00–19:59.
- **Műszakhossz** (a projekt gazdája, 2026. december 27.): nincs rögzített hossz; egy műszak annyi, amennyit a munka kíván, a törvény korlátai között.
  - A műszak a pozíció hossza (`docs/spec/tervezo.md`), legalább 4, legfeljebb 12 óra; részmunkaidősnél 4 óránál rövidebb is lehet.
  - A beosztás-készítő úgy osztja szét a rövidebb és a hosszabb műszakokat, hogy mindenkinek kijöjjön a keret óraszáma. (3-2 ritmusban teljes munkaidőben ehhez átlagosan kb. 9,5 óra kell.)
  - A részmunkaidős rövidebb műszakot vagy kevesebb napot kap, amelyikkel kijön az óraszáma.
  - A keret óraszáma fölé nem tervez. Ha valakinek kevesebb jön ki, a havi áttekintés jelzi a hiányzó órákat; a műszakot emiatt nem nyújtja meg üresen.
- **Óraszám a keretben:**
  - teljes munkaidőben a keret munkanapjai × 8 óra (általános munkarend szerinti munkanapok, a munkaszüneti napok nélkül);
  - részmunkaidőben arányosan.

## A beosztás elkészítése

- **Havi menet** (a dátumok helyőrzők):
  - minden hónap 1-jén 03:00-kor (helyi idő) a beosztás-készítő elkészíti a következő hónap tervezetét, a hónap végéig beérkezett szabadságkérésekkel;
  - 1-je és 10-e között a tervező átnézheti és módosíthatja a tervezetet, és bármikor publikálhatja;
  - 10-én 03:00-kor, ha még nincs publikálva, a beosztás-készítő publikálja (létrejön a valós réteg is).
- Így a következő hónap mindig legalább 20 nappal az első napja előtt ki van küldve. A már publikált napokhoz a beosztás-készítő nem nyúl; ami utána változik (pl. később kért szabadság), az a valós rétegben, kézzel módosul.
- **Pozíciók:**
  - a tervező számolja a nap járataiból (`docs/spec/tervezo.md`);
  - a jövőbeli napokra még nincs járatlista (az AODB csak a következő órákat mutatja), ezért a legutóbbi azonos napra (az egy héttel korábbira) számol, és a járatrend-import, ha van, felülírja;
  - a nap tényleges járataihoz a kiosztó igazítja a munkát (`docs/tervek/pi-teszt.md`, 3. rész); a hiányt a létszámigény oldal mutatja.
- **Kötelező létszám az éjszakában** (a projekt gazdája, 2026. december 26.):
  - minden éjszaka 2 ember; a vasárnapról hétfőre virradó éjszakán 3, a DHL-járatok miatt;
  - ez akkor is kell, ha a járatokból kevesebb pozíció adódna: a hiányzó helyekre a beosztás-készítő üres éjszakás pozíciót tesz, és ahhoz is embert rendel; ha a járatokból több adódik, a több számít;
  - az éjszakás műszak a kezdete napjához tartozik (a vasárnap este kezdődő a vasárnaphoz);
  - beállítás: a hét napja × napszak → legkisebb létszám, így más napszakra is megadható;
  - az éjszakás műszak alapból 19:00–07:00; a beosztás-készítő a járatokhoz igazítva rövidítheti vagy eltolhatja, legfeljebb 12 órás lehet;
  - ha nem tölthető be, a havi áttekintés kiemelten jelzi.
- **Nevek:** naponként a pozíciókhoz rendel embereket.
  - Kemény korlátok:
    - a munkajogi keretek;
    - a fix beosztás;
    - a pozíció jogosítás-követelménye a nap dátumán (`docs/spec/kepzes.md`);
    - a már beosztott TRN nap;
    - a jóváhagyott szabadság.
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

## Szabadság

- **Szabadságkérés:** az ügynök a „Beosztásom” nézetből kér szabadságot (első és utolsó nap, megjegyzés); a tervező jóváhagyja vagy elutasítja. A kérés állapota: kért, jóváhagyott, elutasított.
- **A következő hónapra** a hónap végéig beérkezett kéréseket veszi figyelembe a beosztás-készítő (az 1-jei tervezetnél); a jóváhagyott szabadság napján az ember nem kap műszakot.
- **Munkajog:** a dolgozó évente 7 munkanapot a kérésének megfelelő időpontban kaphat, ha legalább 15 nappal előre kéri (Mt. 122. § (2)); a felület jelzi, ha egy kérés ebbe a 7 napba tartozik, és az elutasítás előtt figyelmeztet.
- **A munkaidőkeretben** a szabadság napja a napi munkaidővel számít (teljes munkaidőben 8 óra, részmunkaidőben arányosan; feltevés, ellenőrizendő).
- Az éves szabadságkeret (alap- és pótszabadság) nyilvántartása nem része ennek a tervnek.

## TRN nap a lejáró jogosításhoz

- Ha egy ember jogosítása a tervezett időszakban lejár, a beosztás-készítő TRN napot tesz a beosztásába, hogy a lejárat előtt megújíthassa:
  - a lejárat előtt legalább 7 nappal (helyőrző), a „hamarosan lejár” időszakon belül;
  - ha lehet, a ritmusa szerinti munkanapjára, alacsony létszámigényű napra.
- A már lejárt jogosításhoz az első tervezhető napra kerül.
- **Egy TRN nap több jogosításra:** egy embernek légitársaságonként külön jogosítása van, ezért amelyek 30 napon belül (helyőrző) járnak le egymáshoz képest, azokat egy TRN nap együtt újítja meg.
- A TRN nap egy nem operatív, blokként megjelenő műszakrész (`docs/spec/beosztas.md`), alapból 09:00–17:00 (helyőrző). A munkaidőbe beleszámít, a ritmusban munkanap.
- A TRN rész a képzéshez vagy képzésekhez kötődik, amelyek a jogosításokat adják; a „Beosztásom” és a naptár a képzés nevét mutatja.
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
   - kész: a szabadságkérés és a dolgozó beállításai (foglalkoztatás, ritmus és a ciklus kezdőnapja, fix beosztás, preferencia);
   - a TRN rész kötése képzéshez;
   - a munkajogi beállítások (napi pihenőidő, a keret hossza);
   - az új szünetszabály a tervezési beállításokban;
   - a meglévő működés változatlan.
2. Munkajogi ellenőrzés tiszta függvényként (`lib/rostering/`): napi és heti munkaidő a keret átlagában, napi pihenőidő, egymás utáni munkanapok, havi vasárnap, szünet. Tesztek a határesetekre (11 óra − 1 perc, 6. és 7. egymás utáni nap, hónap vasárnap nélkül, 12 óra fölötti műszak, december 24. mint munkaszüneti nap, óraátállítás éjszakája).
3. Hozzárendelés tiszta függvényként: kemény korlátok, súlyozott párosítás, 3-2 ritmus, fix beosztás, részmunkaidő, preferencia, óraszám, kötelező éjszakai létszám (hétköznap 2, vasárnap este 3), változó műszakhossz és a hiányzó órák jelzése, determinisztikus eredmény, okkal jelölt hiány és eltérés. Tesztek.
4. TRN nap: a lejárat előtti elhelyezés, a lejárt jogosítás, kötés a képzéshez. Tesztek.
5. Szabadságkérés (kérés, jóváhagyás, a 7 napos szabály jelzése) és a havi menet: tervezet 1-jén, publikálás 10-éig; a figyelmeztetés a valós réteg 96 órán belüli módosításakor.
6. Felület:
   - a dolgozó beállításai az adatlapon;
   - havi áttekintés;
   - ki- és bekapcsolás.
7. STATUS.md, a `docs/spec/`-be írandók jelzésével.
