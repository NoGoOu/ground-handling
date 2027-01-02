# Feladatszabályok

Melyik járathoz milyen taskok kellenek, milyen időkkel és milyen jogosítással. A taskok szabályokból készülnek, amelyek a járat jellemzőitől függenek: a légitársaságtól, az utas- vagy teherjárattól, az állóhelytől és az elsődleges task ügynökének jogosításától. Tiszta függvények: `lib/task-rules/`. A task és a feladattípus fogalma: `docs/spec/jaratok.md`; a task idővonala: `docs/spec/feladat-idovonal.md`.

## Adatok

- **Légitársaság:**
  - **kezeljük-e:** igen, nem, csak utas, csak teher. A nem kezelt járat az importokból nem kerül be (`docs/spec/jaratrend-import.md`). A folyamatos tesztben azok kezeltek, amelyekhez a projekt gazdájának listáin jogosítás tartozik (2026. december 28.); a kitöltött Excel a repóba nem kerül. Fájl nélkül csak a Ryanair (FR) és a kitalált demo légitársaság kezelt;
  - **jelleg:** utas, teher vagy vegyes. Vegyesnél a géptípus dönt; ismeretlen géptípussal a járat utasjáratnak számít (helyőrző);
  - **alapból kezelt részek:** mindkettő, csak érkezés vagy csak indulás.
- **Állóhely-tábla:** állóhely-kód, hidas-e. Az állóhely a járaton szabad szöveg; amelyik kód nincs a táblában, az ismeretlen.
- **Géptípus-tábla:** IATA-típuskód, teher-e.
- **A járat kezelt részei:** járatonként felülírhatók, a légitársaság alapértékéről indulva, a járat űrlapján és a napi listán; a járat módosítására jogosult állíthatja, a változás naplózott.
  - A nem kezelt rész nem számít a foglaltságba és a létszámigénybe, és a mérföldkövei sem hiányoznak. Ha a járatnak nincs kezelt része, nem kap taskot.
  - Olyan rész, amelyhez már van rögzítés, nem vehető ki.
- **Mérföldkő-készlet:** névvel ellátott mérföldkőlista (`docs/spec/jaratok.md`, „Sablon és mérföldkövek”), több szabály is használhatja.
- **Feladatszabály:**
  - sorrend, név, aktív;
  - feltételek: légitársaságok (mind, kivételekkel, vagy felsorolva); jelleg (mind, utas, teher); állóhely (mind, hidas, híd nélküli); és ha meg van adva, hogy az elsődleges task ügynökének nincs érvényes X jogosítása;
  - eredmény: feladattípus, létszám, elsődleges-e, részek, mérföldkő-készlet, időparaméterek, jogosítás-követelmény részenként.
- **Légitársaságonkénti idők:** légitársaság × jelleg × feladattípus. A mérföldkő-készletet, az időparamétereket és a jogosítás-követelményt felülírja; az üres mező a szabály értékét hagyja. A jelleghez kötött sor erősebb, mint a „mind”. A szakaszok is itt vannak (`docs/spec/feladat-idovonal.md`).
- **Sablon:** a task sablonja a készletből, az időkből és a szakaszokból áll össze. Módosításkor új sablonváltozat készül, a meglévő nem változik.

## Kiértékelés

- **Mikor kell egy feladattípus:** ha legalább egy aktív szabálya illik a járatra. A létszámot, az elsődlegességet és az értékeket az első illő sor adja, fentről lefelé.
- **Független érkezés és indulás:** ha egy munka két része nem függ össze (pl. a HDS), két feladattípus kell hozzá, az egyik szabálya csak az érkezési, a másiké csak az indulási részre szól. Így a kettőt külön ember is végezheti, rövid fordulónál is, és a köztük lévő idő nem foglalt.
- **Létszám:** ennyi task készül ugyanabból a feladattípusból, sorszámmal (pl. RAMP 1, RAMP 2).
- **Elsődleges task:** járatonként pontosan egy. Ha több illő sor elsődleges, az első számít; ha egy sem, az első task lesz az, és a járat figyelmeztetést kap.
- **Ismeretlen állóhely:** ha a járatnak nincs állóhelye, vagy nincs a táblában, hidasnak számít (helyőrző; így inkább több task jön létre, mint kevesebb).
- **Jogosítástól függő feltétel:** csak akkor teljesülhet, ha az elsődleges tasknak van ügynöke. Hosszú fordulónál elég, ha a két ügynök közül az egyiknek nincs meg a jogosítása (helyőrző). A tervező ezért úgy számol, mintha ez a task nem kellene.
- **Újraértékelés:** a feltételt érintő minden változáskor lefut: a járat állóhelye, kezelt részei, légitársasága, géptípusa; az elsődleges task ügynöke; az ügynök jogosításai; a szabályok, az idők és a táblák.
- **Ha egy task már nem kell:**
  - nem törlődik, hanem „nem szükséges” állapotba kerül: nem látszik a listákon, nem számít a foglaltságba, a létszámigénybe és a tervezőbe;
  - ha rögzítés, kiosztás, OJT vagy gyakorlati vizsga van rajta, megmarad, „Már nem szükséges” jelöléssel, és a műszakvezető dönt;
  - ha a feltétel újra teljesül, visszaáll.
- **Járat task nélkül:** a napi lista alján látszik.
- **A szabály vagy az idők módosítása** csak az el nem kezdett taskokra hat, azonnal. Az elkezdett és a lezárt task a saját sablonjával marad, és az elkezdett elsődleges task elsődleges marad.
- **Régi járatok:** a szabályok módosítása csak azokat a járatokat értékeli újra, amelyek még nem indultak el, és legfeljebb egy napja voltak esedékesek. Fejlesztői és helyi teszt módban egy parancs (`scripts/task-rules.ts`) egy megadott naptól minden járatot a mostani szabályokhoz igazít, amelynek nincs elkezdett taskja; alapból próbafuttatás. A múltbeli kiosztás megmarad, az utólag létrejött task kiosztatlan.

## Beállítás

- Az Admin „Feladatszabályok” oldalán, a légitársaságok kezelésére jogosultnak: szabályok, idők, készletek, állóhelyek, géptípusok. A légitársaság saját beállításai a légitársaságok oldalán vannak.
- Az a szabály, amelyhez már tartozik task, nem törlődik, csak kikapcsol.

## Beolvasás Excelből

- Ugyanez egy Excel-fájlban is szerkeszthető: a mostani beállítás letölthető, és visszaolvasható. Üres sablon: `docs/sablonok/legitarsasag-feladatok.xlsx`. Lapjai: Légitársaságok, Feladatszabályok, Idők, Állóhelyek, Géptípusok, Feladattípusok, Mérföldkő-készletek.
- A beolvasás előbb mindent ellenőriz, és soronként megmondja a hibát; hibánál semmit nem ír. A `MINTA` kezdetű sorokat kihagyja.
- A Feladatszabályok és az Idők lap a teljes lista: ami nincs rajta, az törlődik. Üres lap nem változtat semmit. A többi lapon a felsorolt sorok frissülnek vagy létrejönnek, ami nincs rajtuk, az megmarad.
- A szakaszok nincsenek az Excelben: a meglévő sornál megmaradnak, az új Ryanair-sor az induló szakaszokat kapja (`docs/spec/feladat-idovonal.md`).
- A személyzet-sablont előbb kell beolvasni, mert a jogosítások kódjai onnan jönnek.
- **Előkitöltés az Ikarus-mentésből** (`scripts/ikarus-prefill.ts`): a légitársaságok a járataik számával és a gyakori géptípusaikkal, az állóhelyek és a géptípusok. A kitöltött és az előkitöltött fájl a repóba nem kerül; a parancs a repón belülre nem ír.
