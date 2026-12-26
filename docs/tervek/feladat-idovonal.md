# Terv: a feladat idővonala – ablakok, szakaszok, szerkesztő

**Állapot:** ez a következő. Az 1–2. lépés (ablakok, számítás) a feladatszabályok (`docs/tervek/feladat-szabalyok.md`) előtt, a többi utánuk épül, a Pi-teszt 2. lépése előtt, a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 26., rajz alapján). A termék része.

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
- **Hosszú forduló:** a csak érkezés és a csak indulás ablaka. A határt továbbra is a két ablak közti szünet és a `minBreakMinutes` adja (8. időszámítási szabály); a `minTurnaroundMinutes` is marad.
  - **A legkisebb szünet 60 perc** (a projekt gazdája, 2026. december 26.; a meglévő sablonok értéke az átálláskor nem változik, az új sablonok és a légitársaság-sablon alapértéke 60): ha a csak érkezés vége és a csak indulás kezdete között legalább ennyi szabad idő van, két külön task-rész lesz, különben egy fordulós. A Ryanair-értékekkel ez 25 + 60 + 60 = 145 perc földi időtől válik ketté.
  - Az érkezés és az indulás között mindig legalább a `minTurnaroundMinutes` van (Ryanair: 25 perc).
- A horgonyok változatlanok (`docs/spec/jaratok.md`, 1. és 2. időszámítási szabály): érkezés előtt az ETA vagy az STA, utána az ATA számít.
- **Alapérték:** a Ryanair rampás értékei minden légitársaságnál és feladattípusnál, amíg a projekt gazdája mást nem ad meg.
- **Átállás:** a meglévő sablonok értékei úgy számolódnak át, hogy az ablakaik ugyanazok maradjanak (érkezés előtt = `travelMinutes`; érkezés után = az utolsó érkezési mérföldkő offsetje + `travelMinutes`; indulás előtt = `departureReportMinutes` + `travelMinutes`; indulás után = `postDepartureMinutes`).

## Szakaszok

- **Szakasz:** név, kezdet, vég, szín (opcionális). A kezdet és a vég külön-külön horgonyozható: érkezéshez vagy induláshoz, eltolással percben. Így például a beszállítás kezdete az érkezéshez, a vége az induláshoz köthető, és hosszabb földi időnél megnyúlik.
- Mindhárom esetnek (forduló, csak érkezés, csak indulás) saját szakaszai vannak; egyik a másikból átmásolható.
- **Relatív vagy abszolút idő:**
  - relatív: eltolás a horgonyhoz képest (pl. ATA − 20); a sablon mindig ezt tárolja, így a késést követi;
  - abszolút: óra szerinti idő (pl. 11:40). A sablonban a mintajárat idejéhez képest értendő, és relatívvá számolódik át. Egy konkrét járat taskján az abszolút idő rögzített: késésnél sem mozdul, amíg valaki át nem állítja; ezt az idővonal jelöli.
  - A felületen a kijelzés átváltható, és mindkét beviteli forma elfogadott.
  - Egy konkrét task szakaszait a járat módosítására jogosult állíthatja; a változás naplózott, és a sablont nem érinti.
- A szakaszok átfedhetik egymást (pl. kiszállítás és tankolás), és maradhat köztük üres idő. Az ablakon kívülre nem lóghatnak.
- **Bontás:** egy szakasznak lehetnek alszakaszai (egy szint mélységben), ugyanilyen adatokkal; a szakasz összecsukható és kinyitható.
- **Összekötés mérföldkővel** (opcionális): a szakasz kezdete és vége egy-egy mérföldkőhöz köthető (pl. beszállítás: First pax in → Last pax in). Ilyenkor a tervezett ideje a mérföldkőé, a rögzített időből pedig a tényleges sáv is kirajzolódik. Amelyik szakasz nincs összekötve, az csak terv, rögzíteni nem kell.
- A szakaszok a foglaltságot, a kiosztást és a létszámigényt nem változtatják: ott az ablak számít.
- Ha a földi idő rövidebb, és egy szakasz vége a kezdete elé kerülne, a szakasz a kezdetén nulla hosszú, és a szerkesztő figyelmeztet.
- **Lezárt task:** a szakaszok is a pillanatképbe kerülnek.

## Szerkesztő (a sablon admin felületén)

- Mintajárat: érkezés 12:00, és a földi idő alapból a `minTurnaroundMinutes` (Ryanair: 25 perc); mindkettő átállítható.
- Felül a teljes ablak az ARR és a DEP vonallal, alatta soronként a szakaszok. Váltó: forduló, csak érkezés, csak indulás.
- **Húzás:** a sáv közepe áthelyezi, a széle átméretezi; percre illeszkedik. Az ablak széle is húzható, ez a négy értéket állítja.
- **Hozzáadás:** a kész elemek listájából ráhúzva vagy koppintva (előkészület, kiutazás, kiszállítás, tankolás, takarítás, catering, rakodás, beszállítás, pushback, visszaút, papírmunka, tartalék), vagy üres, saját névvel. A lista az Admin felületén bővíthető.
- **Adatlap a kijelölt szakaszhoz:** név, kezdet, vég, horgony, összekötés mérföldkővel, törlés. Minden húzással végezhető művelet innen és billentyűzetről is elérhető.
- Visszavonás; mentés csak a „Mentés” gombbal; a földi idő csúszkájával látszik, hogyan néz ki hosszabb földi időnél, és mikor válik ketté.
- Telefonon is használható. Másolás másik légitársaságra vagy feladattípusra.

## Hol látszik

- **Task nézet:** az idővonal valódi órákkal, a „most” vonallal; az összekötött szakaszoknál a terv és a tény egymás alatt. A mérföldkövek listája marad, a rögzítés ott történik.
- **Sávos nézet:** a doboz részletezőjében.

## Lépésterv

1. Adatmodell és migráció: a négy ablakérték, szakaszok; a meglévő sablonok átszámítása, a régi tesztek ablakai változatlanok.
2. Számítás tiszta függvényként (`lib/turnaround.ts`, `lib/timeline/`): ablakok a három esetben, szakaszok horgonyokkal, összekötés; tesztek (Ryanair-értékek: 25 perces forduló 65 perces ablaka; 144 és 145 perces földi idő; abszolút idő késésnél; megnyúló beszállítás; késés).
3. Szerkesztő: húzás, átméretezés, hozzáadás, adatlap, bontás, visszavonás, másolás.
4. Megjelenítés a task nézetben és a sávos nézet részletezőjében.
5. STATUS.md, a `docs/spec/`-be írandók jelzésével (`docs/spec/jaratok.md`: „Sablon és mérföldkövek”, 8. és 11. szabály, „Ügynök-foglaltság”).
