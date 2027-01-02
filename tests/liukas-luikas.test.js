const test = require('node:test');
const assert = require('node:assert');
for (const f of ['config', 'track', 'physics', 'weapons', 'race', 'controls', 'trackfile', 'tracks']) require(`../games/liukas-luikas/${f}.js`);

const tracks = LL.TRACKS.map(LL.buildTrack);
const track = tracks[0];
const NONE = { steer: 0, throttle: 0, brake: 0, handbrake: false, weapon: false };

// Yksinkertainen kuski: ohjaa keskilinjan pisteeseen auton edessä.
// side: ajolinjan etäisyys keskilinjasta.
function bot(car, look = 75, limit = 240, on = track, side = 0) {
  const p = on.at(on.nearest(car.x, car.y, car.level).s + look);
  let a = Math.atan2(p.y + p.tx * side - car.y, p.x - p.ty * side - car.x) - car.angle;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  const fast = Math.abs(a) > 0.45 && car.forward > limit * 0.75;
  return { ...NONE, steer: car.leap > 0 ? 0 : Math.max(-1, Math.min(1, a * 3)), throttle: fast || car.forward > limit ? 0 : 1, brake: fast ? 0.5 : 0 };
}
function run(race, control, maxTime = 200) {
  while (!race.over && race.time < maxTime) LL.stepRace(race, race.cars.map(control));
  return race;
}
function drive(surface, ctl, time, car = LL.createCar('perus', { x: 0, y: 0, angle: 0 })) {
  for (let t = 0; t < time; t += LL.DT) LL.stepCar(car, { ...NONE, ...ctl }, LL.SURFACES[surface], LL.DT);
  return car;
}

test('kiihtyy huippunopeuteen, nurmi ja hiekka hidastavat', () => {
  const v = (s) => drive(s, { throttle: 1 }, 6).forward / LL.PHYSICS.topSpeed;
  assert.ok(v('asphalt') > 0.97 && v('asphalt') <= 1);
  assert.ok(v('grass') < 0.7 && v('grass') > 0.5);
  assert.ok(v('sand') < v('grass'));
});

test('pakki kytkeytyy heti, vaikka törmäys jätti auton pyörimään ja luisumaan', () => {
  for (const type of Object.keys(LL.CARS)) {
    for (const spin of [-3, 0, 3]) {
      for (const side of [-40, 0, 40]) {
        const car = LL.createCar(type, { x: 0, y: 0, angle: 0 });
        Object.assign(car, { vx: 10, vy: side, spin });
        drive('grass', { brake: 1 }, 0.4, car);
        assert.ok(car.forward < -40, `${type} pyörii ${spin}, luisuu ${side}: ${car.forward}`);
      }
    }
  }
});

test('luisu ei kasvata vauhtia ja slideCarry säästää sitä', () => {
  const after = (carry) => {
    const old = LL.PHYSICS.slideCarry;
    LL.PHYSICS.slideCarry = carry;
    const car = drive('asphalt', { throttle: 1 }, 5);
    const v0 = Math.hypot(car.vx, car.vy);
    drive('asphalt', { steer: 1, handbrake: false }, 0.6, car);
    LL.PHYSICS.slideCarry = old;
    assert.ok(Math.hypot(car.vx, car.vy) <= v0);
    return Math.hypot(car.vx, car.vy);
  };
  assert.ok(after(1) > after(0));
});

// Ajaa kaasu pohjassa ja kääntää täysillä puolelta toiselle halfPeriod sekunnin välein.
function swing(halfPeriod, time, surface = 'asphalt', car = drive('asphalt', { throttle: 1 }, 4)) {
  for (let t = 0; t < time; t += LL.DT) {
    const steer = Math.floor(t / halfPeriod) % 2 ? -1 : 1;
    LL.stepCar(car, { ...NONE, steer, throttle: 1 }, LL.SURFACES[surface], LL.DT);
  }
  return car;
}

test('pitkä luisu kerää virettä, suoralla ajo ja nykiminen eivät', () => {
  assert.equal(drive('asphalt', { throttle: 1 }, 4).heat, 0);
  assert.equal(swing(0.3, 3).heat, 0);
  assert.ok(swing(9, 1.2).heat > 0.5);
  const lift = drive('asphalt', { throttle: 0, steer: 1 }, 1.2, drive('asphalt', { throttle: 1 }, 4));
  assert.equal(lift.heat, 0); // ilman kaasua ei virettä
});

test('täysi vire nostaa huippunopeutta ja hiipuu suoralla', () => {
  const car = drive('asphalt', { throttle: 1 }, 5);
  car.heat = 1;
  drive('asphalt', { throttle: 1 }, 0.8, car);
  assert.ok(car.forward > LL.PHYSICS.topSpeed * 1.04);
  drive('asphalt', { throttle: 1 }, LL.PHYSICS.heatFade, car);
  assert.equal(car.heat, 0);
});

test('vire säilyy nurmella mutta katoaa pyörähdyksessä ja esteeseen törmätessä', () => {
  const hot = () => Object.assign(LL.createCar('perus', { x: 0, y: 0, angle: 0 }), { vx: 300, heat: 1 });
  assert.ok(drive('grass', { throttle: 1 }, 0.4, hot()).heat > 0.7);
  assert.ok(swing(9, 1.2, 'grass').heat > 0.5);
  // Nurmi hidastaa silti: täysikin vire jää alle asfaltin huippunopeuden.
  assert.ok(LL.SURFACES.grass.speed * (1 + LL.PHYSICS.heatBoost) < 0.9);
  assert.equal(drive('asphalt', { throttle: 1 }, 0.02, Object.assign(hot(), { spin: 5 })).heat, 0);
  const race = LL.createRace(track, ['perus']);
  race.time = 1;
  Object.assign(race.cars[0], { x: LL.WORLD_W - 16, y: 360, angle: 0, vx: 300, heat: 1 });
  for (let i = 0; i < 10; i++) LL.stepRace(race, [NONE]);
  assert.equal(race.cars[0].heat, 0);
});

// Hyppää tyhjällä alueella hyppyristä oikealle. Palauttaa hypyn pituuden ja auton.
function leap(speed, options = {}) {
  const jump = { x: 500, y: 400, tx: 1, ty: 0, half: 50 };
  const race = LL.createRace({ ...track, jumps: [jump], obstacles: options.obstacles || [] }, ['perus']);
  const [car] = race.cars;
  race.time = 1;
  Object.assign(car, { x: 490, y: options.y || 400, angle: 0, vx: speed, vy: 0, heat: options.heat || 0 });
  let from = null;
  for (let i = 0; i < 240; i++) {
    LL.stepRace(race, [{ ...NONE, throttle: 1, steer: options.steer || 0 }]);
    if (car.air > 0 && from === null) from = car.x;
    if (from !== null && car.air <= 0) return { length: car.x - from, car, race };
    if (options.stop && options.stop(car)) break;
  }
  return { length: 0, car, race };
}

test('hyppy pitenee vauhdin mukana, hiljaa ajava ja ohi ajava eivät hyppää', () => {
  assert.ok(leap(330).length > leap(220).length * 1.8);
  assert.ok(leap(330).length > 150 && leap(330).length < 220);
  assert.equal(leap(60, { stop: (c) => c.x > 503 }).length, 0);
  assert.equal(leap(330, { y: 460 }).length, 0);
});

test('ilmassa keula kääntyy hitaammin kuin maassa, mutta lentosuunta, vire ja vauhti säilyvät', () => {
  const { car } = leap(330, { heat: 0.8, steer: 1 });
  const { car: straight } = leap(330);
  const ground = drive('asphalt', { throttle: 1, steer: 1 }, 0.56, Object.assign(LL.createCar('perus', { x: 0, y: 0, angle: 0 }), { vx: 330 }));
  assert.ok(car.angle > ground.angle * 0.6 && car.angle < ground.angle * 0.9, `${car.angle} / ${ground.angle}`);
  assert.ok(Math.abs(Math.atan2(car.vy, car.vx)) < 0.1);
  assert.ok(Math.abs(car.x - straight.x) < 5);
  assert.ok(Math.hypot(car.vx, car.vy) > 325);
  assert.ok(car.heat > 0.75);
  assert.equal(car.leap, 0);
});

test('hypyllä pääsee rengasvallin yli mutta ei puun', () => {
  const at = { x1: 590, y1: 350, x2: 590, y2: 450, r: 7 };
  assert.ok(leap(330, { obstacles: [at] }).car.vx > 300);
  assert.ok(leap(330, { obstacles: [{ ...at, tall: true }] }).car.vx < 100);
});

// Pyöreän hyppyrin saa sijoittaa myös radan viereen.
for (const tr of tracks) for (const [i, j] of tr.jumps.entries()) if (!j.round) test(`${tr.def.name}: hyppyri ${i + 1} on radalla, ja siitä laskeutuu radalle`, () => {
  assert.equal(tr.surfaceAt(j.x - j.tx * 20, j.y - j.ty * 20), tr.def.road);
  const v = LL.PHYSICS.topSpeed * LL.SURFACES[tr.def.road].speed, d = v * v * 0.0017;
  assert.equal(tr.surfaceAt(j.x + j.tx * d, j.y + j.ty * d), tr.def.road);
});

// Silta
const eight = tracks.find((t) => t.def.id === 'kahdeksikko');
function onBridgeTrack(along, off, speed, road, more) { // road: 'under' tai 'over'
  const [b] = eight.bridges;
  const p = road === 'over' ? eight.at(b.s) : eight.nearest(b.x, b.y, 0);
  // Alittavan radan suunta on kohtisuorassa kannen suuntaan.
  const t = road === 'over' ? [p.tx, p.ty] : [-eight.at(b.s).ty, eight.at(b.s).tx];
  const race = LL.createRace(eight, ['perus', 'perus'], null, { items: true, random: seeded(3) });
  race.time = 1;
  const set = (car, a, o, v) => Object.assign(car, { x: b.x + t[0] * a - t[1] * o, y: b.y + t[1] * a + t[0] * o,
    angle: Math.atan2(t[1], t[0]), vx: t[0] * v, vy: t[1] * v });
  set(race.cars[0], along, off, speed);
  Object.assign(race.cars[1], { x: 60, y: 60 });
  return { race, car: race.cars[0], b, t, set, ...more };
}
const alongOf = ({ car, b, t }) => (car.x - b.x) * t[0] + (car.y - b.y) * t[1];

test('risteys tunnistetaan, ja vain siihen tulee silta', () => {
  assert.equal(eight.bridges.length, 1);
  assert.ok(eight.bridges[0].sin > 0.9);
  for (const t of tracks) if (t !== eight) assert.equal(t.bridges.length, (t.def.bridges || []).length, t.def.name);
  const flipped = LL.buildTrack({ ...eight.def, bridges: [[640, 380, 1]] });
  assert.ok(Math.abs(flipped.bridges[0].s - eight.bridges[0].s) > 500);
});

test('sillan yli ajava on ylätasolla, ali ajava ei', () => {
  for (const [road, level] of [['over', 1], ['under', 0]]) {
    const s = onBridgeTrack(-150, road === 'under' ? -20 : 0, 300, road); // hyppyrin vierestä
    let seen = null;
    for (let i = 0; i < 200 && alongOf(s) < 150; i++) {
      LL.stepRace(s.race, [{ ...NONE, throttle: 1 }, NONE]);
      if (Math.abs(alongOf(s)) < 5) seen = s.car.level;
    }
    assert.equal(seen, level, road);
    assert.ok(alongOf(s) >= 150, road); // kaiteet tai luiskat eivät ole tiellä
    assert.equal(s.car.level, 0);
  }
});

test('eri tasoilla olevat autot, ammukset ja läikät eivät osu toisiinsa', () => {
  const s = onBridgeTrack(0, 0, 0, 'over'), [upper, lower] = s.race.cars;
  Object.assign(upper, { level: 1, zone: 2, weapon: 'oljy', ammo: 1 });
  Object.assign(lower, { x: upper.x, y: upper.y, level: 0, zone: 2 });
  LL.stepRace(s.race, [{ ...NONE, weapon: true }, NONE]);
  assert.ok(Math.hypot(upper.x - lower.x, upper.y - lower.y) < 0.1);
  const [oil] = s.race.entities;
  assert.equal(oil.level, 1);
  Object.assign(lower, { x: oil.x, y: oil.y });
  LL.stepRace(s.race, [NONE, NONE]);
  assert.equal(lower.oil, 0);
  // Kannella ammutaan: alla oleva ei saa osumaa.
  Object.assign(upper, { weapon: 'konekivaari', ammo: 36 });
  s.set(lower, 40, 0, 0);
  for (let i = 0; i < 40; i++) LL.stepRace(s.race, [{ ...NONE, weapon: true }, NONE]);
  assert.equal(lower.spin, 0);
});

test('täysi vauhti lentää hyppyristä sillan yli, hitaampi jää kannelle, ja vieressä pääsee ali', () => {
  const j = eight.jumps[0], go = (speed, side) => {
    const race = LL.createRace(eight, ['perus']), [car] = race.cars;
    race.time = 1;
    Object.assign(car, { x: j.x - j.tx * 30 - j.ty * side, y: j.y - j.ty * 30 + j.tx * side,
      angle: Math.atan2(j.ty, j.tx), vx: j.tx * speed, vy: j.ty * speed });
    let top = 0, landed = null;
    for (let i = 0; i < 150; i++) {
      const flying = car.air > 0;
      LL.stepRace(race, [{ ...NONE, throttle: speed > 300 ? 1 : 0 }]);
      top = Math.max(top, car.level);
      if (flying && car.air <= 0) landed = car.level;
      if (landed !== null) break;
    }
    return { top, landed, zone: eight.zoneAt(car.x, car.y), speed: Math.hypot(car.vx, car.vy) };
  };
  const full = go(330, 0);
  assert.deepEqual([full.top, full.landed, full.zone], [1, 0, 0]);
  assert.ok(full.speed > 300);
  assert.deepEqual([go(260, 0).landed, go(260, 0).zone], [1, 2]);
  assert.deepEqual([go(330, -45).top, go(330, -45).landed], [0, null]);
});

test('kahdeksikon kierrokset lasketaan alta, hypäten yli ja kannelta pudoten', () => {
  const ride = (limit, side) => { // hyppyrin kohdalla sivussa side, muualla keskellä
    let jumps = 0, decks = 0;
    const race = LL.createRace(eight, ['perus']), [car] = race.cars;
    const [b] = eight.bridges;
    // Alittavan ohituksen paikka radalla: sama kohta kuin silta, mutta eri kierroksen vaihe.
    const under = eight.pts.filter((p) => Math.abs(p.s - b.s) > 400).reduce((m, p) => (Math.hypot(p.x - b.x, p.y - b.y) < Math.hypot(m.x - b.x, m.y - b.y) ? p : m)).s;
    while (!race.over && race.time < 130) {
      const flying = car.air > 0;
      const near = Math.hypot(car.x - b.x, car.y - b.y) < 260, heading = car.vx * eight.at(under).tx + car.vy * eight.at(under).ty;
      const onUnder = near && heading > Math.hypot(car.vx, car.vy) * 0.7;
      LL.stepRace(race, [bot(car, 75, onUnder ? limit : 215, eight, onUnder ? side : 0)]);
      if (!flying && car.air > 0) jumps++;
      if (flying && car.air <= 0 && car.level) decks++;
    }
    return { done: car.finished, jumps, decks };
  };
  assert.deepEqual(ride(215, -22), { done: true, jumps: 0, decks: 0 });
  assert.deepEqual(ride(215, 22), { done: true, jumps: 5, decks: 5 });
  const fast = ride(400, 22);
  assert.ok(fast.done && fast.jumps === 5, JSON.stringify(fast));
});

test('käsijarru lisää luisua', () => {
  const slip = (handbrake) => drive('asphalt', { steer: 1, handbrake }, 0.4, drive('asphalt', { throttle: 1 }, 4)).slip;
  assert.ok(slip(true) > slip(false));
});

test('jarru pysäyttää ja vaihtaa peruutukseen', () => {
  const car = drive('asphalt', { brake: 1 }, 3, drive('asphalt', { throttle: 1 }, 2));
  assert.ok(Math.abs(car.forward + LL.PHYSICS.reverseSpeed) < 5);
});

for (const tr of tracks) {
  const { name } = tr.def;

  test(`${name}: lähtöruudut ja maali ovat radalla ja esteet sen ulkopuolella`, () => {
    for (const g of [...tr.grid, tr.gates[0]]) assert.equal(tr.surfaceAt(g.x, g.y) === 'ice' ? tr.def.road : tr.surfaceAt(g.x, g.y), tr.def.road);
    for (const o of tr.obstacles) {
      if (o.rail) continue; // sillan kaiteet kuuluvat radan reunaan
      for (let t = 0; t <= 1; t += 0.05) {
        const x = o.x1 + (o.x2 - o.x1) * t, y = o.y1 + (o.y2 - o.y1) * t, p = tr.nearest(x, y);
        assert.ok(Math.hypot(p.x - x, p.y - y) > tr.half + o.r, `este liian lähellä rataa: ${x},${y}`);
      }
    }
  });

  test(`${name}: rata mahtuu ruudulle eikä mene itsensä päälle`, () => {
    for (const p of tr.pts) {
      const m = tr.half + 3;
      assert.ok(p.x > m && p.x < LL.WORLD_W - m && p.y > LL.HUD_H + m && p.y < LL.WORLD_H - m, `reuna ${p.x},${p.y}`);
      for (const q of tr.pts) {
        const gap = Math.abs(p.s - q.s), along = Math.min(gap, tr.length - gap);
        if (tr.bridges.some((b) => [p, q].every((r) => Math.hypot(r.x - b.x, r.y - b.y) < 130))) continue; // risteyksessä on silta
        if (along > 250) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > tr.def.width + 14, `${p.x},${p.y}`);
      }
    }
  });

  test(`${name}: kuski pääsee maaliin, eikä kärjen laatikko odota seuraavaa kierrosta`, (t) => {
    const race = run(LL.createRace(tr, ['perus']), (c) => bot(c, 70, 215, tr));
    assert.ok(race.cars[0].finished);
    assert.equal(race.cars[0].passed, tr.laps * tr.gates.length + 1);
    assert.ok(race.cars[0].bestLap > LL.catchUpLife(tr) + 1);
    t.diagnostic(`${name}: kierros ${race.cars[0].bestLap.toFixed(1)} s, kisa ${race.cars[0].finishTime.toFixed(0)} s`);
  });
}

test('valmiiden kisojen radat ovat olemassa, ja arvonta antaa eri ratoja', () => {
  for (const p of LL.PRESETS) {
    const list = LL.presetTracks(p);
    assert.equal(list.length, p.all ? LL.TRACKS.length : p.random || p.tracks.length, p.name);
    assert.equal(new Set(list).size, list.length, p.name);
  }
  assert.equal(new Set(LL.TRACKS.map((d) => d.key || d.id)).size, LL.TRACKS.length);
});

test('valittu kierrosmäärä korvaa radan oman', () => {
  const race = run(LL.createRace(track, ['perus'], null, { laps: 2 }), (c) => bot(c));
  assert.equal(race.cars[0].passed, 2 * track.gates.length + 1);
  assert.equal(LL.createRace(track, ['perus'], null, { laps: 0 }).laps, track.laps);
});

test('autot eivät liiku ennen lähtöä', () => {
  const race = LL.createRace(track, ['perus']);
  const x = race.cars[0].x;
  while (race.time < -0.05) LL.stepRace(race, [{ ...NONE, throttle: 1 }]);
  assert.equal(race.cars[0].x, x);
});

test('yksi kuski ajaa kisan läpi', (t) => {
  const race = run(LL.createRace(track, ['perus']), (c) => bot(c));
  const [car] = race.cars;
  assert.ok(car.finished);
  assert.equal(car.passed, LL.RACE.laps * track.gates.length + 1);
  t.diagnostic(`paras kierros ${car.bestLap.toFixed(2)} s, rata ${track.length.toFixed(0)} px`);
});

test('neljä kuskia törmäilee ja pääsee maaliin, pisteet menevät sijoituksen mukaan', () => {
  const race = run(LL.createRace(track, Array(4).fill('perus')), (c) => bot(c, 70 + c.index * 6, 200 + c.index * 15));
  assert.ok(race.over);
  assert.ok(race.events.some((e) => e.type === 'bump'));
  for (const c of race.cars) assert.ok(Number.isFinite(c.x + c.y + c.angle));
  const players = race.cars.map(() => ({ points: 0 }));
  const rows = LL.awardPoints(race, players);
  assert.deepEqual(rows.map((r) => r.points), LL.RACE.points);
  assert.equal(players[rows[0].car.index].points, LL.RACE.points[0]);
});

test('oikaisu tai maaliviivan edestakainen ylitys ei anna kierrosta', () => {
  const race = LL.createRace(track, ['perus']);
  race.time = 1;
  const [car] = race.cars, y = track.gates[0].y;
  const hop = (x0, x1) => {
    Object.assign(car, { x: x0, y, vx: (x1 - x0) / LL.DT, vy: 0, angle: 0 });
    LL.stepRace(race, [NONE]);
  };
  hop(690, 720);
  assert.equal(car.lap, 1);
  hop(720, 690); hop(690, 720); hop(720, 690); hop(690, 720);
  assert.equal(car.lap, 1);
  assert.equal(car.passed, 1);
});

test('maaliin voi ajaa leveästi, mutta ei viereisen radan osan kautta', () => {
  const run = (offset) => {
    const race = LL.createRace(track, ['perus']);
    race.time = 1;
    const [car] = race.cars, g = track.gates[0];
    Object.assign(car, { x: g.x - 1, y: g.y + offset, vx: 300, vy: 0, angle: 0 });
    LL.stepRace(race, [NONE]);
    return car.passed;
  };
  assert.equal(run(track.half + 10), 1);
  assert.equal(run(-(track.half + 10)), 1);
  for (const on of tracks) {
    const [g] = on.gates;
    for (const [side, r] of [[-1, g.left], [1, g.right]]) {
      const q = on.nearest(g.x - g.ty * side * (r - 5), g.y + g.tx * side * (r - 5));
      const gap = Math.abs(q.s - g.s);
      assert.ok(r <= on.half + 15 || Math.min(gap, on.length - gap) <= 40);
    }
  }
});

test('kisa päättyy määräajassa, vaikka joku jäisi matkalle', () => {
  const race = run(LL.createRace(track, ['perus', 'perus']), (c) => (c.index ? NONE : bot(c)));
  assert.ok(race.over);
  assert.equal(race.cars[1].finished, false);
  assert.equal(LL.ranking(race)[0], race.cars[0]);
});

test('uuden auton ja aseen voi lisätä pelkällä asetuksella', () => {
  LL.CARS.testi = { name: 'Testi', mass: 2, tune: { topSpeed: 0.5 } };
  LL.WEAPONS.testi = { name: 'Testi', fire(race, car) {
    race.entities.push({ x: car.x, life: 0.1, step(r, dt) { this.life -= dt; this.dead = this.life <= 0; } });
  } };
  try {
    assert.equal(LL.carParams('testi').topSpeed, LL.PHYSICS.topSpeed * 0.5);
    const race = LL.createRace(track, ['testi']);
    race.time = 0;
    Object.assign(race.cars[0], { weapon: 'testi', ammo: 2 });
    for (let i = 0; i < 5; i++) LL.stepRace(race, [{ ...NONE, weapon: true }]);
    assert.equal(race.entities.length, 1); // pohjassa pidetty nappi laukaisee kerran
    assert.equal(race.cars[0].ammo, 1);
    for (let i = 0; i < 20; i++) LL.stepRace(race, [NONE]);
    assert.equal(race.entities.length, 0);
  } finally { delete LL.CARS.testi; delete LL.WEAPONS.testi; }
});

test('näppäimistö ja ohjain antavat samat komennot', () => {
  const base = { x: 0, y: 0, lt: 0, rt: 0 };
  assert.equal(LL.readControls({ type: 'keyboard', state: { ...base, y: -1 } }).throttle, 1);
  assert.equal(LL.readControls({ type: 'gamepad', state: { ...base, rt: 0.5 } }).throttle, 0.5);
  assert.equal(LL.readControls({ type: 'gamepad', state: { ...base, y: -1 } }).throttle, 0);
});

// Aseet
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
function arena(n, spots) { // autot pääsuoralla, kisa käynnissä
  const race = LL.createRace(track, Array(n).fill('perus'), null, { random: seeded(7) });
  race.time = 1;
  race.cars.forEach((c, i) => Object.assign(c, { x: spots[i], px: spots[i], y: 645, py: 645, angle: 0 }));
  return race;
}
function fireAll(race, weapon, seconds, onStep) {
  Object.assign(race.cars[0], { weapon, ammo: LL.WEAPONS[weapon].ammo });
  for (let t = 0; t < seconds; t += LL.DT) {
    LL.stepRace(race, race.cars.map((c) => ({ ...NONE, weapon: c.index === 0 })));
    if (onStep) onStep();
  }
}

test('kanuuna pyörittää ja pysäyttää edellä ajavan', () => {
  const race = arena(2, [500, 700]);
  race.cars[1].vx = 200;
  fireAll(race, 'kanuuna', 1);
  assert.ok(Math.abs(race.cars[1].angle) > 1);
  assert.equal(race.cars[0].ammo, 1);
});

test('kanuuna ampuu kolme ammusta viuhkana', () => {
  const race = arena(1, [500]);
  fireAll(race, 'kanuuna', 0.1);
  assert.equal(race.entities.length, 3);
  assert.equal(new Set(race.entities.map((e) => e.angle)).size, 3);
});

test('limapommi putoaa tähtäimen osoittamaan paikkaan', () => {
  const race = arena(1, [500]), [car] = race.cars;
  Object.assign(car, { vx: 200, forward: 200, weapon: 'limapommi', ammo: 1 });
  const rings = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'arc' ? (x, y) => rings.push([x, y]) : () => {}), set: () => true });
  let aimed;
  LL.stepRace(race, [NONE]);
  LL.drawAim(ctx, car, car.x, car.y, car.angle, '#fff');
  aimed = rings.pop();
  LL.stepRace(race, [{ ...NONE, weapon: true }]);
  LL.drawAim(ctx, car, car.x, car.y, car.angle, '#fff');
  assert.equal(rings.length, 0); // tähtäin katoaa heiton jälkeen
  for (let i = 0; i < 100; i++) LL.stepRace(race, [NONE]);
  const [pool] = race.entities;
  assert.ok(Math.hypot(pool.x - aimed[0], pool.y - aimed[1]) < 6);
});

test('konekivääri ampuu sarjaa pohjassa pidettynä, hidastaa ja loppuu', () => {
  const race = arena(2, [500, 650]), free = arena(1, [650]);
  race.cars[1].vx = free.cars[0].vx = 250;
  fireAll(race, 'konekivaari', 1);
  for (let t = 0; t < 1; t += LL.DT) LL.stepRace(free, [NONE]);
  assert.ok(race.cars[1].forward < free.cars[0].forward * 0.8);
  for (let t = 0; t < 3; t += LL.DT) LL.stepRace(race, [{ ...NONE, weapon: true }, NONE]);
  assert.equal(race.cars[0].weapon, null);
});

test('limapommi hidastaa muita mutta ei heittäjää', () => {
  const race = arena(2, [500, 610]);
  fireAll(race, 'limapommi', 0.8);
  assert.ok(race.cars[1].slime > 0);
  Object.assign(race.cars[0], { x: 610, y: 660 });
  LL.stepRace(race, [NONE, NONE]);
  assert.equal(race.cars[0].slime, 0);
});

test('öljy pyörittää perässä tulevan', () => {
  const race = arena(2, [700, 560]);
  race.cars[1].vx = 250;
  let oiled = false;
  fireAll(race, 'oljy', 1, () => { oiled = oiled || race.cars[1].oil > 0; });
  assert.ok(oiled);
  assert.equal(race.cars[0].oil, 0);
  assert.ok(Math.abs(race.cars[1].angle) > 0.8);
});

test('turbo ylittää tavallisen huippunopeuden hetkeksi', () => {
  const race = arena(1, [300]);
  Object.assign(race.cars[0], { vx: 320, weapon: 'turbo', ammo: 1 });
  let top = 0;
  for (let t = 0; t < 1.5; t += LL.DT) {
    LL.stepRace(race, [{ ...NONE, throttle: 1, weapon: true }]);
    top = Math.max(top, race.cars[0].forward);
  }
  assert.ok(top > LL.PHYSICS.topSpeed * 1.15);
});

test('puskurit lennättävät toisen auton, kuluvat osumasta ja vanhenevat', () => {
  const race = arena(2, [500, 540]), [owner, other] = race.cars;
  Object.assign(owner, { vx: 200, weapon: 'puskurit', ammo: 3, hold: LL.WEAPONS.puskurit.holdTime });
  let flew = false;
  for (let t = 0; t < 1; t += LL.DT) {
    LL.stepRace(race, [{ ...NONE, weapon: true }, NONE]);
    flew = flew || other.air > 0;
  }
  assert.ok(flew);
  assert.equal(other.air, 0);
  assert.equal(owner.ammo, 2);
  assert.ok(other.x - 540 > 80, `lensi ${other.x - 540}`);
  assert.ok(Math.abs(owner.angle) < 0.5); // omistaja ei pyöri
  for (let t = 0; t < LL.WEAPONS.puskurit.holdTime; t += LL.DT) LL.stepRace(race, [NONE, NONE]);
  assert.equal(owner.weapon, null);
});

test('kun molemmilla on puskurit, molemmat lentävät', () => {
  const race = arena(2, [500, 540]);
  race.cars[0].vx = 200;
  race.cars.forEach((c) => Object.assign(c, { weapon: 'puskurit', ammo: 1 }));
  let both = false;
  for (let i = 0; i < 40; i++) { LL.stepRace(race, [NONE, NONE]); both = both || race.cars.every((c) => c.air > 0); }
  assert.ok(both);
  assert.ok(race.cars.every((c) => c.weapon === null));
});

test('jokaisella aseella on kuvake ja näkyvä osa auton päällä', () => {
  for (const [weapon, w] of Object.entries(LL.WEAPONS)) {
    assert.ok(w.icon.length === 8 && w.icon.every((row) => /^[.kwgsyor]{8}$/.test(row)), weapon);
    let drawn = 0;
    const ctx = new Proxy({}, { get: () => () => { drawn++; }, set: () => true });
    LL.drawMount(ctx, { weapon, hold: 5 }, 0);
    assert.ok(drawn > 0, weapon);
  }
});

test('laatikko syntyy kärjen taakse vain, jos joku on sen takana', () => {
  const make = (gap) => {
    const race = arena(2, [1000, 1000 - gap]);
    race.spots = [];
    race.items = true;
    race.catchUpIn = 0;
    race.cars.forEach((c) => Object.assign(c, { passed: 1, nextGate: 1, lap: 1 }));
    LL.stepRace(race, [NONE, NONE]); LL.stepRace(race, [NONE, NONE]);
    return race;
  };
  assert.equal(make(50).boxes.length, 0);
  const race = make(280);
  assert.equal(race.boxes.length, 1);
  assert.ok(race.boxes[0].x < race.cars[0].x && race.boxes[0].x > race.cars[1].x);
  assert.ok(LL.ITEMS.catchUpLife < 14, 'laatikko ei saa odottaa kärkeä seuraavalle kierrokselle');
});

test('laatikosta saa aseen, ja leaderBlock koskee vain kärkeä', () => {
  const grab = (who, block) => {
    const old = LL.ITEMS.leaderBlock;
    LL.ITEMS.leaderBlock = block;
    const race = arena(2, [1000, 800]);
    race.items = true;
    race.spots = [];
    race.cars.forEach((c, i) => Object.assign(c, { passed: 1, nextGate: 1, lap: 1, dist: 300 - i * 200 }));
    race.boxes = [{ x: race.cars[who].x, y: 645, age: 0 }];
    LL.stepRace(race, [NONE, NONE]);
    LL.ITEMS.leaderBlock = old;
    assert.equal(race.boxes.length, 0);
    return race.cars[who].weapon;
  };
  assert.ok(grab(0, 0));
  assert.equal(grab(0, 100), null);
  assert.ok(grab(1, 100));
});

for (const tr of tracks) test(`${tr.def.name}: neljän kisa aseilla menee maaliin`, (t) => {
  for (const seed of [1, 2]) {
    const race = LL.createRace(tr, Array(4).fill('perus'), null, { items: true, random: seeded(seed) });
    const stuck = [0, 0, 0, 0], got = [0, 0, 0, 0];
    let pickups = 0;
    while (!race.over && race.time < 200) {
      LL.stepRace(race, race.cars.map((c, i) => {
        stuck[i] = Math.abs(c.forward) < 25 && stuck[i] >= 0 ? stuck[i] + LL.DT : stuck[i] < 0 ? stuck[i] + LL.DT : 0;
        if (stuck[i] > 1) stuck[i] = -0.8; // peruuttaa hetken
        const ctl = bot(c, 70, 205 + i * 8, tr, (i - 1.5) * 16); // omat linjat, jotta sivussakin olevat laatikot osuvat
        if (stuck[i] < 0) Object.assign(ctl, { throttle: 0, brake: 1, steer: -ctl.steer });
        return { ...ctl, weapon: Math.floor(race.time * 2) % 2 === 0 };
      }));
      pickups += race.events.filter((e) => e.type === 'sound' && e.name === 'pickup').length;
      race.events.length = 0;
      for (const c of race.cars) assert.ok(Number.isFinite(c.x + c.y + c.angle));
    }
    assert.ok(race.over, `siemen ${seed}`);
    assert.ok(race.firstFinish !== null);
    assert.ok(pickups > 5);
    t.diagnostic(`siemen ${seed}: ${pickups} asetta, voittoaika ${race.firstFinish.toFixed(0)} s`);
  }
});

// Autot
for (const type of Object.keys(LL.CARS)) test(`${LL.CARS[type].name}: pääsee kierroksen, ja vauhti pysyy lähellä perusautoa`, () => {
  const time = (kind) => {
    const race = run(LL.createRace({ ...track, laps: 1 }, [kind]), (c) => bot(c, 75, 230), 60);
    assert.ok(race.cars[0].finished);
    return race.cars[0].finishTime;
  };
  assert.ok(Math.abs(time(type) / time('perus') - 1) < 0.08);
});

test('Rallikissa kulkee nurmella perusautoa nopeammin, asfaltilla ei', () => {
  const speed = (type, surface) => {
    const car = LL.createCar(type, { x: 0, y: 0, angle: 0 });
    car.surface = surface;
    for (let t = 0; t < 6; t += LL.DT) LL.stepCar(car, { ...NONE, throttle: 1 }, LL.gripUnder(car), LL.DT);
    return car.forward;
  };
  assert.ok(speed('ralli', 'grass') > speed('perus', 'grass') * 1.1);
  assert.ok(speed('ralli', 'asphalt') < speed('perus', 'asphalt'));
});

test('painava auto kestää kanuunan osuman paremmin kuin kevyt', () => {
  const spun = (type) => {
    const race = arena(2, [500, 600]);
    race.cars[1].type = type;
    fireAll(race, 'kanuuna', 1);
    return Math.abs(race.cars[1].angle);
  };
  assert.ok(spun('mohko') < spun('perus') && spun('perus') < spun('kirppu'));
});
