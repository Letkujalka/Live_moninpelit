// Radat datana ja radan geometria. Ei riipu selaimesta.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const W = LL.WORLD_W = 1280;
  const H = LL.WORLD_H = 720;
  LL.HUD_H = 40; // yläreunan tulospalkki, ei ajettavaa aluetta

  const STEP = 4; // keskilinjan näytteiden väli
  const KERB = 7;
  const FAR = 64; // etäisyyskartan ulottuma keskilinjasta

  // id: pysyvä tunnus tulostaululle, sama kuin taulukon Radat-välilehdellä.
  // ground, road: LL.SURFACES-avaimet. sand on radan ulkopuolella, ice myös radan päällä.
  // pits: kuin sand, mutta myös ajoradan päällä.
  // domes: pyöreät hyppyrit [x, y, säde], joista hyppää tulosuuntaan.
  // jumps: hyppyrit [x, y, leveys], suunta tulee radasta. Ilman leveyttä koko radan levyinen.
  // Kun rata risteää itsensä kanssa, risteykseen tulee silta. bridges: [x, y, kerta], kumpi
  // ohitus kierroksella (1 tai 2) menee yli; ilman merkintää jälkimmäinen.
  // Ajosuunta on pisteiden järjestys, ja maaliviiva on ensimmäisessä pisteessä.
  LL.TRACKS = [
    {
      id: 'koti',
      name: 'Kotirata',
      ground: 'grass', road: 'asphalt',
      width: 94,
      gates: 14,
      line: [
        [700, 645], [900, 645], [1070, 638], [1180, 565], [1175, 455], [1125, 370],
        [1160, 280], [1175, 180], [1080, 108], [920, 108], [780, 150], [735, 280],
        [690, 420], [590, 480], [490, 410], [460, 270], [390, 140], [260, 105],
        [130, 150], [92, 280], [175, 375], [195, 460], [130, 550], [215, 640],
        [400, 645],
      ],
      sand: [ // [x, y, säde x, säde y]
        [1215, 640, 70, 80], [1230, 90, 60, 60], [590, 545, 90, 32], [60, 90, 60, 60], [45, 620, 48, 80],
        [1035, 390, 32, 60],
      ],
      walls: [ // rengasvallit [x1, y1, x2, y2]
        [540, 300, 640, 300], [860, 230, 980, 230], [290, 250, 290, 310], [330, 545, 430, 545],
        [880, 530, 1010, 530],
      ],
      trees: [
        [590, 90], [640, 130], [540, 150], [600, 215], [880, 330], [940, 380], [850, 420], [900, 470],
        [340, 390], [390, 470], [310, 470], [1000, 290], [35, 420], [30, 370], [230, 230], [780, 550],
        [1250, 330], [1245, 400],
      ],
    },
    {
      id: 'aavikko',
      name: 'Aavikkorata', // nopea, pitkiä kaaria
      ground: 'desert', road: 'asphalt',
      width: 104,
      gates: 14,
      line: [
        [700, 112], [480, 112], [280, 120], [135, 190], [85, 340], [115, 510], [230, 620],
        [390, 620], [510, 520], [590, 400], [700, 330], [815, 390], [890, 520], [1010, 625],
        [1150, 590], [1205, 440], [1190, 270], [1090, 150], [910, 112],
      ],
      sand: [
        [60, 660, 90, 80], [1240, 680, 90, 70], [1240, 80, 80, 60], [50, 80, 70, 60], [700, 470, 60, 45],
        [310, 380, 90, 50],
      ],
      walls: [[230, 300, 400, 300], [960, 300, 1070, 300], [640, 610, 760, 610]],
      trees: [
        [300, 220], [500, 230], [450, 390], [220, 430], [320, 500], [400, 470], [860, 230], [960, 230],
        [1070, 430], [1010, 490], [940, 400], [570, 670], [830, 670], [700, 545], [610, 540], [800, 560],
      ],
    },
    {
      id: 'talvi',
      name: 'Talvirata', // pitkä serpentiini, jäisiä kohtia
      ground: 'snow', road: 'asphalt',
      width: 98,
      gates: 18,
      laps: 4,
      line: [
        [620, 652], [850, 652], [1070, 640], [1190, 550], [1212, 380], [1185, 200], [1070, 112],
        [850, 108], [600, 108], [350, 105], [160, 125], [85, 220], [170, 305], [350, 310],
        [560, 290], [780, 285], [930, 320], [970, 395], [900, 465], [720, 478], [500, 472],
        [290, 465], [130, 480], [80, 565], [170, 645], [380, 655],
      ],
      sand: [],
      ice: [[1205, 380, 45, 75], [600, 108, 90, 34], [970, 395, 40, 40], [420, 470, 75, 30], [100, 215, 45, 40]],
      walls: [[330, 205, 480, 205], [680, 195, 830, 195], [300, 388, 520, 388], [660, 382, 800, 382],
        [330, 562, 480, 562], [720, 565, 880, 565]],
      trees: [
        [580, 200], [930, 200], [1010, 210], [1080, 260], [1095, 340], [1090, 430], [1080, 500], [1010, 550],
        [600, 385], [230, 385], [160, 390], [600, 565], [250, 560], [30, 390], [35, 60], [1245, 80], [1240, 660],
      ],
    },
    {
      id: 'metsa',
      name: 'Metsärata', // kapea ja mutkikas soratie
      ground: 'grass', road: 'gravel', kerbs: false,
      width: 88,
      gates: 16,
      laps: 4,
      line: [
        [700, 655], [480, 655], [250, 645], [115, 580], [80, 420], [85, 230], [170, 115],
        [285, 165], [310, 310], [335, 450], [430, 525], [525, 450], [540, 290], [590, 155],
        [700, 108], [800, 180], [820, 330], [855, 460], [940, 520], [1025, 445], [1035, 280],
        [1070, 145], [1150, 108], [1205, 200], [1208, 400], [1185, 565], [1070, 645], [900, 655],
      ],
      sand: [],
      walls: [[640, 560, 740, 560], [390, 95, 460, 95], [890, 90, 960, 90]],
      trees: [
        [195, 240], [190, 340], [205, 430], [220, 530], [170, 500], [310, 560], [410, 180], [425, 260], [415, 350],
        [430, 420], [470, 160], [500, 90], [660, 230], [690, 320], [645, 400], [720, 430], [680, 490],
        [600, 540], [780, 540], [920, 170], [930, 260], [920, 350], [945, 420], [1120, 260], [1115, 350],
        [1115, 450], [1090, 540], [30, 90], [60, 660], [1250, 660], [345, 75], [840, 70],
      ],
    },
    {
      id: 'hyppy',
      name: 'Hyppyrirata', // hyppyrit ja niiden takana hiekkakuopat
      ground: 'desert', road: 'gravel',
      width: 100,
      gates: 14,
      line: [
        [620, 645], [850, 645], [1060, 638], [1185, 560], [1208, 400], [1185, 220], [1070, 118],
        [880, 108], [640, 108], [400, 108], [200, 125], [95, 220], [140, 325], [300, 340],
        [470, 340], [560, 410], [470, 485], [300, 485], [140, 520], [115, 610], [230, 650],
        [420, 645],
      ],
      jumps: [[760, 645], [1185, 480, 50], [800, 118, 70]],
      pits: [[822, 645, 32, 60], [712, 122, 56, 36]],
      sand: [[1000, 330, 90, 60], [700, 520, 60, 40], [35, 420, 40, 60]],
      walls: [[240, 412, 400, 412], [680, 250, 840, 250], [900, 520, 1040, 520]],
      trees: [
        [300, 230], [440, 220], [560, 260], [660, 340], [760, 410], [860, 340], [980, 230], [1080, 440],
        [1060, 300], [820, 480], [640, 440], [1250, 660], [1245, 80], [30, 60], [40, 340], [580, 540],
      ],
    },
    {
      id: 'kahdeksikko',
      name: 'Kahdeksikko', // silta, jonka voi alittaa tai ylittää hyppäämällä
      ground: 'grass', road: 'asphalt',
      width: 90,
      gates: 14,
      line: [
        [95, 400], [135, 580], [255, 655], [385, 625], [470, 550], [640, 380], [810, 210],
        [895, 135], [1030, 100], [1165, 170], [1192, 290], [1158, 390], [1188, 500], [1155, 612],
        [1030, 662], [895, 625], [810, 550], [640, 380], [470, 210], [385, 135], [250, 105],
        [130, 190],
      ],
      bridges: [[640, 380, 2]],
      jumps: [[592, 460, 44]],
      sand: [[1240, 390, 40, 70], [640, 610, 90, 40], [640, 150, 90, 40], [40, 650, 50, 50]],
      walls: [[210, 330, 210, 450], [980, 260, 980, 380]],
      trees: [
        [300, 260], [330, 380], [290, 500], [420, 380], [860, 380], [900, 290], [900, 480], [1010, 480],
        [1060, 250], [560, 90], [740, 680], [530, 670], [700, 80], [1245, 70], [1250, 670], [30, 70],
      ],
    },
  ];

  function catmull(p0, p1, p2, p3, t) {
    const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
  }

  function sampleLine(line, kerbs) {
    const n = line.length;
    const dense = [];
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 60; k++) {
        dense.push(catmull(line[(i + n - 1) % n], line[i], line[(i + 1) % n], line[(i + 2) % n], k / 60));
      }
    }
    dense.push(dense[0]);
    const cum = [0];
    for (let i = 1; i < dense.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    }
    const length = cum[cum.length - 1];
    const count = Math.round(length / STEP);
    const pts = [];
    for (let i = 0, j = 0; i < count; i++) {
      const s = (i * length) / count;
      while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j]);
      pts.push({ s, x: dense[j][0] + (dense[j + 1][0] - dense[j][0]) * t,
        y: dense[j][1] + (dense[j + 1][1] - dense[j][1]) * t });
    }
    pts.forEach((p, i) => {
      const a = pts[(i + count - 1) % count], b = pts[(i + 1) % count];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      p.tx = (b.x - a.x) / d;
      p.ty = (b.y - a.y) / d;
    });
    pts.forEach((p, i) => {
      const a = pts[(i + count - 6) % count], b = pts[(i + 6) % count];
      p.kerb = kerbs && Math.abs(a.tx * b.ty - a.ty * b.tx) / (12 * STEP) > 1 / 190;
    });
    return { pts, length };
  }

  // Risteykset, joista jokaiseen tulee silta. Kansi ulottuu alittavan radan yli, ja sen
  // molemmissa päissä on luiska. pts-merkintä bridge: 1 = luiska, 2 = kansi.
  const RAMP = 55;
  function findBridges(def, pts, length) {
    const half = def.width / 2, found = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 10; j < n; j++) {
        if (i + n - j < 10) continue;
        const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n];
        if (Math.abs(a.x - c.x) > 9 || Math.abs(a.y - c.y) > 9) continue;
        const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
        if (side(a, b, c) * side(a, b, d) > 0 || side(c, d, a) * side(c, d, b) >= 0) continue;
        const mark = (def.bridges || []).find(([x, y]) => Math.hypot(x - a.x, y - a.y) < 60);
        const over = mark && mark[2] === 1 ? a : c, under = over === a ? c : a;
        const cos = Math.abs(over.tx * under.tx + over.ty * under.ty), sin = Math.sqrt(1 - cos * cos);
        found.push({ pass: over === a ? 1 : 2, x: over.x, y: over.y, s: over.s, sin, deck: (half + half * cos) / Math.max(0.3, sin) + 12 });
      }
    }
    for (const b of found) {
      for (const p of pts) {
        const gap = Math.abs(p.s - b.s), along = Math.min(gap, length - gap);
        if (along > b.deck + RAMP) continue;
        p.bridge = along <= b.deck ? 2 : 1;
        p.lift = Math.min(1, (b.deck + RAMP - along) / RAMP);
        p.kerb = false;
      }
    }
    return found;
  }

  // Oletuscheckpointit omille radoille: kierroksen neljännesten jyrkimmät mutkat.
  function autoCheckpoints(pts, length, half, bridges) {
    const n = pts.length, reach = Math.round(60 / STEP), out = half + 25, lines = [];
    let last = 0;
    for (let part = 0; part < 4; part++) {
      let best = null, sharp = -1;
      for (let i = Math.floor((part * n) / 4); i < ((part + 1) * n) / 4; i++) {
        const p = pts[i], a = pts[(i + n - reach) % n], b = pts[(i + reach) % n];
        if (p.s < 120 || p.s > length - 120 || bridges.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < c.deck + 90)) continue;
        const turn = 1 - (a.tx * b.tx + a.ty * b.ty);
        if (turn > sharp) { sharp = turn; best = p; }
      }
      // Neljännesten rajalla sama mutka voisi tulla kahdesti.
      if (best && lines.length && best.s - last < 150) continue;
      if (best) last = best.s;
      if (best) lines.push([best.x + best.ty * out, best.y - best.tx * out, best.x - best.ty * out, best.y + best.tx * out].map(Math.round));
    }
    return lines;
  }

  LL.sampleLine = sampleLine;
  LL.buildTrack = function (def) {
    const { pts, length } = sampleLine(def.line, def.kerbs !== false);
    const bridges = findBridges(def, pts, length);
    const surfaceKeys = [def.ground, 'sand', def.road, 'ice'];
    const inside = (list, x, y) => (list || []).some(([cx, cy, rx, ry]) =>
      ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1);
    const half = def.width / 2;

    // Jokaisen pikselin lähin keskilinjan näyte: sama kartta fysiikalle ja piirrolle.
    const dist = new Float32Array(W * H).fill(1e6);
    const near = new Int16Array(W * H).fill(-1);
    pts.forEach((p, i) => {
      if (p.bridge === 2) return; // kannen alla on maan pinta
      const x1 = Math.min(W - 1, Math.floor(p.x + FAR)), y1 = Math.min(H - 1, Math.floor(p.y + FAR));
      for (let y = Math.max(0, Math.ceil(p.y - FAR)); y <= y1; y++) {
        for (let x = Math.max(0, Math.ceil(p.x - FAR)); x <= x1; x++) {
          const d = Math.hypot(x - p.x, y - p.y), k = y * W + x;
          if (d < dist[k]) { dist[k] = d; near[k] = i; }
        }
      }
    });
    const surface = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        const edge = half + (near[k] >= 0 && pts[near[k]].kerb ? KERB : 0);
        if (inside(def.pits, x, y)) surface[k] = 1;
        else if (dist[k] <= edge) surface[k] = inside(def.ice, x, y) && dist[k] < half - 3 ? 3 : 2;
        else if (inside(def.sand, x, y)) surface[k] = 1;
      }
    }

    // Siltojen alue: 0 = ei siltaa, 1 = luiska, 2 = kansi. top = lähin sillan näyte.
    const zone = bridges.length ? new Uint8Array(W * H) : null;
    const top = bridges.length ? new Int16Array(W * H) : null;
    if (zone) {
      const best = new Float32Array(W * H).fill(half + 7);
      pts.forEach((p, i) => {
        if (!p.bridge) return;
        for (let y = Math.max(0, Math.ceil(p.y - FAR)); y <= Math.min(H - 1, p.y + FAR); y++) {
          for (let x = Math.max(0, Math.ceil(p.x - FAR)); x <= Math.min(W - 1, p.x + FAR); x++) {
            const d = Math.hypot(x - p.x, y - p.y), k = y * W + x;
            if (d >= best[k] || Math.abs((x - p.x) * p.tx + (y - p.y) * p.ty) > STEP) continue;
            best[k] = d; zone[k] = p.bridge; top[k] = i;
          }
        }
      });
    }
    const pixel = (x, y) => Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)));
    const zoneAt = (x, y) => (zone ? zone[pixel(x, y)] : 0);

    const at = (s) => pts[Math.floor((((s % length) + length) % length) / length * pts.length) % pts.length];
    // level: 1 = vain sillan kohdat, 0 = vain muut, ilman tasoa kaikki
    const nearest = (x, y, level) => {
      let best = pts[0], bd = Infinity;
      for (const p of pts) {
        if (bridges.length && level !== undefined && !!p.bridge !== !!level) continue;
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    };
    // Portit, joiden kautta kierros pitää ajaa. Ensimmäinen on maaliviiva.
    // Radan gates-luku: portteja tasavälein, ja ne ylitetään ajosuuntaan.
    // checkpoints-lista: vapaat viivat [x1, y1, x2, y2], joita riittää koskettaa järjestyksessä.
    // Portti jatkuu radan ohi niin pitkälle kuin tämä kohta on lähin osa rataa:
    // leveäksi ajaminen sallitaan, mutta mutkan yli ei voi oikaista.
    const gateAt = (p, from) => {
      const reach = (side) => {
        let r = half + 15;
        for (; r < half + 85; r += 5) {
          const q = nearest(p.x - p.ty * side * r, p.y + p.tx * side * r, p.bridge ? 1 : 0);
          const gap = Math.abs(q.s - p.s);
          if (Math.min(gap, length - gap) > 40) break;
        }
        return r;
      };
      const left = reach(-1), right = reach(1);
      return { s: p.s, x: p.x, y: p.y, tx: p.tx, ty: p.ty, level: p.bridge ? 1 : 0, from, left, right,
        ends: [p.x + p.ty * left, p.y - p.tx * left, p.x - p.ty * right, p.y + p.tx * right] };
    };
    const free = Array.isArray(def.checkpoints);
    let gates;
    if (free) {
      let from = 1;
      const lines = def.checkpoints.length ? def.checkpoints : autoCheckpoints(pts, length, half, bridges);
      gates = [gateAt(at(0), 0), ...lines.map((ends) => {
        const x = (ends[0] + ends[2]) / 2, y = (ends[1] + ends[3]) / 2, { s } = nearest(x, y);
        from = Math.max(from, s); // sijoituksia varten: paikka kierroksella ei kulje taaksepäin
        return { touch: true, x, y, s, from, ends };
      })];
    } else gates = Array.from({ length: def.gates }, (_, i) => gateAt(at((i * length) / def.gates), (i * length) / def.gates));
    gates.forEach((gate, i) => { gate.gap = (i + 1 < gates.length ? gates[i + 1].from : length) - gate.from; });
    const grid = [0, 1, 2, 3].map((i) => {
      const p = at(-(34 + i * 34)), side = i % 2 ? 20 : -20;
      return { x: p.x - p.ty * side, y: p.y + p.tx * side, angle: Math.atan2(p.ty, p.tx) };
    });
    const jumps = (def.jumps || []).map(([x, y, width]) => {
      const p = nearest(x, y, 0);
      return { x: width ? x : p.x, y: width ? y : p.y, tx: p.tx, ty: p.ty, half: (width || def.width) / 2 };
    }).concat((def.domes || []).map(([x, y, r]) => ({ round: true, x, y, r })));
    const obstacles = def.walls.map(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2, r: 7 }))
      .concat(def.trees.map(([x, y]) => ({ x1: x, y1: y, x2: x, y2: y, r: 7, tall: true }))); // puun yli ei lennetä
    // Kaiteet. level: 0 (tai puuttuu) = maassa, 1 = sillalla, 2 = molemmilla.
    for (const b of bridges) {
      const end = b.deck + RAMP, cuts = [-end, -end + RAMP / 2, -b.deck, -b.deck / 2, 0, b.deck / 2, b.deck, end - RAMP / 2, end];
      const spot = (along, side) => {
        const p = at(b.s + along);
        return [p.x - p.ty * side, p.y + p.tx * side];
      };
      const line = (p, q, more) => obstacles.push({ x1: p[0], y1: p[1], x2: q[0], y2: q[1], r: 3, rail: true, ...more });
      for (const side of [-half - 4, half + 4]) {
        for (let i = 1; i < cuts.length; i++) {
          line(spot(cuts[i - 1], side), spot(cuts[i], side), { level: Math.abs(cuts[i - 1] + cuts[i]) / 2 < b.deck ? 1 : 2 });
        }
      }
      for (const along of [-b.deck, b.deck]) line(spot(along, -half - 4), spot(along, half + 4), { level: 0, tall: true });
    }

    return {
      def, surfaceKeys, laps: def.laps || LL.RACE.laps, pts, length, half, dist, near, surface, gates, grid, jumps, free, obstacles, KERB, bridges, zone, top, zoneAt,
      surfaceAt: (x, y, level) => (level ? def.road : surfaceKeys[surface[pixel(x, y)]]),
      // Taso, jolle kohdassa oleva kappale kuuluu, kun se tulee tasolta level.
      levelAt(x, y, level) { const z = zoneAt(x, y); return z === 0 ? 0 : z === 1 ? 1 : level; },
      liftAt: (x, y) => (zoneAt(x, y) ? pts[top[pixel(x, y)]].lift : 0),
      nearest, at,
    };
  };
})(globalThis);
