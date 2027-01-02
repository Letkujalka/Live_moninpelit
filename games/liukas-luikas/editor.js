// Rataeditori: muokkaa radan dataa (LL.TRACKS-muoto), piirtää esikatselun ja tekee jakolinkin.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const W = LL.WORLD_W, H = LL.WORLD_H;
  // Paikallisesti avattu peli jakaa linkin julkaistulle sivulle.
  const SITE = 'https://letkujalka.github.io/Live_moninpelit/games/liukas-luikas/index.html';
  const GRAB = 14;

  const BLANK = { name: 'Oma rata', ground: 'grass', road: 'asphalt', width: 94, laps: 5,
    line: [[640, 640], [980, 630], [1150, 500], [1150, 260], [980, 120], [640, 110], [300, 120], [130, 260], [130, 500], [300, 630]] };

  const TOOLS = {
    line: { name: 'Rata', help: 'Raahaa pisteitä. Klikkaa rataa, niin siihen tulee uusi piste. Iso piste on lähtö. Kun rata risteää, siihen tulee silta: vaihda ylittävä rata klikkaamalla ⇅-merkkiä.' },
    jumps: { name: 'Hyppyri', help: 'Klikkaa rataa. Suunta tulee radasta. Leveyttä säädetään alla.' },
    pits: { name: 'Hiekkakuoppa', help: 'Hiekkaa myös ajoradan päälle, esimerkiksi hyppyrin taakse. Neliöstä muutat kokoa.' },
    ice: { name: 'Jää', help: 'Liukas kohta ajoradalla. Radan ulkopuolella jäätä ei näy.' },
    sand: { name: 'Hiekka', help: 'Hidastava alue radan ulkopuolella.' },
    domes: { name: 'Pyöreä hyppyri', help: 'Tästä hyppää tulosuuntaan, tuli mistä suunnasta tahansa. Neliöstä muutat kokoa.' },
    checkpoints: { name: 'Checkpoint', help: 'Pelaajan pitää koskettaa viivoja numerojärjestyksessä, suunnasta viis. Muuten saa oikoa vapaasti. Raahaa päistä tai keskeltä, klikkaa tyhjää kohtaa, niin saat uuden.' },
    walls: { name: 'Rengasvalli', help: 'Klikkaa radan ulkopuolelle ja raahaa päistä.' },
    trees: { name: 'Puu / kivi', help: 'Klikkaa radan ulkopuolelle.' },
  };
  const NAMES = { grass: 'Nurmi', desert: 'Aavikko', snow: 'Lumi', asphalt: 'Asfaltti', gravel: 'Soratie' };
  const round = Math.round, copy = (v) => JSON.parse(JSON.stringify(v));

  // hooks: { play(def) = kokeile rataa pelissä, send(def, tekijä) = lähetä galleriaan, author() = oletustekijä }
  LL.createEditor = function (store, hooks) {
    const panel = document.getElementById('editor');
    const canvas = panel.querySelector('canvas'), ctx = canvas.getContext('2d');
    const $ = (name) => panel.querySelector(`[data-id="${name}"]`);
    let entry = null, def = null, track = null, preview = null;
    let tool = 'line', selected = -1, drag = null, undo = [], redo = [], problems = [], driven = null;

    // --- Radan muutokset ---
    function rebuild() {
      track = LL.buildTrack(def);
      def.bridges = track.bridges.map((b) => [round(b.x), round(b.y), b.pass]); // valinta seuraa risteystä
      preview = LL.paintPreview(track);
      problems = LL.checkTrack(track);
      driven = null;
    }
    // Muokattava tieto. Automaattiset checkpointit muuttuvat omiksi, kun niihin koskee.
    const current = () => (tool === 'checkpoints' && !def.checkpoints.length
      ? { ...def, checkpoints: track.gates.slice(1).map((g) => [...g.ends]) } : def);
    // Kelvoton muutos perutaan.
    function commit(next) {
      const clean = LL.cleanTrack(next);
      if (!clean) { say('Muutosta ei voi tehdä: rata menisi rikki.'); refresh(); return; }
      undo.push(def); redo = [];
      if (undo.length > 100) undo.shift();
      def = clean;
      save();
    }
    function save() {
      rebuild();
      if (!store.update(entry, def)) say('Selain ei anna tallentaa. Kopioi rata talteen jakolinkkinä.');
      refresh();
    }
    function step(from, to) {
      if (!from.length) return;
      to.push(def); def = from.pop(); selected = -1; save();
    }
    function load(next) {
      entry = next; def = copy(next.def); undo = []; redo = []; selected = -1;
      say(''); rebuild(); refresh();
    }
    function create(base, name) {
      load(store.add(LL.cleanTrack({ ...copy(base), name })));
    }

    // --- Ruudun tekstit ja säätimet ---
    function say(text) { $('message').textContent = text; }
    function refresh() {
      const list = $('list');
      list.replaceChildren(...store.list().map((t) => new Option(t.def.name, t.id)));
      list.value = entry.id;
      if (document.activeElement !== $('name')) $('name').value = def.name;
      $('ground').value = def.ground; $('road').value = def.road;
      $('width').value = def.width; $('laps').value = def.laps;
      $('width-value').textContent = def.width; $('laps-value').textContent = def.laps;
      for (const b of $('tools').children) b.classList.toggle('on', b.dataset.tool === tool);
      $('help').textContent = TOOLS[tool].help;
      const item = current()[tool][selected];
      $('remove').disabled = !item || (tool === 'line' && def.line.length <= 4);
      $('start').hidden = tool !== 'line'; $('start').disabled = !item || selected === 0;
      $('reverse').hidden = tool !== 'line';
      $('jump-row').hidden = !(tool === 'jumps' && item);
      if (tool === 'jumps' && item) {
        const max = LL.TRACK_LIMITS.jumpWidth[1];
        $('jump').value = item[2] || max;
        $('jump-value').textContent = item[2] ? item[2] : 'koko rata';
      }
      const checks = tool === 'checkpoints', amount = current().checkpoints.length;
      $('check-row').hidden = !checks; $('auto-checks').hidden = !checks; $('auto-checks').disabled = !def.checkpoints.length;
      $('earlier').disabled = !(checks && selected > 0); $('later').disabled = !(checks && item && selected < amount - 1);
      $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
      showProblems();
      draw();
    }
    function showProblems() {
      const rows = problems.map((p) => {
        const li = document.createElement('li');
        li.textContent = `${p.error ? '✖' : '!'} ${p.text}`;
        li.className = p.error ? 'error' : 'note';
        return li;
      });
      if (!problems.some((p) => p.error)) {
        rows.unshift(Object.assign(document.createElement('li'), { className: 'ok',
          textContent: driven ? `✔ Testikuski ajoi kierroksen: ${LL.formatTime(driven)} s` : '✔ Rata näyttää ajettavalta' }));
      }
      $('problems').replaceChildren(...rows);
    }

    // --- Piirto ---
    function draw() {
      const box = canvas.parentElement.getBoundingClientRect(), dpr = root.devicePixelRatio || 1;
      const fit = Math.min(box.width / W, box.height / H);
      if (!(fit > 0)) return;
      canvas.style.width = `${W * fit}px`; canvas.style.height = `${H * fit}px`;
      canvas.width = round(W * fit * dpr); canvas.height = round(H * fit * dpr);
      const scale = canvas.width / W;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(preview, 0, 0, W, H);
      ctx.fillStyle = '#14141c'; ctx.fillRect(0, 0, W, LL.HUD_H);
      ctx.fillStyle = '#8a8a9a'; ctx.font = '16px ui-monospace, Consolas, monospace'; ctx.textBaseline = 'middle';
      ctx.fillText('Tulospalkin alue', 12, LL.HUD_H / 2);

      const shown = drag ? drag.def : current();
      if (drag && tool === 'line') { // kevyt esitys raahauksen ajan
        const { pts } = LL.sampleLine(shown.line, false);
        ctx.beginPath(); pts.forEach((p) => ctx.lineTo(p.x, p.y)); ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255,210,63,.35)'; ctx.lineWidth = shown.width; ctx.stroke();
        ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.stroke();
      }
      drawArrows();
      ({ line: drawLine, walls: drawWalls, trees: drawPoints, jumps: drawPoints, checkpoints: drawChecks, domes: drawDomes }[tool] || drawEllipses)(shown);
      for (const p of problems) {
        if (p.x === undefined || drag) continue;
        ctx.strokeStyle = p.error ? '#ff3b30' : '#ff9d5c'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, 7); ctx.stroke();
      }
    }
    function handle(x, y, on, size = 6, square) {
      ctx.fillStyle = on ? '#ffd23f' : '#fff'; ctx.strokeStyle = '#101014'; ctx.lineWidth = 2;
      ctx.beginPath();
      if (square) ctx.rect(x - size, y - size, size * 2, size * 2); else ctx.arc(x, y, size, 0, 7);
      ctx.fill(); ctx.stroke();
    }
    function drawArrows() { // ajosuunta
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 3;
      for (let s = 60; s < track.length; s += 160) {
        const p = track.at(s), a = Math.atan2(p.ty, p.tx);
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(a - 0.6) * 11, p.y - Math.sin(a - 0.6) * 11); ctx.lineTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(a + 0.6) * 11, p.y - Math.sin(a + 0.6) * 11); ctx.stroke();
      }
    }
    function drawLine(d) {
      d.line.forEach(([x, y], i) => handle(x, y, i === selected, i ? 6 : 10));
      if (drag) return;
      ctx.font = '700 24px sans-serif'; ctx.textAlign = 'center';
      for (const b of track.bridges) {
        handle(b.x, b.y, true, 15);
        ctx.fillStyle = '#101014'; ctx.fillText('⇅', b.x, b.y + 1);
      }
      ctx.textAlign = 'left';
    }
    function drawChecks(d) {
      ctx.font = '700 15px ui-monospace, Consolas, monospace'; ctx.textAlign = 'center';
      const start = track.gates[0].ends;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(start[0], start[1]); ctx.lineTo(start[2], start[3]); ctx.stroke();
      d.checkpoints.forEach(([x1, y1, x2, y2], i) => {
        ctx.strokeStyle = i === selected ? '#ffd23f' : '#5fd0ff'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        handle(x1, y1, i === selected); handle(x2, y2, i === selected);
        handle((x1 + x2) / 2, (y1 + y2) / 2, i === selected, 11);
        ctx.fillStyle = '#101014'; ctx.fillText(String(i + 1), (x1 + x2) / 2, (y1 + y2) / 2 + 1);
      });
      ctx.textAlign = 'left';
    }
    function drawDomes(d) {
      d.domes.forEach(([x, y, r], i) => {
        ctx.strokeStyle = i === selected ? '#ffd23f' : '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
        handle(x, y, i === selected);
        if (i === selected) handle(x + r, y, true, 6, true);
      });
    }
    function drawPoints(d) { d[tool].forEach(([x, y], i) => handle(x, y, i === selected)); }
    function drawEllipses(d) {
      d[tool].forEach(([x, y, rx, ry], i) => {
        ctx.strokeStyle = i === selected ? '#ffd23f' : '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.stroke();
        handle(x, y, i === selected);
        if (i === selected) handle(x + rx * 0.7, y + ry * 0.7, true, 6, true);
      });
    }
    function drawWalls(d) {
      d.walls.forEach(([x1, y1, x2, y2], i) => {
        ctx.strokeStyle = i === selected ? '#ffd23f' : '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        handle(x1, y1, i === selected); handle(x2, y2, i === selected);
        handle((x1 + x2) / 2, (y1 + y2) / 2, i === selected, 6, true);
      });
    }

    // --- Hiiri ---
    const spot = (e) => {
      const r = canvas.getBoundingClientRect();
      return [Math.max(0, Math.min(W, (e.clientX - r.left) / r.width * W)), Math.max(0, Math.min(H, (e.clientY - r.top) / r.height * H))];
    };
    // Tartuttavat kohdat: [indeksi, x, y, siirto(kohde, x, y)]
    function grips() {
      const list = [];
      current()[tool].forEach((item, i) => {
        const move = (o, x, y) => { o[0] = x; o[1] = y; };
        if (tool === 'walls' || tool === 'checkpoints') {
          const [x1, y1, x2, y2] = item;
          list.push([i, x1, y1, move], [i, x2, y2, (o, x, y) => { o[2] = x; o[3] = y; }],
            [i, (x1 + x2) / 2, (y1 + y2) / 2, (o, x, y) => {
              const dx = (x2 - x1) / 2, dy = (y2 - y1) / 2;
              o.splice(0, 4, x - dx, y - dy, x + dx, y + dy);
            }]);
          return;
        }
        if (LL.TRACK_LIMITS.lists[tool][0] === 4 && i === selected) {
          list.unshift([i, item[0] + item[2] * 0.7, item[1] + item[3] * 0.7, (o, x, y) => {
            const [min, max] = LL.TRACK_LIMITS.radius, size = (v) => Math.max(min, Math.min(max, Math.abs(v) / 0.7));
            o[2] = size(x - o[0]); o[3] = size(y - o[1]);
          }]);
        }
        if (tool === 'domes' && i === selected) {
          list.unshift([i, item[0] + item[2], item[1], (o, x) => {
            const [min, max] = LL.TRACK_LIMITS.domeRadius;
            o[2] = Math.max(min, Math.min(max, Math.abs(x - o[0])));
          }]);
        }
        list.push([i, item[0], item[1], move]);
      });
      return list;
    }
    function gripAt(x, y) {
      let best = null, bd = GRAB;
      for (const g of grips()) {
        const d = Math.hypot(g[1] - x, g[2] - y);
        if (d < bd) { bd = d; best = g; }
      }
      return best;
    }
    function insertAt(x, y) { // uuden kohteen luonti; palauttaa [def, indeksi] tai null
      const next = copy(current()), [, max] = LL.TRACK_LIMITS.lists[tool];
      if (next[tool].length >= max) { say('Näitä ei mahdu radalle enempää.'); return null; }
      if (tool === 'line') {
        const p = track.nearest(x, y);
        if (Math.hypot(p.x - x, p.y - y) > track.half + 10) return null;
        // Uusi piste tulee niiden pisteiden väliin, joiden välissä klikattu kohta on radalla.
        const places = def.line.map((q) => along(q)), n = places.length;
        let i = places.findIndex((s, k) => { const e = k + 1 < n ? places[k + 1] : track.length; return p.s >= s && p.s < e; });
        if (i < 0) i = n - 1;
        next.line.splice(i + 1, 0, [x, y]);
        return [next, i + 1];
      }
      if (tool === 'checkpoints') { // poikki radan, ja järjestykseen ajosuunnan mukaan
        const p = track.nearest(x, y), out = track.half + 25, near = Math.hypot(p.x - x, p.y - y) < track.half;
        const line = near ? [p.x + p.ty * out, p.y - p.tx * out, p.x - p.ty * out, p.y + p.tx * out] : [x - 50, y, x + 50, y];
        let i = next.checkpoints.findIndex(([x1, y1, x2, y2]) => track.nearest((x1 + x2) / 2, (y1 + y2) / 2).s > p.s);
        if (i < 0) i = next.checkpoints.length;
        next.checkpoints.splice(i, 0, line);
        return [next, i];
      }
      const item = { walls: [x - 40, y, x + 40, y], trees: [x, y], jumps: [x, y], domes: [x, y, 30] }[tool] || [x, y, 45, 30];
      next[tool].push(item);
      return [next, next[tool].length - 1];
    }
    // Radan pisteen paikka kierroksella. Haetaan järjestyksessä, koska risteyksessä on kaksi vaihtoehtoa.
    function along(point) {
      const index = def.line.indexOf(point), { pts } = LL.sampleLine(def.line, false);
      if (index === 0) return 0;
      let from = 0, at = 0;
      for (let k = 1; k <= index; k++) {
        let best = Infinity;
        for (let i = from; i < pts.length; i++) {
          const d = Math.hypot(pts[i].x - def.line[k][0], pts[i].y - def.line[k][1]);
          if (d < best) { best = d; at = i; }
          if (best < 4 && d > best + 8) break;
        }
        from = at;
      }
      return pts[at].s;
    }

    function swapBridge(i) {
      const next = copy(def);
      next.bridges[i][2] = next.bridges[i][2] === 1 ? 2 : 1;
      selected = -1;
      commit(next);
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (drag) return;
      e.preventDefault();
      if (document.activeElement) document.activeElement.blur();
      say('');
      const [x, y] = spot(e);
      const grip = gripAt(x, y);
      if (e.button === 2) { if (grip) { selected = grip[0]; remove(); } return; }
      if (e.button !== 0) return;
      const bridge = tool === 'line' ? track.bridges.findIndex((b) => Math.hypot(b.x - x, b.y - y) < 18) : -1;
      if (bridge >= 0 && !grip) { swapBridge(bridge); return; }
      if (grip) {
        selected = grip[0];
        drag = { def: copy(current()), index: grip[0], move: grip[3], dx: grip[1] - x, dy: grip[2] - y, moved: false, x, y, bridge };
        // Risteyksessä voi olla kaksi pistettä päällekkäin: ne liikkuvat yhdessä.
        if (tool === 'line') {
          const [px, py] = def.line[grip[0]], twin = def.line.findIndex((q, i) => i !== grip[0] && Math.hypot(q[0] - px, q[1] - py) < 3);
          if (twin >= 0) drag.move = (o, nx, ny) => { o[0] = nx; o[1] = ny; drag.def.line[twin] = [nx, ny]; };
        }
      } else {
        const made = insertAt(x, y);
        if (!made) { selected = -1; refresh(); return; }
        selected = made[1];
        const [x1, y1, x2, y2] = made[0][tool][selected], segment = tool === 'walls' || tool === 'checkpoints';
        const wx = (x2 - x1) / 2, wy = (y2 - y1) / 2;
        drag = { def: made[0], index: selected, move: segment ? (o, nx, ny) => { o.splice(0, 4, nx - wx, ny - wy, nx + wx, ny + wy); } : (o, nx, ny) => { o[0] = nx; o[1] = ny; },
          dx: 0, dy: 0, moved: true };
      }
      canvas.setPointerCapture(e.pointerId);
      refresh();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const [x, y] = spot(e);
      if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) < 3) return; // pelkkä klikkaus
      drag.move(drag.def[tool][drag.index], x + drag.dx, y + drag.dy);
      drag.moved = true;
      draw();
    });
    const drop = () => {
      if (!drag) return;
      const done = drag;
      drag = null;
      if (done.moved) commit(done.def); else if (done.bridge >= 0) swapBridge(done.bridge); else refresh();
    };
    canvas.addEventListener('pointerup', drop);
    canvas.addEventListener('pointercancel', () => { drag = null; refresh(); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // --- Napit ---
    function remove() {
      if (!current()[tool][selected]) return;
      if (tool === 'line' && def.line.length <= 4) { say('Radassa pitää olla vähintään neljä pistettä.'); return; }
      const next = copy(current());
      next[tool].splice(selected, 1);
      if (tool === 'checkpoints' && !next.checkpoints.length) { say('Vähintään yksi checkpoint tarvitaan, jotta kierros voidaan laskea.'); return; }
      selected = -1;
      commit(next);
    }
    const click = (name, fn) => $(name).addEventListener('click', (e) => { e.currentTarget.blur(); say(''); fn(); });
    for (const [key, t] of Object.entries(TOOLS)) {
      const b = Object.assign(document.createElement('button'), { textContent: t.name });
      b.dataset.tool = key;
      b.addEventListener('click', () => { b.blur(); tool = key; selected = -1; say(''); refresh(); });
      $('tools').append(b);
    }
    for (const g of LL.TRACK_LIMITS.grounds) $('ground').append(new Option(NAMES[g], g));
    for (const r of LL.TRACK_LIMITS.roads) $('road').append(new Option(NAMES[r], r));
    [$('width').min, $('width').max] = LL.TRACK_LIMITS.width;
    [$('laps').min, $('laps').max] = LL.TRACK_LIMITS.laps;
    [$('jump').min, $('jump').max] = LL.TRACK_LIMITS.jumpWidth;
    for (const key of ['ground', 'road']) $(key).addEventListener('change', (e) => { e.target.blur(); commit({ ...copy(def), [key]: e.target.value }); });
    for (const key of ['width', 'laps']) {
      $(key).addEventListener('input', (e) => { $(`${key}-value`).textContent = e.target.value; });
      $(key).addEventListener('change', (e) => { e.target.blur(); commit({ ...copy(def), [key]: Number(e.target.value) }); });
    }
    $('jump').addEventListener('change', (e) => {
      const next = copy(def), item = next.jumps[selected], value = Number(e.target.value);
      e.target.blur();
      if (!item) return;
      next.jumps[selected] = value >= LL.TRACK_LIMITS.jumpWidth[1] ? item.slice(0, 2) : [item[0], item[1], value];
      commit(next);
    });
    const swap = (step) => {
      const next = copy(current()), list = next.checkpoints;
      [list[selected], list[selected + step]] = [list[selected + step], list[selected]];
      selected += step;
      commit(next);
    };
    click('earlier', () => swap(-1));
    click('later', () => swap(1));
    click('auto-checks', () => { selected = -1; commit({ ...copy(def), checkpoints: [] }); });
    $('name').maxLength = LL.TRACK_LIMITS.name;
    $('name').addEventListener('change', (e) => commit({ ...copy(def), name: e.target.value }));
    $('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
    $('list').addEventListener('change', (e) => { e.target.blur(); load(store.list().find((t) => t.id === e.target.value)); });
    $('base').append(new Option('Uusi rata…', ''), new Option('Tyhjä soikea', 'blank'),
      ...LL.TRACKS.map((t) => new Option(`Kopio: ${t.name}`, t.id)));
    $('base').addEventListener('change', (e) => {
      const base = LL.TRACKS.find((t) => t.id === e.target.value);
      if (e.target.value) create(base || BLANK, base ? `${base.name} 2` : `Oma rata ${store.list().length + 1}`);
      e.target.value = ''; e.target.blur();
    });
    click('delete', () => {
      if (!root.confirm(`Poistetaanko rata "${def.name}"? Tätä ei voi perua.`)) return;
      store.remove(entry);
      if (store.list().length) load(store.list()[0]); else create(BLANK, 'Oma rata 1');
    });
    click('remove', remove);
    click('undo', () => step(undo, redo));
    click('redo', () => step(redo, undo));
    click('start', () => {
      const next = copy(def);
      next.line = [...next.line.slice(selected), ...next.line.slice(0, selected)];
      flipBridges(next, selected);
      if (next.checkpoints.length) { // ensimmäiseksi se, joka tulee uuden lähdön jälkeen ensin vastaan
        const from = along(def.line[selected]);
        const ahead = next.checkpoints.map(([x1, y1, x2, y2]) => (track.nearest((x1 + x2) / 2, (y1 + y2) / 2).s - from + track.length) % track.length);
        const first = ahead.indexOf(Math.min(...ahead));
        next.checkpoints = [...next.checkpoints.slice(first), ...next.checkpoints.slice(0, first)];
      }
      selected = 0;
      commit(next);
    });
    click('reverse', () => {
      const next = copy(def);
      next.line = [next.line[0], ...next.line.slice(1).reverse()];
      next.bridges.forEach((b) => { b[2] = b[2] === 1 ? 2 : 1; }); // ohitusjärjestys kääntyy, sama rata jää ylle
      next.checkpoints.reverse();
      selected = -1;
      commit(next);
    });
    // Lähdön siirto voi vaihtaa ohitusten järjestyksen: valitaan se, jolla sama rata jää ylle.
    function flipBridges(next, index) {
      const from = along(def.line[index]);
      track.bridges.forEach((b, i) => {
        const over = (b.s - from + track.length) % track.length;
        const low = track.nearest(b.x, b.y, 0); // alittavan radan lähin kohta kannen ulkopuolella
        let under = low.s;
        for (const p of track.pts) if (p.bridge !== undefined || Math.hypot(p.x - b.x, p.y - b.y) > 4) continue; else under = p.s;
        under = (under - from + track.length) % track.length;
        next.bridges[i][2] = over < under ? 1 : 2;
      });
    }
    // Täysi tarkistus testikierroksineen. Palauttaa true, jos radan voi jakaa.
    function verify() {
      problems = LL.checkTrack(track, true);
      const ok = !problems.some((p) => p.error);
      if (ok) driven = LL.testLap(track);
      refresh();
      return ok;
    }
    click('play', () => { verify(); toggle(); hooks.play(entry.def); });
    click('share', () => {
      const field = $('link');
      if (!verify()) { field.hidden = true; say('Korjaa punaiset kohdat ennen jakamista.'); return; }
      const page = /^http/.test(location.protocol) ? location.origin + location.pathname : SITE;
      field.value = `${page}#rata=${LL.encodeTrack(def)}`;
      field.hidden = false;
      field.focus(); field.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch (e) { /* kopioidaan käsin */ }
      say(copied ? 'Linkki kopioitu. Liitä se viestiin.' : 'Kopioi linkki kentästä (Ctrl+C).');
    });
    click('send', async () => {
      const button = $('send');
      if (!verify()) { say('Korjaa punaiset kohdat ennen lähettämistä.'); return; }
      if (/^Oma rata( \d+)?$/.test(def.name)) { say('Anna radalle ensin oma nimi.'); $('name').focus(); return; }
      button.disabled = true;
      say('Lähetetään galleriaan…');
      try {
        say(await hooks.send(def, $('author').value) === 'hyväksytty' ? 'Tämä rata on jo galleriassa.'
          : 'Lähetetty! Rata näkyy galleriassa, kun se on hyväksytty.');
      } catch (e) {
        say(/^[A-ZÅÄÖ][^{}<>]{5,80}$/.test(e.message) && !(e instanceof TypeError) && e.name === 'Error' ? `Ei onnistunut: ${e.message}.` : 'Galleriaan ei saatu yhteyttä. Yritä myöhemmin.');
      }
      button.disabled = false;
    });
    click('close', () => { toggle(); });

    addEventListener('keydown', (e) => {
      if (panel.hidden || /^(INPUT|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return;
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); if (e.shiftKey) step(redo, undo); else step(undo, redo); }
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); step(redo, undo); }
      else if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); remove(); }
      else if (e.code === 'Escape' && drag) { drag = null; refresh(); }
    });
    addEventListener('resize', () => { if (!panel.hidden) draw(); });

    function toggle(openDef) {
      if (!panel.hidden) { if (document.activeElement) document.activeElement.blur(); panel.hidden = true; return; }
      panel.hidden = false;
      const wanted = store.find(openDef) || (entry && store.list().includes(entry) && entry) || store.list()[0];
      $('link').hidden = true;
      if (!$('author').value) $('author').value = hooks.author();
      if (wanted) load(wanted); else create(BLANK, 'Oma rata 1');
    }
    return { toggle, isOpen: () => !panel.hidden };
  };

  // Linkistä avattu rata: palauttaa radan tai null, false = linkissä ei ollut rataa.
  LL.trackFromLink = function (hash) {
    const m = /^#rata=(.*)$/.exec(hash);
    return m ? LL.decodeTrack(m[1]) : false;
  };
})(globalThis);
