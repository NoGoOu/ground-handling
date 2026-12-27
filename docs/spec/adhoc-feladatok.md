# Ad hoc feladatok

Napközben felmerülő, járathoz nem kötött munka. A rendszer a kiosztásban, az ütközésben, a lefedettségben, a létszámigényben és az ügynök nézetében ugyanúgy kezeli, mint a járatos taskokat; az adatai külön táblákban vannak. Tiszta függvények: `lib/adhoc.ts`.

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
- **Törlés:** aki ad hoc feladatot létrehozhat, törölheti, amíg nem kezdődött el; utána csak lezárható. A törölt feladat ablaka nem számít sehova.
- **Elkezdett feladat:** ha a létszámból bárki elkezdte, az egész feladat zárolt. A „Mégsem kezdődött el” feloldja; a rögzített idő megmarad.
- **Módosítás:** az idő, a létszám és a követelmény módosítható, amíg nem kezdődött el; a kiosztó a következő körben igazodik hozzá.

## Ki hozhatja létre

- Jogosultság: „ad hoc feladat létrehozása”, alapból a műszakvezetőnek és az adminnak (`lib/permissions/catalog.ts`; a szerver is ellenőrzi).
- Létrehozáskor választható:
  - **„A rendszer osztja ki”** (alapérték): a kiosztó a következő körben kiosztja, és a kör azonnal indul, nem várja meg az 5 percet;
  - **konkrét ügynök:** ez kézi kiosztás, tehát zárolt (`docs/spec/kioszto.md`, „Mihez nyúlhat”). Az ütközést a rendszer jelzi, de engedi, a meglévő ütközésszabály szerint (`docs/spec/beosztas.md`).
- Létrehozás, módosítás, törlés és kiosztás naplózott.

## Hol látszik

- **Sávos nézet:** doboz a megnevezéssel és a helyszínnel, a feladattípus kódjával; a kiosztatlan a „Kiosztatlan” sávon. Kézzel ráhúzható egy ügynökre, mint a járatos doboz.
- **A nap ad hoc feladatai:** lista a napi járatlista mellett (megnevezés, idő, létszám, kiosztás, státusz), innen hozható létre új.
- **Az ügynök nézete** és a „Beosztásom”: a hozzá rendelt ad hoc feladat a járatos taskjai között, időrendben, a „Kezdés” és a „Kész” gombbal.
- **Létszámigény:** az ablaka beleszámít, a saját feladattípusa alatt.
- **Lefedettség:** a kiosztott ad hoc feladat ablaka a műszak lefedettségébe számít (`docs/spec/kioszto.md`, „Lefedettség: az igazságos elosztás mércéje”).

## Kiosztás

- A kiosztó ugyanúgy osztja ki, mint egy járatos task részét: ugyanazok a jelöltszabályok, a lefedettség és a stabilitás (`docs/spec/kioszto.md`).
- Ha nincs szabad, jogosult ügynök, kiosztatlan marad, okkal, és a nap ad hoc listáján kiemelve látszik.
- A tervező és a havi beosztás-készítő nem számol az ad hoc feladatokkal.
