# STATUS

*Frissítve: 2027. január 2. · CLAUDE.md 77. verzió*

## Mi készült el

- `docs/tervek/szerver.md` 1. lépése: `docker-compose.local.yml` négy szolgáltatással, a közös részek a `docker-compose.base.yml`-ben, és egyetlen parancs: `ops\laptop.cmd`. 2. lépése: README, „Szerver a saját laptopon”. Külön példányban, kitalált járatlistával kipróbálva: telepítés, betöltés, frissítés, mentés, visszaállítás, átköltözés.
- 4. lépése, finomítások:
  - Kiosztó: ha egy részre nincs jelölt, egy saját kiosztás áthelyezésével szabadít fel embert, a naplóban „csere” okkal. Ad hoc feladatért járatos taskot is mozgathat, ha azt más azonnal átveszi (a projekt gazdájának döntése, 2026. december 28.). Egy szimulált napon 49 járattal 7, 98 járattal 13 csere volt; zárolt vagy elkezdett részhez nem nyúlt, a reggel kiosztatlan részek száma 2-ről 1-re, illetve 5-ről 3-ra csökkent.
  - TRN nap csak az általános munkarend munkanapjára kerül, naponta legfeljebb 6 emberrel, a legrégebben lejárt kerül előre.
  - A dolgozó a „Beosztásom” oldalon visszavonhatja az el nem bírált szabadságkérését.
  - A taskra mutató link csak annak látszik, aki megnyithatja (képzési folyamat, járatlista, sávos nézet).
- 3a. lépése: a pillanatképek nem törlődnek; a lezárt napokéi egyenként, visszaolvasva ellenőrzött tömörítést kapnak; az import, a riport, az előkitöltés és a visszaolvasás mindkét formát olvassa. Tele lemeznél a járatok tovább frissülnek. Az Admin oldal kártyája mutatja az első megőrzött napot, a számot, a méretet és a lemez telítettségét, 80% fölött és elmaradt mentésnél figyelmeztet. Kitalált járatlistával, valóban megtelt lemezzel is kipróbálva.
- 3. lépése folyamatban: az ASUS-on a rendszer fut, valós járatok és személyzet még nincs benne.
- Javítva: a felhasználónév kisbetűvel tárolódik, de a belépés eddig megkülönböztette a nagybetűt.

## Állapot

- Utolsó kód-commit: `feat: the kept Ikarus snapshots and their disk on the admin page`.
- Tesztek: 1230 zöld; tsc, lint és build tiszta. Az új migráció (`ikarus_snapshots`) a fejlesztői adatbázison lefutott.
- Az Ikarus-frissítés a valós forrással, az előkitöltés a valós mentéssel, a szerkesztő és a zárolás hosszú érintése valódi telefonon még nem futott. Az adatbázisos részekre nincs automatikus teszt, csak kézi próba.

## Eltérések a leírástól

- Az adatok egy közös mappában vannak (`DATA_DIR`): `mentes`, `ikarus`, `betoltes` (a betöltendő fájlok).
- A visszaállítás idejére a laptopon az Ikarus-frissítés is leáll. Leállt Dockernél a parancsok azonnal megállnak.
- A Windows a Wi-Fit gyakran nyilvános hálózatnak veszi, és a Docker tűzfalszabálya is oda szólhat; a README ezt külön lépésben szűkíti.
- A napi 6 fős korlátba minden TRN nap beleszámít, nem csak a lejártaké. A visszavont szabadságkérés törlődik, nincs külön állapota.
- A `docs/spec/kioszto.md` „Sürgős ad hoc feladatért járatos taskot nem vesz el” mondata pontosítandó: elveheti, ha a járatos taskot más azonnal átveszi.
- A `docs/spec/jaratrend-import.md` („Folyamatos frissítés”) és a `docs/nyitott-kerdesek.md` még a 60 napos törlést írja; ez megszűnt. Egy percen belüli két lekérésből az első marad meg.
- A kártya számait a frissítés írja az adatbázisba (induláskor és naponta újraszámolja), mert az oldalnak több tízezer fájlt számolni lassú lenne. A kártyán a 80%-os határ a meglévő, közös érték.
- Az alkalmazás konténere csak olvasásra látja az `ikarus` mappát, hogy egy időszak onnan is beolvasható legyen. A napi mentésben a pillanatképek nincsenek benne.
- A `--from` és a `--to` külön-külön is szűkíti, mely pillanatképeket olvassa az import és a riport (eddig az import csak a kettőt együtt, a riport sehogy).
- A már lefutott migrációk megjegyzései a régi `docs/tervek/` fájlokra mutatnak; lefutott migráció nem módosítható.

## Kérdések a tervezéshez

- nincs új

## Következő lépés

- `docs/tervek/szerver.md` 3. lépése: az ASUS frissítése (`ops\laptop.cmd update`), majd az első feltöltés az ASUS-on; a valós forrás csak munkahelyi engedéllyel.
- A projekt gazdájáé: a légitársaság-sablon kitöltése, és a Ryanair szakaszainak összekötése a mérföldkövekkel.
