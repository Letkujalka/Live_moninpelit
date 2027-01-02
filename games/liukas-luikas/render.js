// Piirto. Rata piirretään 1280x720 pikseligrafiikkana ja suurennetaan näytölle;
// autot kääntyvät ja teksti piirtyy näytön omalla tarkkuudella (2K/4K).
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const W = LL.WORLD_W, H = LL.WORLD_H;
  const SKID_SCALE = 2;
  const FONT = 'ui-monospace, Consolas, "Courier New", monospace';

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function hash(x, y) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  // Alustojen värit: (hieno kohina, karkea kohina, x, y) -> [r, g, b]
  const stripe = (x, y) => (((x + y) >> 5) & 1 ? 7 : 0);
  const GROUND = {
    asphalt(f, c) { const g = 74 + f * 9 + c * 6; return [g, g, g + 6]; },
    gravel(f, c) { const g = f * 20 + c * 14 + (f > 0.95 ? 22 : 0); return [142 + g, 114 + g, 78 + g * 0.8]; },
    ice(f, c, x, y) { const g = f * 6 + c * 8 + ((x + y * 2) % 37 < 2 ? 22 : 0); return [160 + g, 205 + g, 228 + g * 0.8]; },
    grass(f, c, x, y) {
      const g = stripe(x, y) + c * 10 + (f > 0.93 ? 16 : f * 6);
      return [52 + g * 0.7, 112 + g, 50 + g * 0.5];
    },
    desert(f, c, x, y) {
      const g = f * 9 + c * 9 + Math.sin(y * 0.22 + Math.sin(x * 0.03) * 3) * 5;
      return [196 + g, 142 + g, 88 + g];
    },
    snow(f, c) { const g = f * 7 + c * 8 + (f > 0.97 ? 8 : 0); return [218 + g, 226 + g, 236 + g * 0.6]; },
    sand(f, c) { const g = f * 16 + c * 10; return [206 + g, 174 + g, 112 + g]; },
  };
  // Puut, ja aavikolla kivet
  const TREES = {
    grass: { size: 17, color: [34, 88, 40], tint: [0.6, 1, 0.4] },
    desert: { size: 10, color: [112, 78, 58], tint: [1.6, 1.4, 1.2] },
    snow: { size: 16, color: [28, 72, 52], tint: [0.5, 0.9, 0.6], snow: true },
  };

  function paintTrack(track) {
    const canvas = makeCanvas(W, H), ctx = canvas.getContext('2d');
    const img = ctx.createImageData(W, H), { pts, dist, near, surface, half } = track;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y * W + x, fine = hash(x, y), coarse = hash(x >> 2, (y >> 2) + 9999);
        const key = track.surfaceKeys[surface[k]];
        let c = GROUND[key](fine, coarse, x, y);
        if (surface[k] >= 2) {
          const p = pts[near[k]], d = dist[k];
          const along = p.s + (x - p.x) * p.tx + (y - p.y) * p.ty;
          const across = -(x - p.x) * p.ty + (y - p.y) * p.tx;
          if (d > half) c = Math.floor(along / 10) % 2 ? [214, 60, 52] : [232, 230, 222];
          else if (d > half - 3) c = key === 'gravel' ? [112, 86, 56] : [215, 214, 205];
          else if (along >= 0 && along < 12) {
            c = (Math.floor(along / 6) + Math.floor((across + 600) / 6)) % 2 ? [240, 240, 235] : [24, 24, 28];
          }
        }
        img.data[k * 4] = c[0]; img.data[k * 4 + 1] = c[1]; img.data[k * 4 + 2] = c[2]; img.data[k * 4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    ctx.strokeStyle = 'rgba(235,235,225,.75)'; // lähtöruudut
    ctx.lineWidth = 2;
    for (const g of track.grid) {
      ctx.save();
      ctx.translate(g.x, g.y); ctx.rotate(g.angle);
      ctx.beginPath();
      ctx.moveTo(8, -11); ctx.lineTo(17, -11); ctx.lineTo(17, 11); ctx.lineTo(8, 11);
      ctx.stroke();
      ctx.restore();
    }
    if (track.zone) paintBridge(ctx, track, 1);
    for (const j of track.jumps) (j.round ? paintDome : paintJump)(ctx, j);
    if (track.free) paintCheckpoints(ctx, track);
    track.def.walls.forEach(([x1, y1, x2, y2]) => { // rengasvallit
      const n = Math.round(Math.hypot(x2 - x1, y2 - y1) / 12);
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x1 + (x2 - x1) * i / n), y = Math.round(y1 + (y2 - y1) * i / n);
        const disc = (r, color, dx, dy) => {
          ctx.fillStyle = color;
          for (let j = -r; j <= r; j++) {
            const w = Math.round(Math.sqrt(r * r - j * j));
            ctx.fillRect(x - w + dx, y + j + dy, w * 2, 1);
          }
        };
        disc(7, 'rgba(0,0,0,.3)', 3, 3);
        disc(7, i % 2 ? '#d8d6cc' : '#c23a34', 0, 0);
        disc(5, '#26262c', 0, 0);
        disc(2, '#55555f', 0, 0);
      }
    });
    return canvas;
  }

  // Silta: part 1 = luiskat ja kannen varjo maahan, 2 = kansi, joka piirretään alittavien autojen päälle.
  function paintBridge(ctx, track, part) {
    const { zone, top, pts, half } = track;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        if (part === 1 && zone[k] === 0 && x > 9 && y > 9 && zone[k - 9 * W - 9] === 2) {
          ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x, y, 1, 1);
        }
        if (zone[k] !== part) continue;
        const p = pts[top[k]], across = Math.abs(-(x - p.x) * p.ty + (y - p.y) * p.tx);
        const along = p.s + (x - p.x) * p.tx + (y - p.y) * p.ty;
        const f = hash(x, y) * 9 + hash(x >> 2, (y >> 2) + 9999) * 6;
        let g = 78 + p.lift * 22 + f;
        if (across > half + 5) ctx.fillStyle = '#2b2b33';
        else if (across > half) ctx.fillStyle = Math.floor(along / 8) % 3 ? '#c9ccd6' : '#8d93a8'; // kaide
        else {
          if (part === 2 && ((along % 26) + 26) % 26 < 2) g -= 22; // kannen saumat
          if (part === 1 && ((along % 11) + 11) % 11 < 2) g += 14; // luiskan urat
          ctx.fillStyle = `rgb(${g | 0},${g | 0},${(g + 8) | 0})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  function paintDeck(track) {
    const c = makeCanvas(W, H);
    paintBridge(c.getContext('2d'), track, 2);
    return c;
  }

  // Hyppyri: vaalenee kohti huulta, nuolet näyttävät suunnan ja huulen takana on varjo.
  const RAMP = 34;
  function paintJump(ctx, j) {
    const reach = Math.ceil(Math.hypot(RAMP + 10, j.half));
    for (let y = Math.round(j.y) - reach; y <= j.y + reach; y++) {
      for (let x = Math.round(j.x) - reach; x <= j.x + reach; x++) {
        const u = (x - j.x) * j.tx + (y - j.y) * j.ty, v = -(x - j.x) * j.ty + (y - j.y) * j.tx;
        if (Math.abs(v) > j.half || u < -RAMP || u > 9) continue;
        if (u > 0) ctx.fillStyle = 'rgba(0,0,0,.45)';
        else if (u > -4) ctx.fillStyle = '#f4f2ea';
        else if (Math.abs(v) > j.half - 3) ctx.fillStyle = '#5a4632';
        else {
          const light = (u + RAMP) / RAMP, arrow = (((u + Math.abs(((v + 600) % 24) - 12)) % 16) + 16) % 16 < 5;
          ctx.fillStyle = arrow ? `rgb(${190 + light * 60},${130 + light * 60},30)` : `rgb(${92 + light * 70},${74 + light * 60},${56 + light * 44})`;
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Pyöreä hyppyri: kumpu, jonka valo tulee vasemmalta ylhäältä, ja nuolirenkaat joka suuntaan.
  function paintDome(ctx, j) {
    for (let y = -j.r - 5; y <= j.r + 5; y++) {
      for (let x = -j.r - 5; x <= j.r + 5; x++) {
        const d = Math.hypot(x, y), shade = Math.hypot(x - 4, y - 4);
        if (d > j.r && shade > j.r) continue;
        if (d > j.r) ctx.fillStyle = 'rgba(0,0,0,.4)';
        else if (d > j.r - 3) ctx.fillStyle = '#f4f2ea';
        else {
          const light = Math.round(-(x + y) / j.r * 26 + (1 - d / j.r) * 40);
          const star = Math.abs(((Math.atan2(y, x) / Math.PI * 4 + 8.5) % 1) - 0.5) * 8; // kahdeksan nuolta ulospäin
          const arrow = (d + star * 3) % 14 < 5 && d > 6;
          ctx.fillStyle = arrow ? `rgb(${215 + light},${150 + light},40)` : `rgb(${112 + light},${90 + light},${68 + light})`;
        }
        ctx.fillRect(Math.round(j.x) + x, Math.round(j.y) + y, 1, 1);
      }
    }
  }

  // Omien ratojen checkpointit näkyvät myös kisassa, koska niiden paikat ovat vapaat.
  function paintCheckpoints(ctx, track) {
    ctx.save();
    ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    track.gates.forEach((g, i) => {
      if (!g.touch) return;
      const [x1, y1, x2, y2] = g.ends;
      ctx.strokeStyle = 'rgba(95,208,255,.45)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      for (const [x, y] of [[x1, y1], [x2, y2]]) {
        ctx.fillStyle = '#17171b'; ctx.fillRect(Math.round(x) - 8, Math.round(y) - 8, 16, 16);
        ctx.fillStyle = '#5fd0ff'; ctx.fillRect(Math.round(x) - 7, Math.round(y) - 7, 14, 14);
        ctx.fillStyle = '#17171b'; ctx.fillText(String(i), x, y + 1);
      }
    });
    ctx.restore();
  }

  function paintTree(seed, look) {
    const c = makeCanvas(44, 44), ctx = c.getContext('2d'), [red, green, blue] = look.color;
    for (let y = 0; y < 44; y++) {
      for (let x = 0; x < 44; x++) {
        const a = Math.atan2(y - 21, x - 21);
        const r = look.size + Math.sin(a * 5 + seed) * look.size * 0.12 + hash(x + seed * 50, y) * 2;
        const d = Math.hypot(x - 21, y - 21);
        if (d < r) {
          const l = hash((x >> 1) + seed * 31, y >> 1) * 22 + (42 - x - y) * 0.9;
          const snow = look.snow && hash((x >> 1) + 7, (y >> 1) + seed) * 40 < 42 - x - y + 22;
          ctx.fillStyle = snow ? `rgb(${225 + l * 0.5},${235 + l * 0.4},245)`
            : `rgb(${red + l * look.tint[0]},${green + l * look.tint[1]},${blue + l * look.tint[2]})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    return c;
  }

  const DIGITS = ['010110010010111', '111001111100111', '111001011001111', '101101111001001'];
  // Autojen korit: r(väri, x, y, leveys, korkeus), keula oikealle, perusala 28 x 16.
  // Palauttaa numerokyltin paikan. Uusi auto ilman omaa koria näyttää perusautolta.
  const DARK = '#17171b', GLASS = '#1c2733', SHINE = '#7fb0cc', LAMP = '#fff6c0', WHITE = '#f4f2ea';
  const BODIES = {
    perus(r, c) {
      r(DARK, 3, 0, 6, 16); // takapyörät
      r(c.dark, 1, 2, 26, 12); r(c.main, 1, 3, 26, 10); r(c.main, 27, 5, 1, 6); r(c.light, 2, 3, 24, 1);
      r(c.dark, 0, 2, 2, 12); // takasiipi
      r(GLASS, 17, 4, 3, 8); r(SHINE, 18, 5, 1, 3); r(GLASS, 6, 4, 2, 8);
      r(LAMP, 26, 3, 1, 2); r(LAMP, 26, 11, 1, 2);
      return [9, 4];
    },
    kilpuri(r, c) { // formula: kapea runko ja isot siivet
      r(DARK, 2, -1, 7, 18); r(DARK, 18, 1, 6, 14);
      r(c.dark, 0, 1, 3, 14); r(c.light, 1, 1, 1, 14);
      r(c.dark, 3, 4, 20, 8); r(c.main, 3, 5, 25, 6); r(c.main, 6, 3, 11, 10); r(c.light, 7, 3, 9, 1);
      r(c.dark, 26, 1, 3, 14); r(c.light, 28, 1, 1, 14);
      r(GLASS, 16, 6, 5, 4); r(SHINE, 19, 7, 1, 2);
      return [8, 4];
    },
    ralli(r, c) { // tiikeriraidat, korvat ja lisävalot
      r(DARK, 2, -1, 7, 18); r(DARK, 18, -1, 6, 18);
      r(c.dark, 1, 1, 26, 14); r(c.main, 1, 2, 26, 12); r(c.light, 2, 2, 24, 1);
      for (const x of [2, 5]) { r(DARK, x, 2, 1, 4); r(DARK, x, 10, 1, 4); }
      r(GLASS, 16, 3, 3, 10); r(SHINE, 17, 4, 1, 3);
      r(c.dark, 20, 2, 3, 3); r(c.dark, 20, 11, 3, 3); r('#ff9fb0', 21, 3, 1, 1); r('#ff9fb0', 21, 12, 1, 1);
      r(DARK, 26, 3, 1, 10); for (const y of [3, 6, 9, 12]) r(LAMP, 27, y, 1, 2);
      return [8, 4];
    },
    mohko(r, c) { // avolava
      r(DARK, 1, -2, 7, 20); r(DARK, 19, -2, 6, 20);
      r(c.dark, -1, 0, 29, 16); r(c.main, 0, 1, 28, 14);
      r('#4a3826', 1, 3, 9, 10); for (const y of [5, 8, 11]) r('#33261a', 1, y, 9, 1); // lava
      r(c.light, 11, 1, 16, 1); r(GLASS, 19, 2, 3, 12); r(SHINE, 20, 3, 1, 4);
      r('#c9ccd6', 28, 1, 2, 14); r(LAMP, 27, 2, 1, 3); r(LAMP, 27, 11, 1, 3);
      return [11, 4];
    },
    kirppu(r, c) { // lyhyt ja pyöreä, täpliä
      r(DARK, 4, 0, 5, 16);
      r(c.dark, 5, 1, 18, 14); r(c.dark, 3, 3, 22, 10); r(c.main, 5, 2, 18, 12); r(c.main, 4, 4, 21, 8);
      r(c.light, 7, 2, 13, 1); r(GLASS, 17, 4, 3, 8); r(SHINE, 18, 5, 1, 3);
      r(DARK, 6, 3, 2, 2); r(DARK, 6, 11, 2, 2); r(DARK, 21, 3, 1, 1); r(DARK, 21, 12, 1, 1);
      r(LAMP, 23, 4, 2, 2); r(LAMP, 23, 10, 2, 2);
      return [9, 4];
    },
    liukuri(r, c) { // matala, pitkä konepelti, iso takasiipi ja raidat
      r(DARK, 3, 0, 6, 16);
      r(c.dark, 1, 2, 27, 12); r(c.main, 2, 3, 26, 10); r(c.light, 4, 3, 22, 1);
      r(WHITE, 2, 6, 26, 1); r(WHITE, 2, 9, 26, 1);
      r(GLASS, 14, 4, 3, 8); r(SHINE, 15, 5, 1, 3);
      r(DARK, -1, 0, 3, 16); r(c.light, 0, 0, 1, 16);
      r(LAMP, 27, 3, 1, 2); r(LAMP, 27, 11, 1, 2);
      return [6, 4];
    },
  };
  const CAR_W = 32, CAR_H = 20; // kuvan koko: kori ja 2 pikselin reuna
  function paintCar(type, colorIndex) {
    const c = makeCanvas(CAR_W, CAR_H), ctx = c.getContext('2d');
    const r = (f, x, y, w, h) => { ctx.fillStyle = f; ctx.fillRect(x + 2, y + 2, w, h); };
    const [px, py] = (BODIES[type] || BODIES.perus)(r, LL.PLAYER_COLORS[colorIndex]);
    r(WHITE, px, py, 7, 8);
    // Numero luetaan auton keulan osoittaessa oikealle.
    [...DIGITS[colorIndex]].forEach((b, i) => { if (b === '1') r(DARK, px + 2 + (i % 3), py + 1 + Math.floor(i / 3), 1, 1); });
    return c;
  }

  // Vireen väri savussa: 0 = alustan oma pöly, sitten keltainen, oranssi ja täytenä sininen.
  const heatColor = (heat) => (heat > 0.9 ? '90,190,255' : heat > 0.55 ? '255,130,40' : heat > 0.2 ? '255,215,90' : null);

  // Koko rata yhtenä kuvana editoria varten.
  LL.paintPreview = function (track) {
    const canvas = paintTrack(track), ctx = canvas.getContext('2d'), look = TREES[track.def.ground];
    if (track.zone) ctx.drawImage(paintDeck(track), 0, 0);
    track.def.trees.forEach(([x, y], i) => ctx.drawImage(paintTree(i % 4, look), x - 21, y - 21));
    return canvas;
  };

  LL.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const painted = new WeakMap(); // valmiiksi piirretyt radat
    let track, ground, deck, trees, look;
    const sprites = {};
    function sprite(type, colorIndex) {
      const key = `${type}/${colorIndex}`;
      return (sprites[key] = sprites[key] || paintCar(type, colorIndex));
    }
    // Jarrutusjäljet tasoittain: [maa, silta]
    const skids = [0, 1].map(() => {
      const c = makeCanvas(W * SKID_SCALE, H * SKID_SCALE), s = c.getContext('2d');
      s.scale(SKID_SCALE, SKID_SCALE);
      s.lineWidth = 3;
      return s;
    });
    const icons = {};
    for (const [key, w] of Object.entries(LL.WEAPONS)) {
      icons[key] = makeCanvas(8, 8);
      const c = icons[key].getContext('2d');
      w.icon.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch !== '.') { c.fillStyle = LL.ICON_COLORS[ch]; c.fillRect(x, y, 1, 1); }
      }));
    }
    let view = { scale: 1, ox: 0, oy: 0 }, scaled = null, scaledDeck = null;
    let particles = [], wheels = new Map(), shake = 0;

    function setTrack(next) {
      if (!painted.has(next)) {
        const treeLook = TREES[next.def.ground];
        painted.set(next, { ground: paintTrack(next), deck: next.zone ? paintDeck(next) : null, look: treeLook,
          trees: next.def.trees.map((_, i) => paintTree(i % 4, treeLook)) });
      }
      track = next;
      ({ ground, deck, trees, look } = painted.get(next));
      scaled = null;
      clear();
    }
    function clear() { for (const s of skids) s.clearRect(0, 0, W, H); particles = []; wheels = new Map(); shake = 0; }

    // Suurennus kokonaisluvulla terävänä ja siitä pehmeästi näytön kokoon:
    // pikselit pysyvät tasakokoisina myös, kun ikkuna ei ole täysi kerrannainen.
    function resize() {
      const dpr = root.devicePixelRatio || 1;
      const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (scaled && canvas.width === w && canvas.height === h) return;
      canvas.width = w; canvas.height = h;
      const scale = Math.min(w / W, h / H);
      view = { scale, ox: Math.round((w - W * scale) / 2), oy: Math.round((h - H * scale) / 2) };
      const n = Math.max(1, Math.ceil(scale - 0.01));
      const enlarge = (image) => {
        const big = makeCanvas(W * n, H * n), bigCtx = big.getContext('2d');
        bigCtx.imageSmoothingEnabled = false;
        bigCtx.drawImage(image, 0, 0, big.width, big.height);
        const out = makeCanvas(Math.max(1, Math.round(W * scale)), Math.max(1, Math.round(H * scale)));
        const sc = out.getContext('2d');
        sc.imageSmoothingQuality = 'high';
        sc.drawImage(big, 0, 0, out.width, out.height);
        return out;
      };
      scaled = enlarge(ground);
      scaledDeck = deck && enlarge(deck);
    }

    function text(str, x, y, size, color, align, weight) {
      ctx.font = `${weight || 700} ${size}px ${FONT}`;
      ctx.textAlign = align || 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color || '#fff';
      ctx.fillText(str, x, y);
    }

    function effects(race, dt) {
      for (const car of race.cars) {
        const speed = Math.hypot(car.vx, car.vy), surf = LL.SURFACES[car.surface];
        const sliding = car.slip > 55, marks = car.air <= 0 && (sliding || (surf.loose && speed > 60));
        const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
        const now = [-6, 6].map((side) => [car.x - cos * 8 - sin * side, car.y - sin * 8 + cos * side]);
        const old = wheels.get(car);
        const skidCtx = skids[car.level || 0];
        if (marks && old) {
          skidCtx.strokeStyle = surf.loose ? (car.surface === 'snow' ? 'rgba(110,130,160,.2)' : 'rgba(70,50,25,.16)') : `rgba(15,15,18,${Math.min(0.45, car.slip / 400)})`;
          now.forEach((p, i) => {
            skidCtx.beginPath(); skidCtx.moveTo(...old[i]); skidCtx.lineTo(...p); skidCtx.stroke();
          });
        }
        wheels.set(car, marks ? now : null);
        if (marks && Math.random() < dt * 45) {
          const p = now[Math.random() < 0.5 ? 0 : 1];
          particles.push({ x: p[0], y: p[1], vx: car.vx * 0.15 + (Math.random() - 0.5) * 30,
            vy: car.vy * 0.15 + (Math.random() - 0.5) * 30, life: 0.6, age: 0, size: 4, level: car.level,
            color: (sliding && heatColor(car.heat)) || surf.dust });
        }
      }
      for (const p of particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      particles = particles.filter((p) => p.age < p.life);
      shake = Math.max(0, shake - dt * 14);
    }

    function land(car) { // pölähdys alastulossa
      const color = LL.SURFACES[car.surface].dust;
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2, v = 50 + Math.random() * 40;
        particles.push({ x: car.x, y: car.y, vx: Math.cos(a) * v + car.vx * 0.3, vy: Math.sin(a) * v + car.vy * 0.3, life: 0.5, age: 0, size: 5, level: car.level, color });
      }
    }

    function pose(car, alpha) { // sijainti kahden simulaatioaskeleen välissä
      return [car.px + (car.x - car.px) * alpha, car.py + (car.y - car.py) * alpha,
        car.pangle + (car.angle - car.pangle) * alpha];
    }

    function drawCar(car, alpha, time) {
      const [x, y, angle] = pose(car, alpha);
      ctx.save();
      ctx.globalAlpha = car.finished ? 0.5 : 1;
      const jump = LL.airHeight(car);
      const lift = car.level ? track.liftAt(car.x, car.y) : 0; // sillalla auto on hieman lähempänä
      const shadow = 3 + jump * 16;
      ctx.translate(x + shadow, y + shadow); ctx.rotate(angle);
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.fillRect(-13, -7, 26, 14);
      ctx.rotate(-angle); ctx.translate(-shadow, -shadow); ctx.rotate(angle);
      ctx.scale(1 + jump * 0.4 + lift * 0.12, 1 + jump * 0.4 + lift * 0.12);
      ctx.fillStyle = '#17171b';
      for (const side of [-6.5, 6.5]) {
        ctx.save();
        ctx.translate(8, side); ctx.rotate(car.steer * 0.45);
        ctx.fillRect(-3, -1.5, 6, 3);
        ctx.restore();
      }
      if (car.heat > 0.2 && !(car.boost > 0)) { // vireen liekki, turboa pienempi
        const len = 2 + car.heat * 8 + Math.random() * 3;
        ctx.fillStyle = `rgb(${heatColor(car.heat)})`;
        for (const side of [-5, 3]) ctx.fillRect(-14 - len, side, len, 2);
      }
      if (car.boost > 0) {
        const len = 12 + Math.random() * 10;
        ctx.fillStyle = '#ff8c1a'; ctx.fillRect(-14 - len, -4, len, 8);
        ctx.fillStyle = '#fff09a'; ctx.fillRect(-14 - len * 0.55, -2, len * 0.55, 4);
      }
      ctx.drawImage(sprite(car.type, car.colorIndex), -CAR_W / 2, -CAR_H / 2);
      LL.drawMount(ctx, car, time);
      if (car.slime > 0) {
        ctx.fillStyle = '#74d62f';
        for (const [bx, by, s] of [[-10, -6, 5], [-3, 2, 6], [6, -5, 5], [9, 3, 4]]) ctx.fillRect(bx, by, s, s);
      }
      ctx.restore();
    }

    // Sillan alla oleva auto näkyy ääriviivana.
    function drawHidden(car, alpha) {
      const [x, y, angle] = pose(car, alpha);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(angle);
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = LL.PLAYER_COLORS[car.colorIndex].light; ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(-13, -7, 26, 14);
      ctx.restore();
    }

    // Yhden tason jäljet, kappaleet, autot ja savu. Korkealla lentävä auto kuuluu ylätasolle.
    function drawLevel(race, alpha, level) {
      const levelOf = (o) => (scaledDeck ? o.level || 0 : 0);
      const here = (o) => levelOf(o) === level;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(skids[level].canvas, 0, 0, W, H);
      ctx.imageSmoothingEnabled = false;
      if (race) {
        const cars = race.cars.filter((c) => (scaledDeck && LL.airHeight(c) >= 0.5 && track.zoneAt(c.x, c.y) === 0 ? 1 : levelOf(c)) === level);
        const flying = (e) => (e.level === undefined && scaledDeck ? level === 1 : here(e)); // limapallo on aina ylinnä
        for (const e of race.entities) if (e.draw && e.layer !== 'air' && here(e)) e.draw(ctx);
        for (const box of race.boxes) if (here(box)) LL.drawBox(ctx, box);
        for (const car of cars) LL.drawAim(ctx, car, ...pose(car, alpha), LL.PLAYER_COLORS[car.colorIndex].main);
        for (const car of cars.sort((a, b) => b.finished - a.finished || LL.airHeight(a) - LL.airHeight(b))) drawCar(car, alpha, race.time);
        for (const e of race.entities) if (e.draw && e.layer === 'air' && flying(e)) e.draw(ctx);
      }
      for (const p of particles) {
        if (!here(p)) continue;
        const t = p.age / p.life, s = Math.round(p.size + t * 7);
        ctx.fillStyle = `rgba(${p.color},${(1 - t) * 0.45})`;
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
      }
    }

    function drawWorld(race, alpha) {
      const { scale } = view;
      const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#0b0b0e';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.beginPath(); ctx.rect(view.ox, view.oy, W * scale, H * scale); ctx.clip();
      ctx.drawImage(scaled, view.ox + sx * scale, view.oy + sy * scale);
      ctx.setTransform(scale, 0, 0, scale, view.ox + sx * scale, view.oy + sy * scale);
      drawLevel(race, alpha, 0);
      if (scaledDeck) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(scaledDeck, view.ox + sx * scale, view.oy + sy * scale);
        ctx.setTransform(scale, 0, 0, scale, view.ox + sx * scale, view.oy + sy * scale);
        if (race) for (const car of race.cars) if (!car.level && track.zoneAt(car.x, car.y) === 2) drawHidden(car, alpha);
        drawLevel(race, alpha, 1);
      }
      track.def.trees.forEach(([x, y], i) => {
        ctx.fillStyle = 'rgba(0,0,0,.22)';
        ctx.beginPath(); ctx.arc(x + look.size * 0.3, y + look.size * 0.3, look.size, 0, 7); ctx.fill();
        ctx.drawImage(trees[i], x - 21, y - 21);
      });
      ctx.setTransform(scale, 0, 0, scale, view.ox, view.oy);
    }

    return {
      ctx, sprite, icons, resize, text, effects, land, drawWorld,
      frame(draw) { resize(); ctx.save(); draw(); ctx.restore(); },
      shake(v) { shake = Math.min(7, shake + v); },
      setTrack, clear,
    };
  };
})(globalThis);
