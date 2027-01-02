// Tulostaulu ja pelaajien nimet (L-näppäin tai linkki aulassa).
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};

  LL.createBoard = function (online, store) {
    const panel = document.getElementById('board');
    const table = panel.querySelector('table'), status = panel.querySelector('.message');
    const tracks = panel.querySelector('.tracks'), cars = panel.querySelector('.cars');
    const own = panel.querySelector('.own');
    let track = LL.TRACKS[0].id;
    const loaded = {}; // haetut ajat: '' = kiinteätunnuksiset radat yhdessä, muut radan tunnuksella
    const group = () => (/^oma-/.test(track) ? track : '');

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
      button.addEventListener('click', () => { track = t.id; load(); });
      tracks.append(button);
    }
    own.addEventListener('change', () => { own.blur(); if (own.value) { track = own.value; load(); } });
    cars.append(new Option('Kaikki autot', ''));
    for (const [id, car] of Object.entries(LL.CARS)) cars.append(new Option(car.name, id));
    cars.addEventListener('change', () => { cars.blur(); draw(); });

    function draw() {
      for (const b of tracks.children) b.classList.toggle('on', b.dataset.track === track);
      own.value = LL.TRACKS.some((t) => t.id === track) ? '' : track;
      table.replaceChildren();
      LL.boardRows(loaded[group()] || [], track, cars.value).forEach((t, i) => {
        const row = table.insertRow();
        const car = LL.CARS[t.car] ? LL.CARS[t.car].name : t.car;
        for (const value of [`${i + 1}.`, t.name, car, LL.formatTime(Number(t.time))]) row.insertCell().textContent = value;
      });
    }

    async function load() {
      draw();
      if (!online.enabled) { status.textContent = 'Tulostaulua ei ole vielä otettu käyttöön.'; return; }
      const key = group();
      let text = '';
      status.textContent = 'Haetaan aikoja…';
      try {
        loaded[key] = await online.load(key);
      } catch (e) {
        text = 'Tulostauluun ei saatu yhteyttä.';
      }
      if (key !== group()) return; // valinta vaihtui haun aikana
      draw();
      status.textContent = text || (table.rows.length ? '' : 'Ei vielä aikoja. Aja ensimmäinen!');
    }

    function toggle() {
      if (!panel.hidden && panel.contains(document.activeElement)) document.activeElement.blur(); // tallentaa nimen
      panel.hidden = !panel.hidden;
      if (!panel.hidden) {
        const defs = [...store.defs()];
        defs.push(...LL.series.tracks.filter((t) => t.gallery));
        own.replaceChildren(new Option('Omat radat…', ''), ...defs.map((d) => new Option(d.name, d.id)));
        own.hidden = !defs.length;
        const known = [...LL.TRACKS, ...defs];
        if (LL.series.tracks.length === 1) track = LL.series.tracks[0].id;
        else if (!known.some((d) => d.id === track)) track = LL.TRACKS[0].id;
        load();
      }
      return !panel.hidden;
    }
    panel.querySelector('.close').addEventListener('click', toggle);
    panel.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') e.target.blur(); });
    return { toggle };
  };
})(globalThis);
