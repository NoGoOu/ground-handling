# Terv: feladatszabályok – melyik járathoz milyen taskok kellenek

**Állapot:** a Pi-teszt 2. lépése előtt épül (`docs/tervek/pi-teszt.md`), a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 1.). A termék része.

**Cél:** a taskok ne csak légitársaságonként, fix listából jöjjenek létre (`docs/spec/jaratok.md`, „Feladattípusok”), hanem szabályokból, amelyek a járat jellemzőitől függenek. Ezek a jellemzők:

- a légitársaság;
- utas- vagy teherjárat;
- hidas vagy híd nélküli állóhely;
- hogy a járat elsődleges taskján dolgozó ügynöknek megvan-e egy jogosítása.

Egy feladattípusból egy járathoz több task is kellhet (pl. teherjárathoz két rampás). A járatonként kezelt részek (csak érkezés, csak indulás) is beállíthatók.

## Példák a projekt gazdájától (BUD)

- **HDS a hidas állóhelyen:** a legtöbb utasjárat kap HDS taskot, kivéve a Ryanair (FR) és a Eurowings (EW) járatait, és kivéve a híd nélküli állóhelyeket (210, 211, 212, a 220-as és a 270-es sor).
- **HDS jogosítás nélkül:** ha az elsődleges taskon dolgozó ügynöknek nincs érvényes HDS-jogosítása, a járat akkor is kap HDS taskot, ha alapból nem kellene.
- **Teherjárat:** mindig két ember kell, HDS nem kell, mert a személyzet megoldja.
- **UPS:** csak egy HDS-ember kell.
- **FedEx:** egy rampás elég; ő végzi a HDS-t is (a taskja a HDS-feladatot is tartalmazza, és HDS-jogosítást kér).
- **Nem kezeljük:** a GAT (általános repülés) járatai, és néhány légitársaság (pl. KLM, Air France, Norwegian, Asiana, Korean Air, Air Algérie, EgyptAir, Wizz Air), mert nem nálunk vannak.

A pontos szabályokat és időket a projekt gazdája a légitársaság-sablonban adja meg (`docs/sablonok/legitarsasag-feladatok.xlsx`).

## Adatok

- **Légitársaság:**
  - **kezeljük-e** (igen, nem, csak utas, csak teher; van légitársaság, amelynek csak a teherjáratai vannak nálunk); a nem kezelt légitársaság járatai nem kerülnek be (az Ikarus-import és a járatrend-import kihagyja őket, és ezt az összesítésben jelzi); ez váltja ki az Ikarus-import mostani, kódba írt listáját (csak FR), és kezdetben csak a Ryanair kezelt;
  - **jelleg:** utas, teher vagy vegyes; vegyesnél a géptípus dönt;
  - **alapból kezelt részek:** mindkettő, csak érkezés vagy csak indulás.
- **Állóhely-tábla:** állóhely-kód, hidas-e. Az Admin kezeli. Az állóhely a járaton marad szabad szöveg; amelyik kód nincs a táblában, az „ismeretlen”.
- **Géptípus-tábla:** IATA-típuskód, teher-e. Az Admin kezeli; a vegyes jellegű légitársaság járatánál ez dönti el, hogy teherjárat-e.
- **A járat kezelt részei:** járatonként felülírható (mindkettő, csak érkezés, csak indulás), a légitársaság alapértékéről indulva. A task részei így a sablon, a járat meglévő, nem törölt részei és a kezelt részek közös részei. A nem kezelt rész nem kap taskot, nem számít a foglaltságba és a létszámigénybe, és a mérföldkövei sem hiányoznak.
  - A járat űrlapján és a napi listán állítható, a járat módosítására jogosult.
  - A változás naplózott.
- **Feladatszabály:**
  - sorrend, név, aktív;
  - feltételek:
    - légitársaságok (mind, vagy felsorolva), kivéve légitársaságok;
    - jelleg (mind, utas, teher);
    - állóhely (mind, hidas, híd nélküli);
    - opcionálisan „az elsődleges task ügynökének nincs érvényes X jogosítása”;
  - eredmény:
    - feladattípus, létszám, elsődleges-e;
    - részek, mérföldkő-készlet, az időparaméterek (`docs/tervek/feladat-idovonal.md`);
    - jogosítás-követelmény részenként.
- **Légitársaságonkénti idők:** légitársaság × jelleg (mind, utas, teher) × feladattípus; a jelleghez kötött sor erősebb, mint a „mind”. A jelleg azért kell, mert ugyanannak a légitársaságnak az utas- és a teherjárata más jogosítást kérhet. A mérföldkő-készlet, az időparaméterek (`docs/tervek/feladat-idovonal.md`) és a jogosítás-követelmény itt légitársaságonként felülírja a szabály értékét. Így a szabály mondja meg, milyen task kell, az idők pedig légitársaságonként adhatók meg.
- **Jogosítás légitársaságonként:** a legtöbb légitársaság járatához külön jogosítás kell (a projekt gazdája, 2026. december 26.). Egy jogosítás több légitársaságra is szólhat, egy embernek több is lehet. A kódok a személyzet-sablon katalógusából jönnek.
- **Sablon:** légitársaság × jelleg × feladattípus szerint a mérföldkő-készletből és az időkből áll össze, a meglévő sablonszabályok szerint (`docs/spec/jaratok.md`, „Sablon és mérföldkövek”).

## Kiértékelés

- **Mikor kell egy feladattípus:** egy feladattípus akkor kell egy járathoz, ha legalább egy aktív szabálya illik rá. A létszámot, az elsődlegességet és a szabály szerinti értékeket az első illő sor adja, fentről lefelé.
- **Létszám:** a létszám annyi task, ugyanabból a feladattípusból, sorszámmal (pl. RAMP 1, RAMP 2). Ugyanazon a járaton két task nem kerülhet ugyanahhoz az emberhez. Ez a mostani „különböző feladattípus, különböző ember” szabály kiterjesztése (`docs/spec/jaratok.md`, `docs/spec/tervezo.md`).
- **Elsődleges task:** járatonként pontosan egy. Ha több illő sor elsődleges, az első számít; ha egy sem, az első task lesz az, és a járat figyelmeztetést kap.
- **Ismeretlen állóhely:** ha a járatnak nincs állóhelye, vagy az nincs a táblában, a „hidas” feltétel teljesültnek számít (helyőrző; így inkább több task jön létre, mint kevesebb).
- **Újraértékelés:** a taskok nem csak a járat létrehozásakor dőlnek el, hanem minden olyan változáskor, amely a feltételt érinti:
  - a járat állóhelye, kezelt részei, légitársasága, géptípusa;
  - az elsődleges task ügynöke;
  - a jogosítások.
  - Helyi teszt módban a kiosztó minden körében is lefut (`docs/tervek/pi-teszt.md`).
- **Ha egy task már nem kell:**
  - nem törlődik, hanem „nem szükséges” állapotba kerül: nem látszik a listákon, nem számít a foglaltságba, a létszámigénybe és a tervezőbe;
  - a kiosztó a saját kiosztását leveszi róla;
  - ha a taskon rögzítés vagy zárolt (kézi) kiosztás van, aktív marad, „már nem szükséges” figyelmeztetéssel, és a műszakvezető dönt;
  - ha a feltétel újra teljesül, a task visszaáll a korábbi kiosztásával együtt.
- **A szabály vagy az idők módosítása:**
  - csak a még el nem kezdett taskokra hat, a következő újraértékeléskor;
  - az elkezdett és a lezárt task a saját sablonjával marad (a lezárt task pillanatképe szerint, `docs/spec/jaratok.md`).
- **A jogosítástól függő feltétel a tervezésben:**
  - a beosztás-készítő és a tervező előre nem tudja, ki dolgozik a járaton, ezért úgy számol, mintha ez a task nem kellene;
  - a kiosztó az elsődleges taskra előnyben részesíti azt, akinek megvan a jogosítás, hogy ne kelljen külön task;
  - ha mégis kell, azt a kiosztó osztja ki (`docs/tervek/pi-teszt.md`, 3. rész).

## Beolvasás Excelből

- A légitársaság-sablon (`docs/sablonok/legitarsasag-feladatok.xlsx`) lapjai:
  - Légitársaságok;
  - Feladatszabályok;
  - Idők;
  - Állóhelyek;
  - Géptípusok;
  - Feladattípusok;
  - Mérföldkő-készletek.
- A beolvasás mindent ellenőriz (sablonszabályok, létező kódok, légitársaságonként egy elsődleges a lehetséges esetekben), hibánál semmit nem ír, és soronként megmondja a hibát.
- Siker után újraértékeli a még el nem kezdett járatok taskjait.
- A beolvasás az Admin felületén is elérhető, és vissza is tölthető Excelbe, hogy a beállítás egy fájlban szerkeszthető maradjon.
- **Előkitöltés az Ikarus-mentésből:**
  - a légitársaságok a járataik számával és a gyakori géptípusaikkal;
  - az állóhelyek a járatszámmal;
  - a géptípusok a légitársaságaikkal.
  - A kitöltött és az előkitöltött fájl a repóba nem kerül.

## Lépésterv

1. Adatmodell és migráció:
   - a légitársaság kezelése, jellege és alapból kezelt részei;
   - állóhely- és géptípus-tábla;
   - a járat kezelt részei;
   - feladatszabály, légitársaságonkénti idők;
   - több task egy feladattípusból (sorszám);
   - a „nem szükséges” állapot.
   - A meglévő légitársaságok mostani feladattípusaiból szabályok lesznek, így a viselkedés nem változik.
2. Kiértékelés tiszta függvényként (`lib/task-rules/`): illő sorok, első sor elve, létszám, elsődleges, kezelt részek, ismeretlen állóhely, jogosítástól függő feltétel. Tesztek a fenti példákra (FR hidas állóhelyen HDS nélkül; híd nélküli állóhely; jogosítás nélküli ügynök; teherjárat két rampással HDS nélkül; UPS csak HDS; FedEx egy rampás; vegyes légitársaság teher géptípussal; nem kezelt légitársaság).
3. Újraértékelés a változásokra, „nem szükséges” állapot, visszaállás; a járat kezelt részei a felületen; tesztek (rögzítéses task nem tűnik el, a kézi kiosztás megmarad).
4. Importok: a nem kezelt légitársaság kihagyása; a létszám és a „különböző ember” szabály a tervezőben, a kiosztóban és a sávos nézetben.
5. Beolvasás és visszatöltés Excelben, az előkitöltés az Ikarus-mentésből; Admin-felület a táblákhoz és a szabályokhoz.
6. STATUS.md, a `docs/spec/`-be írandók jelzésével (a „Feladattípusok” szakasz a `docs/spec/jaratok.md`-ben).
