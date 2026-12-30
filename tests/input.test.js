const test = require('node:test');
const assert = require('node:assert');
require('../shared/input.js');

function setup(maxPlayers) {
  const handlers = {};
  const pads = [];
  const input = GameInput.create({
    maxPlayers,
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
