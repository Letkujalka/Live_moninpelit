const test = require('node:test');
const assert = require('node:assert');
for (const f of ['config', 'track', 'physics', 'weapons', 'race', 'trackfile', 'tracks']) require(`../games/liukas-luikas/${f}.js`);

const oval = { name: 'Soikea', ground: 'grass', road: 'asphalt', width: 94, laps: 3,
  line: [[640, 640], [980, 630], [1150, 500], [1150, 260], [980, 120], [640, 110], [300, 120], [130, 260], [130, 500], [300, 630]] };
const check = (more, drive) => LL.checkTrack(LL.buildTrack(LL.cleanTrack({ ...oval, ...more })), drive);
const texts = (list) => list.map((p) => p.text).join(' ');

for (const def of LL.TRACKS) test(`${def.name}: läpäisee tarkistuksen ja säilyy jakokoodissa`, () => {
  assert.deepEqual(LL.checkTrack(LL.buildTrack(def), true).filter((p) => p.error), []);
  const copy = LL.decodeTrack(LL.encodeTrack(def));
  for (const f of ['name', 'ground', 'road', 'width', 'line', 'walls', 'trees', 'sand']) assert.deepEqual(copy[f], def[f], f);
  assert.deepEqual(copy.jumps, def.jumps || []);
  assert.deepEqual(copy.pits, def.pits || []);
  assert.equal(LL.encodeTrack(copy), LL.encodeTrack(LL.decodeTrack(LL.encodeTrack(copy))));
});

test('tyhjä soikea kelpaa ja sen voi ajaa', () => assert.deepEqual(check({}, true), []));

test('tarkistus löytää tavalliset virheet', () => {
  const move = (i, x, y) => ({ line: oval.line.map((p, k) => (k === i ? [x, y] : p)) });
  assert.match(texts(check(move(3, 1260, 260))), /ruudun reunan/);
  assert.match(texts(check({ trees: [[640, 640]] })), /Puu tai kivi/);
  assert.match(texts(check({ walls: [[600, 500, 700, 700]] })), /Rengasvalli/);
  assert.match(texts(check(move(0, 640, 210))), /liian lähellä/);
  assert.match(texts(check({ jumps: [[640, 400]] })), /^$/); // koko radan levyinen kiinnittyy rataan
  assert.match(texts(check({ jumps: [[640, 400, 40]] })), /Hyppyrin/);
  assert.match(texts(check({ line: [[600, 300], [700, 300], [700, 400], [600, 400]] })), /lyhyt/);
});

test('oletuscheckpointteja on vähän, ja ne ovat erillään', () => {
  const track = LL.buildTrack(LL.cleanTrack(oval));
  assert.equal(track.gates.length, 5);
  assert.ok(track.gates.every((g) => g.gap > 100));
});

test('checkpointit kosketaan listan järjestyksessä mistä suunnasta tahansa', () => {
  const a = [1100, 380, 1200, 380], b = [80, 380, 180, 380];
  const go = (checkpoints, touch) => {
    const race = LL.createRace(LL.buildTrack(LL.cleanTrack({ ...oval, checkpoints })), ['perus']), [car] = race.cars;
    race.time = 1;
    car.nextGate = 1; car.passed = 1; car.lap = 1;
    for (const [x, y] of touch) { Object.assign(car, { x, y, vx: 0, vy: 0 }); LL.stepRace(race, [{ steer: 0, throttle: 0, brake: 0 }]); }
    return car.nextGate;
  };
  assert.equal(go([a, b], [[1150, 385], [130, 375]]), 0);
  assert.equal(go([a, b], [[130, 385], [1150, 375]]), 2); // väärä järjestys: vain jälkimmäinen kelpaa
  assert.equal(go([b, a], [[130, 385], [1150, 375]]), 0); // järjestys on suunnittelijan
  assert.equal(go([a, b], [[1150, 410]]), 1); // ohi
});

test('checkpointin ja maalin saa hypätä yli millä tahansa radalla, myös vähän viivan pään ohi', () => {
  let tried = 0;
  for (const def of LL.TRACKS) {
    const track = LL.buildTrack(def), open = { ...track, obstacles: [], jumps: [] };
    track.gates.forEach((g, i) => {
      const [x1, y1, x2, y2] = g.ends, width = Math.hypot(x2 - x1, y2 - y1), p = track.at(g.s);
      const fly = (off, air) => { // off: matka viivan keskeltä
        const x = (x1 + x2) / 2 + (x2 - x1) / width * off, y = (y1 + y2) / 2 + (y2 - y1) / width * off;
        const race = LL.createRace(open, ['perus']), [car] = race.cars;
        race.time = 1;
        Object.assign(car, { x: x - p.tx * 30, y: y - p.ty * 30, angle: Math.atan2(p.ty, p.tx), vx: p.tx * 300, vy: p.ty * 300,
          nextGate: i, passed: track.gates.length + i, lap: def.laps || 5, ...(air && { air: 0.5, leap: 0.5 }) });
        for (let k = 0; k < 30; k++) LL.stepRace(race, [{ steer: 0, throttle: 0, brake: 0 }]);
        return i ? car.passed === track.gates.length + i + 1 : car.finished;
      };
      // Lennot, jotka osuisivat ruudun reunaan, jätetään pois: reuna työntäisi auton takaisin.
      const inside = (off) => [-30, 0, 45].every((along) => {
        const x = (x1 + x2) / 2 + (x2 - x1) / width * off + p.tx * along, y = (y1 + y2) / 2 + (y2 - y1) / width * off + p.ty * along;
        return x > 20 && x < LL.WORLD_W - 20 && y > LL.HUD_H + 20 && y < LL.WORLD_H - 20;
      });
      const expect = (off, air, ok) => { if (inside(off)) { assert.equal(fly(off, air), ok, `${def.name} ${i}: ${off} ${air}`); tried++; } };
      for (const side of [-1, 1]) {
        for (const off of [0, width * 0.4, width / 2 + 25]) expect(side * off, true, true);
        expect(side * (width / 2 + 80), true, false);
        if (!g.level) expect(side * (width / 2 + 25), false, false);
      }
    });
  }
  assert.ok(tried > 300, String(tried));
});

test('yhden checkpointin rata: kierrokset, sijoitus ja oikaisuilmoitus toimivat', () => {
  const track = LL.buildTrack(LL.cleanTrack({ ...oval, checkpoints: [[590, 110, 690, 110]] }));
  assert.deepEqual(LL.checkTrack(track, true), []);
  const race = LL.createRace(track, ['perus']), [car] = race.cars;
  let before = -Infinity, missed = 0;
  while (!race.over && race.time < 90) {
    LL.stepRace(race, [LL.testDriver(car, track, 200)]);
    missed = Math.max(missed, car.missedFor);
    if (race.time > 0 && !car.finished) { assert.ok(car.dist > before - 8); before = car.dist; }
  }
  assert.equal(car.passed, 3 * 2 + 1);
  assert.ok(Math.abs(car.dist - 3 * track.length) < 20);
  assert.equal(missed, 0);
});

test('syrjäinen checkpoint on huomautus, ei virhe, ja vanha linkki avautuu', () => {
  const found = check({ checkpoints: [[600, 380, 700, 380]] }, true);
  assert.deepEqual(found.map((p) => p.error), [false]);
  const old = JSON.parse(Buffer.from(LL.encodeTrack(LL.cleanTrack(oval)), 'base64url').toString());
  const pack = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
  old[0] = 1; old.pop(); old[old.length - 1] = [1, 2, 0, 4, 5, 0];
  assert.deepEqual(LL.decodeTrack(pack(old)).checkpoints, []);
  old[0] = 3;
  assert.equal(LL.decodeTrack(pack(old)), null);
});

test('radan tunnus riippuu radasta, ei nimestä', () => {
  const id = (more) => LL.cleanTrack({ ...oval, ...more }).id;
  assert.match(id(), /^oma-[a-z0-9]{11}$/);
  assert.equal(id(), id({ name: 'Toinen nimi' }));
  assert.notEqual(id(), id({ width: 95 }));
  assert.equal(LL.decodeTrack(LL.encodeTrack(LL.cleanTrack(oval))).id, id());
});

test('pyöreästä hyppyristä hyppää tulosuuntaan joka suunnasta', () => {
  const def = LL.cleanTrack({ ...oval, domes: [[640, 380, 30]] });
  assert.deepEqual(LL.decodeTrack(LL.encodeTrack(def)).domes, [[640, 380, 30]]);
  const track = LL.buildTrack(def);
  const go = (a, speed) => {
    const race = LL.createRace(track, ['perus']), [car] = race.cars;
    race.time = 1;
    const dx = Math.cos(a), dy = Math.sin(a);
    Object.assign(car, { x: 640 - dx * 45, y: 380 - dy * 45, angle: a, vx: dx * speed, vy: dy * speed });
    for (let i = 0; i < 40; i++) {
      LL.stepRace(race, [{ steer: 0, throttle: 1, brake: 0 }]);
      if (car.air > 0) return Math.abs(Math.atan2(Math.sin(Math.atan2(car.vy, car.vx) - a), Math.cos(Math.atan2(car.vy, car.vx) - a))) < 0.05;
    }
    return false;
  };
  for (let a = 0; a < 6.2; a += 0.7) assert.ok(go(a, 250), `suunta ${a}`);
  assert.equal(go(0, 50), false);
});

test('vino risteys hylätään', () => {
  const line = [[100, 300], [300, 480], [640, 400], [980, 320], [1180, 400], [980, 480], [640, 400], [300, 320]];
  assert.match(texts(check({ line })), /vino|lähellä|suoralla/);
});

test('jakokoodin purku ei luota sisältöön', () => {
  const pack = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const flat = oval.line.flat();
  const make = (name, line, ...rest) => LL.decodeTrack(pack([1, name, 0, 0, 94, 5, line, ...rest]));
  for (const bad of ['', '%%%', 'aGVp', pack({}), pack([2, 'x']), pack([1, 'x', 0, 0, 94, 5, [1, 2]]), 'a'.repeat(20000), null, 5]) {
    assert.equal(LL.decodeTrack(bad), null);
  }
  assert.equal(make('<img onerror=x>', flat).name, 'img onerrorx');
  assert.equal(make({ a: 1 }, flat).name.length <= 20, true);
  assert.equal(make('x', [...flat, 'a', null]), null);
  const huge = make('x', flat, Array(400).fill(1e9));
  assert.ok(huge.sand.length <= 20 && huge.sand.every((s) => s[0] <= 1280 && s[2] <= 200));
  const odd = LL.decodeTrack(pack([1, 'x', 99, '__proto__', 1e9, -5, flat]));
  assert.deepEqual([odd.ground, odd.road, odd.width, odd.laps], ['grass', 'asphalt', 110, 1]);
  assert.equal(make('x', Array(60).fill(0).flatMap((_, i) => (i % 2 ? [0, 0] : [1280, 720]))), null); // liian pitkä
});

test('omat radat säilyvät muistissa, ja rikkinäinen tieto ohitetaan', () => {
  const d = {}, storage = { getItem: (k) => d[k] || null, setItem: (k, v) => { d[k] = v; } };
  const store = LL.createTrackStore(storage), a = store.add(LL.cleanTrack(oval));
  assert.equal(store.add(LL.cleanTrack(oval)), a);
  store.update(a, { ...a.def, name: 'Uusi nimi' });
  assert.deepEqual(LL.createTrackStore(storage).defs().map((t) => t.name), ['Uusi nimi']);
  d['liukas-luikas.tracks'] = JSON.stringify([{ id: 'x', code: 'roskaa' }, ...JSON.parse(d['liukas-luikas.tracks'])]);
  assert.equal(LL.createTrackStore(storage).list().length, 1);
  store.remove(a);
  assert.equal(LL.createTrackStore(storage).list().length, 0);
});

test('satunnaiset radat eivät kaada tarkistusta', () => {
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 25; i++) {
    const line = Array.from({ length: 4 + Math.floor(rnd() * 10) }, () => [rnd() * 1280, rnd() * 720]);
    const def = LL.cleanTrack({ ...oval, line, jumps: [[rnd() * 1280, rnd() * 720]] });
    if (def) assert.ok(Array.isArray(LL.checkTrack(LL.buildTrack(def))));
  }
});
