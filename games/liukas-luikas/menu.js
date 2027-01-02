// Aloitusnäkymä: mitä ajetaan. Toimii hiirellä sekä kaikilla pelin ohjaimilla (suunnat ja hyväksy).
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const STORE = 'liukas-luikas.series';
  const LAPS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 15]; // 0 = radan oma määrä
  const COLORS = { grass: '#2f6b35', desert: '#c79a5b', snow: '#dfe8f0', asphalt: '#55555f', gravel: '#8a6a48' };

  // Pikkukuva ilman radan raskasta laskentaa.
  LL.trackThumbnail = function (def) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 256, height: 144 });
    const ctx = canvas.getContext('2d');
    const ovals = (list, color) => (list || []).forEach(([x, y, rx, ry]) => {
      ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill();
    });
    ctx.fillStyle = COLORS[def.ground]; ctx.fillRect(0, 0, 256, 144);
    ctx.scale(0.2, 0.2);
    ovals(def.sand, '#dcc07c');
    const { pts } = LL.sampleLine(def.line, false);
    for (const [color, width] of [['#f4f2ea', def.width + 12], [COLORS[def.road], def.width]]) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round';
      ctx.beginPath(); pts.forEach((p) => ctx.lineTo(p.x, p.y)); ctx.closePath(); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-atop';
    ovals(def.pits, '#dcc07c');
    ovals((def.ice || []).map(([x, y, rx, ry]) => [x, y, Math.min(rx, 46), Math.min(ry, 46)]), '#a8dcf5');
    ovals((def.domes || []).map(([x, y, r]) => [x, y, r, r]), '#ffb52e');
    ovals((def.jumps || []).map(([x, y]) => [x, y, 22, 22]), '#ffb52e');
    const s = pts[0], half = def.width / 2;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(s.x + s.ty * half, s.y - s.tx * half); ctx.lineTo(s.x - s.ty * half, s.y + s.tx * half); ctx.stroke();
    return canvas;
  };

  // hooks: { done() = jatka autojen valintaan, move() = ääni valikossa liikkuessa }
  LL.createMenu = function (store, hooks) {
    const panel = document.getElementById('menu');
    const $ = (name) => panel.querySelector(`[data-id="${name}"]`);
    const held = new Map(); // laite -> edellinen suunta
    let extra = []; // gallerian radat, joita on ajettu tällä kerralla
    let keys = [], preset = 0, laps = 0, items = true;

    // Omalla radalla avain on tallennuspaikka, joten valinta säilyy, kun rataa muokataan.
    const keyOf = (def) => { const own = store.find(def); return own ? `oma:${own.id}` : def.key || def.id; };
    const available = () => [...LL.TRACKS, ...store.defs(), ...extra];
    try {
      const saved = JSON.parse(root.localStorage.getItem(STORE));
      if (saved && Array.isArray(saved.keys)) {
        preset = LL.PRESETS[saved.preset] ? saved.preset : -1;
        if (preset < 0 || LL.PRESETS[preset].random) keys = saved.keys.map(String); // muuten ohjelman nykyiset radat
        laps = LAPS.includes(saved.laps) ? saved.laps : 0;
        items = saved.items !== false;
      }
    } catch (e) { /* ensimmäinen kerta tai tallennus estetty */ }

    function apply() {
      const all = new Map(available().map((d) => [keyOf(d), d]));
      keys = keys.filter((k) => all.has(k));
      if (!keys.length && preset >= 0) keys = LL.presetTracks(LL.PRESETS[preset]).map(keyOf);
      if (keys.length) LL.series.tracks = keys.map((k) => all.get(k)); // tyhjennys ei vie taustarataa
      LL.series.laps = laps;
      try { root.localStorage.setItem(STORE, JSON.stringify({ keys, preset, laps, items })); } catch (e) { /* voimassa tämän kerran */ }
    }

    const make = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text || '', className: className || '' });
    LL.PRESETS.forEach((p, i) => {
      const b = make('button');
      b.append(make('strong', p.name), make('small', p.info));
      b.addEventListener('click', () => { preset = i; keys = []; apply(); refresh(); });
      $('presets').append(b);
    });
    const thumbs = new WeakMap();
    function drawTracks() {
      const active = document.activeElement && document.activeElement.dataset.key;
      $('tracks').replaceChildren(...available().map((def) => {
        const b = make('button'), key = keyOf(def);
        if (!thumbs.has(def)) thumbs.set(def, LL.trackThumbnail(def));
        b.dataset.key = key;
        b.append(thumbs.get(def), make('strong', def.name),
          make('small', `${def.gallery ? (def.author ? `tekijä ${def.author}` : 'galleria') : def.custom ? 'oma rata' : LL.trackInfo(def)}`), make('b'));
        b.addEventListener('click', () => {
          keys = keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key];
          preset = -1;
          apply(); refresh();
        });
        return b;
      }));
      const again = active && [...$('tracks').children].find((b) => b.dataset.key === active);
      if (again) again.focus();
    }
    function refresh() {
      [...$('presets').children].forEach((b, i) => b.classList.toggle('on', i === preset));
      for (const b of $('tracks').children) {
        const at = keys.indexOf(b.dataset.key);
        b.classList.toggle('on', at >= 0);
        b.querySelector('b').textContent = at >= 0 ? at + 1 : '';
      }
      const n = keys.length;
      $('count').textContent = n ? `${n} valittu, ajetaan numerojärjestyksessä` : 'Valitse vähintään yksi rata';
      $('laps').textContent = laps ? String(laps) : 'radan oma';
      $('less').disabled = laps === LAPS[0]; $('more').disabled = laps === LAPS[LAPS.length - 1];
      $('items').textContent = items ? 'PÄÄLLÄ' : 'POIS'; $('items').classList.toggle('on', items);
      $('clear').disabled = !n;
      $('next').disabled = !n;
    }
    const click = (name, fn) => $(name).addEventListener('click', () => {
      fn(); apply(); refresh();
      if ($(name).disabled) (name === 'less' ? $('more') : name === 'more' ? $('less') : $('tracks').firstChild).focus();
    });
    click('less', () => { laps = LAPS[Math.max(0, LAPS.indexOf(laps) - 1)]; });
    click('more', () => { laps = LAPS[Math.min(LAPS.length - 1, LAPS.indexOf(laps) + 1)]; });
    click('items', () => { items = !items; });
    click('clear', () => { keys = []; preset = -1; });
    $('next').addEventListener('click', () => { if (keys.length) hooks.done(); });

    // Siirtyy lähimpään nappiin painetussa suunnassa.
    function move(dx, dy) {
      const buttons = [...panel.querySelectorAll('button')].filter((b) => !b.disabled);
      const now = panel.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON' ? document.activeElement : null;
      if (!now) { $('next').focus(); return; }
      const a = now.getBoundingClientRect();
      let best = null, bestCost = Infinity;
      for (const b of buttons) {
        if (b === now) continue;
        const r = b.getBoundingClientRect();
        const ahead = dx ? (dx > 0 ? r.left - a.right : a.left - r.right) : (dy > 0 ? r.top - a.bottom : a.top - r.bottom);
        if (ahead < -4) continue;
        const aside = dx ? Math.max(0, r.top - a.bottom, a.top - r.bottom) + Math.abs(r.top + r.bottom - a.top - a.bottom) / 8
          : Math.max(0, r.left - a.right, a.left - r.right) + Math.abs(r.left + r.right - a.left - a.right) / 8;
        if (dx && (r.top > a.bottom - 4 || r.bottom < a.top + 4)) continue; // sivusuunnassa vain samalla rivillä
        const cost = ahead + aside * 2;
        if (cost < bestCost) { bestCost = cost; best = b; }
      }
      if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); hooks.move(); }
    }

    function update(devices) {
      if (document.querySelector('.dialog:not([hidden])')) { held.clear(); return; }
      for (const d of devices) {
        const { x, y } = d.state;
        const dir = Math.abs(y) > 0.5 ? [0, Math.sign(y)] : Math.abs(x) > 0.5 ? [Math.sign(x), 0] : null;
        const id = dir ? dir.join() : '';
        if (dir && held.get(d) === '') move(...dir);
        held.set(d, id); // näkymään tultaessa pohjassa ollut suunta ei liikuta valintaa
        if (d.pressed.a) {
          const now = document.activeElement;
          if (panel.contains(now) && now.tagName === 'BUTTON') now.click(); else $('next').focus();
          hooks.move();
          return;
        }
        if (d.pressed.start && keys.length) { hooks.done(); return; }
      }
    }

    apply();
    if (!keys.length) { preset = 0; apply(); } // tallennettuja ratoja ei enää ole
    return {
      update,
      items: () => items,
      show(visible) {
        if (visible === !panel.hidden) return;
        panel.hidden = !visible;
        if (visible) { held.clear(); drawTracks(); refresh(); $('next').focus(); } else if (document.activeElement) document.activeElement.blur();
      },
      // Yksi rata editorista, linkistä tai galleriasta.
      choose(def) {
        if (def.gallery && !extra.some((d) => d.id === def.id)) extra.push(def);
        keys = [keyOf(extra.find((d) => d.id === def.id) || def)];
        preset = -1;
        apply();
      },
      // Omat radat ovat voineet muuttua editorissa.
      refresh() { if (!keys.length) preset = Math.max(0, preset); apply(); if (!panel.hidden) { drawTracks(); refresh(); } },
    };
  };
})(globalThis);
