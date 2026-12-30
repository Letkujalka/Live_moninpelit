const test = require('node:test');
const assert = require('node:assert');
require('../shared/input.js');

function memory() {
  const data = {};
  return { getItem: (k) => data[k] || null, setItem: (k, v) => { data[k] = v; }, removeItem: (k) => { delete data[k]; } };
}
function setup(maxPlayers, storage = memory()) {
  const handlers = {};
  const pads = [];
  const input = GameInput.create({
    maxPlayers,
    storage,
    target: { addEventListener: (t, f) => { handlers[t] = f; } },
    getGamepads: () => pads,
  });
  const key = (type, code, extra) => handlers[type]({ code, preventDefault() {}, ...extra });
  return { input, pads, key, blur: () => handlers.blur() };
}
function pad(index, down = [], axes = [0, 0]) {
  return { index, id: 'pad', connected: true, mapping: 'standard', axes,
    buttons: Array.from({ length: 17 }, (_, i) => (
      { pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) };
}

test('kaksi näppäimistöpelaajaa ohjaa toisistaan riippumatta', () => {
  const { input, key } = setup();
  key('keydown', 'ArrowLeft'); key('keydown', 'KeyD');
  input.poll();
  assert.equal(input.devices.get('kb1').state.x, -1);
  assert.equal(input.devices.get('kb2').state.x, 1);
});

test('pollien välissä päättynyt painallus ei katoa', () => {
  const { input, key } = setup();
  key('keydown', 'Enter'); key('keyup', 'Enter');
  input.poll();
  assert.equal(input.devices.get('kb1').pressed.a, true);
  input.poll();
  assert.equal(input.devices.get('kb1').state.a, false);
});

test('ikkunan vaihto vapauttaa näppäimet', () => {
  const { input, key, blur } = setup();
  key('keydown', 'KeyW'); blur(); input.poll();
  assert.equal(input.devices.get('kb2').state.y, 0);
});

test('pohjassa pidetty nappi on pressed vain kerran', () => {
  const { input, pads } = setup();
  pads[0] = pad(0, [0]);
  input.poll();
  assert.equal(input.devices.get('pad0').pressed.a, true);
  input.poll();
  assert.equal(input.devices.get('pad0').pressed.a, false);
});

test('tatin kuollut alue ja liipaisin', () => {
  const { input, pads } = setup();
  pads[0] = pad(0, [7], [0.1, -1]);
  input.poll();
  const s = input.devices.get('pad0').state;
  assert.deepEqual([s.x, s.y, s.rt], [0, -1, 1]);
});

test('irronnut ohjain säilyttää paikkansa ja palaa siihen', () => {
  const { input, pads } = setup();
  pads[0] = pad(0, [0]);
  input.poll(); input.joinPressed();
  pads[0] = null; input.poll();
  assert.equal(input.players[0].connected, false);
  assert.equal(input.players[0].state.a, false);
  pads[0] = pad(0); input.poll();
  assert.equal(input.players.length, 1);
  assert.equal(input.players[0].connected, true);
});

test('pelaajien enimmäismäärä pitää', () => {
  const { input, pads } = setup(2);
  for (let i = 0; i < 3; i++) pads[i] = pad(i, [0]);
  input.poll(); input.joinPressed();
  assert.equal(input.players.length, 2);
});

test('oletukset: Enter hyväksyy, välilyönti on nuolipelaajan ase', () => {
  const { input, key } = setup();
  key('keydown', 'Enter'); key('keydown', 'Space');
  input.poll();
  const kb1 = input.devices.get('kb1'), kb2 = input.devices.get('kb2');
  assert.ok(kb1.pressed.a && kb1.pressed.d && !kb1.pressed.b);
  assert.ok(!kb2.pressed.a && !kb2.pressed.d);
});

test('vaihdettu näppäin toimii, vanha ei, ja valinta säilyy', () => {
  const store = memory();
  const { input, key } = setup(4, store);
  assert.equal(input.setKey('kb1', 'd', 'Semicolon', 'ö'), null);
  assert.equal(input.keyboards[0].names.d, 'Ö');
  key('keydown', 'Space'); input.poll();
  assert.equal(input.devices.get('kb1').state.d, false);
  key('keydown', 'Semicolon'); input.poll();
  assert.equal(input.devices.get('kb1').state.d, true);
  const again = setup(4, store).input;
  assert.equal(again.keyboards[0].codes.d, 'Semicolon');
  again.resetKeys();
  assert.equal(setup(4, store).input.keyboards[0].codes.d, 'Space');
});

test('varattu tai kielletty näppäin hylätään', () => {
  const { input } = setup();
  assert.match(input.setKey('kb2', 'd', 'Space', ' '), /jo käytössä/); // toisen pelaajan ase
  assert.match(input.setKey('kb1', 'd', 'Enter', 'Enter'), /jo käytössä/); // oma käsijarru
  assert.ok(input.setKey('kb1', 'd', 'ShiftRight', 'Shift'));
  assert.equal(input.setKey('kb1', 'b', 'Space', ' '), null); // valikko ja peli saavat jakaa
  assert.equal(input.keyboards[0].codes.d, 'Space');
});

test('rikkinäinen tallennus ei estä peliä', () => {
  const store = memory();
  store.setItem('moninpelit.keys', '{"kb1":{"up":5}}');
  assert.equal(setup(4, store).input.keyboards[0].codes.up, 'ArrowUp');
});
