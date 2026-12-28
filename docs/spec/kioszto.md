# Automatikus kiosztó

A valós beosztásban dolgozó ügynökökre osztja ki a taskok részeit, és nap közben igazítja a változásokhoz. A kézi kiosztás, a sávos nézet (`docs/spec/beosztas.md`) és a „Kiosztás átvétele” (`docs/spec/tervezo.md`) megmarad mellette. Tiszta függvények: `lib/dispatch/`.

## Mikor fut

- **Napi kiosztás** minden nap 03:00-kor: a 03:00-tól másnap 03:00-ig kezdődő foglaltsági ablakok kiosztása.
- **Napközbeni figyelés** 5 percenként (helyőrző), helyi teszt módban az Ikarus-frissítés után: a hatályos időkkel újraszámolja az ablakokat, kiosztja a még kiosztatlan részeket, és rendezi azokat a kiosztásait, amelyek ütköznek.
- Alapból ki van kapcsolva. Az Admin kapcsolja; a „Futtatás most” kikapcsolva is egy kört futtat.
- Új ad hoc feladat után azonnal fut.

## Mihez nyúlhat

A kiosztó csak a saját kiosztásait és a kiosztatlan részeket mozgatja. Soha nem nyúl:

- **az elkezdett részhez:** a foglaltsági ablaka már elkezdődött, vagy van rögzítése, vagy a task nem PLANNED;
- **a zárolt részhez:**
  - a kézzel kiosztott rész magától zárolt, a tervből átvett kiosztás is; a kézzel kiürített rész újra a kiosztóé;
  - üres rész is zárolható;
  - bármelyik rész zárolható és feloldható gyorsgombbal: a sávos nézetben a dobozon jobb gombbal (telefonon hosszú érintéssel), a napi listán a kiosztás mellett lakat ikonnal;
  - gyors fordulónál a zárolás mindkét részre szól;
  - a zárolást az állíthatja, aki taskot oszthat ki;
  - a zárolt rész lakattal látszik;
- **a gyakornokos vagy gyakorlati vizsgás részhez;**
- **a törölt részhez.**

A már nem szükséges taskról a saját kiosztását visszavonja.

Feloldás után a rész a kiosztóé: a következő körben mozgathatja.

## Hogyan oszt ki

- **Jelölt ügynök egy ablakra:** akinek a valós rétegben operatív része van az ablak teljes idejére, és egyik sem igaz rá:
  - nem operatív rész blokkjában van;
  - más ablaka átfed vele (félig nyitott intervallumokkal);
  - nem érvényes nála az ablak jogosítás-követelménye az ablak kezdőnapján;
  - ugyanazon a járaton másik taskon dolgozik (más feladattípuson, vagy ugyanannak egy másik sorszámán, `docs/spec/feladat-szabalyok.md`);
  - a kiosztás után a műszakjában nem maradna hely a munkaközi szünetnek (a szabály: `docs/spec/tervezo.md`, „Tervezési beállítások”; legalább ilyen hosszú, feladatmentes rés a megengedett időszakban).

  Ezek a meglévő ütközés- és jogosítás-szabályok (`docs/spec/beosztas.md`, `docs/spec/kepzes.md`). A kiosztó csak ütközésmentes kiosztást csinál; amit ütközés nélkül nem tud kiosztani, kiosztatlanul hagyja, okkal („nincs szabad, jogosult ügynök”).
- **Sorrend:** az ablakok kezdési idő szerint. Több jelöltnél az kapja, aki a legjobban elmarad a saját célpercétől (lent, „Lefedettség”); döntetlennél a név szerinti sorrend. Az eredmény determinisztikus.
- **Jogosítástól függő task:** az elsődleges taskra a kiosztó előnyben részesíti azt a jelöltet, akinek megvan a feladatszabály feltételében szereplő jogosítás (pl. HDS), hogy ne kelljen külön task. Ha mégis kell, a kiosztás után a feladatszabályok újraértékelése létrehozza, és a kiosztó ugyanabban a körben kiosztja (`docs/spec/feladat-szabalyok.md`, „Kiértékelés”).
- **Csere:** ha egy részre nincs jelölt, a kiosztó egy saját, mozgatható kiosztás áthelyezésével szabadít fel valakit, egy lépés mélységben, és csak akkor, ha az áthelyezett részt más ütközés nélkül azonnal átveszi. Napközben csak a legalább 30 perc múlva kezdődő részt mozgatja. A naplóban „csere” okkal szerepel.
- **Gyors forduló:** egy ablak, mindkét rész ugyanahhoz az ügynökhöz (8. időszámítási szabály).
- **Stabilitás:**
  - nap közben a kiosztó egy már kiosztott részt akkor mozgat, ha az ütközik (például egy késés miatt átfed az ügynök másik ablakával, vagy kicsúszott a műszakjából), vagy kiegyenlítés miatt, a „Lefedettség” szakasz feltételeivel;
  - ha egy hosszú forduló késés miatt gyorssá válik, az indulási rész a meglévő szabály szerint az érkezési ügynökhöz kerül (8. időszámítási szabály); ha ez ütközést okoz, a kiosztó az egész ablakot rendezi.
- **Gépcsere** (a párosítás változása az Ikarus-frissítésben, `docs/spec/jaratrend-import.md`, „Fordulók lajstrom alapján”):
  - a kiosztó saját, nem zárolt kiosztása nem számít üzemi adatnak: a járat átrendeződik, és a kiosztó ugyanabban a körben újra kiosztja;
  - ha bármelyik érintett rész elkezdődött, van rögzítése, vagy zárolt (kézi) a kiosztása, a párosítás nem változik, és „párosítás változott” jelzés kéri az emberi döntést;
  - az átrendezés a naplóba kerül.
- **Ad hoc feladatok:** a napközben felvett, járathoz nem kötött feladatokat (`docs/spec/adhoc-feladatok.md`) ugyanígy osztja ki: ablakuk ugyanúgy számít a jelöltekbe, az ütközésbe és a lefedettségbe. A kezdésük után is kioszthatók, amíg tartanak. Ad hoc feladatért járatos taskot csak akkor mozgat, ha azt más azonnal átveszi (lásd „Csere”).

## Lefedettség: az igazságos elosztás mércéje

A projekt gazdájának döntése (2026. december 7.): egy napon az számít igazságosnak, ha minden műszakot nagyjából ugyanakkora arányban fednek le taskok.

- **A műszak hasznos ideje:** a valós réteg operatív részeinek ideje aznap, levonva a nem operatív részek blokkjait és a munkaközi szünet hosszát.
- **A műszak lefedettsége:** a kiosztott foglaltsági ablakai (`docs/spec/jaratok.md`, „Ügynök-foglaltság”, a kiutazással és a visszaúttal együtt) uniójának a műszakba eső része, osztva a hasznos idővel. A teljes műszak számít: a már elvégzett, a folyamatban lévő és a még hátralévő rész együtt. A zárolt, a kézi és az ad hoc kiosztás is beleszámít.
- **A nap célértéke:** az aznapi összes foglaltsági idő (a kiosztott és a kiosztatlan ablakoké, amelyeket a kiosztó kioszthat) osztva az aznapi műszakok összes hasznos idejével, legfeljebb 100%. **Célperc** egy műszakra: célérték × a műszak hasznos ideje.
- **A nap különbsége:** a legnagyobb és a legkisebb lefedettség különbsége, százalékpontban. A kiosztó célja ennek csökkentése, a korlátok megtartásával.
- **Napi kiosztás (03:00):** időrendben kioszt (fent, „Sorrend”), utána áthelyezéssel és cserével csökkenti a különbséget, a „Mihez nyúlhat” és a jelöltszabályok szerint.
- **Napközben:** a célérték minden körben újraszámolódik (új, késő, törölt járat, ad hoc feladat, feladatszabály-változás). Az új és a kiosztatlan ablak ahhoz kerül, aki a legjobban elmarad a célpercétől. Kiegyenlítés miatt egy már kiosztott részt csak akkor mozgat, ha:
  - a nap különbsége legalább 15 százalékpont (helyőrző);
  - a rész még nem kezdődött el, és legalább 30 perc múlva kezdődik (helyőrző);
  - ezt a részt aznap még nem mozgatta kiegyenlítés miatt;
  - és a mozgatás a különbséget csökkenti.
- **Látszik:**
  - a sávos nézetben minden sáv mellett a műszak lefedettsége (pl. 64%), a nap fejlécében a célérték és a különbség;
  - az „Automatikus kiosztás” oldalon is;
  - figyelmeztetés, ha egy műszak lefedettsége 90% fölött (túlterhelt) vagy 30% alatt (üresjárat) van (helyőrzők).
- A lefedettség a napon belül egyenlít. A havi összesítés későbbi lépés (`CLAUDE.md`, „Később”).

## Napló és felület

- Minden kiosztás, áthelyezés és visszavonás naplózott:
  - a kiosztó „Rendszer” néven szerepel, felhasználói fiókja nincs;
  - idő, task része, kitől kihez, és az ok (napi kiosztás, kiosztatlan rész, ütközés: melyik, kiegyenlítés: a különbség előtte és utána).
- **„Automatikus kiosztás” oldal** (Admin, illetve aki taskot oszthat ki):
  - be- és kikapcsolás, „Futtatás most”;
  - az utolsó futás ideje és eredménye;
  - a mai napló;
  - a kiosztatlanul hagyott részek okkal.
- A sávos nézetben a kiosztó által kiosztott doboz megkülönböztethető a kézitől, a zárolt pedig lakattal látszik; ezek a jelek csak azután, hogy a kiosztó már futott vagy be van kapcsolva.
