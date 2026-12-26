# STATUS

*Frissítve: 2026. december 26. · CLAUDE.md 68. verzió*

## Mi készült el

- `docs/tervek/feladat-idovonal.md` 2a. lépése: a Ryanair induló sablonja (demo adatok, adatmigráció, szakaszok).
- `docs/tervek/feladat-szabalyok.md` 1. lépése: az adatmodell (légitársaság kezelése, jellege és kezelt részei, állóhelyek, géptípusok, mérföldkő-készletek, szabályok, légitársaságonkénti idők, a task sorszáma és „nem szükséges” állapota). A migráció (`20261227090000_task_rules`) a mostani beállításokból szabályokat készít; semmit nem töröl. Kezelt: a Ryanair és a kitalált Demo Fapados.
- 2. lépése: a kiértékelés tiszta függvényként (`lib/task-rules/evaluate.ts`), a projekt gazdájának példáival tesztelve.
- 3. lépése: a járatok taskjai a szabályokból készülnek, és minden érintő változásnál (járat, állóhely, légitársaság, kezelt részek, kiosztás, jogosítás, import) újraértékelődnek; „nem szükséges” állapot, visszaállás, figyelmeztetések; a kezelt részek a járat űrlapján és a napi listán, naplózva; kézzel is csak kezelt légitársaság járata vehető fel. A task nélkül maradt járatok a napi lista alján, külön látszanak.
- 4. lépése: a járatrend- és az Ikarus-import a légitársaság beállítása (és a géptípus) szerint hagyja ki a nem kezelt járatokat, és az összesítésben számolja őket; a kódba írt lista megszűnt. A tervező, a sávos nézet és a kiosztás ugyanazon a járaton két azonos típusú taskot sem ad egy embernek (RAMP 1, RAMP 2).
- 5. lépése: az `Admin → Feladatszabályok` oldal (szabályok, idők, állóhelyek, géptípusok, mérföldkő-készletek), a légitársaságok kezelése, jellege és kezelt részei, letöltés és beolvasás Excelben (ellenőrzéssel, soronkénti hibákkal), előkitöltés az Ikarus-mentésből (`scripts/ikarus-prefill.ts`). A régi sablon- és feladattípus-űrlapot ez váltja ki; a légitársaság új mezője a megjegyzés (`20261227150000_airline_note`).

## Állapot

- Utolsó kód-commit: `feat: edit the task rules on the admin page and in Excel`.
- Tesztek: 989 zöld; tsc, lint és build tiszta. A migráció a fejlesztői adatbázison lefutott.
- Az Ikarus-frissítés a valós forrással és Raspberry Pi-n még nem futott.

## Eltérések a leírástól

- Másik légitársaságra váltáskor a járat taskjai nem törlődnek és készülnek újra (`docs/spec/jaratok.md`, „Járat”), hanem a szabályok szerint változnak, a kiosztás megmarad.
- A járatrend-import a nem kezelt légitársaság új járatait hagyja ki; a már bent lévő járatait tovább követi.
- A „különböző ember” szabály a kiosztóban a Pi-teszt 4. lépésével épül, mert a kiosztó még nincs meg.
- Rögzített rész nem vehető ki a kezelt részek közül.
- A csak érkezési vagy csak indulási részből álló Ryanair-sablon csak a saját esetének szakaszait kapja (a terv erre nem tér ki).

## Kérdések a tervezéshez

- Megerősítendő helyőrző: vegyes légitársaságnál az ismeretlen géptípus utasjáratnak számít.
- Megerősítendő helyőrző: hosszú fordulónál, ha az elsődleges task két ügynöke közül bármelyiknek nincs meg a jogosítása, az hiánynak számít; kiosztás nélkül nem.

## Következő lépés

- `docs/tervek/feladat-szabalyok.md` 6. lépése: a lezárás.
