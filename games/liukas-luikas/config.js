// Liukas&Luikas: kaikki säädettävä on tässä tiedostossa.
// Mitat ovat pelimaailman pikseleitä (rata on 1280 x 720) ja aika sekunteja.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};

  // Ajotuntuma. Samat rivit muodostavat pelin säätöpaneelin (T-näppäin).
  LL.TUNING = [
    // avain, oletus, min, max, askel, nimi, selitys
    ['topSpeed', 330, 150, 600, 5, 'Huippunopeus', 'Nopeus asfaltilla'],
    ['engine', 300, 80, 800, 10, 'Kiihtyvyys', 'Moottorin voima'],
    ['brake', 520, 100, 1200, 10, 'Jarrut', 'Jarrutusvoima'],
    ['reverseSpeed', 110, 40, 250, 5, 'Peruutusnopeus', ''],
    ['coast', 70, 0, 400, 5, 'Moottorijarrutus', 'Hidastuvuus ilman kaasua'],
    ['grip', 680, 100, 1500, 10, 'Pito', 'Pienempi arvo = enemmän luisua'],
    ['gripSharpness', 7, 1, 25, 0.5, 'Pidon terävyys', 'Kuinka nopeasti luisu loppuu'],
    ['slideCarry', 0.8, 0, 1, 0.05, 'Vauhti luisussa', '1 = luisu ei syö vauhtia, 0 = syö paljon'],
    ['turnRate', 4.7, 1, 8, 0.1, 'Kääntyvyys', 'Kääntymisnopeus'],
    ['highSpeedSteer', 0.25, 0, 0.8, 0.05, 'Vakaus vauhdissa', 'Paljonko ohjaus jäykistyy huippunopeudessa'],
    ['turnResponse', 12, 2, 30, 1, 'Ohjauksen herkkyys', 'Kuinka nopeasti auto vastaa rattiin'],
    ['steerSpeed', 8, 1, 20, 0.5, 'Ratin nopeus', 'Pehmentää näppäimistön ohjausta'],
    // Vire: pitkä luisu nostaa huippunopeutta (physics.js: stepHeat)
    ['heatBoost', 0.25, 0, 0.6, 0.01, 'Vire: voima', 'Täyden vireen lisä huippunopeuteen, 0 = pois'],
    ['heatCharge', 0.8, 0.2, 4, 0.1, 'Vire: kertyminen', 'Sekunteja luisua tyhjästä täyteen'],
    ['heatFade', 2.5, 0.3, 8, 0.1, 'Vire: hiipuminen', 'Sekunteja täydestä tyhjään suoraan ajaessa'],
    ['heatHold', 0.3, 0, 1, 0.05, 'Vire: luisun kesto', 'Näin kauan samaan suuntaan, ennen kuin virettä kertyy'],
    ['heatAngle', 6, 3, 45, 1, 'Vire: luisun jyrkkyys', 'Pienin luisukulma asteina'],
    ['handbrakeGrip', 0.35, 0.05, 1, 0.05, 'Käsijarrun pito', 'Pidosta jäljellä käsijarrulla'],
    ['handbrakeTurn', 1.3, 1, 2.5, 0.05, 'Käsijarrun kääntö', 'Kääntyvyyden kerroin käsijarrulla'],
    ['jumpPower', 1, 0.3, 2, 0.05, 'Hyppyrit: voima', 'Hypyn pituus; myös vauhti pidentää hyppyä'],
    ['airTurn', 0.75, 0, 1.5, 0.05, 'Hyppyrit: kääntö ilmassa', 'Kääntyvyyden kerroin hypyssä, 0 = ei käänny'],
    ['bounce', 0.35, 0, 1, 0.05, 'Kimmoisuus', 'Törmäysten kimmoisuus'],
    ['bumpSpin', 0.2, 0, 2, 0.05, 'Törmäyspyöritys', 'Kuinka paljon tönäisy kääntää autoa'],
  ].map(([key, value, min, max, step, label, help]) => ({ key, value, min, max, step, label, help }));
  LL.PHYSICS = Object.fromEntries(LL.TUNING.map((t) => [t.key, t.value]));

  // Kertoimia. slowdown: kuinka nopeasti (1/s) ylinopeus karisee alustalla.
  // road: ajorataa (vinkuu luisussa), loose: pöllyää ja jättää jäljet aina, dust: pölyn väri.
  LL.SURFACES = {
    asphalt: { label: 'Asfaltti', grip: 1, speed: 1, slowdown: 2, road: true, dust: '225,225,230' },
    gravel: { label: 'Soratie', grip: 0.78, speed: 0.95, slowdown: 2, road: true, loose: true, dust: '170,140,100' },
    ice: { label: 'Jää', grip: 0.3, speed: 1, slowdown: 1, road: true, dust: '235,245,255' },
    grass: { label: 'Nurmi', grip: 0.6, speed: 0.66, slowdown: 1.6, loose: true, dust: '96,84,48' },
    desert: { label: 'Aavikko', grip: 0.6, speed: 0.66, slowdown: 1.6, loose: true, dust: '205,165,110' },
    snow: { label: 'Lumi', grip: 0.55, speed: 0.62, slowdown: 1.8, loose: true, dust: '250,252,255' },
    sand: { label: 'Hiekka', grip: 0.5, speed: 0.52, slowdown: 2.4, loose: true, dust: '222,194,135' },
  };

  // Uusi auto = uusi rivi, ja ulkonäkö render.js:n BODIES-listaan.
  // tune: kertoimia PHYSICS-arvoille. mass: painava tönii muita ja kestää osumia.
  // offroad: 0..1, kuinka suuren osan huonon alustan haitasta auto välttää.
  LL.CARS = {
    perus: { name: 'Perusauto', info: 'Tasainen kaikessa', mass: 1, offroad: 0, tune: {} },
    kilpuri: { name: 'Kilpuri', info: 'Nopein, vire hiipuu pian', mass: 0.85, offroad: 0,
      tune: { topSpeed: 1.09, engine: 0.78, heatFade: 0.7 } },
    ralli: { name: 'Rallikissa', info: 'Pitää lumella ja nurmella', mass: 1, offroad: 0.45,
      tune: { topSpeed: 0.97, grip: 1.15 } },
    mohko: { name: 'Möhkö', info: 'Painava töniä, laiska kääntyä', mass: 1.7, offroad: 0.15,
      tune: { engine: 0.93, turnRate: 0.9 } },
    kirppu: { name: 'Kirppu', info: 'Ketterä, mutta lentää osumista', mass: 0.6, offroad: 0,
      tune: { topSpeed: 0.95, engine: 1.3, turnRate: 1.12 } },
    liukuri: { name: 'Liukuri', info: 'Luisuu herkästi, virittyy helposti', mass: 0.95, offroad: 0,
      tune: { grip: 0.8, slideCarry: 1.06, turnRate: 1.08 } },
  };

  // Aseet. Yhteiset kentät: ammo = panokset, weight = yleisyys laatikoissa,
  // interval = sarjatulen väli (ilman sitä yksi painallus on yksi laukaus),
  // passive = vaikuttaa ilman laukaisua, holdTime = s, jonka jälkeen ase katoaa,
  // icon = 8x8 kuva (kirjaimet: LL.ICON_COLORS). Käyttäytyminen on weapons.js:ssä.
  LL.ICON_COLORS = { k: '#1b1b22', w: '#ffffff', g: '#5fbf24', s: '#7a7a88', y: '#ffd23f', o: '#ff8c1a', r: '#e8413c' };
  LL.WEAPONS = {
    kanuuna: { name: 'Kanuuna', ammo: 2, weight: 1,
      speed: 420, life: 1.6, radius: 6, balls: 3, fan: 0.13, recoil: 40, keepSpeed: 0.3, push: 90, spin: 10, safe: 1.5,
      icon: ['..kkkk..', '.kkkkkk.', 'kkwwkkkk', 'kkwkkkkk', 'kkkkkkkk', 'kkkkkkkk', '.kkkkkk.', '..kkkk..'] },
    konekivaari: { name: 'Konekivääri', ammo: 36, weight: 1, interval: 0.055,
      speed: 560, life: 0.6, radius: 3, spread: 0.22, keepSpeed: 0.86, spin: 1.6,
      icon: ['........', 'ssssssss', 'kkkkkkkk', 'kkkkkkkk', '..kk.yy.', '.kk..yy.', '.kk.....', '........'] },
    limapommi: { name: 'Limapommi', ammo: 1, weight: 1,
      range: 110, speedRange: 0.45, flight: 0.6, // kantama = range + speedRange * nopeus
      radius: 38, life: 7, sticky: 0.5, slow: 0.35, slowdown: 5,
      icon: ['...kk...', '..gggg..', '.gwgggg.', 'gwgggggg', 'gggggggg', 'gggggggg', '.gg.ggg.', '.g...g..'] },
    oljy: { name: 'Öljyläikkä', ammo: 1, weight: 1,
      radius: 20, life: 14, uses: 3, slippery: 0.9, grip: 0.15, spin: 8, safe: 2,
      icon: ['...k....', '..kkk...', '..kkk...', '.kkkkk..', 'kkwkkkk.', 'kkwkkkk.', '.kkkkk..', '..kkk...'] },
    turbo: { name: 'Turbo', ammo: 1, weight: 1,
      duration: 1.5, topSpeed: 1.4, engine: 2.2,
      icon: ['r...r...', 'rr..rr..', 'orr.orr.', 'yorryorr', 'yorryorr', 'orr.orr.', 'rr..rr..', 'r...r...'] },
    puskurit: { name: 'Puskurit', ammo: 3, weight: 1, passive: true, holdTime: 5,
      push: 270, flight: 0.5, spin: 5, safe: 1.5,
      icon: ['yy....yy', 'ks....sk', 'ksrrrrsk', 'ksrrrrsk', 'ksrrrrsk', 'ksrrrrsk', 'ks....sk', 'yy....yy'] },
  };

  // Aselaatikot
  LL.ITEMS = {
    spots: [0.2, 0.5, 0.8], // vakiopaikat radalla (osuus kierroksesta)
    respawn: 5, // s, kunnes tyhjennetty vakiopaikka täyttyy
    catchUpInterval: 3, // s kärjen perään syntyvien laatikoiden välissä
    catchUpDistance: 35, // näin kauas kärjen taakse (auton pituus on 26)
    catchUpMax: 3, // enintään näin monta kerrallaan
    catchUpLife: 9, // s, lyhyempi kuin kierrosaika
    leaderBlock: 30, // %, jolla kärjessä ajavan laatikko on tyhjä
    leaderGap: 60, // etumatka, josta alkaen edellinen koskee kärkeä
  };

  LL.RACE = {
    laps: 5, // radalla voi olla oma kierrosmäärä (LL.TRACKS: laps)
    points: [10, 7, 4, 2],
    finishTimeout: 20, // s ensimmäisen maaliintulosta
  };

  // Aloitusnäkymän valmiit kisat. tracks: ratojen key- tai id-tunnukset, random: näin monta arvottua, all: kaikki.
  LL.PRESETS = [
    { name: 'Pikaturnaus', info: '4 perusrataa', tracks: ['koti', 'aavikko', 'talvi', 'metsa'] },
    { name: 'Hypyt ja sillat', info: '5 rataa', tracks: ['hyppy', 'kahdeksikko', 'kumpu', 'solmu', 'kiito'] },
    { name: 'Lumi ja sora', info: '4 liukasta rataa', tracks: ['talvi', 'metsa', 'jarvi', 'sorakuoppa'] },
    { name: 'Arvottu turnaus', info: '4 rataa, paina uudestaan: uusi arvonta', random: 4 },
    { name: 'Kaikki radat', info: 'pitkä turnaus', all: true },
  ];

  // Tulostaulu (docs/tulostaulu.md). Tyhjä url = pois käytöstä.
  // Kasvata rules-numeroa, kun ajotuntuma, autot tai radat muuttuvat niin,
  // etteivät vanhat ajat ole enää vertailukelpoisia: taulu alkaa silloin tyhjästä.
  LL.ONLINE = {
    url: 'https://script.google.com/macros/s/AKfycbxmxE7OqzLa-T8Sod70cxhjullWBxYQxnGjt135RS_YhqvG9wTGguEsDwUX1QcasOGj/exec',
    rules: 5,
  };

  LL.PLAYER_COLORS = [
    { name: 'Punainen', main: '#e8413c', dark: '#8f1f24', light: '#ff8a7a' },
    { name: 'Sininen', main: '#3c8ce8', dark: '#1d4a8f', light: '#8cc4ff' },
    { name: 'Vihreä', main: '#45c25a', dark: '#1f7035', light: '#9af09a' },
    { name: 'Keltainen', main: '#f5c52c', dark: '#96700f', light: '#fff09a' },
  ];
})(globalThis);
