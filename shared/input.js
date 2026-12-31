// Yhteinen syötekerros kaikille peleille: 2 näppäimistöpaikkaa + peliohjaimet.
// Tavallinen skripti (ei ES-moduuli), jotta pelit toimivat myös file://-osoitteesta.
//
//   const input = GameInput.create({ maxPlayers: 4 });
//   joka ruudunpäivityksessä: input.poll();
//   aulassa:                  input.joinPressed();
//   pelissä:                  input.players[0].state.x
//
// Tila on kaikille laitteille sama: x, y (-1..1, alas/oikealle positiivinen),
// lt, rt (0..1), a, b, c, d, l1, r1, start (true/false).
// pressed[nimi] on tosi vain sen pollin ajan, jolla nappi painettiin.
(function (root) {
  'use strict';

  const BUTTONS = ['a', 'b', 'c', 'd', 'l1', 'r1', 'start'];
  const DEADZONE = 0.15;

  // Näppäimistön toiminnot: a = hyväksy, b = peru, c ja d = pelin omat toiminnot, start = tauko.
  // Arvo on [KeyboardEvent.code, näytettävä nimi]. Slash on suomalaisen näppäimistön "-".
  // Valikon a/b ja pelin c/d eivät ole käytössä yhtä aikaa, joten ne voivat olla sama näppäin.
  const KEYBOARDS = [
    { id: 'kb1', label: 'Näppäimistö: nuolet', keys: {
      up: ['ArrowUp', 'ylös'], down: ['ArrowDown', 'alas'], left: ['ArrowLeft', 'vasen'], right: ['ArrowRight', 'oikea'],
      a: ['Enter', 'Enter'], b: ['Slash', '-'], c: ['Enter', 'Enter'], d: ['Space', 'välilyönti'],
      start: ['Backspace', 'askelpalautin'] } },
    { id: 'kb2', label: 'Näppäimistö: WASD', keys: {
      up: ['KeyW', 'W'], down: ['KeyS', 'S'], left: ['KeyA', 'A'], right: ['KeyD', 'D'],
      a: ['KeyE', 'E'], b: ['KeyQ', 'Q'], c: ['KeyQ', 'Q'], d: ['KeyE', 'E'],
      start: ['Tab', 'sarkain'] } },
  ];
  const STORAGE_KEY = 'moninpelit.keys';
  // Ctrl+W sulkee välilehden, ja viisi Shiftin painallusta avaa Windowsin alas jäävät näppäimet.
  const FORBIDDEN = /^(Control|Shift|Alt|Meta|OS|Escape|CapsLock|F\d)/;
  const KEY_NAMES = { Space: 'välilyönti', Enter: 'Enter', NumpadEnter: 'Num Enter', Backspace: 'askelpalautin',
    Tab: 'sarkain', ArrowUp: 'ylös', ArrowDown: 'alas', ArrowLeft: 'vasen', ArrowRight: 'oikea' };

  function keyName(code, key) {
    if (KEY_NAMES[code]) return KEY_NAMES[code];
    if (code.startsWith('Numpad')) return 'Num ' + (key && key.length === 1 ? key : code.slice(6));
    return key && key.length === 1 ? key.toUpperCase() : code;
  }

  function emptyState() {
    const s = { x: 0, y: 0, lt: 0, rt: 0 };
    for (const b of BUTTONS) s[b] = false;
    return s;
  }

  // Kuolleen alueen jälkeen skaalataan niin, että ohjaus alkaa pehmeästi nollasta.
  function deadzone(v) {
    const m = Math.abs(v || 0);
    return m < DEADZONE ? 0 : Math.sign(v) * Math.min(1, (m - DEADZONE) / (1 - DEADZONE));
  }

  function readKeyboard(map, isDown) {
    const s = emptyState();
    s.x = (isDown(map.right) ? 1 : 0) - (isDown(map.left) ? 1 : 0);
    s.y = (isDown(map.down) ? 1 : 0) - (isDown(map.up) ? 1 : 0);
    for (const b of ['a', 'b', 'c', 'd', 'start']) s[b] = isDown(map[b]);
    return s;
  }

  // W3C:n "standard"-asettelu: a=X, b=O, c=neliö, d=kolmio, start=Options.
  function readGamepad(pad) {
    const s = emptyState();
    const on = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
    const value = (i) => (pad.buttons[i] ? pad.buttons[i].value : 0);
    s.x = on(14) || on(15) ? (on(15) ? 1 : 0) - (on(14) ? 1 : 0) : deadzone(pad.axes[0]);
    s.y = on(12) || on(13) ? (on(13) ? 1 : 0) - (on(12) ? 1 : 0) : deadzone(pad.axes[1]);
    s.a = on(0); s.b = on(1); s.c = on(2); s.d = on(3);
    s.l1 = on(4); s.r1 = on(5);
    s.lt = value(6); s.rt = value(7);
    s.start = on(9);
    return s;
  }

  function create(options) {
    const opts = options || {};
    const maxPlayers = opts.maxPlayers || 4;
    const target = opts.target || root;
    const getGamepads = opts.getGamepads ||
      (() => (root.navigator && root.navigator.getGamepads ? root.navigator.getGamepads() : []));

    const held = new Set();
    const tapped = new Set(); // painallus, joka ehti päättyä ennen seuraavaa pollia
    const devices = new Map();
    const players = [];

    // Näppäimet: codes[toiminto] luetaan, names[toiminto] näytetään pelaajalle.
    const keyboards = KEYBOARDS.map((k) => ({ id: k.id, label: k.label, codes: {}, names: {} }));
    let gameKeys = new Set();
    let storage = opts.storage;
    try { storage = storage || root.localStorage; } catch (e) { /* selain estää tallennuksen */ }

    function applyKeys(saved) {
      keyboards.forEach((k, i) => {
        for (const action in KEYBOARDS[i].keys) {
          const own = saved && saved[k.id] && saved[k.id][action];
          const [code, name] = Array.isArray(own) && own.every((v) => typeof v === 'string')
            ? own : KEYBOARDS[i].keys[action];
          k.codes[action] = code;
          k.names[action] = name;
        }
      });
      gameKeys = new Set(keyboards.flatMap((k) => Object.values(k.codes)));
    }
    let stored = null;
    try { stored = JSON.parse(storage.getItem(STORAGE_KEY)); } catch (e) { /* ei tallennettuja */ }
    applyKeys(stored);

    function saveKeys() {
      const all = {};
      for (const k of keyboards) {
        all[k.id] = {};
        for (const action in k.codes) all[k.id][action] = [k.codes[action], k.names[action]];
      }
      try { storage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch (e) { /* voimassa tämän kerran */ }
      return all;
    }

    // Vaihtaa näppäimen. Palauttaa virheilmoituksen tai null, jos vaihto onnistui.
    function setKey(id, action, code, key) {
      if (!code || FORBIDDEN.test(code)) return 'Tätä näppäintä ei voi käyttää. Valitse toinen.';
      const menu = (x) => x === 'a' || x === 'b', game = (x) => x === 'c' || x === 'd';
      for (const k of keyboards) {
        for (const other in k.codes) {
          if (k.codes[other] !== code || (k.id === id && other === action)) continue;
          const mayShare = k.id === id && ((menu(action) && game(other)) || (game(action) && menu(other)));
          if (!mayShare) return `${keyName(code, key)} on jo käytössä (${k.label.replace('Näppäimistö: ', '')}). Valitse toinen.`;
        }
      }
      const k = keyboards.find((x) => x.id === id);
      k.codes[action] = code;
      k.names[action] = keyName(code, key);
      applyKeys(saveKeys());
      return null;
    }
    function resetKeys() {
      try { storage.removeItem(STORAGE_KEY); } catch (e) { /* ei tallennettuja */ }
      applyKeys(null);
    }

    // Tekstikenttään kirjoitettaessa näppäimet kuuluvat kentälle.
    const typing = (e) => !!e.target && (/^(TEXTAREA|SELECT)$/.test(e.target.tagName) ||
      (e.target.tagName === 'INPUT' && e.target.type === 'text'));

    target.addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (!gameKeys.has(e.code) || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault(); // ei vieritystä eikä kohdistuksen siirtoa
      if (e.repeat) return;
      held.add(e.code);
      tapped.add(e.code);
    });
    target.addEventListener('keyup', (e) => held.delete(e.code));
    // Ikkunan vaihtuessa keyup jää tulematta, ja näppäin jäisi pohjaan.
    target.addEventListener('blur', () => { held.clear(); tapped.clear(); });

    function update(id, type, label, state, extra) {
      let d = devices.get(id);
      if (!d) {
        d = { id, type, state: emptyState(), pressed: {} };
        devices.set(id, d);
      }
      for (const b of BUTTONS) d.pressed[b] = state[b] && !d.state[b];
      Object.assign(d, { label, state, connected: true }, extra);
    }

    function poll() {
      const isDown = (code) => held.has(code) || tapped.has(code);
      for (const k of keyboards) update(k.id, 'keyboard', k.label, readKeyboard(k.codes, isDown));
      tapped.clear();

      const seen = new Set();
      for (const pad of Array.from(getGamepads() || [])) {
        if (!pad || !pad.connected) continue;
        const id = 'pad' + pad.index;
        seen.add(id);
        update(id, 'gamepad', pad.id, readGamepad(pad),
          { standard: pad.mapping === 'standard', pad });
      }
      // Irronnut ohjain pitää pelaajapaikkansa; pelin kuuluu mennä tauolle.
      for (const d of devices.values()) {
        if (d.type === 'gamepad' && !seen.has(d.id)) {
          d.connected = false;
          d.state = emptyState();
          d.pressed = {};
        }
      }
    }

    // Liittää laitteet, joilla painettiin juuri A. Palauttaa uudet pelaajat.
    function joinPressed() {
      const joined = [];
      for (const d of devices.values()) {
        if (players.length >= maxPlayers) break;
        if (d.pressed.a && !players.includes(d)) {
          players.push(d);
          joined.push(d);
        }
      }
      return joined;
    }

    function leave(device) {
      const i = players.indexOf(device);
      if (i >= 0) players.splice(i, 1);
    }

    function rumble(device, strength, ms) {
      const actuator = device.pad && device.pad.vibrationActuator;
      if (!device.connected || !actuator || !actuator.playEffect) return;
      actuator.playEffect('dual-rumble', {
        duration: ms, strongMagnitude: strength, weakMagnitude: strength,
      }).catch(() => {}); // tärinä on lisämauste, ei virhe
    }

    return { poll, joinPressed, leave, rumble, players, devices, keyboards, setKey, resetKeys };
  }

  root.GameInput = { create, BUTTONS };
})(globalThis);
