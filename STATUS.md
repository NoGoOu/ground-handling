# STATUS

*Frissítve: 2026. december 26. · CLAUDE.md 64. verzió*

## Mi készült el

- Teszt ellenőrzi, hogy a séma `@default` értékei egyeznek a kódbeli állandókkal (`lib/schema-defaults.test.ts`).
- A folyamatos Ikarus-frissítés hivatkozásai a kódban a `docs/spec/jaratrend-import.md` „Folyamatos frissítés” szakaszára mutatnak. A helyi teszt módé a `docs/spec/uzemeltetes.md` „Üzemmódok” szakaszára, mert a terv szakasza megszűnt. A működés nem változott.
- Előtte: `docs/tervek/pi-teszt.md` 1. lépése (helyi teszt mód és folyamatos Ikarus-frissítés).

## Állapot

- Utolsó commit: `test: check the schema defaults against the constants`.
- Tesztek: 926 zöld; tsc, lint és build tiszta.
- Az Ikarus-frissítés a valós forrással és Raspberry Pi-n még nem futott.

## Eltérések a leírástól

- nincs

## Kérdések a tervezéshez

- nincs

## Következő lépés

- `docs/tervek/feladat-idovonal.md` 1–2. lépése (ablakok), építés alatt; utána a `docs/tervek/feladat-szabalyok.md`.
