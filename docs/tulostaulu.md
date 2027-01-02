# Tulostaulu Google Sheetsiin

Tee tämä kerran. Aikaa menee noin 10 minuuttia.

## 1. Luo taulukko

1. Kirjaudu **henkilökohtaisella** Google-tilillä. Työtili usein estää julkaisun kaikille.
   Jos selaimessa on monta tiliä yhtä aikaa, käytä yksityistä ikkunaa.
2. Avaa <https://sheets.new> ja anna taulukolle nimi, esim. *Liukas&Luikas tulostaulu*.
   Älä jaa taulukkoa kenellekään: peli ei tarvitse jakoa.

## 2. Lisää ohjelma

1. Valitse taulukon valikosta **Laajennukset → Apps Script**.
2. Poista editorista kaikki valmis teksti.
3. Avaa [server/tulostaulu.gs](https://raw.githubusercontent.com/Letkujalka/Live_moninpelit/main/server/tulostaulu.gs),
   kopioi koko sisältö ja liitä se editoriin.
4. Tallenna (levykkeen kuva tai Ctrl+S).

## 3. Aja setup

1. Valitse yläpalkin funktiolistasta **setup** ja paina **Suorita**.
2. Google pyytää lupaa: **Tarkista käyttöoikeudet** ja valitse tilisi.
3. Google varoittaa, ettei sovellusta ole vahvistettu. Se johtuu siitä, että ohjelma on omasi eikä
   Googlen tarkastama. Valitse **Lisäasetukset → Siirry projektiin** ja **Salli**.
   Ohjelma pyytää pääsyn vain tähän yhteen taulukkoon.
4. Taulukkoon ilmestyvät välilehdet **Ajat** ja **Radat**.

## 4. Julkaise

1. Paina **Ota käyttöön → Uusi käyttöönotto**.
2. Valitse rattaan kuvasta tyypiksi **Verkkosovellus**.
3. *Suorita käyttäjänä*: **Minä**.
4. *Kenellä on käyttöoikeus*: **Kaikki**. Älä valitse vaihtoehtoa "Kaikki, joilla on Google-tili".
5. Paina **Ota käyttöön** ja kopioi **verkkosovelluksen URL**. Sen lopussa on `/exec`.

Kokeile osoitetta selaimessa. Oikea vastaus on `{"ok":true,"times":[]}`.

## 5. Kytke peliin

Osoite kirjoitetaan tiedostoon `games/liukas-luikas/config.js` kohtaan `LL.ONLINE.url`.
Osoite ei ole salaisuus: se näkyy pelin koodissa joka tapauksessa.

## Miten se toimii

1. Pelaaja antaa aulassa nimen (L), enintään 10 merkkiä.
2. Kisan jälkeen peli lähettää jokaisen nimetyn pelaajan parhaan kierroksen. Mukaan kelpaavat vain
   kisat, joissa kaikki T-paneelin säädöt ovat oletuksilla. Aseita ja turboa saa käyttää.
3. Ohjelma tarkistaa nimen, radan ja sen, että aika on mahdollinen. Taulukkoon jää yksi rivi
   pelaajaa, autoa ja rataa kohden, ja vain parempi aika korvaa vanhan.
4. Peli näyttää sijan tulosruudussa ja koko taulun L-näppäimestä.
5. Ilman verkkoa peli toimii normaalisti. Lähettämättä jääneet ajat lähtevät seuraavalla kerralla.

## Ylläpito

- **Piilota aika:** kirjoita `x` sarakkeeseen *Piilota*. Rivin poistaminenkin käy, mutta silloin sama
  nimi voi palata. Muutos näkyy pelissä noin minuutissa.
- **Uusi rata:** lisää sen tunnus ja nopein mahdollinen kierros välilehdelle *Radat*.
- **Ajotuntuma tai aseet muuttuvat:** kasvata `LL.ONLINE.rules`-numeroa. Taulu alkaa tyhjästä, mutta vanhat
  rivit säilyvät taulukossa.
- **Ohjelma muuttuu:** liitä uusi koodi ja valitse **Ota käyttöön → Käyttöönottojen hallinta →
  muokkaa (kynä) → Versio: Uusi versio**. Näin osoite pysyy samana. "Uusi käyttöönotto" vaihtaisi sen.
- **Sulje tulostaulu:** arkistoi käyttöönotto samasta hallinnasta.

## Omat radat

Rataeditorilla tehty rata saa rivin **Radat**-välilehdelle, kun sen ensimmäinen aika tulee. Rivillä on tunnus (`oma-…`),
nopein hyväksytty kierros (aluksi 3 s) ja nimi. Voit nostaa aikarajaa tai siivota ratoja poistamalla rivin ja sen ajat.
Rivejä voi olla enintään 500, minkä jälkeen uusia ratoja ei lisätä.

## Kenttägalleria

1. Pelaaja painaa rataeditorissa **Lähetä galleriaan**. Rata ilmestyy taulukon **Galleria**-välilehdelle.
2. Klikkaa rivin linkkiä **Avaa pelissä** ja koeaja rata.
3. Rastita **Hyväksy**. Rata näkyy pelin kenttägalleriassa noin minuutissa. Rastin poistaminen piilottaa sen.

- Voit korjata nimen ja tekijän suoraan taulukkoon: peli näyttää taulukon tekstit, ei pelaajan radassa olevia.
- Hylkää rata jättämällä se rastittamatta tai poistamalla rivi. Poistetun radan voi lähettää uudestaan.
- Älä muuta sarakkeita *Tunnus* ja *Koodi*.
- Odottavia ratoja mahtuu 50 ja ratoja yhteensä 300. Täyteen galleriaan ei voi lähettää, ennen kuin käsittelet rivejä.

## Rajoitukset

- Peli pyörii pelaajan koneella, joten taitava huijari voi lähettää keksityn ajan. Mahdottomat ajat
  hylätään, muut voi piilottaa.
- Nimiä ei suojata salasanalla: kaksi samannimistä jakaa saman rivin.
- Ohjelma ottaa vastaan enintään 60 lähetystä minuutissa ja 5000 riviä.
- Google vastaa usein vasta sekunnin tai parin kuluttua.
