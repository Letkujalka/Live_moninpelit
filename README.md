# Live-moninpelit

Selaimessa toimivia paikallisia moninpelejä vanhojen DOS-klassikoiden hengessä.
2–4 pelaajaa, yksi näyttö: 1–2 näppäimistöllä ja 1–3 PS4/PS5-ohjaimilla.

## Pelaa

**https://letkujalka.github.io/Live_moninpelit/**

Peli toimii myös ilman verkkoa: lataa repo ja avaa `index.html` selaimessa (Chrome, Edge tai Firefox). Asennusta, palvelinta tai verkkoa ei tarvita.
Aja ensin **Ohjaintesti**.

| | Näppäimistö 1 | Näppäimistö 2 | PS4/PS5 |
|---|---|---|---|
| Suunta | nuolet | WASD | vasen tatti / ristiohjain |
| A (hyväksy, liity) | Enter | E | X |
| B (poistu) | - | Q | ympyrä |
| C (pelin oma) | Enter | Q | neliö |
| D (pelin oma) | välilyönti | E | kolmio |
| Start | askelpalautin | sarkain | Options |

Pelit päättävät itse, mitä napit tekevät.

## Pelit

**Liukas&Luikas**: luisuva ajopeli 1–4 pelaajalle, 12 rataa, kuusi erilaista autoa, valmiita turnauksia ja oma rataeditori.

| | Nuolet | WASD | PS4/PS5 |
|---|---|---|---|
| Kaasu | ylös | W | R2 tai X |
| Jarru / peruutus | alas | S | L2 tai neliö |
| Käsijarru | Enter | Q | ympyrä tai R1 |
| Ase | välilyönti | E | L1 tai kolmio |
| Tauko | askelpalautin | sarkain | Options |

Aseet kerätään laatikoista: kanuuna, konekivääri, limapommi, öljyläikkä, turbo ja puskurit. Auton päällä näkyy, mikä ase on käytössä. Aseet voi kytkeä pois kisan valinnassa.

Näppäimistön näppäimet voi vaihtaa: paina pelissä N.

F = koko näyttö, M = äänet, T = ajotuntuman säädöt, L = tulostaulu ja nimet.

## Rakenne

- `index.html`: pelivalikko
- `ohjaintesti.html`: laitteiden tarkistus
- `shared/`: pelien yhteinen koodi, `input.js` lukee kaikki ohjaimet
- `games/<peli>/`: yksi kansio per peli
- `docs/`: suunnitelmat ja avoimet kysymykset ([Liukas&Luikas](docs/liukas-luikas.md))
- `tests/`: `npm test` (Node 22, ei riippuvuuksia)

## Julkaisu

`.github/workflows/pages.yml` julkaisee sivun GitHub Pagesiin aina, kun oletushaaraan pusketaan
ja testit menevät läpi. Repon asetuksissa *Settings → Pages → Source* pitää olla **GitHub Actions**.

## Tulostaulu

Parhaat kierrosajat tallentuvat Google Sheetsiin. Käyttöönotto ja toiminta: [docs/tulostaulu.md](docs/tulostaulu.md).

## Ohjaimista

- Bluetooth tai USB. Selain näyttää ohjaimen vasta, kun siitä painetaan nappia.
- Jos sama ohjain näkyy kahdesti, sulje Steam ja DS4Windows.
- Jos napit ovat väärin, vaihda Chromeen tai Edgeen.
