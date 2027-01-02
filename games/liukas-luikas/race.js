// Yhden kisan kulku: lähtö, kierrokset, sijoitukset ja aseiden laukaisu. Ei riipu selaimesta.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  LL.DT = 1 / 120;
  const COUNTDOWN = 3;
  const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, weapon: false };
  const FINISHED = { steer: 0, throttle: 0, brake: 0.4, handbrake: false, weapon: false };

  // options: { laps: kierrokset radan oman määrän sijaan, items: aselaatikot päällä, random: satunnaisluvut testejä varten }
  // carTypes: auton tyyppi pelaajittain. gridOrder: pelaajat lähtöruutujen järjestyksessä.
  LL.createRace = function (track, carTypes, gridOrder, options) {
    const opts = options || {};
    const order = gridOrder || carTypes.map((_, i) => i);
    const cars = carTypes.map((type, i) => Object.assign(
      LL.createCar(type, track.grid[order.indexOf(i)]), {
        index: i, lap: 0, nextGate: 0, passed: 0, lapStart: 0, lastLap: null, bestLap: null,
        finished: false, finishTime: null, missedFor: 0, wrongFor: 0,
        dist: 0, // edetty matka lähtöviivalta, sijoitukset lasketaan tästä
        weapon: null, ammo: 0, hold: Infinity, weaponHeld: false, reload: 0, notice: null,
        boost: 0, oil: 0, slime: 0, safe: 0, air: 0, leap: 0, level: 0, zone: 0, dropIn: false, // vaikutusten jäljellä oleva aika
      }));
    cars.forEach((c) => { c.dist = -(34 + order.indexOf(c.index) * 34); });
    // events: edellisen tyhjennyksen jälkeiset tapahtumat äänille ja tehosteille
    return { track, cars, items: !!opts.items, laps: opts.laps || track.laps, random: opts.random || Math.random, boxes: [], catchUpIn: 3,
      spots: LL.ITEMS.spots.map((at) => ({ at, wait: 0, box: null })), entities: [], events: [], time: -COUNTDOWN, firstFinish: null, over: false };
  };

  // Checkpointit ja maali kelpaavat myös ilmassa. Lentoa ei voi enää korjata, joten viiva on silloin
  // molemmista päistä näin paljon pidempi.
  const AIR_MARGIN = 40;

  // Koskettaako auto (ympyrä, säde 12) viivaa.
  function touches(car, [x1, y1, x2, y2]) {
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
    const extra = car.air > 0 && len2 ? AIR_MARGIN / Math.sqrt(len2) : 0;
    const t = len2 ? Math.max(-extra, Math.min(1 + extra, ((car.x - x1) * dx + (car.y - y1) * dy) / len2)) : 0;
    return Math.hypot(car.x - x1 - dx * t, car.y - y1 - dy * t) < 12;
  }

  function passGates(race, car) {
    const g = race.track.gates[car.nextGate];
    if (g.touch) { // checkpoint kelpaa mistä suunnasta tahansa, myös ilmassa ja sillalla
      if (!touches(car, g.ends)) return;
      if (!car.notice) car.notice = { text: `CP ${car.nextGate}`, time: 0.7 };
      car.passed++;
      car.nextGate = (car.nextGate + 1) % race.track.gates.length;
      race.events.push({ type: 'checkpoint', car });
      return;
    }
    const before = (car.px - g.x) * g.tx + (car.py - g.y) * g.ty;
    const after = (car.x - g.x) * g.tx + (car.y - g.y) * g.ty;
    const side = -(car.x - g.x) * g.ty + (car.y - g.y) * g.tx;
    const extra = car.air > 0 ? AIR_MARGIN : 0;
    if (g.level !== car.level && !extra) return; // sillan yli saa lentää
    if (!(before < 0 && after >= 0 && side >= -g.left - extra && side <= g.right + extra)) return;

    car.passed++;
    if (car.nextGate === 0) {
      if (car.lap > 0) {
        car.lastLap = race.time - car.lapStart;
        if (car.bestLap === null || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
      }
      car.lapStart = race.time;
      if (car.lap === race.laps) {
        car.finished = true;
        car.weapon = null;
        car.finishTime = race.time;
        if (race.firstFinish === null) race.firstFinish = race.time;
        race.events.push({ type: 'finish', car });
      } else {
        car.lap++;
        if (car.lap > 1) race.events.push({ type: 'lap', car });
      }
    }
    car.nextGate = (car.nextGate + 1) % race.track.gates.length;
  }

  // Edetty matka sekä oikaisun ja väärän suunnan tunnistus pelaajan opastukseen.
  function trackPosition(race, car) {
    const { track } = race;
    const p = track.nearest(car.x, car.y, car.level);
    const { gates } = track, last = gates[(car.nextGate + gates.length - 1) % gates.length];
    let along = (p.s - last.s + track.length) % track.length;
    // Pitkällä välillä taaksepäin ajaminen alkaa vasta seuraavan portin jälkeisen osuuden puolivälistä.
    const back = track.free ? (last.gap + track.length) / 2 : track.length / 2;
    const beyond = along - last.gap;
    if (along > back) along -= track.length;
    const laps = Math.floor((car.passed - 1) / gates.length);
    car.dist = laps * track.length + last.from + Math.min(along, last.gap); // ohitettu portti ei kerrytä matkaa

    const ahead = (p.s - track.gates[car.nextGate].s + track.length) % track.length;
    const missed = track.free ? beyond > 100 && beyond < (track.length - last.gap) / 2 : ahead > Math.min(100, (track.length / track.gates.length) * 0.4) && ahead < track.length / 2;
    car.missedFor = missed ? car.missedFor + LL.DT : 0;
    const wrong = car.vx * p.tx + car.vy * p.ty < -60 && car.forward > 0;
    car.wrongFor = wrong ? car.wrongFor + LL.DT : 0;
  }

  LL.ranking = function (race) {
    return [...race.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.dist - a.dist;
    });
  };

  LL.stepRace = function (race, controls) {
    if (race.over) return;
    const dt = LL.DT, t0 = race.time;
    race.time += dt;
    if (race.time < 0) {
      if (Math.ceil(-t0) !== Math.ceil(-race.time)) race.events.push({ type: 'beep' });
    } else if (t0 < 0) {
      race.time = 0;
      race.events.push({ type: 'go' });
    }

    for (const car of race.cars) {
      // Hypyssä voi vain kääntää autoa, puskurien heittämänä ei sitäkään.
      const ctl = race.time < 0 ? IDLE : car.air > 0 ? { ...IDLE, steer: car.leap > 0 && !car.finished ? controls[car.index].steer : 0 }
        : car.finished ? FINISHED : controls[car.index];
      car.surface = race.track.surfaceAt(car.x, car.y, car.level);
      LL.stepCar(car, ctl, LL.gripUnder(car), dt);
      if (car.air > 0 && car.air <= dt) {
        car.leap = 0;
        race.events.push({ type: 'land', car });
      }
      for (const k of ['air', 'boost', 'oil', 'slime', 'safe', 'reload']) car[k] = Math.max(0, car[k] - dt);
      if (race.time >= 0 && LL.tryJump(car, race.track.jumps)) race.events.push({ type: 'sound', name: 'jump' });
      if (LL.updateLevel(car, race.track)) race.events.push({ type: 'land', car });
      if (car.notice && (car.notice.time -= dt) <= 0) car.notice = null;
      // Peruutuksen sijaan maaliin tullut auto pysähtyy.
      if (car.finished && car.forward <= 0) { car.vx = 0; car.vy = 0; }
      if (car.weapon && (car.hold -= dt) <= 0) car.weapon = null;
      const weapon = LL.WEAPONS[car.weapon];
      if (weapon && !weapon.passive && ctl.weapon && (weapon.interval ? car.reload <= 0 : !car.weaponHeld)) {
        car.ammo--;
        car.reload = weapon.interval || 0;
        weapon.fire(race, car);
        if (car.ammo <= 0) car.weapon = null;
      }
      car.weaponHeld = ctl.weapon;
    }

    // Maaliin tulleet ovat haamuja, etteivät ne ole muiden tiellä. Ilmassa lentävä menee yli.
    const active = race.cars.filter((c) => !c.finished && c.air <= 0);
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        if (active[i].level !== active[j].level) continue;
        const force = LL.collideCars(active[i], active[j]);
        if (force > 25) race.events.push({ type: 'bump', force, cars: [active[i], active[j]] });
        if (force > 10) LL.bumperHits(race, active[i], active[j]);
      }
    }
    for (const car of race.cars) {
      const force = LL.collideWorld(car, race.track.obstacles);
      if (force > 25) {
        car.heat = 0;
        race.events.push({ type: 'bump', force, cars: [car] });
      }
      if (race.time >= 0 && !car.finished) {
        passGates(race, car);
        if (!(car.leap > 0)) trackPosition(race, car); // lento sillan yli ei vaihda paikkaa radalla
      }
    }

    if (race.items && race.time >= 0) LL.stepBoxes(race, dt);
    for (const e of race.entities) e.step(race, dt);
    race.entities = race.entities.filter((e) => !e.dead);

    race.over = race.cars.every((c) => c.finished) ||
      (race.firstFinish !== null && race.time - race.firstFinish >= LL.RACE.finishTimeout);
  };

  // Aulassa valittu kisa: radat ajojärjestyksessä ja kierrosmäärä (0 = radan oma).
  LL.series = { tracks: [], laps: 0 };
  LL.presetTracks = function (preset, random) {
    if (preset.all) return [...LL.TRACKS];
    if (!preset.random) return preset.tracks.map((k) => LL.TRACKS.find((t) => (t.key || t.id) === k)).filter(Boolean);
    const pool = [...LL.TRACKS];
    return Array.from({ length: Math.min(preset.random, pool.length) }, () => pool.splice(Math.floor((random || Math.random)() * pool.length), 1)[0]);
  };
  LL.trackLaps = (def) => LL.series.laps || def.laps || LL.RACE.laps;
  const SURFACE_NAMES = { grass: 'nurmi', desert: 'aavikko', snow: 'lumi', asphalt: 'asfaltti', gravel: 'sora' };
  LL.trackInfo = (def) => `${SURFACE_NAMES[def.ground]}, ${SURFACE_NAMES[def.road]}`;

  // Lisää kisan pisteet pelaajille ja palauttaa tulosrivit sijoitusjärjestyksessä.
  LL.awardPoints = function (race, players) {
    return LL.ranking(race).map((car, i) => {
      const points = LL.RACE.points[i] || 0;
      players[car.index].points += points;
      return { player: players[car.index], car, points };
    });
  };
})(globalThis);
