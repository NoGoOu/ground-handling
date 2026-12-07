# Terv: ad hoc feladatok napközben

**Állapot:** a Pi-teszt automatikus kiosztója előtt épül (`docs/tervek/pi-teszt.md`, a 4. lépése előtt), a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 7.). A termék része.

**Cél:** napközben felmerülő, járathoz nem kötött munkára is lehessen taskot létrehozni, és a rendszer ugyanúgy kezelje, mint a járatos taskokat:

- kiosztás és ütközés;
- lefedettség;
- létszámigény;
- az ügynök saját nézete.

## Az ad hoc feladat

- **Adatai:**
  - megnevezés (szabad szöveg) és leírás;
  - feladattípus;
  - kezdés és vége (percre);
  - oda- és visszaút percben (alapérték 0, nem lehet negatív);
  - létszám (alapérték 1);
  - jogosítás-követelmény;
  - helyszín (opcionális, szabad szöveg);
  - kapcsolódó járat (opcionális, csak tájékoztatás).
- **Feladattípus:** a meglévő feladattípusok közül választható. A rendszerben van egy alap „AD HOC” feladattípus is, amit a beállítás nem tud törölni, csak átnevezni. A feladattípus a létszámigény bontása miatt kell (`docs/spec/letszamigeny.md`).
- **Foglaltsági ablak:** kezdés − odaút → vége + visszaút, félig nyitott intervallum. Ugyanúgy számít, mint egy járatos task ablaka (`docs/spec/jaratok.md`, „Ügynök-foglaltság”). Egy ad hoc feladatnak egy része és egy ablaka van.
- **Létszám:** a létszám annyi task, sorszámmal (pl. „Raktár 1”, „Raktár 2”); két task nem kerülhet ugyanahhoz az emberhez.
- **Mérföldkövek:** nincsenek.
- **Státusz:** ugyanaz, mint a járatos tasknál (PLANNED, IN_PROGRESS, COMPLETED). Az ügynök a „Kezdés” és a „Kész” gombbal váltja; ez a tényleges kezdést és befejezést is rögzíti, a rögzítés szokásos szabályaival.
- **Törlés:** a létrehozó vagy a műszakvezető törölheti, amíg nem kezdődött el; utána csak lezárható. A törölt feladat ablaka nem számít sehova.
- **Módosítás:** az idő, a létszám és a követelmény módosítható, amíg nem kezdődött el; a kiosztó a következő körben igazodik hozzá.

## Ki hozhatja létre

- Új jogosultság: „ad hoc feladat létrehozása”, alapból a műszakvezetőnek és az adminnak (`lib/permissions/catalog.ts`; a szerver is ellenőrzi).
- Létrehozáskor választható:
  - **„A rendszer osztja ki”** (alapérték): a kiosztó a következő körben kiosztja, és a kör azonnal indul, nem várja meg az 5 percet;
  - **konkrét ügynök:** ez kézi kiosztás, tehát zárolt (`docs/tervek/pi-teszt.md`, „Mihez nyúlhat”). Az ütközést a rendszer jelzi, de engedi, a meglévő ütközésszabály szerint (`docs/spec/beosztas.md`).
- Létrehozás, módosítás, törlés és kiosztás naplózott.

## Hol látszik

- **Sávos nézet:** doboz a megnevezéssel és a helyszínnel, a feladattípus kódjával; a kiosztatlan a „Kiosztatlan” sávon. Kézzel ráhúzható egy ügynökre, mint a járatos doboz.
- **A nap ad hoc feladatai:** lista a napi járatlista mellett (megnevezés, idő, létszám, kiosztás, státusz), innen hozható létre új.
- **Az ügynök nézete** és a „Beosztásom”: a hozzá rendelt ad hoc feladat a járatos taskjai között, időrendben, a „Kezdés” és a „Kész” gombbal.
- **Létszámigény:** az ablaka beleszámít, a saját feladattípusa alatt.
- **Lefedettség:** a kiosztott ad hoc feladat ablaka a műszak lefedettségébe számít (`docs/tervek/pi-teszt.md`, „Lefedettség”).

## Kiosztás

- A kiosztó ugyanúgy osztja ki, mint egy járatos task részét: ugyanazok a jelöltszabályok, a lefedettség és a stabilitás (`docs/tervek/pi-teszt.md`, 3. rész).
- Ha nincs szabad, jogosult ügynök, kiosztatlan marad, okkal, és a nap ad hoc listáján kiemelve látszik.

## Lépésterv

1. Adatmodell és migráció:
   - az ad hoc feladat;
   - a task, amely járat vagy ad hoc feladat része;
   - az alap „AD HOC” feladattípus;
   - az új jogosultság.
   - A meglévő járatos működés nem változik.
2. Foglaltság, ütközés és létszámigény az ad hoc ablakokkal: tiszta függvények, tesztek (oda- és visszaút; létszám; törölt feladat; éjfélen átnyúló feladat).
3. Felület: létrehozás és módosítás, a nap ad hoc listája, a doboz a sávos nézetben, kézi kiosztás, az ügynök nézete a „Kezdés” és a „Kész” gombbal; tesztek (jogosultság a szerveren).
4. STATUS.md, a `docs/spec/`-be írandók jelzésével (`docs/spec/jaratok.md` vagy új `docs/spec/` fájl, `docs/spec/beosztas.md`, `docs/spec/letszamigeny.md`).
