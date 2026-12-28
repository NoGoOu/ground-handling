# Terv: szervezeti felépítés – részlegek, vezetők, koordinátorok

**Állapot:** elfogadásra vár. A projekt gazdájának rajza alapján (2026. december 27.). A szerver után épül (`docs/tervek/szerver.md`), a 14. mérföldkő 2. lépése előtt, a szokásos terv-jóváhagyással. **Egyelőre csak a Load Control (LC) részleggel foglalkozunk**; a többi részleget a felépítés lehetővé teszi, de az oldalaik és a feladataik nem részei ennek a tervnek.

**Cél:** a mostani egyszintű csapatok (`docs/spec/jogosultsag.md`, „Csapatok”) fölé több szint kerüljön: egy vezető a saját részlegét lássa és kezelje, a többit ne.

## A felépítés (BUD)

- **Admin:** a rendszer kezelője, a szervezeten kívül.
- **Forgalmi igazgató:** minden részleg fölött.
- **Részlegek**, mindegyik élén manager:

| Részleg | Vezetők | Munkakörök |
|---|---|---|
| PAX | manager, lead | check-in agent, DCS koordinátor |
| **LC (Load Control)** | manager, lead | GOA, GOA koordinátor |
| Ramp | manager, lead | rakodó, eszközkezelő, takarító, takarító koordinátor, rakodó és eszközkezelő koordinátor |
| Oktatás | manager, lead | agent |
| Planning | manager | planning agent |

A teszt 63 embere mind GOA, az LC részlegben. A csoportjaik (ATLO, BTLO stb.) az LC csapatai maradnak.

## Koordinátor

- Az agentekkel egy szinten van, nem a főnökük.
- Ő osztja el a feladatokat a hozzá tartozó munkakörök között, és ő felel a taskokért.
- Hozzá tartozó munkakörök: GOA koordinátor – GOA; takarító koordinátor – takarító; rakodó és eszközkezelő koordinátor – rakodó és eszközkezelő; DCS koordinátor – check-in agent.
- A taskon látszik, ki a felelős koordinátora. Ez nem változtat azon, hogy a mérföldköveket a kiosztott agent rögzíti.

## Adatok

- **Részleg:** név, rövid kód, szülő részleg (opcionális), állomás, aktív. Egy részlegnek több managere és leadje lehet.
- **Csapat:** egy részleghez tartozik; a csapatvezető marad.
- **Munkakör:** név, részleg, és ha koordinátor, mely munkaköröket koordinálja. Egy embernek egy munkaköre van (feltevés).
- **Feladattípus:** egy részleghez tartozik; a mostaniak mind az LC-é.

## Jogosultság

- **Új hatókör:** „részleg”, a csapat és az összes között. A felhasználó által vezetett részleg, és minden alatta lévő részleg embereit és taskjait jelenti. A többi szabály változatlan: a jogosultságok uniója, a legszélesebb hatókör érvényes (`docs/spec/jogosultsag.md`).
- A kiosztatlan task annak a részlegnek a hatókörébe esik, amelyé a feladattípusa.
- **Új alapértelmezett szerepkörök**, az admin táblázatában átállíthatók (a pontos jogosultságok javaslatok):

| Szerepkör | Hatókör | Mit tehet |
|---|---|---|
| Forgalmi igazgató | minden részleg | mindent lát, nem szerkeszt |
| Részlegmanager | a részlege | lát mindent; a valós beosztást módosíthatja |
| Lead | a részlege | a mostani műszakvezető jogai a részlegén |
| Koordinátor | a koordinált munkakörök taskjai | kiosztás, a taskok állapota |

- Az Oktatás és a Planning a többi részlegnek dolgozik, ezért a mostani „Oktatási koordinátor” és „Tervező” szerepkör hatóköre minden részleg marad.
- **Járat:** közös, minden részleg látja; a részlegek csak a taskokban különülnek el.

## Lépésterv

1. Adatmodell és migráció: részleg, munkakör, a csapat és a feladattípus részlege. Minden meglévő adat az LC-é; a viselkedés változatlan.
2. A „részleg” hatókör tiszta függvényként és szerveroldalon; tesztek (manager a saját részlegén, az alatta lévőn és egy idegenen; igazgató; kiosztatlan task; több részleget vezető ember).
3. Szerepkörök, és a mostani műszakvezető átállítása a leadre úgy, hogy semmilyen joga ne vesszen el.
4. Koordinátor: a koordinált munkakörök, a kiosztás joga, a felelős a taskon.
5. Admin-felület: a részlegek fája, vezetők, munkakörök, csapatok; a felhasználó oldalán a részlege és a munkaköre.
6. A személyzet-sablon új oszlopa: munkakör (üresen: GOA). README, STATUS.md.
