// Omat radat: jakokoodi, tallennus ja ajettavuuden tarkistus. Ei riipu selaimesta.
// Jakolinkki voi tulla keneltä tahansa, joten decodeTrack hyväksyy vain rajatut arvot.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const VERSION = 1, STORE = 'liukas-luikas.tracks';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  LL.TRACK_LIMITS = {
    grounds: ['grass', 'desert', 'snow'], roads: ['asphalt', 'gravel'],
    width: [70, 110], laps: [1, 9], radius: [12, 200], jumpWidth: [30, 110], gateWidth: [60, 400], name: 20,
    // kenttä: [lukuja kohdetta kohden, enimmäismäärä]
    lists: { line: [2, 60], sand: [4, 20], ice: [4, 20], pits: [4, 12], jumps: [3, 10], walls: [4, 30], trees: [2, 60], bridges: [3, 12], gates: [3, 24] }, // uudet kentät loppuun, niin vanhat linkit toimivat
  };
  const LIMITS = LL.TRACK_LIMITS;
  const FIELDS = Object.keys(LIMITS.lists);

  LL.cleanTrackName = (text) => String(text).replace(/[^\p{L}\p{N} ._!&-]/gu, '').replace(/\s+/g, ' ').trim()
    .slice(0, LIMITS.name).trim() || 'Oma rata';

  // Palauttaa siistin kopion tai null, jos rata ei ole kelvollinen.
  LL.cleanTrack = function (raw) {
    if (!raw || typeof raw !== 'object') return null;
    const def = { id: 'oma', custom: true, trial: true, name: LL.cleanTrackName(raw.name || '') };
    def.ground = LIMITS.grounds.includes(raw.ground) ? raw.ground : 'grass';
    def.road = LIMITS.roads.includes(raw.road) ? raw.road : 'asphalt';
    def.kerbs = def.road === 'asphalt';
    def.width = clamp(Math.round(Number(raw.width)) || 94, ...LIMITS.width);
    def.laps = clamp(Math.round(Number(raw.laps)) || 5, ...LIMITS.laps);
    if (!Array.isArray(raw.gates)) raw = { ...raw, gates: [] }; // pelkkä määrä: automaattiset portit
    for (const field of FIELDS) {
      const [size, max] = LIMITS.lists[field];
      if (raw[field] !== undefined && !Array.isArray(raw[field])) return null;
      def[field] = (raw[field] || []).slice(0, max).map((item) => {
        if (!Array.isArray(item) || item.length < 2 || !item.every((v) => Number.isFinite(v))) return null;
        const v = item.slice(0, size).map(Math.round);
        v[0] = clamp(v[0], 0, LL.WORLD_W); v[1] = clamp(v[1], 0, LL.WORLD_H);
        if (field === 'walls') { v[2] = clamp(v[2], 0, LL.WORLD_W); v[3] = clamp(v[3], 0, LL.WORLD_H); }
        if (field === 'jumps') return v[2] ? [v[0], v[1], clamp(v[2], ...LIMITS.jumpWidth)] : v.slice(0, 2);
        if (field === 'gates') return [v[0], v[1], v[2] ? clamp(v[2], ...LIMITS.gateWidth) : 0];
        if (field === 'bridges') v[2] = v[2] === 1 ? 1 : 2;
        if (size === 4 && field !== 'walls') { v[2] = clamp(v[2], ...LIMITS.radius); v[3] = clamp(v[3], ...LIMITS.radius); }
        return v.length === size && v.every(Number.isFinite) ? v : null;
      });
      if (def[field].includes(null)) return null;
    }
    // Päällekkäiset pisteet rikkoisivat käyrän.
    def.line = def.line.filter((p, i, all) => {
      const q = all[(i + 1) % all.length];
      return Math.hypot(p[0] - q[0], p[1] - q[1]) >= 12;
    });
    if (def.line.length < 4) return null;
    const length = def.line.reduce((sum, p, i, all) => {
      const q = all[(i + 1) % all.length];
      return sum + Math.hypot(p[0] - q[0], p[1] - q[1]);
    }, 0);
    return length < 12000 ? def : null;
  };

  LL.encodeTrack = function (def) {
    const flat = FIELDS.map((f) => (f === 'jumps' ? (def.jumps || []).map((j) => [j[0], j[1], j[2] || 0])
      : Array.isArray(def[f]) ? def[f] : []).flat());
    const json = JSON.stringify([VERSION, def.name, LIMITS.grounds.indexOf(def.ground), LIMITS.roads.indexOf(def.road), def.width, def.laps || LL.RACE.laps, ...flat]);
    let bytes = '';
    for (const b of new TextEncoder().encode(json)) bytes += String.fromCharCode(b);
    return btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  LL.decodeTrack = function (code) {
    try {
      if (typeof code !== 'string' || code.length > 12000) return null;
      const bytes = Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      const [version, name, ground, road, width, laps, ...flat] = JSON.parse(new TextDecoder().decode(bytes));
      if (version !== VERSION) return null;
      const raw = { name, ground: LIMITS.grounds[ground], road: LIMITS.roads[road], width, laps };
      FIELDS.forEach((f, i) => {
        const size = LIMITS.lists[f][0], list = Array.isArray(flat[i]) ? flat[i] : [];
        raw[f] = [];
        for (let k = 0; k + size <= list.length; k += size) raw[f].push(list.slice(k, k + size));
      });
      return LL.cleanTrack(raw);
    } catch (e) { return null; }
  };

  // Omat radat selaimen muistissa: [{ id, code }]. Rata puretaan aina decodeTrackin kautta.
  LL.createTrackStore = function (storage) {
    try { storage = storage || root.localStorage; } catch (e) { /* selain estää tallennuksen */ }
    let list = [];
    try {
      list = JSON.parse(storage.getItem(STORE)).map(({ id, code }) => ({ id: String(id), code, def: LL.decodeTrack(code) })).filter((t) => t.def);
    } catch (e) { /* ei vielä omia ratoja */ }
    const write = () => {
      try { storage.setItem(STORE, JSON.stringify(list.map(({ id, code }) => ({ id, code })))); return true; } catch (e) { return false; }
    };
    return {
      list: () => list,
      defs: () => list.map((t) => t.def),
      find: (def) => list.find((t) => t.def === def),
      // Sama rata kahdesti linkistä avattuna ei tee kopiota.
      add(def) {
        const code = LL.encodeTrack(def), same = list.find((t) => t.code === code);
        if (same) return same;
        const entry = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), code, def: LL.cleanTrack(def) };
        list.push(entry);
        write();
        return entry;
      },
      update(entry, def) { entry.def = LL.cleanTrack(def); entry.code = LL.encodeTrack(entry.def); return write(); },
      remove(entry) { list = list.filter((t) => t !== entry); write(); },
    };
  };

  // Tarkistuskuski: ohjaa keskilinjan pisteeseen auton edessä.
  LL.testDriver = function (car, track, limit) {
    const p = track.at(track.nearest(car.x, car.y, car.level).s + 70);
    let a = Math.atan2(p.y - car.y, p.x - car.x) - car.angle;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const fast = Math.abs(a) > 0.45 && car.forward > limit * 0.75;
    return { steer: clamp(a * 3, -1, 1), throttle: fast || car.forward > limit ? 0 : 1, brake: fast ? 0.5 : 0, handbrake: false, weapon: false };
  };
  LL.testLap = function (track) {
    for (const limit of [200, 160, 260]) {
      const race = LL.createRace({ ...track, laps: 1 }, ['perus']);
      const max = 12 + track.length / 60;
      while (!race.over && race.time < max) LL.stepRace(race, [LL.testDriver(race.cars[0], track, limit)]);
      if (race.over) return race.cars[0].finishTime;
    }
    return null;
  };

  // Ongelmat pelaajalle: [{ error, text, x, y }]. error estää jakamisen, muut ovat huomautuksia.
  // drive: aja myös testikierros (hitaampi).
  LL.checkTrack = function (track, drive) {
    const { pts, half, length, bridges } = track, found = [];
    const add = (error, text, at) => found.push({ error, text, x: at && at.x, y: at && at.y });
    const apart = (a, b) => { const g = Math.abs(a.s - b.s); return Math.min(g, length - g); };

    if (length < 1500) add(true, 'Rata on liian lyhyt.');
    const m = half + 3;
    const out = pts.find((p) => p.x < m || p.x > LL.WORLD_W - m || p.y < LL.HUD_H + m || p.y > LL.WORLD_H - m);
    if (out) add(true, 'Rata menee ruudun reunan yli.', out);

    const nearBridge = (p, q) => bridges.some((b) => [p, q].every((r) => Math.hypot(r.x - b.x, r.y - b.y) < b.deck + 75));
    search: for (let i = 0; i < pts.length; i += 2) {
      for (let j = i + 2; j < pts.length; j += 2) {
        const p = pts[i], q = pts[j];
        if (Math.abs(p.x - q.x) > half * 2 + 14 || apart(p, q) <= 250) continue;
        if (Math.hypot(p.x - q.x, p.y - q.y) > half * 2 + 14 || nearBridge(p, q)) continue;
        add(true, 'Radan osat ovat liian lähellä toisiaan.', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
        break search;
      }
    }

    for (const [i, b] of bridges.entries()) {
      const mid = track.at(b.s), straight = [-1, -0.5, 0.5, 1].every((k) => {
        const p = track.at(b.s + k * (b.deck + 55));
        return p.tx * mid.tx + p.ty * mid.ty > 0.88;
      });
      if (b.sin < 0.75) add(true, 'Risteys on liian vino siltaa varten. Tee siitä suorempi kulma.', b);
      else if (!straight) add(true, 'Sillan pitää olla melko suoralla kohdalla.', b);
      if (bridges.some((c, k) => k > i && (apart(b, c) < b.deck + c.deck + 110 || Math.hypot(b.x - c.x, b.y - c.y) < b.deck + c.deck + 40))) {
        add(true, 'Sillat ovat liian lähellä toisiaan.', b);
      }
    }
    const start = track.grid.find((g) => track.zoneAt(g.x, g.y) !== 0);
    if (start) add(true, 'Lähtöpaikka on sillalla. Siirrä lähtö muualle.', start);
    else if (Math.cos(track.grid[0].angle - track.grid[3].angle) < 0.7) add(false, 'Lähtöruudut ovat jyrkässä mutkassa.', track.grid[1]);

    if (Array.isArray(track.def.gates) && track.def.gates.length) {
      const { gates } = track;
      const wide = gates.find((g) => g.gap > length * 0.45), tight = gates.find((g) => g.gap < 40);
      if (wide) add(true, 'Tarkistuspisteiden väli on liian pitkä. Lisää pisteitä ympyrän jälkeen.', wide);
      if (tight) add(true, 'Tarkistuspisteet ovat liian lähekkäin tai kiinni maaliviivassa.', tight);
      const bridge = gates.find((g) => track.zoneAt(g.x, g.y) !== 0);
      if (bridge) add(true, 'Tarkistuspiste ei voi olla sillan kohdalla.', bridge);
    }

    for (const o of track.obstacles) {
      if (o.rail) continue;
      for (let t = 0; t <= 1; t += 0.05) {
        const x = o.x1 + (o.x2 - o.x1) * t, y = o.y1 + (o.y2 - o.y1) * t, p = track.nearest(x, y);
        if (Math.hypot(p.x - x, p.y - y) > half + o.r) continue;
        add(true, o.tall ? 'Puu tai kivi on radalla.' : 'Rengasvalli on radalla.', { x, y });
        break;
      }
    }

    const v = LL.PHYSICS.topSpeed * LL.SURFACES[track.def.road].speed, fly = v * v * LL.JUMP_TIME;
    for (const j of track.jumps) {
      const p = track.nearest(j.x, j.y, 0);
      if (Math.hypot(p.x - j.x, p.y - j.y) > half || track.zoneAt(j.x, j.y)) add(true, 'Hyppyrin pitää olla radalla eikä sillalla.', j);
      else if (track.surfaceAt(j.x + j.tx * fly, j.y + j.ty * fly) !== track.def.road) add(false, 'Täydessä vauhdissa hyppyristä lentää ulos radalta.', j);
    }

    if (drive && !found.some((f) => f.error) && LL.testLap(track) === null) add(true, 'Testikuski ei päässyt rataa läpi. Loivenna mutkia tai siirrä esteitä.');
    return found;
  };
})(globalThis);
