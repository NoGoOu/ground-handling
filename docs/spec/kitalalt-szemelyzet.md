# Kitalált személyzet

A folyamatos teszt eszköze (`docs/spec/uzemeltetes.md`, „Üzemmódok”): kitalált nevű emberek valódi csoportokkal, munkaidővel és jogosításokkal, hogy a beosztás-készítő és a kiosztó valós járatokon próbálható legyen. Fejlesztői és helyi teszt módban tölthető be, éles módban nem. A mérföldköveket a tesztben senki nem rögzíti. Kód: `lib/invented-staff/`; a parancsok a README-ben.

- **Ügynökök:** 63 kitalált ügynök 8 csoportban (a projekt gazdája adta meg, 2026. december 24.; a tervező hétköznap kb. 29 pozíciót számol, és 3-2 ritmusban egy napon az emberek kb. 60%-a dolgozik).
  - **A projekt gazdája Excelben adja meg** (`docs/sablonok/szemelyzet.xlsx`): név, csapat, foglalkoztatás, ritmus, fix beosztás, napszak-preferencia, jogosítások. Ami a fájlban üres, azt a rendszer cellánként generálja (kitalált magyar név, csapat egy-egy csapatvezetővel, a ciklus kezdete).
  - **Csak a fájlban lévő emberek dolgoznak a tesztben** (a projekt gazdája kérte, 2026. december 26.): ha a fájl megvan, a rendszer nem generál mellé embert, és a demo adatok ügynökei a helyi teszt módban inaktívak, nem kapnak beosztást és taskot. A belépéshez kellő demo felhasználók (admin, koordinátor, műszakvezető) maradnak.
  - Valódi személy neve nem lehet (a rendszer csak a már meglévő felhasználók nevével egyezőre tud figyelmeztetni): a csapatok, a munkaidő, a ritmus és a jogosítások a valódiak, a név kitalált.
  - A kitöltött fájl a repóba nem kerül.
  - Nem tudnak belépni (nincs jelszavuk).
  - Beállításaik (`docs/spec/beosztas-keszito.md`, „A dolgozó beállításai”):
    - többségük teljes, néhány részmunkaidős;
    - a legtöbben 3-2 ritmusban, elcsúsztatott ciklussal, néhányan fix beosztással;
    - a napszak-preferencia vegyes, egy részüknek nincs.
- **Képzések és jogosítások:** a jogosítások, a hozzájuk tartozó képzések és az emberek képzési napjai az Excelből jönnek (a „Jogosítás-katalógus” és a „Jogosítások” lap). Ha üres, a rendszer néhány kitalált jogosítást generál, szórt teljesítési dátummal.
  - Minden ügynöknek vannak képzési rekordjai (`docs/spec/kepzes.md`), így az érvényesség vége a rekordokból számolódik.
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
