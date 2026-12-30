const test = require('node:test');
const assert = require('node:assert');
for (const f of ['config', 'track', 'physics', 'race', 'controls']) require(`../games/liukas-luikas/${f}.js`);

const track = LL.buildTrack(LL.TRACKS[0]);
const NONE = { steer: 0, throttle: 0, brake: 0, handbrake: false, weapon: false };

// Yksinkertainen kuski: ohjaa keskilinjan pisteeseen auton edessä.
function bot(car, look = 75, limit = 240) {
  const p = track.at(track.nearest(car.x, car.y).s + look);
  let a = Math.atan2(p.y - car.y, p.x - car.x) - car.angle;
  a = Math.atan2(Math.sin(a), Math.cos(a));
  const fast = Math.abs(a) > 0.45 && car.forward > limit * 0.75;
  return { ...NONE, steer: Math.max(-1, Math.min(1, a * 3)), throttle: fast || car.forward > limit ? 0 : 1, brake: fast ? 0.5 : 0 };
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

test('käsijarru lisää luisua', () => {
  const slip = (handbrake) => drive('asphalt', { steer: 1, handbrake }, 0.4, drive('asphalt', { throttle: 1 }, 4)).slip;
  assert.ok(slip(true) > slip(false));
});

test('jarru pysäyttää ja vaihtaa peruutukseen', () => {
  const car = drive('asphalt', { brake: 1 }, 3, drive('asphalt', { throttle: 1 }, 2));
  assert.ok(Math.abs(car.forward + LL.PHYSICS.reverseSpeed) < 5);
});

test('lähtöruudut ja portit ovat radalla ja esteet sen ulkopuolella', () => {
  for (const g of [...track.grid, ...track.gates]) assert.equal(track.surfaceAt(g.x, g.y), 'asphalt');
  for (const o of track.obstacles) {
    for (let t = 0; t <= 1; t += 0.05) {
      const x = o.x1 + (o.x2 - o.x1) * t, y = o.y1 + (o.y2 - o.y1) * t, p = track.nearest(x, y);
      assert.ok(Math.hypot(p.x - x, p.y - y) > track.half + o.r, `este liian lähellä rataa: ${x},${y}`);
    }
  }
});

test('radan osat eivät mene päällekkäin', () => {
  for (const p of track.pts) {
    for (const q of track.pts) {
      const gap = Math.abs(p.s - q.s), along = Math.min(gap, track.length - gap);
      if (along > 250) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > track.def.width + 14, `${p.x},${p.y}`);
    }
  }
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

test('leveäksi ajaminen hyväksytään, mutta mutkan yli ei voi oikaista', () => {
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
  for (const g of track.gates) {
    for (const [side, r] of [[-1, g.left], [1, g.right]]) {
      const q = track.nearest(g.x - g.ty * side * (r - 5), g.y + g.tx * side * (r - 5));
      const gap = Math.abs(q.s - g.s);
      assert.ok(r <= track.half + 15 || Math.min(gap, track.length - gap) <= 40);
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
