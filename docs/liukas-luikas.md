# Liukas&Luikas

Ylhäältä kuvattu luisuva ajopeli. Esikuva: Slicks 'n Slide.

## Päätökset

- Koko rata yhdellä ruudulla
- Aseet kerätään radalta. Ne voi kytkeä pois kisan valinnassa
- Aloitusnäkymässä valitaan valmis kisa tai omat radat, kierrokset ja aseet; oletuksena neljän radan turnaus, pisteet 10/7/4/2, turnauksen johtaja lähtee viimeisenä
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

## Vire (kokeiluversio)

Pitkä luisu kaasu pohjassa kerää virettä, joka nostaa huippunopeutta ja kiihtyvyyttä enintään 25 %.

- Virettä kertyy, kun sama luisu on kestänyt 0,3 s ja kulma on yli 6 astetta. Täyteen menee 0,8 s.
  Suunnan vaihto aloittaa ajan alusta, joten rattia nykimällä ei saa virettä.
- Suoraan ajaessa vire hiipuu 2,5 sekunnissa (Kilpurilla nopeammin).
- Esteeseen osuessa ja pyörähtäessä se katoaa heti.
- Vire toimii samoin myös radan ulkopuolella, mutta nurmi, lumi ja hiekka hidastavat autoa entiseen tapaan.
- Savu ja pakoputken liekki näyttävät määrän: keltainen, oranssi, täytenä sininen. Moottorin ääni nousee.
- Turbon aikana vire ei anna lisää vauhtia.

Säätimet ovat T-paneelissa nimellä *Vire*. Arvo *Vire: voima* 0 poistaa mekaniikan käytöstä.

## Radat

| Rata | Alusta | Kierroksia | Luonne |
|---|---|---|---|
| Kotirata | asfaltti, nurmi | 5 | monipuolinen perusrata |
| Aavikkorata | asfaltti, aavikko | 5 | leveä ja nopea |
| Talvirata | asfaltti, lumi, jäälaikkuja | 4 | pitkä serpentiini, jää on hyvin liukas |
| Metsärata | soratie, nurmi | 4 | kapea ja mutkikas, pito heikompi |
| Hyppyrirata | soratie, aavikko | 5 | kolme hyppyriä, joista kahden takana hiekkakuoppa |
| Kahdeksikko | asfaltti, nurmi | 5 | rata risteää sillalla, hyppyristä pääsee sillan yli |
| Kumpupelto | soratie, nurmi | 5 | leveä, pyöreitä hyppyreitä |
| Järvenjää | asfaltti, lumi, jäätä | 4 | leveitä kaaria jäällä |
| Kaksoissolmu | asfaltti, aavikko | 4 | kapea, kaksi siltaa |
| Sorakuoppa | soratie, aavikko | 4 | neulansilmiä ja kuoppia |
| Mikrorata | asfaltti, nurmi | 8 | lyhyt ja tiukka |
| Kiitotie | asfaltti, nurmi | 5 | pitkät suorat ja pitkät hypyt |

Kuusi ensimmäistä ovat `track.js`:ssä ja loput `tracks.js`:ssä rataeditorin muodossa. Valmiit kisat ovat
`LL.PRESETS`-listassa (`config.js`).

**Oletusradan vaihto:** kopioi rata editorissa, muokkaa ja ota jakolinkki. Linkin koodi puretaan `LL.decodeTrack`illa
ja tallennetaan `tracks.js`:ään. Tulostaulun tunnus vaihtuu sisällön mukana, joten taulu alkaa tyhjästä.

## Hyppyrit

- Hypyn pituus kasvaa vauhdin neliössä: huippunopeudesta noin 190 pikseliä, 200:n vauhdista 70.
- Ilmassa auto suurenee. Sitä voi kääntää hieman hitaammin kuin maassa, mutta lentosuunta ei muutu, joten vinossa laskeutuva auto
  lähtee luisuun. Kaasu ja jarru eivät toimi. Vire säilyy. Säädin on *Hyppyrit: kääntö ilmassa*.
- Ilmassa oleva lentää autojen, ammusten, läikkien, laatikoiden ja rengasvallien yli, mutta ei puun.
- Väärään suuntaan hyppyri ei tee mitään.
- Säädin *Hyppyrit: voima* on T-paneelissa.

## Sillat

- Silta syntyy itsestään, kun radan keskilinja risteää itsensä kanssa. `bridges` kertoo, kumpi
  ohitus menee yli. Risteyksen pitää olla melko kohtisuora ja suorilla osuuksilla (testit tarkistavat ajettavuuden).
- Eri tasoilla olevat autot, ammukset, läikät ja laatikot eivät osu toisiinsa. Limapallo putoaa taivaalta, joten se jää kannelle.
- Sillan alla oleva auto näkyy katkoviivana.
- Hypyllä pääsee kannelle tai koko sillan yli, jos on tarpeeksi korkealla sillan reunalla. Kannelle jäänyt
  voi ajaa kaiteen yli alas. Luiskasta tulleen kaiteet pitävät sillalla.

## Rataeditori

Aulan linkki *Rataeditori*. Muutokset tallentuvat heti selaimen muistiin, ja omat radat näkyvät aulassa
turnauksen ratojen jälkeen merkinnällä *(oma)*.

- **Jakolinkki** sisältää koko radan (`#rata=…`), joten palvelinta ei tarvita. Avattu rata tallentuu omiin ratoihin.
- **Checkpointit** (`checkpoints: [[x1, y1, x2, y2]]`) ovat vapaita viivoja. Auton pitää koskettaa niitä listan järjestyksessä mistä suunnasta tahansa; muuten saa oikaista. Checkpointin ja maalin voi ylittää myös ilmassa, jolloin viiva on 40 pikseliä pidempi molemmista päistä. Tyhjä lista = oletus: enintään neljä, kierroksen jyrkimmissä mutkissa. Valmiit radat käyttävät yhä `gates`-portteja, jotta niiden ennätykset pysyvät vertailukelpoisina.
- **Pyöreä hyppyri** (`domes: [[x, y, säde]]`) heittää auton tulosuuntaan, tuli se mistä suunnasta tahansa.
- **Tulostaulu:** radan tunnus (`oma-…`) lasketaan radan sisällöstä. Saman linkin saaneet ajavat samalle taululle, nimen vaihto ei muuta mitään, ja muokattu rata aloittaa tyhjältä taululta. Jos radassa on virheitä, aikoja ei lähetetä.
- **Tarkistus** (`LL.checkTrack`) etsii ajettavuutta haittaavat kohdat, ja jaettaessa testikuski ajaa kierroksen. Virheellistä rataa voi kokeilla mutta ei jakaa.
- **Kenttägalleria** (`gallery.js`): editorista lähetetyt ja taulukossa hyväksytyt radat. Ohjeet hyväksyntään: [tulostaulu.md](tulostaulu.md).
- **Linkin sisältöön ei luoteta:** `LL.decodeTrack` rajaa kaikki arvot (`LL.TRACK_LIMITS`). Jos muoto muuttuu, kasvata `VERSION`-numeroa ja pidä vanhan version purku mukana, jotta jaetut linkit toimivat.

## Autot

| Auto | Vahvuus | Heikkous |
|---|---|---|
| Perusauto | tasainen kaikessa | ei loista missään |
| Kilpuri | suurin huippunopeus | kiihtyy hitaasti, kevyehkö, vire hiipuu pian |
| Rallikissa | hyvä pito; nurmi, lumi, jää ja sora haittaavat vähemmän | hieman pienempi huippunopeus |
| Möhkö | painava, tönii muita ja kestää osumia | kääntyy ja kiihtyy hitaammin |
| Kirppu | kiihtyy ja kääntyy nopeimmin | hyvin kevyt, lentää osumista |
| Liukuri | luisuu herkimmin, joten virettä on helppo kerätä | vähän pitoa |

Auto valitaan aulassa, ja sen voi vaihtaa ratojen välissä. Usea pelaaja saa valita saman.
Puhtaalla radalla autojen kierrosajat on tasattu muutaman prosentin sisään testikuskilla.

## Aseet

| Ase | Panoksia | Vaikutus |
|---|---|---|
| Kanuuna | 2 x 3 | kolme ammusta viuhkana, osuma pyörittää ja pysäyttää, pieni rekyyli |
| Konekivääri | 36 | leveä luotisuihku pohjassa pitäen, osumat hidastavat ja heiluttavat |
| Limapommi | 1 | lentää sitä kauemmas, mitä kovempaa ajaa; vihreä ympyrä näyttää putoamispaikan ennen heittoa, tahmea lammikko hidastaa muita 7 s |
| Öljyläikkä | 1 | jää taakse ja pyörittää, kestää kolme osumaa tai 14 s |
| Turbo | 1 | 1,5 s lisävauhtia |
| Puskurit | 3 | toimivat itsestään: törmäyksessä toinen auto lentää; katoavat 5 sekunnissa |

Ase näkyy auton päällä koko ajan. Konekiväärillä ja limapommilla on tähtäin.

Autot eivät hajoa. Kanuunan, öljyn ja puskurien osuman jälkeen on hetken suoja uudelta pyöritykseltä.

**Laatikot** (`LL.ITEMS`): keltaisia on kolmessa vakiopaikassa, ja niistä kuka tahansa saa aseen.
Oransseja syntyy aivan kärjen taakse 3 s välein, enintään kolme kerrallaan ja vain, jos joku on
vielä niiden takana. Ne katoavat ennen kuin kärki ehtii uudelle kierrokselle. Kantaja ei
voi kerätä toista asetta.

**Kärjessä** on se, joka on edennyt radalla pisimmälle. Säädin *Aseet: kärjen tyhjät %*
(oletus 30) määrää, kuinka usein kärjen laatikko on tyhjä. Se koskee kärkeä vasta, kun
etumatkaa on yli 60 pikseliä eli reilut kaksi autonmittaa.

## Laajentaminen

- **Auto:** uusi rivi `LL.CARS`-listaan (`config.js`) ja kori `BODIES`-listaan (`render.js`). `tune` on kertoimia perusarvoille. Auto tulee valikkoon itsestään, ja aulan pylväät lasketaan arvoista.
- **Ase:** arvot ja kuvake `LL.WEAPONS`-listaan (`config.js`), käyttäytyminen `fire`-listaan ja ulkonäkö `mounts`-listaan (`weapons.js`). Ammukset, lammikot ja muut kappaleet ovat `race.entities`-listassa.
- **Rata:** uusi kohta `LL.TRACKS`-listaan (`track.js`): alustat, leveys, keskilinjan pisteet, hiekat, jäät, hyppyrit (`jumps`), sillat (`bridges`), kuopat (`pits`), vallit ja puut. `npm test` tarkistaa jokaisen radan: se mahtuu ruudulle, ei mene itsensä päälle, esteet eivät ole tiellä ja kuski pääsee maaliin.
- **Alusta:** arvot `LL.SURFACES`-listaan (`config.js`) ja väri `GROUND`-listaan (`render.js`).

## Tiedostot

`config.js` arvot · `track.js` rata · `physics.js` auto ja törmäykset · `weapons.js` aseet ja laatikot · `race.js` kisan kulku ·
`controls.js` napit · `keys.js` näppäinten vaihto · `render.js` piirto · `ui.js` ruudut · `audio.js` äänet · `tuning.js` säätöpaneeli · `online.js` yhteys tulostauluun · `board.js` tulostaulu ja nimet · `trackfile.js` omat radat, jakokoodi ja tarkistus · `editor.js` rataeditori · `gallery.js` kenttägalleria · `tracks.js` lisää valmiita ratoja · `menu.js` aloitusnäkymä · `main.js` pelin runko

`config`, `track`, `physics`, `weapons`, `race` ja `controls` eivät tarvitse selainta, joten ne testataan Nodella.

## Seuraavaksi

1. Tuntuman hiominen oikeiden pelaajien kanssa
2. Aseiden tasapaino ja kärjen tyhjien laatikoiden prosentti
3. Myöhemmin: kausi ja virittely, tekoälyautot, jaettu ruutu isoille radoille
