// Tulostaulu ja pelaajien nimet (L-näppäin tai linkki aulassa).
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};

  LL.createBoard = function (online) {
    const panel = document.getElementById('board');
    const table = panel.querySelector('table'), status = panel.querySelector('.message');
    const tracks = panel.querySelector('.tracks'), cars = panel.querySelector('select');
    let times = [], track = LL.TRACKS[0].id;

    LL.PLAYER_COLORS.forEach((color, i) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      Object.assign(input, { maxLength: 10, value: online.names[i], placeholder: color.name, autocomplete: 'off' });
      label.style.color = color.main;
      label.append(color.name, input);
      input.addEventListener('change', () => { input.value = online.setName(i, input.value); });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') input.blur(); });
      panel.querySelector('.names').append(label);
    });
    for (const t of LL.TRACKS) {
      const button = Object.assign(document.createElement('button'), { textContent: t.name });
      button.dataset.track = t.id;
      button.addEventListener('click', () => { track = t.id; draw(); });
      tracks.append(button);
    }
    cars.append(new Option('Kaikki autot', ''));
    for (const [id, car] of Object.entries(LL.CARS)) cars.append(new Option(car.name, id));
    cars.addEventListener('change', () => { cars.blur(); draw(); });

    function draw() {
      for (const b of tracks.children) b.classList.toggle('on', b.dataset.track === track);
      table.replaceChildren();
      LL.boardRows(times, track, cars.value).forEach((t, i) => {
        const row = table.insertRow();
        const car = LL.CARS[t.car] ? LL.CARS[t.car].name : t.car;
        for (const value of [`${i + 1}.`, t.name, car, LL.formatTime(Number(t.time))]) row.insertCell().textContent = value;
      });
    }

    async function load() {
      if (!online.enabled) { status.textContent = 'Tulostaulua ei ole vielä otettu käyttöön.'; return; }
      status.textContent = 'Haetaan aikoja…';
      try {
        times = await online.load();
        status.textContent = times.length ? '' : 'Ei vielä aikoja. Aja ensimmäinen!';
      } catch (e) {
        status.textContent = 'Tulostauluun ei saatu yhteyttä.';
      }
      draw();
    }

    function toggle() {
      if (!panel.hidden && panel.contains(document.activeElement)) document.activeElement.blur(); // tallentaa nimen
      panel.hidden = !panel.hidden;
      if (!panel.hidden) { draw(); load(); }
      return !panel.hidden;
    }
    panel.querySelector('.close').addEventListener('click', toggle);
    panel.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') e.target.blur(); });
    return { toggle };
  };
})(globalThis);
