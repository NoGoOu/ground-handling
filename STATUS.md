# STATUS

*Frissítve: 2026. december 26. · CLAUDE.md 68. verzió*

## Mi készült el

- `docs/tervek/feladat-idovonal.md` 2a. lépése: a Ryanair induló sablonja (demo adatok, adatmigráció, szakaszok).
- `docs/tervek/feladat-szabalyok.md` 1. lépése: az adatmodell (légitársaság kezelése, jellege és kezelt részei, állóhelyek, géptípusok, mérföldkő-készletek, szabályok, légitársaságonkénti idők, a task sorszáma és „nem szükséges” állapota). A migráció (`20261227090000_task_rules`) a mostani beállításokból szabályokat készít; semmit nem töröl. Kezelt: a Ryanair és a kitalált Demo Fapados.
- 2. lépése: a kiértékelés tiszta függvényként (`lib/task-rules/evaluate.ts`), a projekt gazdájának példáival tesztelve.

## Állapot

- Utolsó kód-commit: `feat: evaluate the task rules`.
- Tesztek: 974 zöld; tsc, lint és build tiszta. A migráció a fejlesztői adatbázison lefutott.
- A taskok még a régi beállításokból készülnek (a 3. lépésig); a sablon és a légitársaság feladattípusainak mentése a szabályokat is frissíti, így a kettő nem tér el.
- Az Ikarus-frissítés a valós forrással és Raspberry Pi-n még nem futott.

## Eltérések a leírástól

- A csak érkezési vagy csak indulási részből álló Ryanair-sablon csak a saját esetének szakaszait kapja (a terv erre nem tér ki).

## Kérdések a tervezéshez

- Megerősítendő helyőrző: vegyes légitársaságnál az ismeretlen géptípus utasjáratnak számít.

## Következő lépés

- `docs/tervek/feladat-szabalyok.md` 3. lépése: az újraértékelés és a járat kezelt részei.
