# STATUS

*Frissítve: 2026. december 26. · CLAUDE.md 63. verzió*

## Mi készült el

- Ütemterv 2. pont, `docs/tervek/pi-teszt.md` 1. lépése (helyi teszt mód és folyamatos Ikarus-frissítés), négy részben:
  - helyi teszt mód (`APP_ENV=local-test`): saját titkok, demo adat nélkül;
  - növekményes beolvasás: pillanatképenként, és csak a változott járatokat írja;
  - 5 perces frissítés külön folyamatként (`scripts/ikarus-refresh.ts`), saját mappával, 60 napos megőrzéssel;
  - állapot az Admin oldalon, leírás a README-ben.

## Állapot

- Utolsó kód-commit: `feat: show the Ikarus refresh on the admin page`.
- Tesztek: 920 zöld; tsc, lint és build tiszta. Új migráció: `20261226120000_ikarus_refresh` (egy új tábla).
- Kitalált járatokkal, eldobható adatbázisban kipróbálva: a lépésenkénti és az egyszerre beolvasás eredménye mezőről mezőre azonos. **A valós forrással és Raspberry Pi-n még nem futott.**

## Eltérések a leírástól

- **Becsült idő** (`docs/spec/jaratrend-import.md`, „Források elsőbbsége”; a projekt gazdája jóváhagyta): a kézi vagy üzenetből jött ETA/ETD-t csak **új** Ikarus-becslés írja felül, a változatlanul ismételt nem. A kézi importra is érvényes.
- **Importnapló** (jóváhagyva): az 5 perces körök nem kerülnek bele, az állapotuk az Admin oldalon látszik.
- **Állóhely** („Összefésülés”): ha egyszer megjelent, megmarad, mint a lajstrom. Enélkül a lépésenkénti és az egyszerre beolvasás eltérne.
- **Átrendezés gépcserekor** („Fordulók lajstrom alapján”): két üzemi adat nélküli, importált forduló most ténylegesen indulást cserél; eddig a kód ilyenkor is „párosítás változott” jelzést adott, a leírással szemben.
- **Futtatás módja** („Adatvédelem”): az Ikarus-import helyi teszt módban is fut. Ismeretlen `APP_ENV` értékkel a konténer nem indul el.

## Kérdések a tervezéshez

- **Kiosztó (pi-teszt 4. lépés):** ha a járaton már van ügynök, gépcserekor a párosítás nem változik, csak kézi döntésre váró jelzés lesz. Automatikus kiosztással ez szinte minden járatot érint. Mi legyen a szabály?
- **Munkahelyi engedély** az automatikus AODB-lekérésre (`docs/nyitott-kerdesek.md`), és elég-e egy sima webes lekérés, vagy bejelentkezés, VPN is kell. A mostani kód a sima lekérést tudja.
- Új helyőrzők a kódban (`lib/ikarus/refresh.ts`, `fetch.ts`): 2 napra visszamenőleg ír, 4 napnyi járatrészt tart fejben, a lekérés korlátja 30 másodperc.
- Alapértékek egy helyen: a séma `@default` értékei a kódban is szerepelnek. Melyik legyen a forrás?
- A `CLAUDE.md` ütemtervének 1. pontja és a `docs/tervek/pi-teszt.md` 3. sora a törölt `docs/tervek/hivatkozasok.md`-re mutat.
- Prisma 8: mikor frissítsünk (4 magas figyelmeztetés maradt miatta)?

## Következő lépés

- `docs/tervek/pi-teszt.md` 2. lépése (kitalált személyzet); előtte a feladatszabályok (`docs/tervek/feladat-szabalyok.md`) és a feladat idővonala (`docs/tervek/feladat-idovonal.md`).
