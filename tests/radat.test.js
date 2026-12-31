const test = require('node:test');
const assert = require('node:assert');
for (const f of ['config', 'track', 'physics', 'weapons', 'race', 'trackfile']) require(`../games/liukas-luikas/${f}.js`);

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
