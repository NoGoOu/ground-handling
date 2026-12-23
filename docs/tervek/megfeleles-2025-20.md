# Terv: megfelelés az uniós földi kiszolgálási rendeletnek

**Állapot:** a `CLAUDE.md` ütemterve szerint épül, a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 23.): az alkalmazásnak meg kell felelnie a rendeletnek.

**Cél:** egy földi kiszolgáló cég úgy használhassa az alkalmazást, hogy azzal a rá vonatkozó követelményeket teljesíteni és igazolni tudja. A rendelet címzettje a cég, nem a szoftver: az alkalmazás egymagában nem lehet „megfelelő”, és nem kap engedélyt vagy tanúsítványt. Ami a cég dolga, azt a „Mi marad a cégé” szakasz sorolja fel.

## A szabályok

| Szabály | Miről szól | Mikortól |
|---|---|---|
| (EU) 2025/20 | a kiszolgáló cégek követelményei: szervezet (Part-ORGH), működés (Part-GH.OPS) | 2028. március 27.; az információbiztonsági irányítás (ORGH.MGM.201) 2031. március 27. |
| (EU) 2025/23 | a hatósági felügyelet | 2028. március 27. |
| ED Decision 2025/007/R | az EASA elfogadott megfelelési módszerei (AMC) és útmutatója (GM) a 2025/20-hoz | a rendelettel együtt |
| (EU) 376/2014 és (EU) 2015/1018 | események jelentése, elemzése, a bejelentő védelme; a kötelezően jelentendő események listája | **már most hatályos** |
| (EU) 965/2012 | load control és a kiszolgálás felügyelete; ezek nem tartoznak a 2025/20 alá | már most hatályos |

- **Az alkalmazás az útmutató szerint érintett szoftver:** a GM1 ORGH.MGM.220 példái között ott van a forduló koordinálása és a rámpai erőforrás-tervezés.
- **A pontok kivonatból készültek.** Minden lépés építése előtt az érintett pontokat az eredeti, egységes szöveggel (EASA Easy Access Rules for Ground Handling) össze kell vetni. A 2015/1018 listáját a brit jogtár szövegéből ismerjük; az uniós változattal ellenőrizendő.

## Hol tartunk

| Követelmény | Pont | Most | Teendő |
|---|---|---|---|
| Szoftver: tartalék megoldás leállásra | ORGH.MGM.220(a) | van mentés és visszaállítás; leállás közben nincs miből dolgozni | 7. rész |
| Szoftver: adatok elérhetők a jogosultaknak | ORGH.MGM.220(b) | jogosultsági rendszer van; ellenőri szerepkör és kivitel nincs | 7. rész |
| Szoftver: a használók képzettek | ORGH.MGM.220(d) | nincs | 2. rész (az alkalmazás használata is képzés) |
| Szoftver: próba használat előtt és frissítés után | GM1 ORGH.MGM.220 | automatikus tesztek és állapotellenőrzés; átvételi próba nincs | 7. rész |
| Iratok: visszakereshetők, sérülés, módosítás és lopás ellen védve | ORGH.DOC.100 | részben: a képzési rekord felülírható, csak az utolsó módosító látszik | 1. rész |
| Megőrzési idők | ORGH.DOC.105 | nincs megőrzési szabály | 1. rész |
| Képzési rekord tartalma, másolat a dolgozónak | ORGH.TRG.105 | részben | 2. rész |
| Ismétlő, felfrissítő, újraképzés | ORGH.TRG.100, 110 | lejárat van; a kihagyás figyelése nincs | 2. rész |
| Eszközök: használat előtti ellenőrzés, karbantartás, visszaállítás igazolása | ORGH.GSE.100, 105 | határidők, dokumentumok és hibajegy van; ellenőrzés és karbantartási napló nincs | 3. rész |
| Eseményjelentés | ORGH.GEN.160, 165; 376/2014 | nincs | 4. rész |
| Kézikönyv, eljárások, változatok | ORGH.DOC.110, GH.OPS.005 | nincs | 5. rész |
| Forduló: ellenőrzések, koordináció, rakodás | GH.OPS.300, 400–430 | időpontos mérföldkövek vannak, ellenőrző pont nincs | 6. rész |
| A dolgozók fáradtságának megelőzése | ORGH.MGM.200(b)(4) | a beosztás-készítő munkajogi korlátai (`docs/tervek/beosztas-keszito.md`) | ott épül; itt nincs külön teendő |
| Elegendő, képzett ember | ORGH.MGM.210(j) | létszámigény, jogosítás-figyelmeztetés | kész |

## 1. Megőrzés és változásnapló

- **Megőrzési idők.** A rendelet szerinti legrövidebb idők; ha más szabály hosszabbat ír elő, az érvényes. Beállításban hosszabbíthatók, rövidebbre nem állíthatók:

  | Adat | Legalább |
  |---|---|
  | képzési rekordok, vizsgák, értékelések, jogosítások és visszavonásuk, a csatolt fájlokkal | a munkaviszony vége után 24 hónap |
  | eszközök engedélyei, karbantartási terve és naplója, hibajegyei, dokumentumai | az eszköz kivonása után 24 hónap |
  | járat előkészítésének és kiszolgálásának iratai: járat, taskok, rögzítések, ellenőrző pontok, üzenetek, kiosztási napló | 3 hónap |
  | biztonsági értékelések, balesetek és súlyos események vizsgálata | a szervezet fennállásáig |
  | kézikönyv, eljárások | amíg használják |

- **Munkaviszony vége:** új, nem kötelező dátum a felhasználónál; ettől számít a 24 hónap. Amíg nincs megadva, a megőrzési idő nem telik le.
- **A megőrzési idő letelte előtt semmilyen művelet nem törölhet** ilyen adatot; ezt teszt biztosítja. A téves fájl eltávolítása indoklással marad meg (személyes adat miatt), a naplósorral.
- **A letelte után** a rendszer listát ad a törölhető adatokról, és jogosult ember, megerősítéssel törli. Automatikus törlés nincs. A törlés módját a dokumentáció leírja (ORGH.DOC.100(d)).
- **Változásnapló:** a képzési rekord, a jogosítás, az eszköz karbantartása és a felhasználó jogosultságai minden változásánál: ki, mikor, régi és új érték. A napló nem módosítható és nem törölhető. A járati rögzítéseknél ugyanezt a hozzáfűzés adja (`docs/tervek/rogzites-hozzafuzes.md`).

## 2. Képzés

- **A képzési rekord új mezői** (ORGH.TRG.105(c)): a munkáltató vagy a képzést tartó külső cég; a megcélzott kompetenciák; a témák összefoglalója; az elért kompetenciák. A kompetenciák és a témák a képzésnél adhatók meg, a rekord a rögzítéskor lemásolja őket.
- **Képzésfajta:** alap, ismétlő, felfrissítő (ezen belül változás miatti), újraminősítő, újraképzés.
- **Ismétlő képzés:** legfeljebb 36 havonta, veszélyes árunál legfeljebb 24 havonta. A jogosításnál jelölhető, melyik szabály vonatkozik rá; a hosszabb vagy üres érvényességre a rendszer figyelmeztet.
- **Vizsga határa:** az útmutató az ismétlő felmérésnél 90%-ot javasol; ez alatt a képzés beállításánál figyelmeztetés.
- **Kihagyás figyelése** (ORGH.TRG.100(f)–(h)): jogosításonként a rendszer a lezárt taskokból tudja, ki mikor végzett utoljára olyan munkát, amelyhez az kell. A még le nem járt jogosításnál is jelzi:

  | Ennyi ideje nem végezte | Ami kell |
  |---|---|
  | 3–12 hónap | felfrissítő képzés |
  | 12–24 hónap | újraminősítés |
  | több mint 24 hónap | újraképzés az alapprogram szerint |

  Ez a jogosítás-ellenőrzés figyelmeztetései közé kerül (figyelmeztet, nem tilt), és a beosztás-készítő TRN napot tesz hozzá (`docs/tervek/beosztas-keszito.md`). A máshol végzett munkát a koordinátor rögzítheti.
- **Visszavonás:** egy jogosítás (pl. előtéri vezetési engedély) indoklással visszavonható; onnantól nem érvényes, a rekord megmarad.
- **Másolat a dolgozónak:** a saját képzési rekordjait PDF-ben letöltheti.
- **Az alkalmazás használata** is felvehető képzésként, jogosítással.

## 3. Földi eszközök

- **Használat előtti ellenőrzés:** eszköztípusonként ellenőrzőlista (pontok, igen/nem, megjegyzés). A kezelő telefonról tölti ki; ha egy pont nem felel meg, hibajegy készül, és az eszköz üzemképtelen lesz. Az ellenőrzésnél látszik, ki és mikor végezte. Az idény kezdete előtti ellenőrzés ugyanilyen lista.
- **Karbantartási napló** eszközönként: dátum, a munka leírása, megelőző vagy javítás, ki végezte (saját vagy külső cég), számlálóállás, csatolt irat.
- **Megelőző karbantartás terve:** eszköztípusonként a munkák és gyakoriságuk (idő vagy számláló szerint). A mostani határidő- és számlálómezők ebből frissülnek.
- **Visszaállítás üzemképesre:** csak annak igazolásával, hogy az eszközt ellenőrizték: ki, mikor, mit (ORGH.GSE.105(b)(2)).
- **Üzemképtelen jelölés:** nyomtatható „ÜZEMEN KÍVÜL” címke a hibajegy számával.
- **Gyártói és hatósági értesítések** (szervizközlemény, visszahívás): eszköztípushoz rögzíthetők, teendővel és határidővel.
- **Ki kezelheti:** eszköztípusonként megadható a szükséges jogosítás; az ellenőrzésnél a rendszer figyelmeztet, ha a kezelőnek nincs meg.

## 4. Eseményjelentés

Új modul: belső jelentés, döntés a hatósági jelentésről, vizsgálat, visszajelzés.

- **Bejelentés** telefonról, néhány mezővel: mi történt, mikor, hol, melyik járat vagy eszköz (választható), fotó. Névvel vagy **névtelenül**; a névtelen bejelentésnél a rendszer sehol, a naplóban sem tárolja, ki küldte. Eldöntendő, hogy a névtelen bejelentő kap-e kódot, amellyel a választ megnézheti.
- **Besorolás:** a biztonsági felelős a 2015/1018 IV. mellékletének 2. szakasza alapján jelöli, hogy kötelezően jelentendő-e (pl. gépsérülés, hibás rakodás, elmaradt jégtelenítés, üzemanyag-kiömlés, veszélyes áru), önkéntes jelentés, vagy csak belső ügy.
- **Határidők,** visszaszámlálással és figyelmeztetéssel:
  - hatósági jelentés a kötelezően jelentendő eseménynél: a tudomásszerzéstől 72 óra; az önkéntesnél nincs fix határidő;
  - ha az elemzés kockázatot talál, az előzetes eredmény: a tudomásszerzéstől 30 nap;
  - a végső eredmény: a hatósági bejelentéstől 3 hónap.
- **Kinek kell jelenteni** (ORGH.GEN.160): az esemény helye szerinti hatóságnak; a repülőtér üzemeltetőjének és az érintett légitársaságnak; ha érinti, a légiforgalmi szolgáltatónak és a többi kiszolgálónak. Az alkalmazás összeállítja a jelentést letölthető formában, és rögzíti, kinek, mikor és ki küldte el. **Magától semmit nem küld ki.**
- **Vizsgálat:** kiváltó okok, hozzájáruló tényezők, kockázat, intézkedések felelőssel és határidővel; kiegészítő jelentés; lezárás.
- **Visszajelzés** a bejelentőnek, és név nélküli tanulságok mindenkinek.
- **Titoktartás:** a bejelentő és az érintettek neve csak a biztonsági felelősnek látszik. Külön jogosultság, amelyet **az Admin szerepkör magától nem kap meg**; a megtekintés naplózott. Ez kivétel a „mindenhez hozzáfér” szabály alól (`docs/spec/jogosultsag.md`).
- **Kimutatás:** események típus, hely, eszköztípus és időszak szerint, név nélkül.
- **Új szerepkör:** Biztonsági felelős.

## 5. Kézikönyv és utasítások

- **Dokumentumtár:** a kiszolgálási kézikönyv, a légitársaságok és a repülőtér eljárásai, munkautasítások. Adatok: cím, fajta, légitársaság vagy feladattípus (választható), változat, hatályos, felülvizsgálat napja, jóváhagyó.
- **Változatok:** az új nem törli a régit; a régi „nem hatályos” jelöléssel, csak a kezelőknek látszik. A jóváhagyás naplózott.
- **Felülvizsgálat:** az útmutató szerint legalább 24 havonta; a rendszer figyelmeztet.
- **Megismerés:** a kezelő kérheti az elolvasás megerősítését a kijelölt emberektől; látszik, ki nem olvasta még.
- **A task nézetből** elérhetők az adott légitársaság és feladattípus hatályos utasításai.

## 6. Ellenőrző pontok a fordulóban

- **Ellenőrző pont** a mérföldkő-készletben, a mérföldkövek mellett: szöveg, rész (érkezés, indulás), kötelező-e. Rögzítése: rendben, nem rendben (megjegyzéssel) vagy nem értelmezhető; ki és mikor. A szabályai a rögzítéséi: csak hozzáfűzhető.
- **Nem rendben:** a rendszer felajánlja az eseményjelentést vagy a hibajegyet, a járat adataival kitöltve.
- **Javasolt alapkészlet** (GH.OPS.300, 405–430; a projekt gazdája véglegesíti):
  - érkezés előtt: az állóhely tiszta, nincs idegen tárgy;
  - érkezéskor: a gép rögzítve (ék), a kúpok kint, a gép külső átnézése, sérülés;
  - rakodás: a raktér üres és sértetlen, a rakodás az utasítás szerint, a rakomány rögzítve, a különleges és veszélyes áru a NOTOC szerint;
  - indulás előtt: az utolsó pillanatos változás (LMC) rávezetve, a loadsheet aláírva, külső átnézés, az eszközök eltávolítva.
- **A forduló koordinátora** (GH.OPS.400): járatonként látszik, ki az. Javaslat: az elsődleges task ügynöke; ha több cég dolgozik a járaton, a megállapodás szerinti külső koordinátor beírható.

## 7. Folyamatos működés, ellenőrzés, frissítés

- **Tartalék csomag leállásra:** a rendszer rendszeresen (helyőrző: 30 percenként) elkészíti a következő 12 óra (helyőrző) nyomtatható járatlistáját, kiosztását és üres rögzítőlapjait, és a szerveren kívülre is elmenti, ahonnan az alkalmazás nélkül is megnyitható. A README leírja a papíros munkarendet és az adatok utólagos bevitelét.
- **Utólagos bevitel:** a papírról felvitt rögzítés „papírról” jelölést kap, a valódi rögzítő nevével és a felvivőével.
- **Mentés máshová:** a szerveren kívüli másolat beállítható és figyelt; hiányára az admin oldal figyelmeztet. A megőrzési idők miatt a 14 napos napi mentés mellé havi mentés is marad (helyőrző: 12).
- **Átvételi próba:** használat előtt és minden frissítés után rövid ellenőrzőlista próbaadatokkal; az eredmény (verzió, ki, mikor, megfelelt-e) tárolódik.
- **Ellenőri hozzáférés:** csak olvasó „Ellenőr” szerepkör időkorláttal, a hatóság és a belső megfelelésvizsgálat számára; minden megtekintése naplózott. Névre szóló bejelentői adatot nem lát.
- **Kivitel:** a képzési, eszköz-, járati és eseményadatok időszakra szűrve letölthetők (PDF, Excel).
- **Információbiztonság (2031):** külön terv lesz. Ami már most látszik hiánynak: önkiszolgáló jelszócsere és kétlépcsős belépés.

## Mi marad a cégé

Ezeket az alkalmazás nem helyettesíti: a hatósági nyilatkozat; a felelős vezető és a biztonsági, képzési, működési felelős kijelölése; a biztonságpolitika; a kézikönyv tartalma; a képzési program tartalma; a szerződések a légitársaságokkal és a repülőtérrel; a teljes biztonságirányítási rendszer (veszélynyilvántartás, változáskezelés, megfelelésvizsgálat); az adatvédelmi megfelelés. A veszélynyilvántartás későbbi bővítés lehet.

## Lépésterv

1. Megőrzés és változásnapló: munkaviszony vége, megőrzési szabályok tiszta függvényként (`lib/retention/`), a törlések védelme, változásnapló; tesztek (a határnap; hosszabb beállítás; kivont, majd visszaállított eszköz; nincs olyan művelet, amely védett adatot töröl).
2. Képzés: új mezők, képzésfajta, kihagyás figyelése, visszavonás, PDF-másolat; tesztek (3, 12 és 24 hónap határai, máshol végzett munka, visszavont jogosítás a kiosztásnál).
3. Eszközök: ellenőrzőlista, karbantartási napló és terv, visszaállítás igazolása, értesítések, kezelői jogosítás.
4. Eseményjelentés: bejelentés, névtelenség, besorolás, határidők, vizsgálat, jelentés letöltése, titoktartás; tesztek (a névtelen bejelentő sehol nem tárolódik; az Admin nem látja a neveket; a 72 óra számítása).
5. Dokumentumtár: változatok, jóváhagyás, felülvizsgálat, megismerés.
6. Ellenőrző pontok a fordulóban (a `docs/tervek/rogzites-hozzafuzes.md` után).
7. Folyamatos működés: tartalék csomag, papírról bevitel, mentés máshová, átvételi próba, ellenőri szerepkör, kivitel.
8. STATUS.md. A tervezés a megépült működést a `docs/spec/`-be írja, a „Hol tartunk” táblázatból pedig `docs/spec/megfeleles.md` lesz: melyik követelményt mi teljesíti.

Minden új tábla az állomáshoz kötve készül (`docs/tervek/14-tobb-allomas.md`).

## Források

- (EU) 2025/20: https://eur-lex.europa.eu/eli/reg_del/2025/20/oj
- AMC és GM a Part-ORGH-hoz: https://www.easa.europa.eu/en/downloads/142181/en
- (EU) 376/2014: https://eur-lex.europa.eu/eli/reg/2014/376/oj
- (EU) 2015/1018 (brit jogtár): https://www.legislation.gov.uk/eur/2015/1018/data.html
