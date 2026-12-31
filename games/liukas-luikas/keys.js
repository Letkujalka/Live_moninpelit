// Näppäinten vaihto. Asetukset tallentaa shared/input.js.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  // F, M, T, N ja L ovat pelin omia pikanäppäimiä.
  const RESERVED = ['KeyF', 'KeyM', 'KeyT', 'KeyN', 'KeyL'];
  const ACTIONS = [['up', 'Kaasu'], ['down', 'Jarru'], ['left', 'Vasemmalle'], ['right', 'Oikealle'],
    ['d', 'Ase'], ['c', 'Käsijarru'], ['a', 'Hyväksy / liity'], ['b', 'Peru / poistu'], ['start', 'Tauko']];

  LL.createKeyPanel = function (input) {
    const panel = document.getElementById('keys');
    const table = panel.querySelector('table'), message = panel.querySelector('.message');
    let waiting = null; // { keyboard, action, button }
    const buttons = [];

    function refresh() {
      for (const b of buttons) {
        const active = waiting && waiting.button === b.button;
        b.button.textContent = active ? 'Paina näppäintä…' : b.keyboard.names[b.action];
        b.button.classList.toggle('waiting', !!active);
      }
    }
    function say(text) { message.textContent = text; }
    function toggle() {
      panel.hidden = !panel.hidden;
      waiting = null;
      say('Klikkaa näppäintä, jonka haluat vaihtaa.');
      refresh();
      return !panel.hidden;
    }

    const head = table.insertRow();
    head.insertCell();
    for (const k of input.keyboards) head.insertCell().textContent = k.label.replace('Näppäimistö: ', '');
    for (const [action, name] of ACTIONS) {
      const row = table.insertRow();
      row.insertCell().textContent = name;
      for (const keyboard of input.keyboards) {
        const button = document.createElement('button');
        row.insertCell().append(button);
        buttons.push({ button, keyboard, action });
        button.addEventListener('click', () => {
          waiting = { keyboard, action, button };
          say('Paina uutta näppäintä. Esc peruu.');
          refresh();
        });
      }
    }

    // Kaappausvaihe: odotettu painallus ei saa päätyä peliin eikä pikanäppäimiin.
    root.addEventListener('keydown', (e) => {
      if (!waiting) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Escape') say('Peruttu.');
      else {
        const error = RESERVED.includes(e.code) ? 'F, M, T, N ja L ovat pelin pikanäppäimiä. Valitse toinen.'
          : input.setKey(waiting.keyboard.id, waiting.action, e.code, e.key);
        if (error) { say(error); return; } // odottaa edelleen kelvollista näppäintä
        say('Vaihdettu.');
      }
      waiting = null;
      refresh();
    }, true);

    panel.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') e.target.blur(); });
    panel.querySelector('.reset').addEventListener('click', () => {
      input.resetKeys();
      waiting = null;
      say('Oletusnäppäimet palautettu.');
      refresh();
    });
    panel.querySelector('.close').addEventListener('click', toggle);
    refresh();
    return { toggle };
  };
})(globalThis);
