# A feladat idővonala: szakaszok és szerkesztő

Egy task ideje látható idővonalon adható meg: mikor kezdődik és ér véget az ember foglaltsága (az ablak), és mi mindenből áll (a szakaszok, pl. kiutazás, tankolás, beszállítás). Tiszta függvények: `lib/timeline/`. Az ablakok számítása: `docs/spec/jaratok.md`, „Sablon és mérföldkövek” és „Ügynök-foglaltság”.

## Szakaszok

- **Szakasz:** név, kezdet, vég, szín (opcionális). A kezdet és a vég külön-külön horgonyozható az érkezéshez vagy az induláshoz, eltolással percben. Így a beszállítás kezdete az érkezéshez, a vége az induláshoz köthető, és hosszabb földi időnél megnyúlik.
- **Három eset**, mindegyik saját szakaszokkal: forduló, csak érkezés, csak indulás. Hosszú fordulónál a két ablak a „csak érkezés” és a „csak indulás” szakaszait kapja.
- **Bontás:** egy szakasznak lehetnek alszakaszai, egy szint mélységben.
- **Relatív és abszolút idő:** a sablon mindig eltolást tárol (pl. É−20), így a késést követi. A szerkesztőben a mintajárat órája szerint is megadható (pl. 11:40), és eltolássá számolódik át. Egy konkrét járat taskján az óra szerinti idő rögzített: késésnél sem mozdul.
- **Átfedés és üres idő** megengedett. Ami az ablakon kívülre lógna, az az ablak szélén levágva és jelölve látszik, kivéve az óra szerint rögzített véget.
- **Összekötés mérföldkővel** (opcionális): a szakasz kezdete vagy vége egy mérföldkőhöz köthető. Ilyenkor a tervezett ideje a mérföldkőé, a rögzített időből pedig a tényleges sáv is kirajzolódik; ha csak a kezdete van rögzítve, a sáv a mostani időpontig tart. A nem összekötött szakasz csak terv.
- **Túl rövid földi idő:** ha egy szakasz vége a kezdete elé kerülne, a szakasz a kezdetén nulla hosszú (ha csak a vége van óra szerint rögzítve, akkor a végén), és a rendszer jelöli.
- A szakaszok a foglaltságot, a kiosztást és a létszámigényt nem változtatják: ott az ablak számít.
- **Lezárt task:** a szakaszok is a pillanatképbe kerülnek.

## Egy járat szakaszai

- A járat módosítására jogosult egy konkrét task szakaszainak kezdetét és végét átállíthatja, relatív vagy óra szerinti idővel. Hozzáadni, törölni és húzni itt nem lehet.
- Az összekötött vég is kaphat saját tervezett időt; a tényleges ideje a mérföldkőé marad.
- Az átállított task a saját szakaszaival marad a sablon módosítása után is, a „Vissza a sablonhoz” gombig. A változás naplózott, és a sablont nem érinti.

## Ryanair induló sablonja

A Ryanair mindenhol a projekt gazdájának ablakaival indul (az új sablon értékei, `docs/spec/jaratok.md`, „Sablon és mérföldkövek”), és ezekkel a szakaszokkal. A belső határok a rajzáról becsült helyőrzők. „É” az érkezési, „I” az indulási horgony.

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

A többi légitársaság szakasz nélkül indul. Mérföldkőhöz egyik induló szakasz sincs kötve.

## Szerkesztő

Az Admin „Feladatszabályok” oldalán, az „Idők” sorából nyílik; telefonon is használható.

- **Mintajárat:** érkezés 12:00, a földi idő alapból a `minTurnaroundMinutes`; mindkettő átállítható. A földi idő csúszkájával látszik, hogyan nyúlnak a szakaszok, és hány perctől válik ketté a forduló.
- **Húzás:** a sáv közepe áthelyezi, a széle átméretezi, percre illeszkedve; az ablak széle is húzható, ez a négy ablakértéket állítja. Összekötött vég nem húzható. Áthelyezéskor az alszakaszok a szakasszal mozognak, átméretezéskor nem.
- **Hozzáadás:** a kész elemek listájából ráhúzva vagy koppintva, vagy üresen, saját névvel. A lista az Admin felületén bővíthető.
- **Adatlap:** név, szín, kezdet, vég, horgony, összekötés, alszakasz, törlés. Minden húzással végezhető művelet innen és billentyűzetről is elérhető.
- **Visszavonás és mentés:** semmi nem íródik a „Mentés” gombig. Mentéskor csak a módosított ablakérték kerül a légitársaság idejéhez, a többi a szabályé marad. Ha közben más is mentett, a rendszer a régi állapotra épülő mentést elutasítja.
- **Másolás:** egyik esetből a másikba, vagy az „Idők” lap másik sorára; az ablakok négy értéke csak külön kérésre megy át. Ha a célnál nincs meg egy összekötött mérföldkő, az a vég sima időpont lesz.

## Hol látszik

- **Task nézet:** az idővonal valódi órákkal, a „most” vonallal, az összekötött szakaszoknál a terv és a tény egymás alatt. Rögzíteni a mérföldkövek listájában kell.
- **Sávos nézet:** a dobozra kattintva nyíló részletezőben, ahonnan link vezet a taskhoz. Aki a taskot nem nyithatja meg (pl. a tervező), csak a tervet látja, a rögzített időket nem.
