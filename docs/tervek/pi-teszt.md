# Terv: folyamatos teszt valós járatokkal egy Raspberry Pi-n

**Állapot:** ezt építjük a hivatkozások átírása (`docs/tervek/hivatkozasok.md`) után, a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 1.).

**Cél:** az egész rendszer egyben, valós járatokon, éjjel-nappal: az Ikarus-adat folyamatosan frissül, kitalált ügynökök dolgoznak beosztás és jogosítások szerint, a taskokat egy automatikus kiosztó osztja ki és igazítja a nap közbeni változásokhoz. A projekt gazdájának otthoni Raspberry Pi 4-én fut, és csak ő nézi.

Három része van:

1. **Helyi teszt mód és folyamatos Ikarus-frissítés** (tesztelési eszköz).
2. **Kitalált személyzet:** emberek, jogosítások, beosztás (tesztelési eszköz).
3. **Automatikus kiosztó:** a termék része, éles használatra is.

A mérföldköveket senki nem rögzíti; ezek üresen maradnak, és a hiányzó kötelező mérföldkövek jelölése a megszokott módon látszik.

## 1. Helyi teszt mód és folyamatos Ikarus-frissítés

### Helyi teszt mód

- Új üzemmód (pl. `APP_ENV=local-test`) a fejlesztői és az éles mellett:
  - valós járatok (Ikarus) és kitalált személyzet;
  - demo seed és `demo1234` jelszavak nélkül; az admint az első admin parancsa hozza létre, mint éles módban;
  - az Ikarus-import és a kitalált személyzet csak fejlesztői és helyi teszt módban fut, éles módban megtagadja.
- **Elérés:** csak az otthoni hálózatról (és ha a projekt gazdája kéri, Tailscale-en), port-továbbítás és nyilvános cím nélkül. Az adat valós járatadat, nem kerülhet ki az internetre.

### Folyamatos frissítés

- A Pi 5 percenként (helyőrző) lekéri az AODB járatlistáját, a pillanatképet elmenti a helyi mappába ugyanabban a formában, mint eddig (`docs/spec/jaratrend-import.md`, „A mentés formátuma”), és beolvassa.
- A forrás címe a Pi `.env`-jében van, a repóba és a naplóba nem kerül.
- Az új pillanatkép beolvasása ugyanarra az eredményre vezet, mintha a mappa összes pillanatképét egyszerre olvasnánk be; ezt teszt biztosítja kitalált mintákkal.
- A pillanatképek a Pi-n 60 napig (helyőrző) maradnak meg, utána tömörítve vagy törölve.
- **Hiba esetén** (nem elérhető, hibás válasz) a következő körben újrapróbálja. Az admin oldalon látszik:
  - az utolsó sikeres lekérés ideje;
  - az utolsó hiba;
  - figyelmeztetés, ha 30 percnél régebbi az utolsó sikeres lekérés (helyőrző).
- **Indulás:** a gazda gépén már meglévő mentés egyszer beolvasható (a mostani paranccsal), hogy legyen múltbeli adat a beosztáshoz.

## 2. Kitalált személyzet

- **Ügynökök:** 52 kitalált ügynök (helyőrző; a tervező hétköznap kb. 29 pozíciót számol, és 3-2 ritmusban egy napon az emberek kb. 60%-a dolgozik).
  - **A projekt gazdája Excelben adja meg** (`docs/sablonok/szemelyzet.xlsx`): név, csapat, foglalkoztatás, ritmus, fix beosztás, napszak-preferencia, jogosítások. Ami a fájlban nincs megadva, azt a rendszer generálja (kitalált magyar nevek, néhány csapat egy-egy csapatvezetővel).
  - Valódi személy neve nem lehet.
  - A kitöltött fájl a repóba nem kerül.
  - Nem tudnak belépni (nincs jelszavuk).
  - Beállításaik (`docs/tervek/beosztas-keszito.md`, „A dolgozó beállításai”):
    - többségük teljes, néhány részmunkaidős;
    - a legtöbben 3-2 ritmusban, elcsúsztatott ciklussal, néhányan fix beosztással;
    - a napszak-preferencia vegyes, egy részüknek nincs.
- **Képzések és jogosítások:** a jogosítások, a hozzájuk tartozó képzések és az emberek képzési napjai az Excelből jönnek (a „Jogosítás-katalógus” és a „Jogosítások” lap). Ha üres, a rendszer néhány kitalált jogosítást generál, szórt teljesítési dátummal.
  - Minden ügynöknek képzési rekordjai lesznek (`docs/spec/kepzes.md`), így az érvényesség vége a rekordokból számolódik.
  - Generáláskor az állapotok aránya: a legtöbb érvényes, néhány hamarosan lejár, néhány lejárt, és van, akinél hiányzik egy-egy.
  - Lejárt jogosítás a TRN nap után újul meg (lent).
- **Légitársaságok feladatai:** a projekt gazdája Excelben adja meg (`docs/sablonok/legitarsasag-feladatok.xlsx`).
  - **Előkitöltés:** egy parancs az Ikarus-mentésből előre kitölti a sablont: minden légitársaság, amely a mentésben szerepel, egy sort kap az „ALAP” feladattal, az alapidőkkel és a járatai számával (hogy lássa, melyik a fontos). A projekt gazdájának csak az időket kell átírnia.
  - **Soronként egy task:** egy sor egy légitársaság egy feladata, a saját időivel (a sablon időparaméterei), részeivel (mindkettő, csak érkezés, csak indulás), mérföldkő-készletével és részenkénti jogosítás-követelményével. Ha egy járathoz több task jár (pl. GOU és HDS), a légitársaság annyi sort kap, ahány feladat; a járat létrehozásakor minden aktív sorból egy task lesz (`docs/spec/jaratok.md`, „Feladattípusok”). Légitársaságonként pontosan egy sor elsődleges.
  - **Mérföldkő-készlet:** az „ALAP” a mostani alapsablon mérföldkövei; saját készlet a „Mérföldkő-készletek” lapon adható meg, és több sor is használhatja. A beolvasás soronként egy sablont hoz létre (a készlet mérföldköveivel és a sor időparamétereivel).
  - A beolvasás a meglévő sablonszabályokat ellenőrzi (`docs/spec/jaratok.md`), hibánál semmit nem ír, és megmondja, melyik sorban mi a baj.
  - A beolvasás a termékben is használható (a légitársaságok tömeges beállítása, Admin), és csak az új járatokra hat (a feladattípusok szabálya szerint).
  - Az Excelben nem szereplő légitársaság az Ikarus-import alapbeállítását tartja.
  - A kitöltött és az előkitöltött fájl sem kerül a repóba.
- **Beosztás:** az automatikus havi beosztás-készítő (`docs/tervek/beosztas-keszito.md`) készíti, egy hónapra előre, a projekt gazdája helyett.
- **Szabadság a szimulációban:** a szimuláció véletlenszerűen, de életszerűen kér szabadságot a kitalált emberek nevében (havonta átlagosan 2 nap emberenként, nyáron és az ünnepek körül több, néha egy-két hetes egyben; helyőrzők), és többnyire jóváhagyja. Így a beosztás-készítő valós helyzetben próbálódik.
- **TRN nap a szimulációban:** a beosztás-készítő TRN napot tesz a lejáró jogosításhoz; a TRN nap végén a szimuláció sikeres képzési rekordot rögzít, így a jogosítás megújul. Ez csak a szimuláció része; élesben a rekordot a koordinátor rögzíti.
- Egy parancs a teljes kitalált személyzetet (ügynökök, csapatok, jogosítások, képzési rekordok, beosztás, a hozzájuk tartozó kiosztások) eltávolítja, a járatok érintetlenül maradnak.

## 3. Automatikus kiosztó

A termék része: a valós réteg ügynökeire osztja ki a taskok részeit, és nap közben igazítja a változásokhoz. A meglévő kézi kiosztás, a sávos nézet és a „Kiosztás átvétele” (`docs/spec/tervezo.md`) változatlanul megmarad mellette.

### Mikor fut

- **Napi kiosztás** minden nap 03:00-kor: a 03:00-tól másnap 03:00-ig kezdődő foglaltsági ablakok kiosztása.
- **Napközbeni figyelés** 5 percenként (helyőrző), helyi teszt módban az Ikarus-frissítés után: a hatályos időkkel újraszámolja az ablakokat, kiosztja a még kiosztatlan részeket, és rendezi azokat a kiosztásait, amelyek ütköznek.
- Ki- és bekapcsolható (Admin), és kézzel is indítható („Futtatás most”).

### Mihez nyúlhat

A kiosztó csak a saját kiosztásait és a kiosztatlan részeket mozgatja. Soha nem nyúl:

- **az elkezdett részhez:** a foglaltsági ablaka már elkezdődött, vagy van rögzítése, vagy a task nem PLANNED;
- **a zárolt részhez:**
  - a kézzel kiosztott rész magától zárolt;
  - bármelyik rész zárolható és feloldható gyorsgombbal: a sávos nézetben a dobozon jobb gombbal (telefonon hosszú érintéssel), a napi listán a kiosztás mellett lakat ikonnal;
  - gyors fordulónál a zárolás mindkét részre szól;
  - a zárolást az állíthatja, aki taskot oszthat ki;
  - a zárolt rész lakattal látszik;
- **a törölt részhez.**

Feloldás után a rész a kiosztóé: a következő körben mozgathatja.

### Hogyan oszt ki

- **Jelölt ügynök egy ablakra:** akinek a valós rétegben operatív része van az ablak teljes idejére, és egyik sem igaz rá:
  - nem operatív rész blokkjában van;
  - más ablaka átfed vele (félig nyitott intervallumokkal);
  - nem érvényes nála az ablak jogosítás-követelménye az ablak kezdőnapján;
  - ugyanazon a járaton más feladattípus taskján dolgozik.

  Ezek a meglévő ütközés- és jogosítás-szabályok (`docs/spec/beosztas.md`, `docs/spec/kepzes.md`). A kiosztó csak ütközésmentes kiosztást csinál; amit ütközés nélkül nem tud kiosztani, kiosztatlanul hagyja, okkal („nincs szabad, jogosult ügynök”).
- **Sorrend:** az ablakok kezdési idő szerint. Több jelöltnél az kapja, akinek aznap eddig a legkevesebb foglaltsági perce van; döntetlennél a név szerinti sorrend. Az eredmény determinisztikus.
- **Gyors forduló:** egy ablak, mindkét rész ugyanahhoz az ügynökhöz (8. időszámítási szabály).
- **Stabilitás:**
  - nap közben a kiosztó csak akkor mozgat egy már kiosztott részt, ha az ütközik, például egy késés miatt átfed az ügynök másik ablakával, vagy kicsúszott a műszakjából;
  - kiegyenlítés miatt nap közben nem rendez át;
  - ha egy hosszú forduló késés miatt gyorssá válik, az indulási rész a meglévő szabály szerint az érkezési ügynökhöz kerül (8. időszámítási szabály); ha ez ütközést okoz, a kiosztó az egész ablakot rendezi.
- Tiszta függvényként (`lib/dispatch/`), unit tesztekkel.

### Napló és felület

- Minden kiosztás, áthelyezés és visszavonás naplózott:
  - a kiosztó „Rendszer” néven szerepel;
  - idő, task része, kitől kihez, és az ok (napi kiosztás, kiosztatlan rész, ütközés: melyik).
- **„Automatikus kiosztás” oldal** (Admin, illetve aki taskot oszthat ki):
  - be- és kikapcsolás, „Futtatás most”;
  - az utolsó futás ideje és eredménye;
  - a mai napló;
  - a kiosztatlanul hagyott részek okkal.
- A sávos nézetben a kiosztó által kiosztott doboz megkülönböztethető a kézitől, a zárolt pedig lakattal látszik.

## Raspberry Pi 4 és SD-kártya

- **Építés:** a Next.js építése a Pi 4-en lassú és sok memóriát kér. Az arm64-es image a gazda gépén (Docker buildx) vagy GitHubon készül, a Pi csak futtatja. A README leírja mindkét utat.
- **SD-kártya:** a Postgres folyamatos írása koptatja az SD-kártyát. Csökkentés:
  - az Ikarus-frissítés csak a változott sorokat írja;
  - a naplók méretkorláttal futnak;
  - a mentés naponta a gazda gépére vagy egy USB-tárra kerül, nem csak a kártyára.
  - A README javasolja a nagy tartósságú (high endurance) kártyát, később USB-s SSD-t.
- A meglévő éles Compose-ra épül (`docs/spec/uzemeltetes.md`), a helyi teszt módhoz igazítva. HTTPS az otthoni hálózaton nem kötelező; Tailscale-lel kérhető.

## Lépésterv

1. Helyi teszt mód; az Ikarus-frissítés időzítve (lekérés, mentés, növekményes beolvasás, megőrzés), hibakezeléssel és az admin oldali állapottal; teszt: a növekményes beolvasás eredménye megegyezik az egyszerre beolvasottal
2. Kitalált személyzet és légitársaság-beállítások: a légitársaság-sablon előkitöltése az Ikarus-mentésből; beolvasás a két Excel-sablonból (soronkénti hibaüzenettel), a hiányzó rész generálása, véletlen szabadságkérések; eltávolító parancs; tesztek (a sablonszabályok ellenőrzése, a mintasorok kihagyása, csak kitalált nevek, az állapotok aránya)
3. Az automatikus havi beosztás-készítő a saját terve szerint (`docs/tervek/beosztas-keszito.md`), és a szimuláció TRN-rekordja
4. Kiosztó, tiszta függvények (`lib/dispatch/`): jelöltek, sorrend, gyors forduló, stabilitás, mihez nem nyúlhat; tesztek (elkezdett, zárolt, kézi, törölt rész; késés miatti ütközés; jogosítás; ugyanazon járat másik feladattípusa; determinisztikus eredmény)
5. Kiosztó a szerveren: zárolás (adatmodell, a kézi kiosztás magától zárol), napi és napközbeni futás, „Rendszer” felhasználó, napló; tesztek
6. Felület: zárolás gyorsgombbal (jobb gomb, hosszú érintés, lakat), „Automatikus kiosztás” oldal, a kiosztó dobozainak jelölése
7. Pi: arm64 image, Compose a helyi teszt módhoz, mentés a Pi-n kívülre; README (telepítés a Pi-re, Tailscale, SD-kártya)
8. STATUS.md; a STATUS.md jelezze, mit kell a `docs/spec/`-ben átírni (a kiosztó a `docs/spec/beosztas.md`-be kerül, a zárolás és a helyi teszt mód a megfelelő leírásba)
