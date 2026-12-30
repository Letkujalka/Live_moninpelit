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
  const SURFACE_KEYS = LL.SURFACE_KEYS = ['grass', 'sand', 'asphalt'];

  // Ajosuunta on pisteiden järjestys, ja maaliviiva on ensimmäisessä pisteessä.
  LL.TRACKS = [
    {
      name: 'Kotirata',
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
  ];

  function catmull(p0, p1, p2, p3, t) {
    const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
  }

  function sampleLine(line) {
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
      p.kerb = Math.abs(a.tx * b.ty - a.ty * b.tx) / (12 * STEP) > 1 / 190;
    });
    return { pts, length };
  }

  LL.buildTrack = function (def) {
    const { pts, length } = sampleLine(def.line);
    const half = def.width / 2;

    // Jokaisen pikselin lähin keskilinjan näyte: sama kartta fysiikalle ja piirrolle.
    const dist = new Float32Array(W * H).fill(1e6);
    const near = new Int16Array(W * H).fill(-1);
    pts.forEach((p, i) => {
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
        if (dist[k] <= edge) surface[k] = 2;
        else if (def.sand.some(([cx, cy, rx, ry]) =>
          ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1)) surface[k] = 1;
      }
    }

    const at = (s) => pts[Math.floor((((s % length) + length) % length) / length * pts.length) % pts.length];
    const nearest = (x, y) => {
      let best = pts[0], bd = Infinity;
      for (const p of pts) {
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    };
    const gates = Array.from({ length: def.gates }, (_, i) => {
      const p = at((i * length) / def.gates);
      // Portti jatkuu radan ohi niin pitkälle kuin tämä kohta on lähin osa rataa:
      // leveäksi ajaminen sallitaan, mutta mutkan yli ei voi oikaista.
      const reach = (side) => {
        let r = half + 15;
        for (; r < half + 85; r += 5) {
          const q = nearest(p.x - p.ty * side * r, p.y + p.tx * side * r);
          const gap = Math.abs(q.s - p.s);
          if (Math.min(gap, length - gap) > 40) break;
        }
        return r;
      };
      return { s: p.s, x: p.x, y: p.y, tx: p.tx, ty: p.ty, left: reach(-1), right: reach(1) };
    });
    const grid = [0, 1, 2, 3].map((i) => {
      const p = at(-(34 + i * 34)), side = i % 2 ? 20 : -20;
      return { x: p.x - p.ty * side, y: p.y + p.tx * side, angle: Math.atan2(p.ty, p.tx) };
    });
    const obstacles = def.walls.map(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2, r: 7 }))
      .concat(def.trees.map(([x, y]) => ({ x1: x, y1: y, x2: x, y2: y, r: 7 })));

    return {
      def, pts, length, half, dist, near, surface, gates, grid, obstacles, KERB,
      surfaceAt(x, y) {
        const cx = Math.max(0, Math.min(W - 1, Math.round(x)));
        const cy = Math.max(0, Math.min(H - 1, Math.round(y)));
        return SURFACE_KEYS[surface[cy * W + cx]];
      },
      nearest, at,
    };
  };
})(globalThis);
