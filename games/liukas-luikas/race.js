// Yhden kisan kulku: lähtö, kierrokset, sijoitukset ja asekoukut. Ei riipu selaimesta.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  LL.DT = 1 / 120;
  const COUNTDOWN = 3;
  const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false, weapon: false };
  const FINISHED = { steer: 0, throttle: 0, brake: 0.4, handbrake: false, weapon: false };

  // carTypes: auton tyyppi pelaajittain. gridOrder: pelaajat lähtöruutujen järjestyksessä.
  LL.createRace = function (track, carTypes, gridOrder) {
    const order = gridOrder || carTypes.map((_, i) => i);
    const cars = carTypes.map((type, i) => Object.assign(
      LL.createCar(type, track.grid[order.indexOf(i)]), {
        index: i, lap: 0, nextGate: 0, passed: 0, lapStart: 0, lastLap: null, bestLap: null,
        finished: false, finishTime: null, missedFor: 0, wrongFor: 0,
        weapon: LL.RACE.startWeapon, ammo: LL.RACE.startAmmo, weaponHeld: false,
      }));
    // events: edellisen tyhjennyksen jälkeiset tapahtumat äänille ja tehosteille
    return { track, cars, entities: [], events: [], time: -COUNTDOWN, firstFinish: null, over: false };
  };

  function passGates(race, car) {
    const g = race.track.gates[car.nextGate];
    const before = (car.px - g.x) * g.tx + (car.py - g.y) * g.ty;
    const after = (car.x - g.x) * g.tx + (car.y - g.y) * g.ty;
    const side = -(car.x - g.x) * g.ty + (car.y - g.y) * g.tx;
    if (!(before < 0 && after >= 0 && side >= -g.left && side <= g.right)) return;

    car.passed++;
    if (car.nextGate === 0) {
      if (car.lap > 0) {
        car.lastLap = race.time - car.lapStart;
        if (car.bestLap === null || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
      }
      car.lapStart = race.time;
      if (car.lap === LL.RACE.laps) {
        car.finished = true;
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

  // Oikaisun ja väärän suunnan tunnistus vain pelaajan opastusta varten.
  function checkDirection(race, car) {
    const { track } = race;
    const p = track.nearest(car.x, car.y);
    const ahead = (p.s - track.gates[car.nextGate].s + track.length) % track.length;
    const missed = ahead > (track.length / track.gates.length) * 0.4 && ahead < track.length / 2;
    car.missedFor = missed ? car.missedFor + LL.DT : 0;
    const wrong = car.vx * p.tx + car.vy * p.ty < -60 && car.forward > 0;
    car.wrongFor = wrong ? car.wrongFor + LL.DT : 0;
  }

  function progress(race, car) {
    const g = race.track.gates[car.nextGate];
    const gap = race.track.length / race.track.gates.length;
    return car.passed - Math.min(1, Math.hypot(car.x - g.x, car.y - g.y) / (gap * 2));
  }

  LL.ranking = function (race) {
    return [...race.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return progress(race, b) - progress(race, a);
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
      const ctl = race.time < 0 ? IDLE : car.finished ? FINISHED : controls[car.index];
      car.surface = race.track.surfaceAt(car.x, car.y);
      LL.stepCar(car, ctl, LL.SURFACES[car.surface], dt);
      // Peruutuksen sijaan maaliin tullut auto pysähtyy.
      if (car.finished && car.forward <= 0) { car.vx = 0; car.vy = 0; }
      if (ctl.weapon && !car.weaponHeld && car.weapon && car.ammo > 0) {
        car.ammo--;
        LL.WEAPONS[car.weapon].fire(race, car);
      }
      car.weaponHeld = ctl.weapon;
    }

    // Maaliin tulleet ovat haamuja, etteivät ne ole muiden tiellä.
    const active = race.cars.filter((c) => !c.finished);
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const force = LL.collideCars(active[i], active[j]);
        if (force > 25) race.events.push({ type: 'bump', force, cars: [active[i], active[j]] });
      }
    }
    for (const car of race.cars) {
      const force = LL.collideWorld(car, race.track.obstacles);
      if (force > 25) race.events.push({ type: 'bump', force, cars: [car] });
      if (race.time >= 0 && !car.finished) {
        passGates(race, car);
        checkDirection(race, car);
      }
    }

    for (const e of race.entities) e.step(race, dt);
    race.entities = race.entities.filter((e) => !e.dead);

    race.over = race.cars.every((c) => c.finished) ||
      (race.firstFinish !== null && race.time - race.firstFinish >= LL.RACE.finishTimeout);
  };

  // Lisää kisan pisteet pelaajille ja palauttaa tulosrivit sijoitusjärjestyksessä.
  LL.awardPoints = function (race, players) {
    return LL.ranking(race).map((car, i) => {
      const points = LL.RACE.points[i] || 0;
      players[car.index].points += points;
      return { player: players[car.index], car, points };
    });
  };
})(globalThis);
