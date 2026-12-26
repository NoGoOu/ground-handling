# Terv: a feladat idővonala – ablakok, szakaszok, szerkesztő

**Állapot:** építés alatt; az 1–2. lépés (ablakok, a szakaszok számítása) kész. A „Ryanair induló sablonja” (2a. lépés) a következő, a feladatszabályok (`docs/tervek/feladat-szabalyok.md`) előtt; a többi utánuk épül, a Pi-teszt 2. lépése előtt, a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 26., rajz alapján). A termék része.

**Cél:** a sablonban egy feladat ideje közvetlenül, látható idővonalon legyen megadható: mikor kezdődik és ér véget az ember foglaltsága, és mi mindenből áll (előkészület, kiutazás, tankolás stb.). A szakaszok fogd és vidd módon szerkeszthetők, és a taskon is látszanak.

## Foglaltsági ablak: három eset

Megépült: `docs/spec/jaratok.md`, „Sablon és mérföldkövek”, 8. időszámítási szabály, „Ügynök-foglaltság”. Amíg a projekt gazdája mást nem ad meg, a Ryanair rampás értékei számítanak minden légitársaságnál és feladattípusnál.

## Szakaszok

- **Szakasz:** név, kezdet, vég, szín (opcionális). A kezdet és a vég külön-külön horgonyozható: érkezéshez vagy induláshoz, eltolással percben. Így például a beszállítás kezdete az érkezéshez, a vége az induláshoz köthető, és hosszabb földi időnél megnyúlik.
- Hosszú fordulónál a két ablak a „csak érkezés” és a „csak indulás” szakaszait kapja.
- Mindhárom esetnek (forduló, csak érkezés, csak indulás) saját szakaszai vannak; egyik a másikból átmásolható.
- **Relatív vagy abszolút idő:**
  - relatív: eltolás a horgonyhoz képest (pl. ATA − 20); a sablon mindig ezt tárolja, így a késést követi;
  - abszolút: óra szerinti idő (pl. 11:40). A sablonban a mintajárat idejéhez képest értendő, és relatívvá számolódik át. Egy konkrét járat taskján az abszolút idő rögzített: késésnél sem mozdul, amíg valaki át nem állítja; ezt az idővonal jelöli.
  - A felületen a kijelzés átváltható, és mindkét beviteli forma elfogadott.
  - Egy konkrét task szakaszait a járat módosítására jogosult állíthatja; a változás naplózott, és a sablont nem érinti.
- A szakaszok átfedhetik egymást (pl. kiszállítás és tankolás), és maradhat köztük üres idő. Az ablakon kívülre nem lóghatnak: ami kilógna, azt az ablak szélén levágjuk és jelöljük, kivéve az óra szerint rögzített véget, amely a helyén marad.
- **Bontás:** egy szakasznak lehetnek alszakaszai (egy szint mélységben), ugyanilyen adatokkal; a szakasz összecsukható és kinyitható.
- **Összekötés mérföldkővel** (opcionális): a szakasz kezdete és vége egy-egy mérföldkőhöz köthető (pl. beszállítás: First pax in → Last pax in). Ilyenkor a tervezett ideje a mérföldkőé, a rögzített időből pedig a tényleges sáv is kirajzolódik. Amelyik szakasz nincs összekötve, az csak terv, rögzíteni nem kell.
- A szakaszok a foglaltságot, a kiosztást és a létszámigényt nem változtatják: ott az ablak számít.
- Ha a földi idő rövidebb, és egy szakasz vége a kezdete elé kerülne, a szakasz a kezdetén nulla hosszú, és a szerkesztő figyelmeztet.
- **Lezárt task:** a szakaszok is a pillanatképbe kerülnek.

## Ryanair induló sablonja

A projekt gazdája kérte (2026. december 26.), hogy a Ryanairnél mindenhol az általa megadott idők legyenek. Most csak az Ikarus-importból létrejövő Ryanair kapja ezeket; a demo adatok Ryanairje még a demo sablon helyőrzőivel indul (`prisma/seed.ts`), és az import a meglévő légitársaságét nem írja át.

- **Ablakok:** az új sablon értékei (`docs/spec/jaratok.md`, „Sablon és mérföldkövek”), a demo adatok Ryanairjénél is. A „Demo Fapados” a demo értékekkel marad.
- **Meglévő adatbázis:** egyszeri adatmigráció a Ryanair sablonját átállítja, de csak akkor, ha a paraméterei pontosan a demo sabloné, vagyis kézzel senki nem módosította. A lezárt taskok a saját pillanatképükkel maradnak.
- **Szakaszok:** a Ryanair sablonja ezekkel indul, ha még nincs szakasza. Az ablakok széle a projekt gazdájáé; a belső határok a rajzáról becsült helyőrzők, a szerkesztőben pontosítja. „É” az érkezési, „I” az indulási horgony.

  | Szakasz | Forduló | Csak érkezés | Csak indulás |
  |---|---|---|---|
  | Előkészület | É−20 → É−10 | É−20 → É−10 | I−60 → I−50 |
  | Kiutazás | É−10 → É−4 | É−10 → É−4 | I−50 → I−44 |
  | Tartalék | É−4 → É | É−4 → É | – |
  | Kiszállítás | É → É+10 | É → É+10 | – |
  | Tankolás | É+4 → É+14 | – | I−44 → I−30 |
  | Beszállítás | É+10 → I | – | I−30 → I |
  | Pushback | I → I+5 | – | I → I+5 |
  | Visszaút | I+5 → I+10 | É+10 → É+15 | I+5 → I+10 |
  | Papírmunka | I+10 → I+17 | É+15 → É+22 | I+10 → I+17 |
  | Tartalék | I+17 → I+20 | É+22 → É+25 | I+17 → I+20 |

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

1. Kész: adatmodell és migráció
2. Kész: számítás (`lib/turnaround.ts`, `lib/timeline/`)
2a. A Ryanair induló sablonja: demo adatok, adatmigráció, szakaszok; tesztek (a demo adatok Ryanairjének gyors fordulója 65 perces ablakot kap; a kézzel módosított sablont a migráció nem írja át; a szakaszok hézag nélkül kitöltik mindhárom ablakot).
3. Szerkesztő: húzás, átméretezés, hozzáadás, adatlap, bontás, visszavonás, másolás.
4. Megjelenítés a task nézetben és a sávos nézet részletezőjében.
5. STATUS.md, a `docs/spec/`-be írandók jelzésével (`docs/spec/jaratok.md`: „Sablon és mérföldkövek”, 8. és 11. szabály, „Ügynök-foglaltság”).
