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
    ['grip', 560, 100, 1500, 10, 'Pito', 'Pienempi arvo = enemmän luisua'],
    ['gripSharpness', 7, 1, 25, 0.5, 'Pidon terävyys', 'Kuinka nopeasti luisu loppuu'],
    ['slideCarry', 0.7, 0, 1, 0.05, 'Vauhti luisussa', '1 = luisu ei syö vauhtia, 0 = syö paljon'],
    ['turnRate', 3.7, 1, 8, 0.1, 'Kääntyvyys', 'Kääntymisnopeus'],
    ['highSpeedSteer', 0.25, 0, 0.8, 0.05, 'Vakaus vauhdissa', 'Paljonko ohjaus jäykistyy huippunopeudessa'],
    ['turnResponse', 11, 2, 30, 1, 'Ohjauksen herkkyys', 'Kuinka nopeasti auto vastaa rattiin'],
    ['steerSpeed', 6, 1, 20, 0.5, 'Ratin nopeus', 'Pehmentää näppäimistön ohjausta'],
    ['handbrakeGrip', 0.35, 0.05, 1, 0.05, 'Käsijarrun pito', 'Pidosta jäljellä käsijarrulla'],
    ['handbrakeTurn', 1.3, 1, 2.5, 0.05, 'Käsijarrun kääntö', 'Kääntyvyyden kerroin käsijarrulla'],
    ['bounce', 0.35, 0, 1, 0.05, 'Kimmoisuus', 'Törmäysten kimmoisuus'],
    ['bumpSpin', 0.5, 0, 2, 0.05, 'Törmäyspyöritys', 'Kuinka paljon tönäisy kääntää autoa'],
  ].map(([key, value, min, max, step, label, help]) => ({ key, value, min, max, step, label, help }));
  LL.PHYSICS = Object.fromEntries(LL.TUNING.map((t) => [t.key, t.value]));

  // Kertoimia. slowdown: kuinka nopeasti (1/s) ylinopeus karisee alustalla.
  LL.SURFACES = {
    asphalt: { label: 'Asfaltti', grip: 1, speed: 1, slowdown: 2 },
    grass: { label: 'Nurmi', grip: 0.6, speed: 0.66, slowdown: 1.6 },
    sand: { label: 'Hiekka', grip: 0.5, speed: 0.52, slowdown: 2.4 },
  };

  // Uusi auto = uusi rivi. tune on kertoimia PHYSICS-arvoille, esim.
  //   raskas: { name: 'Raskas', mass: 1.6, tune: { engine: 0.85, grip: 1.15 } },
  // Kun autoja on useita, aulassa voi valita auton vasemmalla/oikealla.
  LL.CARS = {
    perus: { name: 'Perusauto', mass: 1, tune: {} },
  };

  // Uusi ase = uusi rivi. fire(race, car) lisää yleensä kappaleen listaan
  // race.entities: { step(race, dt), draw(ctx), dead }.
  // Auton ase on car.weapon ja panosten määrä car.ammo.
  LL.WEAPONS = {};

  LL.RACE = {
    laps: 5,
    racesPerSeries: 5,
    points: [10, 7, 4, 2],
    finishTimeout: 20, // s ensimmäisen maaliintulosta
    startWeapon: null, // LL.WEAPONS-avain, esim. 'oljy'
    startAmmo: 0,
  };

  LL.PLAYER_COLORS = [
    { name: 'Punainen', main: '#e8413c', dark: '#8f1f24', light: '#ff8a7a' },
    { name: 'Sininen', main: '#3c8ce8', dark: '#1d4a8f', light: '#8cc4ff' },
    { name: 'Vihreä', main: '#45c25a', dark: '#1f7035', light: '#9af09a' },
    { name: 'Keltainen', main: '#f5c52c', dark: '#96700f', light: '#fff09a' },
  ];
})(globalThis);
