# Live-moninpelit

Selaimessa toimivia paikallisia moninpelejä vanhojen DOS-klassikoiden hengessä.
2–4 pelaajaa, yksi näyttö: 1–2 näppäimistöllä ja 1–3 PS4/PS5-ohjaimilla.

## Käynnistys

Avaa `index.html` Chromessa tai Edgessä. Asennusta, palvelinta tai verkkoa ei tarvita.
Aja ensin **Ohjaintesti**.

| | Näppäimistö 1 | Näppäimistö 2 | PS4/PS5 |
|---|---|---|---|
| Suunta | nuolet | WASD | vasen tatti / ristiohjain |
| A (liity) | Enter | välilyönti | X |
| B (poistu) | - | Q | ympyrä |
| Start | askelpalautin | sarkain | Options |

Pelit päättävät itse, mitä napit tekevät.

## Rakenne

- `index.html`: pelivalikko
- `ohjaintesti.html`: laitteiden tarkistus
- `shared/`: pelien yhteinen koodi, `input.js` lukee kaikki ohjaimet
- `games/<peli>/`: yksi kansio per peli
- `docs/`: suunnitelmat ja avoimet kysymykset ([ajopeli](docs/ajopeli.md))
- `tests/`: `npm test` (Node 22, ei riippuvuuksia)

## Ohjaimista

- Bluetooth tai USB. Selain näyttää ohjaimen vasta, kun siitä painetaan nappia.
- Jos sama ohjain näkyy kahdesti, sulje Steam ja DS4Windows.
- Jos napit ovat väärin, vaihda Chromeen tai Edgeen.
