# Live-moninpelit

Paikallisia moninpelejä selaimeen, yksi näyttö, 2–4 pelaajaa. Testit: `npm test`.

- Pelien pitää toimia avaamalla HTML-tiedosto suoraan (`file://`): ei ES-moduuleja, CDN-latauksia eikä käännösvaihetta.
- Verkkoa käyttää vain pelin `online.js` (tulostaulu), ja pelin pitää toimia kokonaan ilman yhteyttä. Salaisuuksia ei koodiin: repo ja sivu ovat julkisia.
- Jos muutat ajotuntuman, autojen, aseiden, laatikoiden tai ratojen oletuksia, kasvata `LL.ONLINE.rules`-numeroa.
- Sama koodi julkaistaan GitHub Pagesiin alikansioon: käytä vain suhteellisia polkuja. Uusi kansio tai tiedosto juuressa pitää lisätä `.github/workflows/pages.yml`:n kopiointiin.
- Ohjaimet luetaan vain `shared/input.js`:n kautta. Peli ei saa olettaa, millä laitteella pelaaja pelaa.
- Näppäimistön näppäimet ovat pelaajan vaihdettavissa: näytä ne `input.keyboards[i].names`-nimillä, älä kirjoita niitä tekstiin.
- Älä käytä Ctrl-, Alt- tai Shift-näppäimiä peliohjaukseen.
- Peli menee tauolle, jos pelaajan ohjain irtoaa.
- Simulaatio kiinteällä aika-askeleella, jotta näytön virkistystaajuus ei muuta pelattavuutta.
- `shared/`-kansioon siirretään koodia vasta, kun toinen peli tarvitsee sitä.
- Grafiikka ja äänet tehdään itse; alkuperäisten pelien nimiä, ratoja tai tiedostoja ei kopioida.
- Käyttöliittymä ja dokumentit suomeksi, tunnisteet koodissa englanniksi.
