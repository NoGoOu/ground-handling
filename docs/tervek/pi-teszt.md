# Terv: folyamatos teszt valós járatokkal egy Raspberry Pi-n

**Állapot:** építés alatt; az 1–6. lépés kész. A projekt gazdájának döntése (2026. december 1.).

**Cél:** az egész rendszer egyben, valós járatokon, éjjel-nappal: az Ikarus-adat folyamatosan frissül, kitalált ügynökök dolgoznak beosztás és jogosítások szerint, a taskokat egy automatikus kiosztó osztja ki és igazítja a nap közbeni változásokhoz. A projekt gazdájának otthoni Raspberry Pi 4-én fut, és csak ő nézi.

Három része van:

1. **Helyi teszt mód és folyamatos Ikarus-frissítés** (tesztelési eszköz).
2. **Kitalált személyzet:** emberek, jogosítások, beosztás (tesztelési eszköz).
3. **Automatikus kiosztó:** a termék része, éles használatra is.

A mérföldköveket senki nem rögzíti; ezek üresen maradnak, és a hiányzó kötelező mérföldkövek jelölése a megszokott módon látszik.

## 1. Helyi teszt mód és folyamatos Ikarus-frissítés

Megépült: `docs/spec/uzemeltetes.md`, „Üzemmódok”, és `docs/spec/jaratrend-import.md`, „Folyamatos frissítés”. A valós forrással és a Pi-n még ki kell próbálni (7. lépés). Tailscale csak akkor, ha a projekt gazdája kéri.

## 2. Kitalált személyzet

- **Ügynökök:** 63 kitalált ügynök 8 csoportban (a projekt gazdája adta meg, 2026. december 24.; a tervező hétköznap kb. 29 pozíciót számol, és 3-2 ritmusban egy napon az emberek kb. 60%-a dolgozik).
  - **A projekt gazdája Excelben adja meg** (`docs/sablonok/szemelyzet.xlsx`): név, csapat, foglalkoztatás, ritmus, fix beosztás, napszak-preferencia, jogosítások. Ami a fájlban nincs megadva, azt a rendszer generálja (kitalált magyar nevek, néhány csapat egy-egy csapatvezetővel).
  - **Csak a fájlban lévő emberek dolgoznak a tesztben** (a projekt gazdája kérte, 2026. december 26.): ha a fájl megvan, a rendszer nem generál mellé embert, és a demo adatok ügynökei a helyi teszt módban inaktívak, nem kapnak beosztást és taskot. A belépéshez kellő demo felhasználók (admin, koordinátor, műszakvezető) maradnak.
  - Valódi személy neve nem lehet: a csapatok, a munkaidő, a ritmus és a jogosítások a valódiak, a név kitalált.
  - A kitöltött fájl a repóba nem kerül.
  - Nem tudnak belépni (nincs jelszavuk).
  - Beállításaik (`docs/spec/beosztas-keszito.md`, „A dolgozó beállításai”):
    - többségük teljes, néhány részmunkaidős;
    - a legtöbben 3-2 ritmusban, elcsúsztatott ciklussal, néhányan fix beosztással;
    - a napszak-preferencia vegyes, egy részüknek nincs.
- **Képzések és jogosítások:** a jogosítások, a hozzájuk tartozó képzések és az emberek képzési napjai az Excelből jönnek (a „Jogosítás-katalógus” és a „Jogosítások” lap). Ha üres, a rendszer néhány kitalált jogosítást generál, szórt teljesítési dátummal.
  - Minden ügynöknek képzési rekordjai lesznek (`docs/spec/kepzes.md`), így az érvényesség vége a rekordokból számolódik.
  - Generáláskor az állapotok aránya: a legtöbb érvényes, néhány hamarosan lejár, néhány lejárt, és van, akinél hiányzik egy-egy.
  - Lejárt jogosítás a TRN nap után újul meg (lent).
- **Légitársaságok feladatai:** a feladatszabályok szerint (`docs/spec/feladat-szabalyok.md`), amelyeket a projekt gazdája Excelben ad meg (`docs/sablonok/legitarsasag-feladatok.xlsx`).
  - Egy parancs az Ikarus-mentésből előre kitölti a sablont (`docs/spec/feladat-szabalyok.md`, „Beolvasás Excelből”); a projekt gazdájának a szabályokat és az időket kell átnéznie.
  - Az Excelben nem szereplő légitársaság az Ikarus-import alapbeállítását tartja.
  - A kitöltött és az előkitöltött fájl sem kerül a repóba.
- **Beosztás:** az automatikus havi beosztás-készítő (`docs/spec/beosztas-keszito.md`) készíti, egy hónapra előre, a projekt gazdája helyett.
- **Szabadság a szimulációban:** a szimuláció véletlenszerűen, de életszerűen kér szabadságot a kitalált emberek nevében (havonta átlagosan 2 nap emberenként, nyáron és az ünnepek körül több, néha egy-két hetes egyben; helyőrzők), és többnyire jóváhagyja. Így a beosztás-készítő valós helyzetben próbálódik.
- **TRN nap a szimulációban:** a beosztás-készítő TRN napot tesz a lejáró jogosításhoz; a TRN nap végén a szimuláció sikeres képzési rekordot rögzít, így a jogosítás megújul. Ez csak a szimuláció része; élesben a rekordot a koordinátor rögzíti.
- Egy parancs a teljes kitalált személyzetet (ügynökök, csapatok, jogosítások, képzési rekordok, beosztás, a hozzájuk tartozó kiosztások) eltávolítja, a járatok érintetlenül maradnak.

## 3. Automatikus kiosztó

Megépült: `docs/spec/kioszto.md`, az ad hoc feladatok: `docs/spec/adhoc-feladatok.md`, a havi beosztás-készítő: `docs/spec/beosztas-keszito.md`.

## Raspberry Pi 4 és SD-kártya

- **Építés:** a Next.js építése a Pi 4-en lassú és sok memóriát kér. Az arm64-es image a gazda gépén (Docker buildx) vagy GitHubon készül, a Pi csak futtatja. A README leírja mindkét utat.
- **SD-kártya:** a Postgres folyamatos írása koptatja az SD-kártyát. Csökkentés:
  - az Ikarus-frissítés csak a változott sorokat írja;
  - a naplók méretkorláttal futnak;
  - a mentés naponta a gazda gépére vagy egy USB-tárra kerül, nem csak a kártyára.
  - A README javasolja a nagy tartósságú (high endurance) kártyát, később USB-s SSD-t.
- A meglévő éles Compose-ra épül (`docs/spec/uzemeltetes.md`), a helyi teszt módhoz igazítva. HTTPS az otthoni hálózaton nem kötelező; Tailscale-lel kérhető.

## Lépésterv

1–6. Kész: helyi teszt mód és Ikarus-frissítés; kitalált személyzet; beosztás-készítő; ad hoc feladatok; kiosztó, zárolás és felület.

6a. Finomítások a STATUS.md kérdései alapján, tesztekkel:
   - **Kiosztó, csere a kiosztatlan részért:** ha egy részre nincs jelölt, a kiosztó megnézi, hogy egy saját, mozgatható kiosztás áthelyezésével felszabadul-e valaki (egy lépés mélységben), és ha igen, áthelyezi. Napközben csak a legalább 30 perc múlva kezdődő részt mozgathatja; zárolt vagy elkezdett részhez nem nyúl. A naplóban külön ok.
   - **TRN nap csak munkanapra** kerül (általános munkarend), a már lejárt jogosításnál is.
   - **A lejárt jogosítások TRN napjai szétosztva:** egy napon legfeljebb 6 ember (helyőrző) legyen TRN napon; a legrégebben lejárt kerül előre.
   - **Szabadság:** a dolgozó visszavonhatja a kérését, amíg nincs elbírálva; a jóváhagyottat csak a tervező változtathatja meg.
   - **„Task megnyitása” link:** ne látszódjon annak, aki a taskot nem nyithatja meg.
7. Pi: a folyamatos frissítés kipróbálása a valós forrással; arm64 image, Compose a helyi teszt módhoz, mentés a Pi-n kívülre; README (telepítés a Pi-re, Tailscale, SD-kártya)
8. STATUS.md; a STATUS.md jelezze, mit kell a `docs/spec/`-ben átírni
