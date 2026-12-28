# Terv: a szerver a projekt gazdájának régi laptopján

**Állapot:** ez épül most, a szokásos terv-jóváhagyással. A projekt gazdájának döntése (2026. december 28.): a Raspberry Pi kimarad, az egész rendszer a régi ASUS laptopján fut.

**Cél:** az alkalmazás éjjel-nappal fusson helyi teszt módban (`docs/spec/uzemeltetes.md`, „Üzemmódok”), valós, folyamatosan frissülő járatokkal, a kitalált személyzettel (`docs/spec/kitalalt-szemelyzet.md`), a havi beosztás-készítővel és a kiosztóval. Csak a projekt gazdája nézi. A fejlesztés az új laptopon marad; az ASUS csak futtat.

## A gép

- 4 mag, 24 GB memória, SSD (rendszer) és külön 1 TB-os merevlemez. Windows 11 Pro; a Windows és minden más marad rajta. Az image helyben épül, külön építőgép nem kell.
- **Ismert gond:** a gép néha nem indul el. Ezért ne kelljen újraindítani, és a mentésből egy másik gépen is gyorsan újra lehessen indítani mindent.

## Összeállítás

- **Külön Compose-fájl** a helyi teszt módhoz (`docker-compose.local.yml`), Docker Desktoppal: adatbázis, alkalmazás, napi mentés és az Ikarus-frissítés. Nincs Caddy, domain és HTTPS. A közös részeket az éles fájllal nem ismétli meg, ha a Compose ezt egyszerűen engedi.
- **Ikarus-frissítés konténerben:** ugyanabból az image-ből, a pillanatképek mappája a gazdagépről csatolva. A címe a `.env`-ben, titok; a repóba és a naplóba nem kerül.
- **Port:** csak az alkalmazásé látszik az otthoni hálózaton; az adatbázisé nem.
- Minden konténer magától újraindul; a naplók méretkorláttal futnak.
- **Mentés:** naponta a külön merevlemezre (a hely a `.env`-ben), a meglévő mentéssel. A README leírja a másolást az új laptopra, a visszaállítást, és az egész átköltöztetését egy másik gépre.
- **Frissítés egy paranccsal** PowerShellből, a `docs/spec/uzemeltetes.md`, „Frissítés” menete szerint: mentés, letöltés, építés, indítás, állapotellenőrzés. Az éles szkript bash; ne legyen két külön karbantartott logika, ha elkerülhető.

## Windows-beállítások (README, lépésről lépésre)

- Hálózatról ne aludjon el, lehajtott fedéllel se; töltőn marad.
- A Docker Desktop a Windows-bejelentkezéskor indul, előtte nem: újraindulás után be kell jelentkezni, vagy automatikus bejelentkezést beállítani (kockázata leírva).
- A Windows Update ne indítsa újra használat közben (aktív órák, értesítés).
- Tűzfal: az alkalmazás portja csak magánhálózaton nyitott.
- Állandó helyi cím a routerben.
- **Elérés otthonon kívülről** (opcionális): Tailscale a laptopon és a telefonon; port-továbbítás a routeren nincs.

## Első feltöltés

1. Admin létrehozása; a helyi teszt módban nincs demo adat.
2. A korábbi Ikarus-mentés beolvasása, ha megvan a gépen, majd átállás a folyamatos frissítésre (README, „Folyamatos Ikarus-frissítés”).
3. A személyzet betöltése a projekt gazdájának fájljából.
4. A havi beosztás elkészítése és publikálása, a havi menet és a kiosztó bekapcsolása.

A betöltő parancsok a konténerben is futtathatók legyenek (Node telepítése nélkül), a repón kívüli fájlokkal.

## Finomítások

A STATUS.md korábbi kérdései alapján, tesztekkel:

- **Kiosztó, csere a kiosztatlan részért:** ha egy részre nincs jelölt, a kiosztó megnézi, hogy egy saját, mozgatható kiosztás áthelyezésével felszabadul-e valaki (egy lépés mélységben), és ha igen, áthelyezi. Napközben csak a legalább 30 perc múlva kezdődő részt mozgathatja; zárolt vagy elkezdett részhez nem nyúl. A naplóban külön ok.
- **TRN nap csak munkanapra** kerül (általános munkarend), a már lejárt jogosításnál is.
- **A lejárt jogosítások TRN napjai szétosztva:** egy napon legfeljebb 6 ember (helyőrző) legyen TRN napon; a legrégebben lejárt kerül előre.
- **Szabadság:** a dolgozó visszavonhatja a kérését, amíg nincs elbírálva; a jóváhagyottat csak a tervező változtathatja meg.
- **„Task megnyitása” link:** ne látszódjon annak, aki a taskot nem nyithatja meg.

## Lépésterv

1. Compose-fájl a helyi teszt módhoz, Ikarus-frissítés konténerben, mentés a külön merevlemezre, frissítő parancs. Próba a fejlesztői gépen, üres adatbázissal és kitalált járatlistával; az üres rendszerben a Ryanair létrejön, és a járatai taskot kapnak.
2. README: „Szerver a saját laptopon” fejezet (Windows-beállítások, telepítés, első feltöltés, frissítés, mentés, visszaállítás, átköltöztetés, Tailscale).
3. Telepítés az ASUS-ra a README szerint, a projekt gazdájával együtt; a folyamatos frissítés első próbája a valós forrással.
4. Finomítások (fent).
5. Egy hét futás után: a kiosztatlan részek, a lefedettség, a hiányzó órák és a hibák áttekintése; STATUS.md.
