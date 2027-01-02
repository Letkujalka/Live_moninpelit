// Omat radat: jakokoodi, tallennus ja ajettavuuden tarkistus. Ei riipu selaimesta.
// Jakolinkki voi tulla keneltä tahansa, joten decodeTrack hyväksyy vain rajatut arvot.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  // Versio 1: checkpointien tilalla oli toisenmuotoinen kenttä, joka ohitetaan.
  const VERSION = 2, STORE = 'liukas-luikas.tracks';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  LL.TRACK_LIMITS = {
    grounds: ['grass', 'desert', 'snow'], roads: ['asphalt', 'gravel'],
    width: [70, 110], laps: [1, 9], radius: [12, 200], jumpWidth: [30, 110], domeRadius: [16, 60], name: 20,
    // kenttä: [lukuja kohdetta kohden, enimmäismäärä]
    lists: { line: [2, 60], sand: [4, 20], ice: [4, 20], pits: [4, 12], jumps: [3, 10], walls: [4, 30], trees: [2, 60], bridges: [3, 12], checkpoints: [4, 24], domes: [3, 10] }, // uudet kentät loppuun, niin vanhat linkit toimivat
  };
  const LIMITS = LL.TRACK_LIMITS;
  const FIELDS = Object.keys(LIMITS.lists);

  LL.cleanTrackName = (text) => String(text).replace(/[^\p{L}\p{N} ._!&-]/gu, '').replace(/\s+/g, ' ').trim()
    .slice(0, LIMITS.name).trim() || 'Oma rata';

  // Palauttaa siistin kopion tai null, jos rata ei ole kelvollinen.
  LL.cleanTrack = function (raw) {
    if (!raw || typeof raw !== 'object') return null;
    const def = { id: 'oma', custom: true, name: LL.cleanTrackName(raw.name || '') };
    def.ground = LIMITS.grounds.includes(raw.ground) ? raw.ground : 'grass';
    def.road = LIMITS.roads.includes(raw.road) ? raw.road : 'asphalt';
    def.kerbs = def.road === 'asphalt';
    def.width = clamp(Math.round(Number(raw.width)) || 94, ...LIMITS.width);
    def.laps = clamp(Math.round(Number(raw.laps)) || 5, ...LIMITS.laps);
    for (const field of FIELDS) {
      const [size, max] = LIMITS.lists[field];
      if (raw[field] !== undefined && !Array.isArray(raw[field])) return null;
      def[field] = (raw[field] || []).slice(0, max).map((item) => {
        if (!Array.isArray(item) || item.length < 2 || !item.every((v) => Number.isFinite(v))) return null;
        const v = item.slice(0, size).map(Math.round);
        v[0] = clamp(v[0], 0, LL.WORLD_W); v[1] = clamp(v[1], 0, LL.WORLD_H);
        if (field === 'walls' || field === 'checkpoints') { v[2] = clamp(v[2], 0, LL.WORLD_W); v[3] = clamp(v[3], 0, LL.WORLD_H); }
        if (field === 'jumps') return v[2] ? [v[0], v[1], clamp(v[2], ...LIMITS.jumpWidth)] : v.slice(0, 2);
        if (field === 'domes') v[2] = clamp(v[2], ...LIMITS.domeRadius);
        if (field === 'bridges') v[2] = v[2] === 1 ? 1 : 2;
        if (size === 4 && field !== 'walls' && field !== 'checkpoints') { v[2] = clamp(v[2], ...LIMITS.radius); v[3] = clamp(v[3], ...LIMITS.radius); }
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
    if (length >= 12000) return null;
    def.id = `oma-${hash(LL.encodeTrack({ ...def, name: '' }))}`; // sama rata = sama tulostaulu, vaikka nimi vaihtuu
    return def;
  };
  function hash(text) { // 53-bittinen tiiviste (cyrb53)
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
  }

  LL.encodeTrack = function (def) {
    const flat = FIELDS.map((f) => (f === 'jumps' ? (def.jumps || []).map((j) => [j[0], j[1], j[2] || 0])
      : def[f] || []).flat());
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
      if (version !== 1 && version !== VERSION) return null;
      if (version === 1) flat[FIELDS.indexOf('checkpoints')] = [];
      const raw = { name, ground: LIMITS.grounds[ground], road: LIMITS.roads[road], width, laps };
      FIELDS.forEach((f, i) => {
        const size = LIMITS.lists[f][0], list = Array.isArray(flat[i]) ? flat[i] : [];
        raw[f] = [];
        for (let k = 0; k + size <= list.length; k += size) raw[f].push(list.slice(k, k + size));
      });
      return LL.cleanTrack(raw);
    } catch (e) { return null; }
  };

  // Gallerian rivit radoiksi. Nimi otetaan taulukosta eikä koodista, koska vain se on hyväksytty.
  LL.galleryTracks = function (rows) {
    const seen = new Set();
    return (Array.isArray(rows) ? rows : []).map((row) => {
      const def = row && LL.decodeTrack(row.code);
      if (!def || seen.has(def.id)) return null;
      seen.add(def.id);
      return Object.assign(def, { name: LL.cleanTrackName(row.name || ''), author: LL.cleanName(row.author || ''), gallery: true });
    }).filter(Boolean);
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
    return { steer: car.leap > 0 ? 0 : clamp(a * 3, -1, 1), throttle: fast || car.forward > limit ? 0 : 1, brake: fast ? 0.5 : 0, handbrake: false, weapon: false };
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
      if (j.round) {
        if (track.zoneAt(j.x, j.y)) add(true, 'Pyöreä hyppyri ei voi olla sillan kohdalla.', j);
        continue;
      }
      const p = track.nearest(j.x, j.y, 0);
      if (Math.hypot(p.x - j.x, p.y - j.y) > half || track.zoneAt(j.x, j.y)) add(true, 'Hyppyrin pitää olla radalla eikä sillalla.', j);
      else if (track.surfaceAt(j.x + j.tx * fly, j.y + j.ty * fly) !== track.def.road) add(false, 'Täydessä vauhdissa hyppyristä lentää ulos radalta.', j);
    }

    if (drive && !found.some((f) => f.error) && LL.testLap(track) === null) {
      // Kuski ajaa vain keskilinjaa, joten ajolinjalta syrjässä oleva checkpoint ei ole virhe.
      const plain = track.free && LL.testLap({ ...track, gates: [{ ...track.gates[0], gap: length }] }) !== null;
      if (plain) add(false, 'Testikuski ei osunut kaikkiin checkpointteihin keskilinjaa ajamalla. Kokeile itse, että ne saa ajettua.');
      else add(true, 'Testikuski ei päässyt rataa läpi. Loivenna mutkia tai siirrä esteitä.');
    }
    return found;
  };
})(globalThis);
