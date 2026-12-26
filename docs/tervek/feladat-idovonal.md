# Terv: a feladat idővonala – ablakok, szakaszok, szerkesztő

**Állapot:** a feladatszabályok (`docs/tervek/feladat-szabalyok.md`) után, a Pi-teszt 2. lépése előtt épül, a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 26., rajz alapján). A termék része.

**Cél:** a sablonban egy feladat ideje közvetlenül, látható idővonalon legyen megadható: mikor kezdődik és ér véget az ember foglaltsága, és mi mindenből áll (előkészület, kiutazás, tankolás stb.). A szakaszok fogd és vidd módon szerkeszthetők, és a taskon is látszanak.

## Foglaltsági ablak: három eset

A mostani `travelMinutes`, `postDepartureMinutes` és `departureReportMinutes` helyett négy érték, percben:

| Érték | Mit jelent | Ryanair rampás |
|---|---|---|
| érkezés előtt | ennyivel az érkezési horgony előtt kezdődik | 20 |
| érkezés után | csak érkezésnél (és hosszú fordulónál) ennyivel az érkezési horgony után ér véget | 25 |
| indulás előtt | csak indulásnál (és hosszú fordulónál) ennyivel az indulási horgony előtt kezdődik | 60 |
| indulás után | ennyivel a tervezett off-block után ér véget | 20 |

- **Gyors forduló:** egy ablak: érkezési horgony − érkezés előtt → tervezett off-block + indulás után.
- **Csak érkezés:** érkezési horgony − érkezés előtt → érkezési horgony + érkezés után.
- **Csak indulás:** indulási horgony − indulás előtt → tervezett off-block + indulás után.
- **Hosszú forduló:** a csak érkezés és a csak indulás ablaka. A határt továbbra is a két ablak közti szünet és a `minBreakMinutes` adja (8. időszámítási szabály); a `minTurnaroundMinutes` is marad. (A Ryanair-értékekkel, 15 perces szünettel: 100 perc földi időtől hosszú.)
- A horgonyok változatlanok (`docs/spec/jaratok.md`, 1. és 2. időszámítási szabály): érkezés előtt az ETA vagy az STA, utána az ATA számít.
- **Átállás:** a meglévő sablonok értékei úgy számolódnak át, hogy az ablakaik ugyanazok maradjanak (érkezés előtt = `travelMinutes`; érkezés után = az utolsó érkezési mérföldkő offsetje + `travelMinutes`; indulás előtt = `departureReportMinutes` + `travelMinutes`; indulás után = `postDepartureMinutes`).

## Szakaszok

- **Szakasz:** név, kezdet, vég, szín (opcionális). A kezdet és a vég külön-külön horgonyozható: érkezéshez vagy induláshoz, eltolással percben. Így például a beszállítás kezdete az érkezéshez, a vége az induláshoz köthető, és hosszabb földi időnél megnyúlik.
- Mindhárom esetnek (forduló, csak érkezés, csak indulás) saját szakaszai vannak; egyik a másikból átmásolható.
- A szakaszok átfedhetik egymást (pl. kiszállítás és tankolás), és maradhat köztük üres idő. Az ablakon kívülre nem lóghatnak.
- **Bontás:** egy szakasznak lehetnek alszakaszai (egy szint mélységben), ugyanilyen adatokkal; a szakasz összecsukható és kinyitható.
- **Összekötés mérföldkővel** (opcionális): a szakasz kezdete és vége egy-egy mérföldkőhöz köthető (pl. beszállítás: First pax in → Last pax in). Ilyenkor a tervezett ideje a mérföldkőé, a rögzített időből pedig a tényleges sáv is kirajzolódik. Amelyik szakasz nincs összekötve, az csak terv, rögzíteni nem kell.
- A szakaszok a foglaltságot, a kiosztást és a létszámigényt nem változtatják: ott az ablak számít.
- Ha a földi idő rövidebb, és egy szakasz vége a kezdete elé kerülne, a szakasz a kezdetén nulla hosszú, és a szerkesztő figyelmeztet.
- **Lezárt task:** a szakaszok is a pillanatképbe kerülnek.

## Szerkesztő (a sablon admin felületén)

- Felül a teljes ablak az ARR és a DEP vonallal, alatta soronként a szakaszok. Váltó: forduló, csak érkezés, csak indulás.
- **Húzás:** a sáv közepe áthelyezi, a széle átméretezi; percre illeszkedik. Az ablak széle is húzható, ez a négy értéket állítja.
- **Hozzáadás:** a kész elemek listájából ráhúzva vagy koppintva (előkészület, kiutazás, kiszállítás, tankolás, takarítás, catering, rakodás, beszállítás, pushback, visszaút, papírmunka, tartalék), vagy üres, saját névvel. A lista az Admin felületén bővíthető.
- **Adatlap a kijelölt szakaszhoz:** név, kezdet, vég, horgony, összekötés mérföldkővel, törlés. Minden húzással végezhető művelet innen és billentyűzetről is elérhető.
- Visszavonás; mentés csak a „Mentés” gombbal; mentés előtt próbajárat: a megadott földi idővel hogyan néz ki.
- Telefonon is használható. Másolás másik légitársaságra vagy feladattípusra.

## Hol látszik

- **Task nézet:** az idővonal valódi órákkal, a „most” vonallal; az összekötött szakaszoknál a terv és a tény egymás alatt. A mérföldkövek listája marad, a rögzítés ott történik.
- **Sávos nézet:** a doboz részletezőjében.

## Lépésterv

1. Adatmodell és migráció: a négy ablakérték, szakaszok; a meglévő sablonok átszámítása, a régi tesztek ablakai változatlanok.
2. Számítás tiszta függvényként (`lib/turnaround.ts`, `lib/timeline/`): ablakok a három esetben, szakaszok horgonyokkal, összekötés; tesztek (Ryanair-értékek: 25 perces forduló 65 perces ablaka; 99 és 100 perces földi idő; megnyúló beszállítás; késés).
3. Szerkesztő: húzás, átméretezés, hozzáadás, adatlap, bontás, visszavonás, másolás.
4. Megjelenítés a task nézetben és a sávos nézet részletezőjében.
5. STATUS.md, a `docs/spec/`-be írandók jelzésével (`docs/spec/jaratok.md`: „Sablon és mérföldkövek”, 8. és 11. szabály, „Ügynök-foglaltság”).
