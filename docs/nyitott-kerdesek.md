# Nyitott kérdések, helyőrzők és feltevések

Minden, ami még a projekt gazdájának döntésére, adatára vagy megerősítésére vár. Ha egy pont eldől, a szabály a `docs/spec/` megfelelő leírásába kerül, innen pedig törlődik.

## Döntés vagy adat kell

- **Valós sablonok:** mit csinál pontosan egy GOU- és egy HDS-ügynök a járaton, mikortól meddig? Illeszkednek-e rájuk a mostani foglaltsági képletek, vagy más paraméter kell? Amíg ez nincs meg, minden légitársaság a demo sablonnal számol.
- **SITA-átjáró:** melyik átjárón keresztül menjenek ki a Type B üzenetek (most milyen programmal vagy átjárón küldtök)?
- **Üzenetek, hiányzó minták és jelentések:** a várható indulást jelző (késési, `ED`) MVT, ha van ilyen; az LDM `PAD`, `CRW`, `DHC` és `TB`, a CPM-fejléc `4/1` és a `.TW` sor jelentése (addig nyersen látszanak); a Lufthansa `XOM` és `XCS` kód pontos jelentése; slottörlés és más `TITLE`-ű slotüzenet mintája.
- **Törlés:** törölhető legyen-e a légitársaság és a sablon? Most nem törölhetők.
- **Forduló utólag:** összekapcsolható-e utólag egy csak érkező és egy későbbi csak induló járat fordulóvá a kézzel felvett és a járatrend-importból jött járatoknál (az Ikarus-import lajstrom alapján már párosít)?
- **Megőrzési idők:** a rendelet szerinti legrövidebb idők a tervben vannak (`docs/tervek/megfeleles-2025-20.md`, 1. rész). Előír-e magyar szabály vagy a cég hosszabbat, és mennyi idő után kell a személyes adatot törölni (GDPR)? A cég adatvédelmi felelősével egyeztetendő.
- **Eseményjelentés:** van-e a cégnek saját jelentőrendszere? Ha van, az alkalmazás csak odairányítson, vagy legyen saját modul? Kapjon-e a névtelen bejelentő kódot a válasz megnézéséhez?
- **Szervezet (`docs/tervek/szervezet.md`):** a GOA koordinátorok a teszt 63 embere közül kerülnek ki, vagy rajtuk felül vannak, és egyszerre hányan vannak műszakban? Mit tehet pontosan a manager, a lead és az igazgató (a táblázat javaslat)? Lehet-e egy embernek több munkaköre (pl. GOA és GOA koordinátor, naponta váltva)?
- **Megfelelés, a cég döntései:** ki a biztonsági, a képzési és a földi eszközökért felelős ember; ki a forduló koordinátora egy járaton (az elsődleges task ügynöke?); milyen ellenőrző pontok kellenek a fordulóban.
- **A rendelet szövege:** a terv kivonatból készült. Építés előtt az eredeti, egységes szöveggel összevetendő, éles használat előtt a cég megfelelési felelősével is.
- **OJT-követelmény:** a valós értékek képzésenként.
- **Licenc:** milyen nyílt forráskódú licenc alatt jelenjen meg a projekt?
- **Éles használat:** céges engedély a valós adatokhoz; szolgáltató és domain a bérelt szerverhez.
- **Ikarus a Pi-n:** a folyamatos, automatikus lekérés a céges AODB-ből rendben van-e a munkahely szerint. Eléri-e a Pi az otthoni hálózatról a járatlistát sima webes lekéréssel, vagy bejelentkezés, céges VPN is kell hozzá?
- **Munkajog:** a földi kiszolgálás több műszakos vagy megszakítás nélküli tevékenységnek számít-e (ettől függ, hogy a napi pihenőidő 8 órára csökkenthető-e, és hogy a munkaidőkeret 6 hónapig nyúlhat-e), és mi a vasárnapi rendes munkaidő jogalapja (Mt. 101. §). Munkajogásszal vagy a HR-rel ellenőrizendő; addig az általános, szigorúbb szabály érvényes.
- **3-2 és a heti 40 óra:** 3-2 ritmusban egy teljes munkaidős ember hetente átlagosan 4,2 napot dolgozik, ehhez átlagosan kb. 9,5 órás műszak kell. Így van ez nálatok, vagy más a műszakhossz, és a különbözet máshogy jön ki?
- **Részmunkaidősök:** 3-2 ritmusban dolgoznak-e (rövidebb műszakkal), vagy teljes hosszú műszakkal, de kevesebb napon?
- **Fix beosztás:** a fix beosztásúak egy részénél a napok és az idők még helyőrzők a tesztadatban.
- **A többi légitársaság és feladat ablakai:** egyelőre mindenhol a Ryanair rampás értékei számítanak (20, 25, 60, 20 perc, 60 perc szünet; a projekt gazdája, 2026. december 26.), a HDS-nél és a teherjáratoknál is; később pontosítandó. A legkisebb földi idő a többi légitársaságnál szintén 25 perc (helyőrző).
- **Jogosítások érvényessége:** hány hónapig érvényes egy légitársasági, egy cargo- és a HDS-jogosítás (most 24 hónap, helyőrző)? Egy TRN nap megújíthat-e több jogosítást együtt?
- **Műszakkezdések:** a napszak-sávok (reggel 4–6, napközi 9–11, délutános 13–16, éjszakás 18–20 kezdés) csak a preferenciát jelentik, vagy minden műszaknak ezekben kell kezdődnie? Most a tervező a pozíciót az első feladat kezdetével indítja, bármikor.
- **Szabadság a munkaidőkeretben:** a szabadság napja 8 órával (részmunkaidőben arányosan) számít-e, vagy a beosztás szerinti órával.
- **Híd nélküli állóhelyek:** a „220-as sor” a 220–227, a „270-es sor” a 270–279 (a mentés szerint)? A többi állóhely (pl. 37B, 9LB, 70B–78A, A1, L0–L3, a 100-as és 190-es területek, C1–C4, CL) hidas-e? Most az ismeretlen állóhely hidasnak számít.
- **Teherjárat:** mi dönti el, hogy egy járat teherjárat: a légitársaság, vagy vegyes légitársaságnál (pl. TK, QR, CA, CZ, ET) a géptípus? A teherjárat két embere két rampás, mindkét részen (érkezés és indulás)?
- **HDS:** a HDS task a forduló mindkét részére kell, vagy csak az egyikre? Milyen mérföldkövei vannak (a FedEx rampásának készletébe is ezek kerülnek)?
- **Sürgős ad hoc feladat:** ha nincs szabad ember, a kiosztó elvehessen egy még el nem kezdett járatos taskot (a sajátját, nem zároltat), hogy az ad hoc feladat kiosztható legyen, vagy maradjon kiosztatlan, és a műszakvezető döntsön?
- **A Pi memóriája:** a Pi 4 2, 4 vagy 8 GB-os? 2 GB-on az alkalmazás és az adatbázis együtt valószínűleg nem fér el.

## Helyőrző értékek

Ezek az értékek működnek, de valós adat alapján megerősítendők. Az érték a megjelölt leírásban és a kódban van; itt csak a lista.

| Mi | Hol van leírva |
|---|---|
| A sablon percértékei és paraméterei (köztük a `minBreakMinutes`) | `docs/spec/jaratok.md`, „Sablon és mérföldkövek” |
| Az eltérés színküszöbei | `docs/spec/jaratok.md`, 5. időszámítási szabály |
| Tervezési beállítások (műszakhossz, szünet, pihenő, átfedés, létszámtöbblet); a szünetszabályt a Munka törvénykönyve szerint ellenőrizni kell | `docs/spec/tervezo.md`, „Tervezési beállítások” |
| „Hamarosan lejár” napjai a jogosításoknál; a fájlok méretkorlátja; az OJT-követelmény küszöbei | `docs/spec/kepzes.md` |
| „Hamarosan lejár” napjai az eszközöknél; a dokumentumok méretkorlátja | `docs/spec/eszkozok.md` |
| A fogadó API méretkorlátja; a slot-tűrés; a slot párosítási ablaka; a késéskód-dokumentum méretkorlátja | `docs/spec/uzenetek.md`, `docs/spec/uzenet-formatumok.md` |
| A naptár-feliratkozás időablaka és a javasolt frissítési idő | `docs/spec/beosztas.md` |
| A belépési kísérletek, a fogadó API és a naptárvégpont kéréskorlátja; a mentések megőrzése; a „régi mentés” és a lemez figyelmeztetési küszöbe; a képkicsinyítés mérete és minősége; a terhelési próba célja | `docs/spec/uzemeltetes.md` |
| Az Ikarus-import fordulópárosításának 24 órás határa | `docs/spec/jaratrend-import.md` |
| Folyamatos Ikarus-frissítés: 5 perces kör, 30 másodperces lekérési korlát, 2 napig visszamenőleges írás, 4 nap a memóriában, 60 napos megőrzés, figyelmeztetés 30 perc után | `docs/spec/jaratrend-import.md`, „Folyamatos frissítés” |
| Pi-teszt: a frissítés és a napközbeni kiosztás gyakorisága (5 perc), a pillanatképek megőrzése, a „régi lekérés” küszöbe, a véletlen szabadságkérések gyakorisága | `docs/tervek/pi-teszt.md` |
| Feladatszabályok: az ismeretlen állóhely hidasnak számít; a teher-géptípusok és a teher- és vegyes légitársaságok listája (becslés az Ikarus-mentésből) | `docs/spec/feladat-szabalyok.md`; a listák az előkitöltött légitársaság-sablonban (nem a repóban) |
| Feladatszabályok: vegyes légitársaságnál az ismeretlen géptípus utasjárat; hosszú fordulónál a két ügynök egyikének hiányzó jogosítása is hiánynak számít | `docs/spec/feladat-szabalyok.md` |
| Az idővonal kész elemeinek színei, és az új szakasz 10 perces hossza | `docs/spec/feladat-idovonal.md`, „Szerkesztő” |
| Kitalált személyzet: a generált jogosítások aránya (80% érvényes, 8% hamarosan lejár, 6% lejárt, 6% hiányzik; a projekt gazdájának fájlja mellett nem számít), a szabadságkérések 90%-a jóváhagyott, havi 2 nap, nyáron és decemberben több | `docs/tervek/pi-teszt.md`, „2. Kitalált személyzet” |
| A Ryanair-szakaszok belső határai (a rajzról becsülve) | `docs/spec/feladat-idovonal.md`, „Ryanair induló sablonja” |
| Lefedettség és kiegyenlítés: a napközbeni kiegyenlítés küszöbe (15 százalékpont), a legkorábbi mozgatható rész (30 perc múlva kezdődik), a túlterhelt (90%) és az üresjárat (30%) határa | `docs/tervek/pi-teszt.md`, „Lefedettség” |
| Megfelelés: a tartalék csomag gyakorisága (30 perc) és időtávja (12 óra), a havi mentések száma (12) | `docs/tervek/megfeleles-2025-20.md`, 7. rész |
| Beosztás-készítő: a havi menet dátumai (tervezet 1-jén, publikálás 10-éig, szabadságkérés a hónap végéig), a puha szempontok súlya, a TRN nap ideje (09:00–17:00) és elhelyezése (a lejárat előtt legalább 7 nappal), a munkaidőkeret hossza (1 hónap), a napi pihenőidő (11 óra) | `docs/tervek/beosztas-keszito.md` |
| A terhelési profil és a mentés gyakorisága nagy üzemben | `docs/tervek/15-skalazas.md` |

## Megerősítendő feltevések

- Gépcsere: a kiosztó nem zárolt kiosztása mellett a fordulók maguktól átrendeződhetnek (`docs/tervek/pi-teszt.md`, „Hogyan oszt ki”).
- Feladat idővonala: az abszolút idő óra szerinti időt jelent, és egy konkrét járat taskján késésnél sem mozdul.
- Lefedettség: a műszak hasznos idejéből a munkaközi szünet levonódik, a foglaltsági ablak oda- és visszaútja beleszámít (a projekt gazdája nem döntött, a javaslat szerint).
- Ad hoc feladat: nincs mérföldköve, a „Kezdés” és a „Kész” gomb rögzíti a tényleges kezdést és befejezést; a létrehozó vagy a műszakvezető törölheti, amíg nem kezdődött el; az alap „AD HOC” feladattípus nem törölhető.

- Hosszú fordulónál a szünetben az ügynök bemegy, ezért a foglaltságba beleszámít a vissza- és a kiutazás.
- Összevonás újraimportáláskor: csak üzemi adat nélküli, importból létrejött járat kerülhet ki (a projekt gazdája nem döntött, a javaslat szerint épült meg).
- A NetLine-export `OnwdEventGt` oszlopa az időszak összes földi idejének összege (a mintafájlból visszafejtve).
- Az MVT `DL` sorában legfeljebb két késéskód van (a minta alapján).
- Lufthansa-minta: a Q (sürgős) tétel az LDM nettó bontásában az O (other) alatt szerepel; az LDM összsúlya a konténerek önsúlyával együtt értendő.
- Az Ikarus-mentés járatlistája a ti kiszolgálásotok egészét mutatja; a tervező eredménye (hétköznap átlagosan 29 pozíció) ezért vethető össze a nálatok dolgozó 20–40 ügynökkel. Az összevetés a valós sablonokkal megismétlendő.
- Több állomás (terv): cégszintű a műszakrész-típus, az eszköztípus, a késéskód-tábla, a légitársaság késéskód-dokumentuma és az importprofil; a szerepkör állomásonként eltérhet; ugyanannak az embernek állomások között sem lehet átfedő műszakja; a képzési rekordot a képzés állomása rögzíti, de az ember minden rekordja látszik.
- A terhelési próba eredménye fejlesztői laptopról való; a bérelt szerveren élesítés előtt mérendő. A szerverigény induláshoz (2 vCPU, 4 GB, 40 GB, a `README.md`-ben) ugyanígy.
- Az Ikarus-import eredménye (27 nap, a demo sablonnal és a helyőrző tervezési beállításokkal): hétköznap átlagosan 167 járat, 29 pozíció, 241 munkaóra, a létszámigény csúcsa 17; hétvégén 149 járat, 27 pozíció, 219 munkaóra, csúcs 16. Ez a valós 20–40-es sávon belül van; a valós sablonokkal megismétlendő.
