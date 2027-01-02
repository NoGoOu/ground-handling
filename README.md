# Ground Handling App

Nyílt forráskódú webalkalmazás repülőtéri földi kiszolgálás (ground handling) szervezésére. Minden járatfordulóhoz feladattípusonként egy task tartozik, benne légitársaságonként testreszabható mérföldkövekkel, tervezett és tényleges időpontokkal. A működés és az üzleti szabályok leírása a [`docs/spec/`](docs/spec/) mappában van, témánként.

## Mit tud

Mindegyik téma részletes leírása a hivatkozott fájlban van.

- **Járatok és taskok:** napi járatlista, task nézet a mérföldkövek rögzítésével, telefonra szabott ügynök nézet, késés és törlés, feladatszabályok (melyik járathoz milyen taskok kellenek, milyen időkkel), Excelből is – [jaratok.md](docs/spec/jaratok.md)
- **Jogosultságok:** beállítható szerepkörök, egyéni jogosultságok, felhasználók és csapatok – [jogosultsag.md](docs/spec/jogosultsag.md)
- **Beosztás:** műszakok három rétegben, sávos idősoros nézet áthúzható taskokkal, „Beosztásom” és naptár – [beosztas.md](docs/spec/beosztas.md)
- **Ad hoc feladatok:** napközben felmerülő, járathoz nem kötött munka: létrehozás, kiosztás a sávos nézeten, „Kezdés” és „Kész” az ügynöknél – [adhoc-feladatok.md](docs/spec/adhoc-feladatok.md)
- **Automatikus kiosztás:** 03:00-kor kiosztja a napot a műszakban lévő, jogosult ügynököknek, napközben követi a változásokat; a kézi és a zárolt kiosztáshoz nem nyúl – [kioszto.md](docs/spec/kioszto.md)
- **Járatrend-import:** menetrend betöltése Excel- vagy CSV-fájlból próbafuttatással; valós járatok helyi kipróbáláshoz – [jaratrend-import.md](docs/spec/jaratrend-import.md)
- **Tervező:** automatikus terv a legkevesebb pozícióval, névadás, mentés a tervezetbe, a kiosztás átvétele – [tervezo.md](docs/spec/tervezo.md)
- **Létszámigény:** hány ember kell 15 percenként, a beosztással összevetve – [letszamigeny.md](docs/spec/letszamigeny.md)
- **Üzenetek:** MVT, LDM, CPM, UCM, PSM, PTM és slotüzenetek fogadása, infografika, késéskódok, MVT küldése – [uzenetek.md](docs/spec/uzenetek.md), a formátumok: [uzenet-formatumok.md](docs/spec/uzenet-formatumok.md)
- **Képzések:** jogosítások és lejáratuk, e-vizsga, gyakorlás mentorral (OJT), gyakorlati vizsga, kibocsátás – [kepzes.md](docs/spec/kepzes.md)
- **Földi eszközök:** nyilvántartás határidőkkel és számlálókkal, hibajegyek fotóval – [eszkozok.md](docs/spec/eszkozok.md)
- **Éles üzemeltetés:** HTTPS, napi mentés és visszaállítás, frissítés, állapotfigyelés, terhelési próba – [uzemeltetes.md](docs/spec/uzemeltetes.md)

Ami még csak terv: [`docs/tervek/`](docs/tervek/); a sorrendjük a [CLAUDE.md](CLAUDE.md) „Ütemterv” részében.

## Indítás Docker Compose-zal

Követelmény: [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows / macOS) vagy Docker Engine Compose-zal (Linux).

```bash
docker compose up --build
```

Utána nyisd meg: <http://localhost:3000>

Az első indításkor a konténer létrehozza az adatbázis-táblákat, és betölti a demo adatokat (a járatok az indítás napjára kerülnek). A későbbi indítások a meglévő adatokat megtartják.

### Demo felhasználók

Mindegyik jelszava: `demo1234`

A demo légitársaságnak két feladattípusa van: az elsődleges „Alap” (a demo sablonnal) és egy „Helyőrző” (HLY, csak indulási részből álló helyőrző sablonnal), így minden demo járatnak két taskja van. A csak érkező járat helyőrző taskjának nincs teendője. A valós GOU- és HDS-sablonokat a projekt gazdája adja meg.

A demo beosztás a betöltés napjára és a következő napra publikált és valós réteget tartalmaz: Nagy Eszter reggelén egy oktatás blokk van 20–20 perc utazási idővel, a második napon pedig a valós műszakja eltér a publikálttól.

| Felhasználónév | Név | Szerepkör |
|---|---|---|
| `admin` | Admin Adél | Admin |
| `vezeto` | Vezető Viktor | Műszakvezető (a demo csapat vezetője) |
| `tervezo` | Tervező Tamás | Tervező |
| `ugynok1` | Kiss Péter | Ügynök, Mentor |
| `ugynok2` | Nagy Eszter | Ügynök |
| `koordinator` | Oktató Olga | Oktatási koordinátor |
| `vizsgaztato` | Vizsga Vera | Vizsgáztató |
| `muszaki` | Műszaki Márton | Műszaki |

### A képzések kipróbálása

A seed helyőrző jogosításokat tölt be (a valós GOU- és HDS-követelményeket a projekt gazdája adja meg): „Helyőrző A” (HA, 12 hónap), „Helyőrző B” (HB, 24 hónap) és „Helyőrző C” (HC, nem jár le), mindegyikhez egy képzéssel (A és C dolgozattal). A demo légitársaság „Alap” taskjainak érkezési része HA-t, indulási része HB-t, a „Helyőrző” taskok indulási része HC-t követel. A rekordok a betöltés napjához igazodnak, így minden állapot látszik:

- Kiss Péter: HA hamarosan lejár (egy 5 napja sikertelen megújító próbálkozás nem vette el), HB és HC érvényes, a HB rekordhoz egy minta PDF tartozik.
- Nagy Eszter: HA lejárt, HB érvényes, HC hiányzik.

1. `koordinator`-ként a `Képzések` menüben rögzíts rekordot, tölts fel hozzá fájlt, és nézd meg a lejáró jogosítások listáját.
2. `ugynok1`-ként a `Képzések` menüben a saját jogosítások, `vezeto`-ként a csapat táblázata látszik.
3. `vezeto`-ként a napi listán és a sávos nézetben Nagy Eszter érkezési részeinél figyelmeztetés jelzi a lejárt HA-t.
4. `tervezo`-ként egy mai terv jelzi, hogy a két demo ügynökkel nem tölthető be minden pozíció, és jogosításonként kiírja a hiányt.

### Az üzenetek kipróbálása

A seed a mintákból átírt demo üzeneteket is betölti a mai demo járatokhoz, a műszakvezető kézi bemásolásaként:

- ZZ1101/ZZ1102: indulási MVT (ATD, felszállás, várható érkezés, DL 93), LDM és CPM – a task nézet „Üzenetek” fülén az infografikával; a „Késéskódok” szakaszban a 93-as kód üzenetből.
- ZZ1203/ZZ1204: az indulóállomás MVT-je az érkezés ETA-ját a kézzel rögzítettnél későbbre teszi („Késik”).
- ZZ1305/ZZ1306: a P7 5535/16 mintái (LDM, CPM, UCM) – ULD-k, üres ULD-halmok, és az ismert UCM–CPM eltérés figyelmeztetése.
- Egy párosítatlan MVT (ET 3365, a légitársaság nincs a rendszerben) az `Üzenetek → Párosítatlan üzenetek` listában.
- A 2026. szeptember 27-i minták: a ZZ1101 érkezésén a Lufthansa LDM, CPM, PSM és érkezési MVT – az infografikán legfelül a keretezett utasítás és a DAA, a D külön, a PSM darabszámai; a ZZ1204 IST-indulásán a Turkish PSM és PTM (csak darabszámok); a ZZ1102-n a célállomás korrekciós AA-ja.
- Slotok: a ZZ1306-on egy SAM, majd az új verziója, egy SRM; a ZZ1408-on egy SAM, amelyet a késő ETD miatt „Slot” figyelmeztetés kísér. A késéskódoknál felajánlott kód egy kattintással felvehető.
- A címjegyzékben csak nem létező címek vannak (`@example.invalid`, kitalált SITA-cím); a késéskódok (36, 68, 81, 82, 93) leírása az IATA-szabvány szerinti. A Demo Fapados járatain a „Késéskódok” egy saját készítésű minta-PDF-et nyit meg (nem valódi légitársasági dokumentum); a Ryanairnek nincs dokumentuma, ott a közös kódtábla nyílik le. A repülőtér-táblában a demo- és mintajáratok repülőterei.

A fogadó API kipróbálása: `admin`-ként az `Admin → Üzenetküldés` oldalon hozz létre egy API-kulcsot (csak egyszer látszik), majd:

```bash
curl -X POST http://localhost:3000/api/messages -H "Authorization: Bearer <kulcs>" -H "Content-Type: text/plain" --data-binary $'MVT\nZZ1204/26.HAZZB.BUD\nAD261035/261044 EA261240 STN'
```

JSON is küldhető, a beérkezés idejével és a forrással:

```bash
curl -X POST http://localhost:3000/api/messages -H "Authorization: Bearer <kulcs>" -H "Content-Type: application/json" -d '{"text":"MVT\nZZ1204/26.HAZZB.BUD\nAD261035/261044","source":"teszt","receivedAt":"2026-09-26T10:50:00Z"}'
```

A válasz üzenetenként megadja a típust, az állapotot (tárolva, duplikátum, nem támogatott), a párosítást és a figyelmeztetéseket. (A `26` a mai nap helyére írandó.) A [`docs/spec/uzenet-formatumok.md`](docs/spec/uzenet-formatumok.md) szeptember 27-i mintacsomagja egyben beküldve kilenc üzenetre bomlik.

### A feladatszabályok beállítása

Az `Admin → Feladatszabályok` oldal mondja meg, melyik járathoz milyen taskok kellenek, milyen időkkel; itt vannak az állóhelyek (hidas-e), a géptípusok (teher-e) és a mérföldkő-készletek is. Hogy egy légitársaságot kezelünk-e, az `Admin → Légitársaságok` alatt vagy ugyanabban az Excelben állítható.

- **Soronként:** „Új sor”, vagy a sor nevére kattintva a szerkesztése.
- **Excelben:** a „Letöltés Excelben” a mostani beállítást adja; szerkesztés után az „Ellenőrzés” megmutatja a hibákat és azt, hogy mi változna, a „Beolvasás” menti. Hibánál semmi nem íródik. Az üres sablon: `docs/sablonok/legitarsasag-feladatok.xlsx`.
- A Feladatszabályok és az Idők lap a teljes lista: ami nincs rajta, az törlődik (a taskkal már használt szabály csak kikapcsol). A többi lapról semmi nem törlődik.
- A módosítás a még el nem kezdett járatok taskjaira azonnal hat; az elkezdett és a lezárt task a saját sablonjával marad.
- A kitöltött fájl nem kerülhet a repóba.

#### A feladat idővonala

Az „Idők” táblázat soraiban az „Idővonal” gomb nyitja meg, miből áll a feladat ideje: az ablakot (az ügynök foglaltságát) és benne a szakaszokat (kiutazás, tankolás, beszállítás stb.), egy mintajáraton.

- **Eset:** a fordulónak, a csak érkezésnek és a csak indulásnak saját szakaszai vannak; egyik a másikból átvehető. A földi idő csúszkáján látszik, mikor válik ketté a forduló.
- **Szerkesztés:** a sáv közepe áthelyezi, a széle átméretezi a szakaszt; az ablak széle is húzható. Új szakasz a lenti elemekre koppintva vagy azokat az idővonalra húzva kerül fel.
- **Adatlap:** a szakaszra kattintva nyílik: név, szín, kezdet és vég (`É+10`, `I−5` vagy `12:10` alakban), összekötés mérföldkővel, alszakasz, törlés.
- **Billentyűzet:** a nyilak mozgatják a kijelölt sávot, a Shift és a nyilak a végét állítják, a Delete törli; Ctrl+Z visszavon.
- Menteni csak a „Mentés” gomb ment. Utána a szakaszok másik légitársaságra vagy feladattípusra is átmásolhatók.
- A választható elemek listája: „Az idővonal kész szakaszai” link az „Idők” táblázat alatt.

Egy járaton az idővonal a task oldalán látszik (telefonon összecsukva), valódi órákkal: fent a terv, alatta zölden a rögzített idő, ha a szakasz mérföldkőhöz van kötve. A sávos nézeten a dobozra kattintva a doboz sávja alatt nyílik meg.

- **Egy járat szakaszai:** aki a járatot módosíthatja, a task oldalán a szakaszra kattintva átállíthatja a kezdetét és a végét. Az `É+10` vagy `I−5` követi a járatot; a `11:40` rögzített (📌), késésnél sem mozdul. Összekötött szakasznál az üres mező a mérföldkő idejét jelenti.
- Az átállított járat a saját szakaszaival marad, a sablon módosítása nem hat rá; a „Vissza a sablonhoz” oldja fel. A módosítások naplója az idővonal alatt van. Lezárt task nem állítható.

### A járatrend-import kipróbálása

A mintafájl: [`tests/fixtures/schedule/ryanair-netline-bud-sample.xlsx`](tests/fixtures/schedule/ryanair-netline-bud-sample.xlsx) (Ryanair NetLine-export, 2024. szeptember – 2025. január; a sorok várt eredménye: [`docs/spec/jaratrend-import.md`](docs/spec/jaratrend-import.md)).

A seed felveszi a Ryanairt (`FR`, a saját időivel és szakaszaival, a demo mérföldkövekkel) és a „Ryanair NetLine” párosítási profilt, így a próbához nem kell semmit beállítani.

1. A `Járatrend-import` oldalon (`admin` vagy `tervezo`) töltsd fel a fájlt. A rendszer felajánlja a „Ryanair NetLine” profilt, és betölti a párosítást (munkalap: `Template_Auto_Export(netline)`, fejlécsor: 1., UTC idők).
2. Próbafuttatás: 50 új járat (27 forduló, 1 csak érkező, 22 csak induló), 2 kiszűrt, nem BUD-os sor. Utána mentés.
3. A járatok a napi listán a 2024. 09. 10-i naptól látszanak.

### A tervezői nézet kipróbálása

1. Végezd el az importpróbát (fent), hogy legyenek járatok a 2024. szeptember 10-i héten.
2. `tervezo`-ként a `Tervezés` menüben készíts tervet 2024-09-10 és 2024-09-16 között. A 09. 10-i napon két pozíció látszik a mutatókkal; egy task áthúzható másik vagy új pozícióba.
3. Adj neveket a pozícióknak, majd „Mentés a tervezetbe”. A `Műszakok` oldalon a 2024. 09. 10-i héten a tervezetben megjelennek a műszakok.
4. `vezeto`-ként a terv oldalán „A nap kiosztásának átvétele” a még kiosztatlan részekre teszi a neveket; a sávos nézet (2024. 09. 10.) mutatja az eredményt.

### A létszámigény kipróbálása

1. `tervezo`-ként vagy `vezeto`-ként nyisd meg a `Létszámigény` menüt. A betöltés napján a csúcs 16:15-kor 4 fő (két átfedő forduló, feladattípusonként 2–2), miközben egy ügynök van beosztva: a legnagyobb hiány 3 fő. Reggel 06:15 és 08:15 között szintén hiány van, délben a két ügynök fedezi az igényt.
2. 10:45-kor a beosztás még 1 fő: Nagy Eszter oktatása 10:30-ig tart, a 20 perces visszaút 10:50-ig, a műszakja 11:00-kor kezdődik.
3. Az `Áttekintés` fülön mától egy hét látszik: a mai nap sora színes, a holnapi napnak van beosztása, de igénye nincs; az azutáni napoknak nincs valós beosztásuk (∅). Az importpróba után a 2024. szeptember 10-i hét igénye is megnézhető (ott még nincs beosztás, így hiány sem jelölődik).
4. A tervezet összevetése: az importpróba és a tervezői nézet kipróbálása (fent) után, amikor a terv „Mentés a tervezetbe” gombbal a 2024. szeptember 10-i hét tervezetébe került, `tervezo`-ként nyisd meg az `Áttekintés` fület 2024-09-10 és 2024-09-16 között: a napok „T” jelölést kapnak, és az igény a tervezet műszakjaival vetődik össze. `vezeto`-ként ugyanitt csak az igény látszik, mert a napok még nincsenek publikálva.

### Az oktatás kipróbálása

A seed a „Helyőrző A képzés”-t elméleti és gyakorlati résszel (az OJT-követelmény a demóban 2 gyakorlás), a „Helyőrző C képzés”-t csak elméleti résszel tölti be, egy rövid kérdésbankkal, két vizsgalappal és három gyakorlati szemponttal. Kiss Péter mentor, Vizsga Vera vizsgáztató (mindkettőnek érvényes a jogosítása).

1. `ugynok2`-ként (Nagy Eszter) a `Képzések → Saját jogosításaim` oldalon kiemelve látszik a nyitott e-vizsga: a Kezdés gombtól 20 perce van, telefonon is kitölthető. Lent a két képzési folyamata.
2. A „Helyőrző A” folyamat félúton van: egy sikertelen kísérlet (5 / 10 pont, 50%, visszajelzéssel), egy nyitott kísérlet, 1 / 2 megfelelő gyakorlás (a ZZ1101 gyors fordulón, Kiss Péter mellett; az ügynök nézetben „OJT” jelöléssel), gyakorlati vizsga még nincs. `vizsgaztato`-ként a kísérlet részleteinél a helyes válaszok, a szöveges válasz pontozása és a belső megjegyzés is látszik; a folyamat oldalán gyakorlati vizsga rögzíthető (figyelmeztet, mert az OJT még nem teljesül). A „Biztonságos munkavégzés az előtéren” kizáró szempont: ha „nem felelt meg”, a végeredmény sikertelenre áll, és nem módosítható.
3. A „Helyőrző C” ismétlő folyamat kibocsátható (sikeres e-vizsga, 100%): `koordinator`-ként a `Képzések → Képzési folyamatok` oldalon elöl áll; a „Kibocsátás” gomb létrehozza a képzési rekordot, és Nagy Eszternél a HC jogosítás érvényessé válik.
4. `vezeto`-ként egy mai task oldalán az „On the job gyakorlás” szakaszban gyakornok vehető fel – csak olyan rész mellé, amelynek ügynöke mentorálhat (pl. Kiss Péter részei); a sávos nézeten a gyakornok sávján „OJT” doboz jelenik meg. (A ZZ1101-es gyakorlás 07:30-kor volt, Nagy Eszter műszakja előtt, ezért az ő sávján ez a doboz műszakon kívülinek jelölődik.)

### Az eszközök és a hibajegyek kipróbálása

A seed négy eszköztípust (Pushback, Szalagkocsi, Utasbusz és a nem motoros Utaslépcső) és hét eszközt tölt be. A határidők a betöltés napjához igazodnak, így minden állapot látszik: érvényes, hamarosan lejár (PB-01 szerviz, BLT-01 műszaki vizsga, BUS-01 szerviz), lejárt (PB-02 műszaki vizsga, BLT-02 szerviz), nincs megadva (BLT-02 műszaki vizsga), és az esedékességet elért üzemóra (PB-02). A BUS-02 kivont, ezért a lejárt határidői nem szerepelnek a lejáró listán.

1. `muszaki`-ként az `Eszközök` listáján az állapot, a nyitott jegyek és a legközelebbi határidő; a `Lejáró határidők` oldalon a két csoport. A PB-01 adatlapján az üzemóra változásnaplója (1420 → 1480) és egy minta szervizlap (PDF).
2. A `Hibajegyek` menüben (mellette a nyitott jegyek száma, 2) három jegy: a STR-01 korlátja nyitott (Nagy Eszter jelentette); a PB-02 folyamatban, üzemképtelennek jelentve, megjegyzéssel; a BUS-01 lezárva (javítva), az eszköz a lezáráskor üzemképesre állt – az adatlap állapotnaplójában mindkét sor a jegyre hivatkozik.
3. A STR-01 jegyét vedd át, írj megjegyzést, majd zárd le „nem hiba”-ként. A PB-02-t lezárva az „az eszköz üzemképes” pipával az eszköz visszaáll; pipa nélkül üzemképtelen marad, és az adatlapon állítható vissza.
4. `ugynok2`-ként az ügynök nézetben a „Hiba jelentése” gombbal telefonról jelenthető hiba, fotóval. Az ügynök a `Hibajegyek` menüben csak a saját jegyeit látja: `ugynok1`-ként a PB-02 jegye a Műszaki megjegyzésével (írni nem tud). `vezeto`-ként minden jegy és az eszközök állapota látszik, kezelés nélkül.

### Az ügynöki beosztásnézet kipróbálása

1. `ugynok2`-ként (Nagy Eszter) a `Taskjaim` oldalon a taskok fölött „Műszakod”: 09:00–19:00, az oktatás blokkjával (utazással 08:40–10:50). Holnapra lapozva: „Publikált: 14:00–22:00 → Valós: 16:00–22:00”, a módosulás idejével.
2. A „Beosztásom” gombbal a hét: a betöltés napja és a következő nap publikált, a többi „Még nincs publikálva”. A napra koppintva a részek. A `Műszakok` menüben a táblázatban csak a saját sora látszik.
3. Lent a „Naptár” részben „A megjelenített hét letöltése (.ics)” egy fájlt ad, amelyet a naptár importál.
4. A feliratkozáshoz a szervernek nyilvános HTTPS-cím kell (lásd „Naptár-feliratkozás” lent). Helyi próbához indítsd így: `APP_PUBLIC_URL=http://localhost:3000 docker compose up -d`. Ekkor a „Feliratkozási link kérése” gomb ad egy linket, amely a böngészőben megnyitva a naptárfájlt adja, és a gépen futó naptárprogram (pl. Thunderbird, asztali Outlook) is feliratkozhat rá; a felhős naptárak (Outlook a weben, Google) a `localhost`-ot nem érik el.
5. `admin`-ként az `Admin → Felhasználók` listán a „Naptárlink” oszlop mutatja, kinek van élő linkje és mikor kérték le utoljára; a felhasználó oldalán visszavonható. A javasolt frissítési idő: `Admin → Beállítások`.

### Az ad hoc feladatok kipróbálása

1. `vezeto`-ként az `Ad hoc feladatok` menüben (vagy a napi járatlista fölött) hozz létre egy feladatot a mai napra, 2 fővel, ügynök nélkül. A listán két hely látszik, sorszámmal.
2. A `Sávos nézet`en a két zöldeskék doboz a „Kiosztatlan” sávon van. Az egyiket húzd Kiss Péter sávjára; a másikat ugyanoda húzva hibát kapsz, mert két hely két embernek szól. Ütközésnél a kiosztás megtörténik, figyelmeztetéssel.
3. `ugynok1`-ként (Kiss Péter) a `Taskjaim` oldalon a feladat a járatos taskok között áll: „Kezdés”, majd „Kész”. Az idők a „Javítás” gombbal módosíthatók, a „Mégsem kész” egy lépést visszalép. A feladat a „Beosztásom” oldalon is látszik.
4. Ha valaki már elkezdte, a feladat nem módosítható és nem törölhető. A feladat oldalán a napló mutatja, ki mit változtatott.

### Az automatikus kiosztás kipróbálása

Alapból ki van kapcsolva; amíg nem használod, a sávos nézeten és a járatlistán sem látszik lakat.

1. `vezeto`-ként az `Automatikus kiosztás` oldalon nyomd meg a „Futtatás most” gombot: egyetlen kört futtat, kikapcsolt állapotban is. A mai nap szabad részeit a műszakban lévő, jogosult ügynökök kapják meg; ami senkinek nem adható, az okkal a „Kiosztatlanul maradt” listára kerül.
2. A `Sávos nézet`en a ⚙ a rendszer kiosztása, a 🔒 a zárolt: ehhez a rendszer nem nyúl. A kézi kiosztás magától zárol. A dobozon jobb gombbal (telefonon hosszú érintéssel), a részleteinél vagy a járatlistán a lakattal váltható. Az ügynökök neve alatt a műszakjuk lefedettsége áll.
3. `admin`-ként ugyanitt kapcsolható be: ettől 03:00-kor kiosztja a napot, 5 percenként, az Ikarus-frissítés és egy új ad hoc feladat után pedig igazítja a változásokhoz. A nap naplója mutatja, mit változtatott és miért.

### Hasznos parancsok

```bash
# Leállítás (az adatok megmaradnak)
docker compose down

# Demo adatok újratöltése a mai napra – FIGYELEM: minden adatot töröl!
docker compose exec app npx tsx prisma/seed.ts

# Minden adat törlése (az adatbázis- és a fájlkötettel együtt)
docker compose down -v
```

### Éles használat előtt

Éles telepítéshez a `docker-compose.prod.yml`-t használd: abban van HTTPS, mentés, frissítés és állapotfigyelés, és nincs demo adat (lásd „Éles üzemeltetés” lent). Ha mégis a demo összeállítást tennéd elérhetővé:

- Állíts be saját titkos kulcsot a munkamenetekhez: `AUTH_SECRET=<hosszú véletlen szöveg> docker compose up -d` (generálás: `npx auth secret` vagy `openssl rand -base64 32`).
- Cseréld le az adatbázis jelszavát a `docker-compose.yml`-ben.
- Változtasd meg vagy inaktiváld a demo felhasználókat.
- A képzési rekordok fájljai, a légitársaságok késéskód-dokumentumai, az eszközök dokumentumai és a hibajegyek fotói az `uploads` kötetben vannak; az adatbázissal együtt mentsd. Automatikus törlés nincs.
- Naptár-feliratkozás: állítsd be az `APP_PUBLIC_URL`-t a szerver nyilvános HTTPS-címére (lásd lent).
- Üzenetküldés emailben: állítsd be az `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` környezeti változókat az app szolgáltatásnál, és az `Admin → Üzenetküldés` oldalon a feladó címét. Cseréld le a demo címjegyzéket. Amíg nincs SMTP, a küldés csak naplóz; SITA-átjáró még nincs.

### Naptár-feliratkozás

Az ügynök személyes linkjét (`https://<cím>/api/calendar/<kulcs>.ics`) a naptárprogram tölti le, belépés nélkül, ezért:

- **Nyilvános HTTPS-cím kell.** Az Outlook a weben és a Google Naptár a saját szervereiről kéri le a linket, tehát a szervernek az internetről, HTTPS-sel elérhetőnek kell lennie. Az éles összeállítás ezt adja: a Caddy automatikus tanúsítvánnyal (lásd „Éles üzemeltetés”).
- **Az `APP_PUBLIC_URL` környezeti változó** a nyilvános cím, ebből készülnek a linkek; élesben a `.env`-ben van. Ha nincs beállítva (vagy nem HTTPS; a sima HTTP csak `localhost`-on elfogadott), feliratkozási link nem kérhető, csak a letöltés működik, és a felület ezt jelzi.
- **A link titkos:** a felhasználóhoz kötött kulcsot tartalmaz, csak olvasásra jó, és csak a saját beosztását adja. A kulcsot hash-elve tároljuk, a link csak létrehozáskor látszik. Új link kérésekor a régi megszűnik; az ügynök és az admin vissza is vonhatja. Inaktív felhasználó linkje nem működik.
- **Frissítés:** a gyakoriságot a naptárprogram dönti el. A javasolt idő (`Admin → Beállítások`, alapból 1 óra) csak javaslat: az Outlook a weben nagyjából 3 óránként, de akár 24 óránál is ritkábban, a Google akár naponta egyszer frissít. Azonnali értesítésre ezért nem alkalmas.
- **Céges Microsoft 365:** az IT a külső naptárra való feliratkozást korlátozhatja; ha a lenti lépés nem érhető el, az IT-tól kell engedélyt kérni.

Feliratkozás a gyakori naptárakban (a menük neve verziónként kicsit eltérhet):

| Naptár | Lépések |
|---|---|
| Outlook a weben, új Outlook | Naptár → Naptár hozzáadása → Feliratkozás a webről → a link beillesztése, név → Importálás |
| Klasszikus asztali Outlook | Naptár → Naptár hozzáadása → Internetről → a link beillesztése |
| Google Naptár | Gépen, böngészőben: Egyéb naptárak → + → URL-ből → a link beillesztése. Telefonon nem adható hozzá, de a hozzáadott naptár ott is megjelenik. |
| iPhone, iPad | Beállítások → Naptár → Fiókok → Fiók hozzáadása → Egyéb → Feliratkozott naptár hozzáadása |
| Mac Naptár | Fájl → Új naptár-előfizetés → a link beillesztése |
| Thunderbird | Új naptár → Hálózaton → a link beillesztése |

## Éles üzemeltetés

Ez a fejezet egy bérelt Linux szerverre (VPS) telepíti az alkalmazást, saját domainnel és HTTPS-sel. A demo `docker-compose.yml` helyett a `docker-compose.prod.yml` fut: az alkalmazás, az adatbázis, a napi mentés és egy Caddy fordított proxy, amely automatikusan szerez és megújít Let's Encrypt-tanúsítványt. Kívülről csak a 80-as és a 443-as port látszik. Éles módban nincs demo adat. A domainen és a szerveren kívül más szolgáltatás nem kell.

### Mire van szükség

- **Szerver:** Linux VPS, például Ubuntu 24.04 LTS vagy Debian 12. Induláshoz: 2 vCPU, 4 GB memória és 40 GB lemez; mellé 2 GB swap továbbra is javasolt (az alkalmazás a szerveren épül, az építés memóriát kér). Ezek helyőrző értékek: a lemezigény a feltöltött fájlokkal és a mentésekkel nő (az admin oldal mutatja, lásd „Állapotfigyelés”), a felhasználók számához illő méretet a terhelési próba mondja meg.
- **Domain**, amelynek a DNS-ét beállíthatod (pl. `beosztas.example.com`).
- SMTP-szerver, ha emailben is küldesz üzenetet (nem kötelező).

### 1. A szerver előkészítése

Belépés után, rendszergazdaként:

```bash
apt update && apt upgrade -y
apt install -y git
curl -fsSL https://get.docker.com | sh
```

Tűzfal: csak az SSH, a HTTP és a HTTPS legyen nyitva (a szolgáltató tűzfalán is):

```bash
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw enable
```

Swap (ha a szervernek nincs):

```bash
fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

### 2. A domain beállítása

A domain DNS-ében egy `A` rekord (IPv6-nál egy `AAAA` is) mutasson a szerver IP-címére. Ellenőrzés a saját gépedről: `nslookup beosztas.example.com`. Amíg ez nem a szervert adja, a tanúsítvány nem készül el.

### 3. Telepítés és első indítás

```bash
git clone <a repó címe> ground-handling
cd ground-handling
cp .env.production.example .env
chmod 600 .env
nano .env
```

A `.env`-ben töltsd ki:

- `DOMAIN`: a domain, `https://` nélkül;
- `APP_PUBLIC_URL`: `https://` és a domain;
- `AUTH_SECRET`: generáld így: `openssl rand -base64 32`;
- `POSTGRES_PASSWORD`: generáld így: `openssl rand -hex 24`;
- ha kell, az SMTP-t és a mentés idejét (`BACKUP_TIME`, `BACKUP_KEEP_DAYS`).

A `.env` titkokat tartalmaz: ne kerüljön a repóba, és ne küldd el senkinek. Az első indítás ugyanaz a parancs, mint a frissítés:

```bash
ops/update.sh
```

Az alkalmazás induláskor ellenőrzi a beállításokat. Ha valami hiányzik vagy hibás, nem indul el, és a naplóban megnevezi, mi az (`docker compose -f docker-compose.prod.yml logs app`). Ezután lefutnak a migrációk; ha egy migráció hibázik, az alkalmazás nem indul el. A Caddy az első kéréskor megszerzi a tanúsítványt.

### 4. Az első admin

Az éles adatbázis üres: nincs demo adat, és a demo betöltése éles módban le is van tiltva. Az első admin felhasználót egy parancs hozza létre; bekéri a nevet, a felhasználónevet és kétszer a jelszót (gépeléskor nem látszik). Ha már van aktív admin, megtagadja.

```bash
docker compose -f docker-compose.prod.yml exec app npx tsx scripts/create-admin.ts
```

Utána a `https://<domain>` címen belépve az `Admin` oldalon vedd fel, amit a demó magától hozott: a felhasználókat és a csapatokat, a légitársaságokat és a feladatszabályokat (lent, „A feladatszabályok beállítása”), a késéskódokat és a repülőtereket (`Admin → Üzenetküldés`), a beállításokat. A szerepkörök, a „Műszak” és „TRN” résztípus, az „Alap” feladattípus és a BUD repülőtér már megvan.

### Biztonság

- Csak HTTPS: a HTTP átirányít, a böngésző a HSTS miatt egy évig csak HTTPS-en jön vissza, a sütik csak HTTPS-en mennek.
- **Belépés:** felhasználónévenként 5, IP-címenként 20 sikertelen kísérlet után 15 percig nem lehet belépni (helyőrzők; az IP-nkénti korlát azért nagyobb, mert a repülőtéren sok ügynök ugyanarról a nyilvános címről lép be). Minden kísérlet naplózott (`LoginAttempt` tábla, 30 napig). Zárolt felhasználót a várakozás old fel; sürgős esetben az admin a naplóból törölheti a nevét:

  ```bash
  docker compose -f docker-compose.prod.yml exec db psql -U ground_handling -d ground_handling -c "DELETE FROM \"LoginAttempt\" WHERE username = 'kiss.peter'"
  ```

- **Nyilvános végpontok:** a fogadó API és a naptárlink túl sok kérésre 429-et ad (`Retry-After`-rel).
- Titok csak a `.env`-ben van; a napló és az ellenőrzés a beállítás nevét írja ki, az értékét soha.

### Mentés

- **Napi automatikus mentés** `BACKUP_TIME`-kor (alapból 03:30, budapesti idő szerint), a szerver `backups` könyvtárába. A mentés a Compose része, a szerver crontabja nem kell hozzá.
  - Az adatbázis naponta teljes mentést kap: `backup-ÉÉÉÉHHNN-ÓÓPPMM.tar.gz`, benne a fájllista is, hogy akkor mely feltöltött fájlok voltak meg. A `BACKUP_KEEP_DAYS`-nél (alapból 14) régebbiek törlődnek.
  - A feltöltött fájlok **növekményesen**, egy közös tárba kerülnek (`backups/files`): mindegyik egyszer, nem naponta újra, mert egy feltöltött fájl soha nem változik. Ha egy fájlt már egyik megőrzött mentés sem említ (az alkalmazásból törölték, és azóta lejárt a megőrzés), a tárból is kikerül.
- **Kézi mentés**, pl. egy nagyobb módosítás előtt: `ops/backup.sh`.
- Az `Admin` oldal „Üzemeltetés” kártyája mutatja a legutóbbi sikeres mentést; ha 2 napnál régebbi, vagy nincs, piros figyelmeztetést ad. A mentés naplója: `docker compose -f docker-compose.prod.yml logs backup`.
- **Másolat a szerveren kívülre** – ez az üzemeltető dolga, mert a szerverrel együtt a mentés is elveszhet. A legegyszerűbb a saját gépedről, `rsync`-kel (rendszeresen, pl. hetente):

  ```bash
  rsync -av --ignore-existing <felhasználó>@<szerver>:ground-handling/backups/ ~/ground-handling-mentesek/
  ```

  A parancs a teljes `backups` könyvtárat másolja, a `files` tárral együtt; az `--ignore-existing` miatt minden alkalommal csak az új csomagok és az új fájlok jönnek át.

- A mentés személyes adatokat tartalmaz (pl. képzési rekordok és csatolmányaik): a másolatot is biztonságos helyen tárold.

### Visszaállítás

```bash
ops/restore.sh                                  # a mentések listája, a legújabb elöl
ops/restore.sh backup-20261002-033000.tar.gz    # visszaállítás
```

A szkript megerősítést kér (be kell írni: `VISSZAÁLLÍT`), előtte a mostani állapotról is mentést készít, leállítja az alkalmazást, az adatbázist teljesen újra létrehozza a mentésből, a feltöltött fájlokat kicseréli, majd elindítja az alkalmazást, és megvárja, hogy egészséges legyen. Ami a mentés óta történt, elvész.

- **Új szerverre:** telepítsd a 3. lépésig, másold a teljes `backups` könyvtárat (a csomagokat és a `files` tárat) a szerverre, és futtasd az `ops/restore.sh`-t.
- **Ép-e a mentés:** a visszaállítás előbb ellenőrzi, hogy a csomag és a listáján szereplő minden fájl megvan-e; ha nem, el sem indul, és semmi sem változik. A régi, minden fájlt magában tartó csomagok is visszaállíthatók.
- **Verzió:** a mentést ugyanazzal vagy újabb verzióval állítsd vissza; egy régebbi mentést az induló migrációk felhoznak. Újabb verzió mentését régebbi verzióra ne állítsd vissza.
- **Próba-visszaállítás:** `ops/restore-test.sh` (vagy a mentés nevével) egy ideiglenes, üres adatbázisba tölti a mentést, és kiírja, mi van benne (táblák, felhasználók, járatok, taskok, műszakok, képzési rekordok, eszközök, hibajegyek, fájlok). Az éleshez nem nyúl. Érdemes havonta lefuttatni: így derül ki, hogy a mentés tényleg használható.

### Frissítés

```bash
ops/update.sh
```

1. mentés,
2. az új verzió letöltése (`git pull`),
3. építés,
4. újraindítás (a migrációk induláskor lefutnak),
5. állapotellenőrzés: megvárja, hogy az állapotvégpont az új verziót és „ok”-t mutasson.

Ha már az új verzió fut, nincs teendő (újraépítés: `ops/update.sh --force`). Ha az állapotellenőrzés 5 perc alatt sem sikerül, a szkript megáll, és kiírja a visszaállás lépéseit: az előző verzió (`git reset --hard <előző>` és újraépítés), és ha a migráció már lefutott, a frissítés előtti mentés visszaállítása. A futó verzió (commit és dátum) az `Admin` oldalon és az állapotvégponton látszik.

### Állapotfigyelés

- **Állapotvégpont:** `https://<domain>/api/health`, belépés nélkül. Megmondja, elérhető-e az adatbázis, írható-e a feltöltési könyvtár, melyik verzió fut, és mennyire tele a lemez (`disk`: `ok`, illetve 80% fölött `warning`, a foglaltság százalékával); hibánál 503-at ad. A tele lemez miatt nem ad 503-at, és az alkalmazás nem indul újra. Érzékeny adat nincs benne.
- **Lemez:** az `Admin` oldal „Üzemeltetés” kártyája mutatja a lemez foglaltságát és a szabad helyet, valamint a mentések méretét (adatbázis-csomagok és fájltár); 80% fölött (helyőrző) piros figyelmeztetést ad.
- **Docker:** ugyanezt kérdezi 30 másodpercenként; ha háromszor egymás után hibát kap, újraindítja az alkalmazást. Állapot: `docker compose -f docker-compose.prod.yml ps`.
- **Naplók:** `docker compose -f docker-compose.prod.yml logs <app|db|backup|caddy>`. Szolgáltatásonként legfeljebb 5 × 10 MB, a régebbi magától törlődik, így a lemez nem telik meg.
- **Külső figyelő (nem kötelező):** egy ingyenes uptime-figyelő (pl. UptimeRobot, vagy a saját gépeden futó Uptime Kuma) 5 percenként kérje le a `https://<domain>/api/health` címet. Riasszon, ha a válasz nem 200, vagy nincs benne `"status":"ok"`.

### Terhelési próba

Hány egyidejű felhasználót bír a szerver? Élesítés előtt érdemes kipróbálni, és az eredmény alapján választani a szerver méretét. A próba virtuális felhasználókat léptet be, és úgy használja velük az alkalmazást, ahogy az emberek:

- az ügynökök (90%) a saját taskjaikat nézik, néha megnyitnak egy taskot, rögzítenek egy mérföldkövet („Most”), és belenéznek a „Beosztásom”-ba;
- a műszakvezetők (10%) a napi listát és egy-egy taskot.

Kattintások között 10–30 másodperc „gondolkodási idővel” dolgoznak, és a létszám lépcsőnként nő (10, 25, 50, 100, 200, 400, 800 …, lépcsőnként 60 másodperc). A cél a kérések 95%-ának 1 másodperc alatti válaszideje és 1% alatti hibaarány (helyőrzők). A próba lépcsőnként kiírja a kérések számát, a kérés/mp-t, a válaszidőt (p50, p95, p99) és a hibákat, a végén pedig azt, hogy legfeljebb hány egyidejű felhasználónál teljesült a cél.

A próbaadatok (ügynökök és műszakvezetők közös, generált jelszóval, egy próba-légitársaság a mai napra járatokkal, kiosztott taskokkal és publikált beosztással) a próba végén eltávolíthatók, és a próba valódi járatok mellett nem fut: **élesítés előtt** való.

**A szerveren, egy paranccsal:**

```bash
ops/loadtest.sh 1000                                  # 1000 próbaügynökkel
ops/loadtest.sh 1000 --stages 50,100,200,400,800      # saját lépcsőkkel
ops/loadtest.sh 1000 --leads 0                        # csak ügynökökkel, napi lista nélkül
```

Ez a terhelőt is a szerveren futtatja, ami elveszi a szerver erejének egy részét; tájékozódásnak jó.

**Pontosabban, egy másik gépről** (Node.js 24 és a repó kell hozzá, `npm install` után):

```bash
# a szerveren: próbaadatok (kiírja a közös jelszót)
docker compose -f docker-compose.prod.yml exec app npx tsx scripts/loadtest-data.ts create --agents 1000
# a saját gépen: a terhelés
LOADTEST_PASSWORD=<a kiírt jelszó> npx tsx scripts/loadtest.ts --url https://<domain> --agents 1000
# a szerveren: a próbaadatok eltávolítása
docker compose -f docker-compose.prod.yml exec app npx tsx scripts/loadtest-data.ts remove
```

**Eredmények** (egyidejű felhasználó, amelyiknél a kérések 95%-a még 1 mp alatt volt, és a hibák aránya 1% alatt):

| Gép | Egyidejű felhasználó | Megjegyzés |
|---|---|---|
| Fejlesztői laptop: Intel i7-7700HQ (4 mag, 8 szál), 24 GB RAM; Docker Desktop (8 CPU, 12 GB); a terhelő ugyanezen a gépen. 300 járatos nap (egy nagy állomás napja), 300 ügynök, 15 műszakvezető | **100** | 200 felhasználónál a p95 1,4 mp. Az ügynök nézet mediánja 70 ms (a gyorsítás előtt 129 ms). A leglassabb a napi járatlista: medián 0,7 mp. |
| Ugyanez a gép, 1000 járatos nap, 1000 ügynök, 50 műszakvezető | kb. 10 | A napi járatlista 1000 járattal kb. 5 mp, és amíg számol, a többi kérés mögötte vár. Az első, 10 fős lépcső ezért hol átmegy, hol nem, akkor is, ha az ügynök nézet medián 69 ms. A napi lista gyorsítása terv: `docs/tervek/15-skalazas.md` (cél: 1000 járattal is 1 mp alatt). |
| Ugyanez a gép, 1000 járatos nap, csak ügynökök (napi lista nélkül) | **200** | Az ügynök nézet medián 75 ms; 200 felhasználónál a p95 0,43 mp. 400-nál a belépések és a processzor miatt összeomlik (p95 20 mp). |
| Bérelt szerver (VPS), 2 vCPU, 4 GB | élesítés előtt mérendő | `ops/loadtest.sh` vagy egy másik gépről, a fenti módon. |

### Hibaelhárítás

| Jelenség | Mit nézz meg |
|---|---|
| Az alkalmazás nem indul | `docker compose -f docker-compose.prod.yml logs app`: az induláskori ellenőrzés megnevezi a hiányzó vagy hibás beállítást; migrációs hiba is itt látszik. A `.env` javítása után: `docker compose -f docker-compose.prod.yml up -d`. |
| Nincs tanúsítvány, a böngésző hibát jelez | A domain a szerverre mutat-e (2. lépés); nyitva van-e a 80-as és a 443-as port (a szolgáltató tűzfalán is). Napló: `docker compose -f docker-compose.prod.yml logs caddy`. Sok sikertelen próbálkozás után a Let's Encrypt egy ideig vár. |
| 502-es hiba | A Caddy fut, de az alkalmazás nem: `docker compose -f docker-compose.prod.yml ps` és `logs app`. |
| Nem lehet belépni („Túl sok sikertelen…”) | 15 perc várakozás, vagy a fenti `LoginAttempt` törlés. Elfelejtett admin jelszó: egy másik admin állít újat. Ha nincs másik: az elfelejtett admint inaktiváld (`docker compose -f docker-compose.prod.yml exec db psql -U ground_handling -d ground_handling -c "UPDATE \"User\" SET active = false WHERE username = '<név>'"`), hozz létre új admint az első admin parancsával, és vele állíts új jelszót a régi fióknak, majd aktiváld újra. |
| Az admin oldal régi mentést jelez | `docker compose -f docker-compose.prod.yml logs backup`; kézi mentés: `ops/backup.sh`; elég-e a lemez: `df -h`. |
| Fogy a lemez (piros figyelmeztetés az admin oldalon) | `df -h`, `docker system df`; a frissítések után megmaradt régi image-ek: `docker image prune -f`; a mentések megőrzése: `BACKUP_KEEP_DAYS`. |
| Az építés megszakad (kevés memória) | Swap (1. lépés), vagy nagyobb szerver. |

## Szerver a saját laptopon

Ez a fejezet egy otthoni Windows 11-es laptopra telepíti a folyamatos tesztet, éjjel-nappali futásra: valós, 5 percenként frissülő járatok, kitalált személyzet, demo adat nélkül (helyi teszt mód). A `docker-compose.local.yml` négy szolgáltatást futtat: adatbázis, alkalmazás, Ikarus-frissítés és napi mentés. Domain és HTTPS nincs, ezért **csak az otthoni hálózatról legyen elérhető**: a routeren ne állíts be port-továbbítást, mert valós járatadat van benne. Valós forrást csak a munkahelyed engedélyével köss be.

Minden parancs PowerShellből fut, a repó mappájából. A parancsok listája: `ops\laptop.cmd`.

### 1. A Windows beállításai

A „rendszergazdaként” jelölt parancsokhoz: Start → `PowerShell` → jobb gomb → „Futtatás rendszergazdaként”.

1. **Ne aludjon el.** A laptop maradjon töltőn. Rendszergazdaként (az utolsó kettő a lehajtott fedélre vonatkozik):

   ```powershell
   powercfg /change standby-timeout-ac 0
   powercfg /change hibernate-timeout-ac 0
   powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
   powercfg /setactive SCHEME_CURRENT
   ```

   Lehajtott fedéllel figyeld az első napokban, nem melegszik-e túl.
2. **Újraindulás után.** A Docker Desktop a Windows-bejelentkezéskor indul, előtte nem: áramszünet vagy frissítés után be kell jelentkezni a gépen, addig az alkalmazás nem megy. Ezt automatikus bejelentkezés váltja ki (a Microsoft [Autologon](https://learn.microsoft.com/sysinternals/downloads/autologon) eszközével). **A kockázata:** aki hozzáfér a géphez, jelszó nélkül bejut a Windowsba, és mindenbe, ami ott be van jelentkezve. Csak akkor állítsd be, ha a gép biztonságos helyen van.
3. **Windows Update.** Gépház → Windows Update → Speciális beállítások: az aktív órák legyenek a legtágabbak (18 óra), és kapcsold be az értesítést az újraindításról. A magától újraindulás kikapcsolása (Pro kiadás): `gpedit.msc` → Számítógép konfigurációja → Felügyeleti sablonok → Windows-összetevők → Windows Update → Örökölt házirendek → „Az automatikus újraindítás letiltása a bejelentkezett felhasználók számára ütemezett automatikus frissítések telepítésekor”: Engedélyezve. A frissítések utáni újraindítást így neked kell elvégezned, lehetőleg havonta.
4. **Állandó helyi cím.** A router felületén rendelj állandó címet a laptophoz (DHCP-foglalás, „address reservation”), pl. `192.168.1.50`. A mostani cím: `ipconfig`, „IPv4-cím”.

### 2. A programok

1. [Git for Windows](https://git-scm.com/download/win) és [Docker Desktop](https://www.docker.com/products/docker-desktop/), az alapbeállításokkal. A Docker Desktopban: Settings → General → „Start Docker Desktop when you sign in to your computer” bekapcsolva.
2. **Tűzfal.** Az alkalmazás portja csak otthoni (magán) hálózaton legyen nyitva. A Windows az új Wi-Fit gyakran nyilvánosnak veszi, és a Docker első indításakor kért engedély is oda szólhat. Rendszergazdaként, a Docker első indítása után (vezetékes kapcsolatnál a `Wi-Fi` helyére annak a neve kerül, `Get-NetConnectionProfile` írja ki):

   ```powershell
   Set-NetConnectionProfile -InterfaceAlias "Wi-Fi" -NetworkCategory Private
   Set-NetFirewallRule -DisplayName "com.docker.backend.exe" -Profile Private
   New-NetFirewallRule -DisplayName "Ground Handling" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```

   Ellenőrzés: a `Get-NetFirewallRule -DisplayName "com.docker.backend.exe" | Select-Object Action, Profile` minden sora `Allow` és `Private`. Ha `Block` is van köztük, azt a szabályt töröld (Windows Defender tűzfal → Bejövő szabályok), mert a tiltás az erősebb.

### 3. Telepítés

```powershell
git clone https://github.com/NoGoOu/ground-handling.git C:\ground-handling
cd C:\ground-handling
copy .env.laptop.example .env
cmd /c "ops\laptop.cmd secrets >> .env"
notepad .env
```

Ezt és minden későbbi `ops\laptop.cmd` parancsot **sima**, nem rendszergazdai PowerShellből futtasd, különben a Git jogosultsági hibát adhat. A `secrets` sort csak egyszer futtasd.

A `.env`-ben:

- `DATA_DIR`: egy új mappa a **külön merevlemezen**, perjellel írva, pl. `D:/ground-handling-adatok`. Almappái maguktól létrejönnek: `mentes` (a napi mentések), `ikarus` (a pillanatképek), `betoltes` (ide tedd a betöltendő fájlokat).
- `AUTH_SECRET` és `POSTGRES_PASSWORD`: a `secrets` parancs a fájl végére írta mindkettőt, nincs velük teendő. A `POSTGRES_PASSWORD` az első indítás után nem változtatható meg itt.
- `IKARUS_URL`: **egyelőre maradjon üres.** A frissítés addig csendben vár.

A kitöltött `.env` titok: ne kerüljön a repóba, és tarts róla másolatot biztonságos helyen (pl. jelszókezelőben). Ezután:

```powershell
ops\laptop.cmd update
```

Az első futás letölti az alaprendszereket, és felépíti az alkalmazást; ez hosszabb, mint a későbbi frissítések. A végén: „Kész: a(z) … verzió fut”. Az alkalmazás címe a gépen `http://localhost:3000`, a telefonodról az otthoni Wi-Fin `http://<a laptop helyi címe>:3000`. A `http://`-t is írd be, különben a telefon böngészője `https`-sel próbálkozhat, és hibát jelez. HTTPS nincs, ezért olyan jelszót adj meg, amelyet máshol nem használsz.

### 4. Első feltöltés

A betöltendő fájlok a `DATA_DIR` `betoltes` mappájába kerülnek; a konténer ezt `/adat` néven látja. Sorrendben:

1. **Az első admin:** `ops\laptop.cmd admin`
2. **A korábbi Ikarus-mentés**, ha megvan: a napi mappákat másold a `betoltes\ikarus-mentes` mappába. Előbb próbafuttatás, aztán írás:

   ```powershell
   ops\laptop.cmd run ikarus-import --dir /adat/ikarus-mentes
   ops\laptop.cmd run ikarus-import --dir /adat/ikarus-mentes --apply
   ```

   Utána az **utolsó 5 napi mappát** másold át az `ikarus` mappába is, még az `IKARUS_URL` megadása előtt. Enélkül a frissítés nem ismeri a már megérkezett gépeket, és az indulásukat külön járatnak veszi.
3. **A folyamatos frissítés:** írd be a címet a `.env` `IKARUS_URL` sorába, majd `ops\laptop.cmd start`. Az első kör eredménye (csak darabszámok): `ops\laptop.cmd logs ikarus`. Az állapota az `Admin` oldalon is látszik. A Ryanair (FR) magától létrejön, és a járatai taskot kapnak.
4. **A személyzet:** a kitöltött sablon a `betoltes` mappába, majd próbafuttatás és írás (részletek: „Kitalált személyzet” lent):

   ```powershell
   ops\laptop.cmd run invented-staff load --file /adat/szemelyzet.xlsx
   ops\laptop.cmd run invented-staff load --file /adat/szemelyzet.xlsx --apply
   ```

5. **A légitársaság-sablon**, ha kitöltötted: `Admin` → `Feladatszabályok`. Csak a személyzet után, mert annak a jogosításkódjaira hivatkozik.
6. **A beosztás:** a tervezésből nyíló `Havi beosztás` oldalon készítsd el a hónapot („Futtatás most”), nézd át, publikáld, majd kapcsold be a havi menetet.
7. **A kiosztó:** az `Automatikus kiosztás` oldalon kapcsold be.

**Ha a feladatszabályok változtak**, a már elindult járatok a régi szabály szerinti taskokkal maradnak, és a beosztás-készítő ezekből számolna. Egy parancs a megadott naptól a múltbeli járatokat is a mostani szabályokhoz igazítja. Előbb próbafuttatás, majd mentés és írás:

```powershell
ops\laptop.cmd run task-rules reevaluate --from 2026-09-28
ops\laptop.cmd backup
ops\laptop.cmd run task-rules reevaluate --from 2026-09-28 --apply
```

Csak darabszámokat ír ki. Kimarad az a járat, amelynek van elkezdett taskja. A múltbeli kiosztás megmarad; az utólag létrejött task kiosztatlan, ezért a múltbeli napok létszámigénye változhat. Éles módban a parancs nem fut.

**Ha egy hónapot újra kell tervezni** (pl. mert a beosztás a járatok beolvasása előtt készült, és napközben üres), a `Havi beosztás` oldalon, a hónapot kiválasztva:

1. `Publikálás visszavonása`: a hónap holnaptól hátralévő napjainak műszakjai törlődnek, a kézzel módosítottak is. A mai és a múltbeli nap, valamint a többi hónap nem változik. Csak fejlesztői és helyi teszt módban van, a tervezés és a publikálás jogával; előtte érdemes menteni (`ops\laptop.cmd backup`).
2. `Futtatás most`, majd nézd át. A táblázatban a nap száma fölé állva látszik, melyik korábbi nap járataiból készült; hiányos járatlistájú vagy munkaszüneti nap csak akkor lesz minta, ha más nincs.
3. Publikáld. A visszavont hónapot a havi menet magától már nem publikálja.

### 5. Mindennapi használat

| Mit | Parancs |
|---|---|
| Frissítés az új verzióra (mentéssel, állapotellenőrzéssel) | `ops\laptop.cmd update` |
| Mi fut, milyen állapotban | `ops\laptop.cmd status` |
| Naplók | `ops\laptop.cmd logs app` (vagy `ikarus`, `db`, `backup`) |
| Indítás, a `.env` módosítása után is | `ops\laptop.cmd start` |
| Leállítás; az adatok megmaradnak | `ops\laptop.cmd stop` |
| Mentés most | `ops\laptop.cmd backup` |

- A frissítés, a mentés és a visszaállítás ugyanazokat a szkripteket futtatja, mint az éles szerver; a részletes menetük az „Éles üzemeltetés” fejezetben van („Frissítés”, „Mentés”, „Visszaállítás”).
- Minden szolgáltatás magától újraindul, ha leáll, és a Docker indulásakor is. A `stop` után csak a `start` indítja el.
- Minden frissítés új image-et épít; a régiek helyét időnként a `docker image prune -f` szabadítja fel.

### 6. Mentés és visszaállítás

A napi mentés 03:30-kor készül a `DATA_DIR` `mentes` mappájába, 14 napig megőrizve. Ha a gép akkor nem futott, kézzel készíts egyet. A külön merevlemez a rendszerlemez hibájától véd, a gép elvesztésétől nem, ezért **hetente másold át az új laptopodra is**. Oszd meg a `mentes` mappát csak olvasásra a saját felhasználódnak (jobb gomb → Tulajdonságok → Megosztás), majd az új laptopon:

```powershell
robocopy \\<az ASUS neve>\mentes C:\ground-handling-mentesek /E /XO
```

A parancs csak az új fájlokat másolja, és nem töröl. A `mentes` mappát mindig egészben másold: a feltöltött fájlok a `files` almappájában vannak.

Visszaállítás, és havonta egy próba, amely az éles adatokhoz nem nyúl:

```powershell
ops\laptop.cmd restore
ops\laptop.cmd restore backup-20270105-033000.tar.gz
ops\laptop.cmd restore-test
```

Az első parancs a mentéseket listázza. A visszaállítás megerősítést kér, előtte a mostani állapotról is mentést készít, és a végéig az Ikarus-frissítés is áll. Ami a mentés óta történt, elvész; a járatokat a következő kör pótolja.

### 7. A letöltött járatlisták megőrzése

A frissítés minden letöltött járatlistát megőriz a `DATA_DIR` `ikarus` mappájában, napi mappákban, a nem kezelt légitársaságokkal együtt. **Magától soha nem töröl.** A lezárt napok fájljait egyenként tömöríti (`.json.gz`); az eredeti csak akkor tűnik el, ha a tömörített visszaolvasva azonos vele. Ha megtelik a lemez, a járatok tovább frissülnek, csak az új pillanatképek maradnak ki.

Az `Admin` oldal „Ikarus-frissítés” kártyája mutatja az első megőrzött napot, a pillanatképek számát és méretét, és a lemez telítettségét; 80% fölött, vagy ha a legutóbbi pillanatkép nem mentődött el, pirossal figyelmeztet. Kézi törlés után a szám legkésőbb másnap frissül.

- **A napi mentésben nincsenek benne.** Ha a másolatuk is kell, az `ikarus` mappát ugyanúgy oszd meg és másold, mint a `mentes` mappát (6. lépés). A `robocopy` nem töröl, ezért a másolatban egy nap eredeti és tömörített fájlja is ott lehet; ez nem baj, egyszer számítanak.
- **Egy időszak újra beolvasása**, előbb próbafuttatás, az íráshoz `--apply` a végére:

  ```powershell
  ops\laptop.cmd run ikarus-import --dir /ikarus --from 2027-01-10 --to 2027-01-16
  ```

- **Törlés:** csak kézzel, a napi mappák törlésével. Az utolsó 5 napot hagyd meg, mert újraindulás után a frissítés ezekből folytatja.
- **A gyűjtés leállítása:** ürítsd ki a `.env` `IKARUS_URL` sorát, majd `ops\laptop.cmd start`. A meglévő pillanatképek megmaradnak.

### 8. Átköltözés másik gépre

Ha az ASUS nem indul el, a mentésből egy másik gépen is elindítható minden:

1. Az új gépen: 1–3. lépés, a régi `.env` másolatával (a `DATA_DIR` az új gép mappája legyen). Az `IKARUS_URL` sort most hagyd üresen.
2. Másold a mentéseket az új `DATA_DIR` `mentes` mappájába, és ha megvan, a régi `ikarus` mappa tartalmát az új `ikarus` mappába.
3. `ops\laptop.cmd restore <a legújabb mentés>`. Az admin, a személyzet, a járatok és a beosztás visszajön; külön betölteni semmit sem kell.
4. Írd be az `IKARUS_URL`-t, majd `ops\laptop.cmd start`.

Két gép egyszerre ne fusson ugyanazzal a forrással. Ha az ASUS mégis elindul, ott előbb `ops\laptop.cmd stop`.

### 9. Elérés otthonon kívülről (nem kötelező)

A [Tailscale](https://tailscale.com/download) titkosított magánhálózatot ad a saját eszközeid közé, port-továbbítás nélkül. Telepítsd a laptopra és a telefonodra, ugyanazzal a fiókkal; az alkalmazás címe ekkor `http://<a laptop Tailscale-címe>:3000` (a `100.`-zal kezdődő cím). A fiókodat kétlépcsős belépéssel védd, és a „Funnel” funkciót ne kapcsold be, mert az az internet felé is megnyitná.

### Ha valami nem megy

| Jelenség | Teendő |
|---|---|
| „A Docker nem fut” | Indítsd el a Docker Desktopot, és várd meg, amíg a bal alsó sarokban „Engine running” látszik. |
| Az alkalmazás nem indul | `ops\laptop.cmd logs app`: megnevezi a hiányzó vagy hibás beállítást. Javítás után `ops\laptop.cmd start`. |
| A telefonról nem érhető el, a laptopon igen | Ugyanazon az otthoni Wi-Fin van-e (nem a vendéghálózaton); a 2. lépés tűzfal-ellenőrzése. |
| Az Ikarus-frissítés figyelmeztet | `ops\laptop.cmd logs ikarus`: a hiba fajtája. A következő kör magától újrapróbálja. |
| „A legutóbbi pillanatkép nem mentődött el” | Valószínűleg megtelt a `DATA_DIR` lemeze. Szabadíts fel helyet; a következő kör már menti. |
| A pillanatképek mappáját nem fogadja el | Az `ikarus` mappában más is volt, mielőtt a frissítés először elindult. Ürítsd ki, indítsd el üresen, és csak utána másolj bele. |

## Fejlesztés

Követelmény: Node.js 24 és Docker (az adatbázishoz).

```bash
npm install
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env
npm run db:up               # csak a PostgreSQL konténer
npx prisma migrate deploy   # táblák létrehozása
npm run db:seed             # demo adatok (minden adatot töröl!)
npm run dev                 # http://localhost:3000
```

A feltöltött fájlok fejlesztéskor az `uploads/` mappába kerülnek (`UPLOAD_DIR` környezeti változóval máshová tehetők).

Ha a Docker nem elérhető, a Prisma saját helyi Postgrese is megfelel fejlesztéshez: az `npx prisma dev --detach` kiírja a `postgres://…` kapcsolati címet, ezt írd a `.env` `DATABASE_URL` sorába, és folytasd a `npx prisma migrate deploy` lépéssel.

| Parancs | Mire való |
|---|---|
| `npm test` | Unit tesztek (Vitest) |
| `npm run lint` | ESLint |
| `npm run build` | Éles build |
| `npm run db:migrate` | Új migráció a séma módosítása után |
| `npm run db:studio` | Prisma Studio az adatok böngészéséhez |

### Valós járatok helyi kipróbáláshoz (Ikarus-mentés)

A repülőtéri AODB járatlistájának félóránkénti mentéséből valós BUD-járatok tölthetők a **helyi fejlesztői, demo vagy helyi teszt módú** példányba, hogy a tervező és a létszámigény valós napokon is kipróbálható legyen. Éles módban (`APP_ENV=production`) a parancsok nem futnak.

**Adatvédelem:** a mentés mappája és a riport a repón kívül marad (pl. a repó mellett: `../ikarus-adatok` és `../ikarus-riport`); semmi belőlük nem kerülhet a repóba. A tesztek kitalált mintákkal dolgoznak. A riport csak a repón kívülre írható, a parancs ezt ellenőrzi.

A mappa szerkezete: napi mappák (`ÉÉÉÉ-HH-NN`), bennük félóránként egy fájl (`aodb_ÉÉÉÉHHNN_óóppZ.json`, UTC), vagy ennek tömörített változata (`.json.gz`). Hézag lehet benne. A folyamatos frissítés saját mappája ugyanilyen, a parancsok azt is olvassák.

```bash
# próbafuttatás: összesítés, semmi nem íródik
npx tsx scripts/ikarus-import.ts --dir ../ikarus-adatok
# írás (alapból a teljes mentés; --from/--to ÉÉÉÉ-HH-NN szűkíti, külön-külön is; --user: kinek a nevén kerüljön az importnaplóba)
npx tsx scripts/ikarus-import.ts --dir ../ikarus-adatok --apply
# kiértékelés a repón kívülre: CSV naponként és szöveges összefoglaló
npx tsx scripts/ikarus-report.ts --dir ../ikarus-adatok --out ../ikarus-riport
# a légitársaság-sablon előkitöltése a mentésből (új fájl a repón kívül): légitársaságok, állóhelyek, géptípusok a járatszámukkal
npx tsx scripts/ikarus-prefill.ts --dir ../ikarus-adatok --out ../legitarsasagok.xlsx
# minden Ikarus-járat és a hozzájuk létrehozott légitársaságok eltávolítása
npx tsx scripts/ikarus-import.ts remove
```

- Rekordonként a legutolsó pillanatkép számít; a tényleges idő és a lajstrom, ha egyszer megjelent, megmarad. A nap nélküli idők a menetrendi időhöz legközelebbi napra kerülnek.
- A fordulók a lajstrom alapján párosulnak: az érkezés párja ugyanannak a gépnek az első szabad indulása 24 órán belül, a gép következő érkezése előtt; ami nem párosul, csak érkező vagy csak induló járat lesz.
- A járatra a menetrendi rész, az állóhely, az ETA/ETD („Ikarus” forrással; a később kézzel vagy üzenetből megadott becslést nem írja felül) és az ATA/ATD (rendszerértékként) kerül; törölt jelzést nem állít. Ha a Ryanair (FR) még nincs a rendszerben, létrejön az „Alap” feladattípussal, a Ryanair-időkkel és a demo mérföldköveivel.
- **Csak a kezelt légitársaságok járatai kerülnek be**, kezdetben a Ryanairé (FR), mert ahhoz vannak meg a feladatidők. A többit az import és a folyamatos frissítés kihagyja (az összesítés a számukat mutatja); a mentésből később pótolhatók. Ha korábban más légitársaság járatait is betöltötted, a `remove` paranccsal távolítsd el, majd futtasd újra az importot.
- Az újrafuttatás nem duplikál: a járatrészek az AODB-azonosítójukkal azonosíthatók. Ha a párosítás változik, a járatrend-import összevonási szabálya érvényes.
- A riport naponként: járatok, gyors, hosszú és egyoldalú fordulók, a tervező pozíciószáma és munkaórája a mostani tervezési beállításokkal (a jogosítások betölthetősége nélkül), a létszámigény csúcsa. A hiányos napok (hézag a mentésben, vagy a nap még nem ért véget) kimaradnak a hétköznapi és a hétvégi átlagból. Ha a pozíciószám jelentősen eltér a valóságtól, a sablon foglaltsági paramétereit és a tervezési beállításokat érdemes hangolni, majd a riportot újrafuttatni.

### Folyamatos Ikarus-frissítés

Külön folyamat az alkalmazás mellett: 5 percenként lekéri a járatlistát, pillanatképként elmenti, és csak a változott járatokat írja. Az `Importnapló`-ba nem kerül bejegyzés; az állapota az `Admin` oldalon látszik (utolsó siker, utolsó hiba, figyelmeztetés 30 perc után, a megőrzött pillanatképek és a lemezük).

1. A `.env`-ben: `IKARUS_URL` a járatlista címe (titok, a repóba és a naplóba nem kerül), `IKARUS_DIR` a pillanatképek **saját, üres** mappája a repón kívül. A folyamat minden pillanatképet megőriz, és a lezárt napokét tömöríti benne, ezért más mentés mappáját nem fogadja el.
2. Kell egy admin felhasználó (demo adat nélkül: `npx tsx scripts/create-admin.ts`).
3. Ha van korábbi mentésed, egyszer olvasd be a fenti paranccsal, a saját mappájából. Utána futtass egy kört (`--once`), majd másold át a mentés utolsó 5 napi mappáját az `IKARUS_DIR` mappába, és csak ezután indítsd folyamatosra. Enélkül a frissítés nem ismeri a már megérkezett gépeket, és az indulásukat külön járatnak veszi.
4. Indítás:

```bash
# egyetlen kör, kipróbáláshoz
npx tsx scripts/ikarus-refresh.ts --once
# folyamatosan (leállítás: Ctrl+C)
npx tsx scripts/ikarus-refresh.ts
```

Hiba esetén a következő körben újrapróbálja. Újraindítás után az utolsó napok pillanatképeiből folytatja.

### Helyi teszt mód

Az `APP_ENV=local-test` a folyamatos teszt üzemmódja a saját gépeden: valós járatok, demo adat és demo jelszavak nélkül. Saját `AUTH_SECRET` és `POSTGRES_PASSWORD` kell hozzá, domain és HTTPS nem; az első admint a `scripts/create-admin.ts` hozza létre. Csak az otthoni hálózatról legyen elérhető, mert valós járatadat van benne. Folyamatos futtatás külön gépen, a frissítéssel és a mentéssel együtt: „Szerver a saját laptopon”. Ismeretlen `APP_ENV` értékkel a konténer nem indul el.

### Kitalált személyzet

A folyamatos teszthez kitalált ügynökök kellenek: beállításokkal (foglalkoztatás, ritmus, napszak-preferencia), csapattal, jogosításokkal és szabadságkérésekkel. Fejlesztői és helyi teszt módban tölthetők be, éles módban nem. Nincs jelszavuk, ezért nem tudnak belépni.

1. Másold ki a `docs/sablonok/szemelyzet.xlsx` sablont **a repón kívülre** (pl. a repó mellé), és töltsd ki. Csak kitalált nevet írj bele. A `MINTA` kezdetű sorokat a beolvasás kihagyja.
2. Ellenőrzés, majd írás:

```bash
# próbafuttatás: a hibák soronként, vagy hogy mi változna; semmi nem íródik
npx tsx scripts/invented-staff.ts load --file ../szemelyzet.xlsx
# írás (--user: kinek a nevén legyenek a képzési rekordok; alapból az első admin)
npx tsx scripts/invented-staff.ts load --file ../szemelyzet.xlsx --apply
# fájl nélkül: 63 kitalált ügynök 8 csapatban, mindennel együtt
npx tsx scripts/invented-staff.ts load --apply
# eltávolítás: előbb megmutatja, mi törlődne, a --apply törli
npx tsx scripts/invented-staff.ts remove
npx tsx scripts/invented-staff.ts remove --apply
```

3. A légitársaság-sablont (`Admin` → `Feladatszabályok`) csak **ezután** olvasd be, mert a személyzet-sablon jogosításkódjaira hivatkozik.

- **Ami üres, azt a rendszer kitalálja:** a nevet, a csapatot (ha senkinél nincs megadva), a ciklus kezdetét (hogy minden nap nagyjából ugyanannyian dolgozzanak), és a teljesen üres lapok tartalmát. Embert a fájl mellé nem talál ki.
- **Újra beolvasható:** az embereket az azonosítójuk köti össze, a kitalált értékek megmaradnak. Aki kikerült a fájlból, inaktív lesz. A `Jogosítások` lap a teljes lista: ami nincs rajta, annak a beolvasott rekordja törlődik; a kézzel rögzített rekordok megmaradnak.
- **A többi ügynök** (pl. a demo adatoké) a teszt idejére inaktív, az eltávolítás visszakapcsolja őket. Az adminok, a koordinátor, a műszakvezető és a tervező megmarad.
- **Szabadságkérések:** a következő három hónapra készülnek. Egy későbbi hónapban futtasd újra ugyanazt a parancsot; csak a hiányzó hónapok kérései jönnek létre.
- **Az eltávolítás** az embereket, a csapatokat, a jogosításokat, a képzési rekordokat, a beosztást és a kiosztásaikat viszi el. A járatok megmaradnak, és az a jogosítás is, amelyre feladatszabály hivatkozik.

## Felépítés

| Hely | Tartalom |
|---|---|
| `docs/spec/` | Hogyan működik a rendszer: az üzleti szabályok és a megépült működés, témánként egy fájl |
| `docs/tervek/` | Ami még nem épült meg, lépéstervvel |
| `docs/nyitott-kerdesek.md` | Nyitott kérdések, helyőrzők, feltevések |
| `CLAUDE.md` | A fejlesztés szabályai, a leírások jegyzéke és az ütemterv |
| `STATUS.md` | Hol tart az építés |
| `lib/turnaround.ts` | Időszámítási és foglaltsági szabályok, tiszta függvények tesztekkel |
| `lib/board.ts` | A sávos nézet modellje: dobozok, sávok, blokkok, a háromféle ütközés |
| `lib/adhoc.ts` | Az ad hoc feladatok számításai: foglaltsági ablak, a helyek, a „Kezdés”/„Kész” lépései; tiszta függvények tesztekkel |
| `lib/roster.ts` | Beosztás-segédfüggvények: publikált napok, a publikált és a valós réteg eltérései, az ügynök napjai a módosulás idejével |
| `lib/ops/` | Üzemeltetés: az éles beállítások ellenőrzése, az első admin, a belépési korlát és a kéréskorlátok, a mentések állapota, a lemez figyelése, a futó verzió, a terhelési próba segédfüggvényei; tesztekkel |
| `ops/`, `docker/` | Az éles szerver és a saját laptop (`ops/laptop.cmd`) szkriptjei (frissítés, mentés, visszaállítás, próba-visszaállítás, terhelési próba); a konténerek indító, mentő és állapotellenőrző szkriptjei, a Caddyfile |
| `lib/calendar/` | A beosztás naptárként: az .ics szöveg (RFC 5545: sortördelés, escape, UTC, fejléc), az események a műszakokból, a letöltés és a feliratkozás időszaka, a nyilvános cím; tiszta függvények tesztekkel |
| `lib/task-rules/` | Feladatszabályok: melyik járathoz milyen taskok kellenek, a szabály és a légitársaság idői együtt, és mi változik egy járat taskjain újraértékeléskor; tiszta függvények tesztekkel |
| `lib/task-types.ts` | Feladattípusok: ugyanannak az embernek két taskja egy járaton |
| `lib/planning/` | Tervezés: bemenet (napi ablakok), a pozíció szabályai, minimális pozíciószám, kiegyenlítés és mutatók, betölthetőség párosítással, a terv nézete, mentés a tervezetbe, kiosztás átvétele; tiszta függvények tesztekkel |
| `lib/exams/` | Oktatás: a vizsgakísérlet másolata, az e-vizsga pontozása és eredménye, az OJT-mutatók és a követelmény, a folyamat állapota és a kibocsátás rekordja, a mentor és a vizsgáztató alkalmassága; a helyőrző alapértékek egy helyen (`defaults.ts`); tiszta függvények tesztekkel |
| `lib/staffing/` | Létszámigény: a nap 15 perces sávjai óraátállítással, a sáv csúcsa feladattípusonként és összesen, a beosztás és a hiány, a nap összesítése, a grafikon és az áttekintés számításai; tiszta függvények tesztekkel |
| `lib/equipment/` | Földi eszközök: a határidő és a számláló állapota, a figyelmeztetések és a legközelebbi határidő, a lejáró lista csoportjai, az eszköz és a hibajegy állapotátmenetei; tiszta függvények tesztekkel |
| `lib/telex/` | Üzenetek: szétválasztás (COR, -TITLE), fejléc, MVT/LDM/CPM/UCM, PSM/PTM (csak darabszámok) és ADEXP (SAM, SRM) feldolgozók, párosítás, slot, ellenőrzések, hatás a járatra, infografika, MVT-előállítás (indulási, érkezési, korrekció), kézbesítési döntések; tiszta függvények, tesztek a `docs/spec/uzenet-formatumok.md` mintáival |
| `lib/data/messages.ts`, `lib/data/outbound.ts` | Üzenetek tárolása, verziózása, hatása a járatra; kimenő üzenetek küldése címzettenkénti állapottal |
| `lib/qualifications.ts`, `lib/training.ts` | Jogosítások: a rekordokból számolt érvényesség és állapot, a task részeinek követelménye és teljesülése; a rekord szabályai és a fájlok ellenőrzése |
| `lib/import/` | Járatrend-import: fájlbeolvasás, átalakítások, oszlop-párosítás, fordulók képzése, összevetés a meglévő járatokkal; tiszta függvények, tesztek a mintafájllal |
| `lib/ikarus/` | Az Ikarus-mentés (AODB-pillanatképek): beolvasás, összefésülés, fordulók lajstrom alapján, átalakítás a járatrend-import formájára, a kiértékelő riport, a folyamatos frissítés (lekérés, mappa, időzítés); tiszta függvények, tesztek kitalált mintákkal |
| `lib/invented-staff/` | A teszt kitalált személyzete: a sablon beolvasása és ellenőrzése, a hiányzó rész és a szabadságkérések generálása (mindig ugyanaz az eredmény); tiszta függvények tesztekkel |
| `lib/sheets/` | Kitöltött Excel-sablonok olvasása: oszloptípusok, soronkénti hibák, a mintasorok kihagyása |
| `lib/permissions/` | A jogosultságok katalógusa és a jogosultsági szabályok (a proxy, az oldalak és minden szerverművelet ezt használja) |
| `lib/time.ts` | Átváltás UTC és Europe/Budapest között |
| `lib/messages/hu.ts` | A felület összes magyar szövege |
| `lib/validation/` | Űrlapok ellenőrzése (zod) |
| `app/` | Oldalak és szerverműveletek (Next.js App Router) |
| `prisma/` | Adatbázisséma, migrációk, demo adatok |
| `proxy.ts` | Útvonalszintű belépés- és jogosultság-ellenőrzés |

A kód megjegyzései a leírás fájljára és szakaszára hivatkoznak; a „time rule N” a [`docs/spec/jaratok.md`](docs/spec/jaratok.md) „Időszámítási szabályok” listájának N. pontja.

Minden időpontot UTC-ben tárolunk, a felületen Europe/Budapest idő szerint jelenik meg.

Technológia: Next.js 16 (App Router), TypeScript, PostgreSQL 17, Prisma 7, Auth.js v5, Tailwind CSS 4, Vitest.
