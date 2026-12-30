# Liukas&Luikas

Ylhäältä kuvattu luisuva ajopeli. Esikuva: Slicks 'n Slide.

## Päätökset

- Koko rata yhdellä ruudulla
- Ensin pelkkä ajaminen; aseet tulevat myöhemmin, ja niille on valmis paikka koodissa
- Yksittäinen sarja: 5 kisaa, 5 kierrosta, pisteet 10/7/4/2, sarjan johtaja lähtee viimeisenä
- Ei tekoälyautoja
- Pikselihenkinen ulkoasu, joka on terävä 2K- ja 4K-näytöillä
- Tärkeintä on tuntuma: sopivasti luisua, ja oikein ajoitettuna auto etenee sulavasti.
  Nurmi ja hiekka hidastavat, mutta eivät liikaa

## Ajotuntuman säätö

Paina pelissä **T**. Säädöt vaikuttavat heti, myös kesken ajon, ja jäävät selaimen muistiin.
Kopioi-napilla saa muutetut arvot talteen. Kun arvot tuntuvat hyviltä, ne siirretään
oletuksiksi tiedostoon `games/liukas-luikas/config.js`.

| Haluan | Säädä |
|---|---|
| enemmän luisua | Pito pienemmäksi |
| pidempiä, pehmeämpiä luisuja | Pidon terävyys pienemmäksi |
| luisun kantavan paremmin vauhtia | Vauhti luisussa suuremmaksi |
| rauhallisemman auton lapsille | Huippunopeus ja Kiihtyvyys pienemmiksi |
| nurmen hidastavan vähemmän | Nurmi: nopeus suuremmaksi |

## Laajentaminen

- **Auto:** uusi rivi `LL.CARS`-listaan (`config.js`). `tune` on kertoimia perusarvoille. Kun autoja on useita, aulassa voi valita. Kaikki käyttävät toistaiseksi samaa autokuvaa.
- **Ase:** uusi rivi `LL.WEAPONS`-listaan. `fire(race, car)` lisää kappaleen `race.entities`-listaan. Asenappi on jo luettu: kolmio/L1, - ja Q. Puuttuu: itse aseet ja se, mistä panoksia saa.
- **Rata:** uusi kohta `LL.TRACKS`-listaan (`track.js`): keskilinjan pisteet, leveys, hiekat, vallit ja puut. Ratavalinta puuttuu, peli käyttää ensimmäistä. Testit tarkistavat, etteivät esteet ole radalla.

## Tiedostot

`config.js` arvot · `track.js` rata · `physics.js` auto ja törmäykset · `race.js` kisan kulku ·
`controls.js` napit · `render.js` piirto · `ui.js` ruudut · `audio.js` äänet · `tuning.js` säätöpaneeli · `main.js` pelin runko

`config`, `track`, `physics`, `race` ja `controls` eivät tarvitse selainta, joten ne testataan Nodella.

## Seuraavaksi

1. Tuntuman hiominen oikeiden pelaajien kanssa
2. Aseet: ensimmäiset ehdokkaat öljyläikkä, turbo ja ammus
3. Lisää ratoja ja autoja
4. Myöhemmin: kausi ja virittely, tekoälyautot, rataeditori, jaettu ruutu isoille radoille
