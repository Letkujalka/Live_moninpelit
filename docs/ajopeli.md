# Ajopeli: suunnitelma

Esikuva: Slicks 'n Slide. Ylhäältä kuvattu ajopeli, pienet autot ja luisuva ajotuntuma.
Tila: luonnos. Oletukset ovat voimassa, kunnes ne muutetaan.

## Avoimet kysymykset

| # | Kysymys | Oletus |
|---|---|---|
| 1 | Koko rata ruudulla vai jaettu ruutu? | Koko rata ruudulla |
| 2 | Pelkkä ajaminen vai myös aseet? | Ensin pelkkä ajaminen |
| 3 | Yksittäiset kisat vai kausi, rahaa ja autojen virittelyä? | Ensin yksittäiset kisat ja pistesarja |
| 4 | Tekoälyautot? | Ei ensimmäiseen versioon |
| 5 | Ulkoasu: pikseligrafiikka vai sileä? | Pikselihenkinen, piirretään koodilla |
| 6 | Ratojen tekeminen: valmiit vai editori? | Muutama valmis, editori myöhemmin |
| 7 | Törmäykset: tönäisy vai vaurio? | Tönäisy |

## Ensimmäinen versio

- 2–4 pelaajaa, liittyminen A-napilla, väri paikan mukaan
- 1 rata, 5 kierrosta, lähtövalot, kierroslaskenta, tulokset ja uusinta
- Kaasu, jarru/peruutus, ohjaus ja luisu; asfaltti ja hidastava nurmi
- Autojen väliset törmäykset ja seinät
- Tauko Startista ja ohjaimen irrotessa

Valmis, kun neljä ihmistä haluaa ajaa uusinnan. Ajotuntuma viritetään ennen lisäsisältöä.

## Ohjaus

| | Näppäimistö | Ohjain |
|---|---|---|
| Kaasu | ylös | R2 tai X |
| Jarru/peruutus | alas | L2 tai neliö |
| Ohjaus | vasen/oikea | vasen tatti tai ristiohjain |
| Käsijarru (myöhemmin ase) | A | ympyrä |

Näppäimistön ohjaus on päällä/pois, ohjaimen portaaton. Näppäimistölle tarvitaan
ohjauksen pehmennys, jotta kumpikaan ei ole selvästi parempi.

## Tekniikka

- Canvas 2D, looginen koko 1280×720, skaalataan ruudulle
- Fysiikka 120 Hz kiinteällä askeleella: nopeus jaetaan auton suuntaiseen ja sivuttaiseen osaan, sivupito riippuu alustasta
- Rata on dataa: keskilinja ja leveys, tarkistuspisteet, lähtöruudut. Sama muoto kelpaa myöhemmin editorille
- Kierros hyväksytään vain, kun tarkistuspisteet on ajettu järjestyksessä
- Piirto ottaa kameran parametrina, joten jaettu ruutu voidaan lisätä myöhemmin

## Myöhemmin

Lisää ratoja ja alustoja (jää, öljy, hyppyrit), aseet, kausi ja virittely, tekoälyautot, rataeditori, jaettu ruutu isoille radoille.

## Riskit

- Näppäimistö hukkaa painalluksia, kun kaksi pelaa: tarkista ohjaintestillä
- Neljä Bluetooth-ohjainta samassa sovittimessa voi viivästyä tai pätkiä: kokeile USB:tä
- Ajotuntuma syntyy kokeilemalla, joten vakiot pidetään yhdessä paikassa
