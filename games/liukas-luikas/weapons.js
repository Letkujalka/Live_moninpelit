// Aseet ja laatikot. Lukuarvot ovat config.js:ssä, täällä on käyttäytyminen ja piirto.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  // Lyhyellä radalla laatikko katoaa ennen kuin kärki ehtii kierroksen ympäri.
  LL.catchUpLife = (track) => Math.min(LL.ITEMS.catchUpLife, (track.length / LL.PHYSICS.topSpeed) * 1.2);
  const CAR_HIT_R = 11;
  const sound = (race, name) => race.events.push({ type: 'sound', name });
  const randomSign = (race) => (race.random() < 0.5 ? -1 : 1);

  function hitsObstacle(race, x, y, r, level) {
    if (x < r || x > LL.WORLD_W - r || y < LL.HUD_H + r || y > LL.WORLD_H - r) return true;
    return race.track.obstacles.some((o) => {
      if (!LL.onLevel(o, level)) return false;
      const dx = o.x2 - o.x1, dy = o.y2 - o.y1, len2 = dx * dx + dy * dy;
      const t = len2 ? Math.max(0, Math.min(1, ((x - o.x1) * dx + (y - o.y1) * dy) / len2)) : 0;
      return Math.hypot(x - o.x1 - dx * t, y - o.y1 - dy * t) < o.r + r;
    });
  }

  // Osuma jarruttaa ja pyörittää. car.safe estää heti perään tulevan uuden pyörityksen.
  function knock(race, car, keepSpeed, push, dirX, dirY, spin, force) {
    const mass = LL.CARS[car.type].mass;
    const keep = Math.max(0, 1 - (1 - keepSpeed) / mass);
    car.vx = car.vx * keep + dirX * push / mass;
    car.vy = car.vy * keep + dirY * push / mass;
    car.spin += randomSign(race) * spin / mass;
    race.events.push({ type: 'hit', car, force });
  }

  function shoot(race, owner, w, offset, onHit, draw) {
    const a = owner.angle + offset;
    const dx = Math.cos(a), dy = Math.sin(a), speed = w.speed + Math.max(0, owner.forward);
    race.entities.push({
      x: owner.x + dx * 17, y: owner.y + dy * 17, angle: a, life: w.life, layer: 'air', level: owner.level,
      step(r, dt) {
        this.x += dx * speed * dt;
        this.y += dy * speed * dt;
        this.life -= dt;
        this.level = r.track.levelAt(this.x, this.y, this.level);
        const car = r.cars.find((c) => c !== owner && c.level === this.level && !c.finished && !(c.leap > 0) &&
          Math.hypot(c.x - this.x, c.y - this.y) < CAR_HIT_R + w.radius);
        if (car) onHit(car, dx, dy);
        this.dead = !!car || this.life <= 0 || hitsObstacle(r, this.x, this.y, w.radius, this.level);
      },
      draw,
    });
  }

  function blob(ctx, x, y, r, color, seed) {
    ctx.fillStyle = color;
    const height = color.startsWith('rgba') ? 2 : 3; // limitys estää raidat rivien väleissä
    for (let j = -r; j < r; j += 2) { // 2 px rivit pitävät reunan pikselimäisenä
      const w = Math.round(Math.sqrt(r * r - j * j) + Math.sin(j * 0.5 + seed) * r * 0.1);
      ctx.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, height);
    }
  }

  function puddle(race, x, y, level, w, onTouch, draw) {
    race.entities.push({
      x, y, level, life: w.life, uses: w.uses || Infinity, age: 0, layer: 'ground',
      step(r, dt) {
        this.life -= dt;
        this.age += dt;
        for (const c of r.cars) {
          if (!c.finished && c.air <= 0 && c.level === level && Math.hypot(c.x - x, c.y - y) < w.radius + 5 && onTouch(c, this)) this.uses--;
        }
        this.dead = this.life <= 0 || this.uses <= 0;
      },
      draw(ctx) {
        ctx.globalAlpha = Math.min(1, this.life); // häipyy viimeisen sekunnin aikana
        draw(ctx, this);
        ctx.globalAlpha = 1;
      },
    });
  }

  function slimeTarget(car, x, y, angle) {
    const w = LL.WEAPONS.limapommi, range = w.range + Math.max(0, car.forward) * w.speedRange;
    return [Math.max(20, Math.min(LL.WORLD_W - 20, x + Math.cos(angle) * range)),
      Math.max(LL.HUD_H + 20, Math.min(LL.WORLD_H - 20, y + Math.sin(angle) * range))];
  }
  function targetRing(ctx, x, y) {
    ctx.beginPath(); ctx.arc(x, y, LL.WEAPONS.limapommi.radius, 0, 7);
    ctx.fillStyle = 'rgba(116,214,47,.16)'; ctx.fill();
    ctx.strokeStyle = 'rgba(30,80,10,.7)'; ctx.lineWidth = 4; ctx.stroke(); // erottuu myös lumesta
    ctx.strokeStyle = '#96f050'; ctx.lineWidth = 2; ctx.stroke();
  }
  // Konekiväärin kantama ja hajonta: katkoviiva keskellä, kiilan reunat himmeinä.
  function gunSight(ctx, car, x, y, angle, color) {
    const w = LL.WEAPONS.konekivaari, length = w.speed * w.life;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle);
    const side = Math.sin(w.spread / 2) * length;
    ctx.fillStyle = 'rgba(255,240,150,.10)';
    ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(length, -side); ctx.lineTo(length, side); ctx.fill();
    ctx.setLineDash([9, 7]);
    for (const [style, width] of [['rgba(0,0,0,.45)', 4], [color, 2]]) {
      ctx.strokeStyle = style; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(19, 0); ctx.lineTo(length, 0); ctx.stroke();
    }
    ctx.restore();
  }

  // Aseen näkyvä osa auton päällä. Piirretään auton koordinaatistoon: keula on +x.
  const mounts = {
    kanuuna(ctx) {
      ctx.fillStyle = '#17171b'; ctx.fillRect(-7, -5, 10, 10); ctx.fillRect(0, -3, 17, 6);
      ctx.fillStyle = '#5b5b68'; ctx.fillRect(-5, -4, 6, 3); ctx.fillRect(1, -2, 14, 2);
      ctx.fillStyle = '#8a8a99'; ctx.fillRect(14, -4, 3, 8);
    },
    konekivaari(ctx) {
      ctx.fillStyle = '#17171b'; ctx.fillRect(-7, -4, 11, 8);
      ctx.fillStyle = '#7a7a88'; ctx.fillRect(3, -3, 14, 2); ctx.fillRect(3, 1, 14, 2);
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(-5, 3, 6, 4); // patruunavyö
    },
    limapommi(ctx, car, time) {
      const r = 6 + Math.sin(time * 7) * 0.7;
      blob(ctx, -1, 0, r + 1.5, '#2c6e14', 0);
      blob(ctx, -1, 0, r, '#74d62f', 0);
      ctx.fillStyle = '#d6ff9a'; ctx.fillRect(-4, -4, 3, 2);
    },
    oljy(ctx) {
      ctx.fillStyle = '#121218'; ctx.fillRect(-21, -7, 11, 14);
      ctx.fillStyle = '#8d93a8'; ctx.fillRect(-20, -6, 9, 12);
      ctx.fillStyle = '#121218'; ctx.fillRect(-20, -3, 9, 1); ctx.fillRect(-20, 2, 9, 1);
      ctx.fillStyle = '#ff8c1a'; ctx.fillRect(-18, -2, 5, 4);
    },
    turbo(ctx) {
      for (const y of [-6, 2]) {
        ctx.fillStyle = '#17171b'; ctx.fillRect(-19, y - 1, 15, 6);
        ctx.fillStyle = '#e8413c'; ctx.fillRect(-15, y, 10, 4);
        ctx.fillStyle = '#ffd23f'; ctx.fillRect(-18, y, 3, 4);
      }
    },
    puskurit(ctx, car) {
      if (car.hold < 2 && Math.floor(car.hold * 8) % 2) return; // vilkkuu ennen katoamista
      for (const [x, tip] of [[13, 17], [-17, -19]]) {
        ctx.fillStyle = '#17171b'; ctx.fillRect(x - 1, -11, 6, 22);
        ctx.fillStyle = '#c9ccd6'; ctx.fillRect(x, -10, 4, 20);
        ctx.fillStyle = '#ffd23f'; for (const y of [-9, -2, 5]) ctx.fillRect(tip, y, 2, 4);
      }
    },
  };
  LL.drawMount = function (ctx, car, time) {
    if (mounts[car.weapon]) mounts[car.weapon](ctx, car, time);
  };

  // Tähtäin näkyy koko ajan, kun ase on autossa. Limapommi: putoamispaikka, ja
  // keskellä on pelaajan väri, jotta kaksi tähtäintä ei sekoitu.
  LL.drawAim = function (ctx, car, x, y, angle, color) {
    if (car.weapon === 'konekivaari') gunSight(ctx, car, x, y, angle, color);
    if (car.weapon !== 'limapommi') return;
    const [tx, ty] = slimeTarget(car, x, y, angle);
    targetRing(ctx, tx, ty);
    ctx.fillStyle = '#17171b'; ctx.fillRect(tx - 5, ty - 5, 10, 10);
    ctx.fillStyle = color; ctx.fillRect(tx - 3, ty - 3, 6, 6);
  };

  const fire = {
    kanuuna(race, car, w) {
      sound(race, 'cannon');
      car.vx -= Math.cos(car.angle) * w.recoil;
      car.vy -= Math.sin(car.angle) * w.recoil;
      // Viuhka: ammukset lähtevät yhtä aikaa, fan on niiden välinen kulma.
      for (let i = 0; i < w.balls; i++) shoot(race, car, w, (i - (w.balls - 1) / 2) * w.fan, (c, dx, dy) => {
        if (c.safe > 0) return;
        c.safe = w.safe;
        knock(race, c, w.keepSpeed, w.push, dx, dy, w.spin, 220);
      }, function (ctx) {
        blob(ctx, this.x + 3, this.y + 4, 6, 'rgba(0,0,0,.3)', 0);
        blob(ctx, this.x, this.y, 6, '#1b1b22', 0);
        ctx.fillStyle = '#8a8a99'; ctx.fillRect(Math.round(this.x) - 3, Math.round(this.y) - 3, 2, 2);
      });
    },

    konekivaari(race, car, w) {
      sound(race, 'shot');
      shoot(race, car, w, (race.random() - 0.5) * w.spread, (c, dx, dy) => {
        knock(race, c, w.keepSpeed, 0, dx, dy, w.spin, 40);
      }, function (ctx) {
        ctx.save();
        ctx.translate(this.x, this.y); ctx.rotate(this.angle);
        ctx.fillStyle = '#ffe066'; ctx.fillRect(-6, -1, 9, 2);
        ctx.fillStyle = '#fff'; ctx.fillRect(1, -1, 3, 2);
        ctx.restore();
      });
    },

    limapommi(race, car, w) {
      sound(race, 'throw');
      const x0 = car.x, y0 = car.y, [x1, y1] = slimeTarget(car, x0, y0, car.angle);
      race.entities.push({
        t: 0, layer: 'air',
        step(r, dt) {
          this.t += dt / w.flight;
          if (this.t < 1) return;
          this.dead = true;
          sound(r, 'splat');
          // Heittäjä ei tartu omaan limaansa, koska se laskeutuu hänen eteensä.
          puddle(r, x1, y1, r.track.levelAt(x1, y1, 1), w, (c) => { if (c !== car) c.slime = w.sticky; }, (ctx, p) => {
            const size = w.radius * Math.min(1, 0.4 + p.age * 5);
            blob(ctx, x1, y1, size, '#3f9b1e', x1);
            blob(ctx, x1 - 2, y1 - 2, size * 0.84, '#74d62f', x1);
            for (let i = 0; i < 4; i++) {
              blob(ctx, x1 + Math.cos(i * 1.7 + x1) * size * 0.5, y1 + Math.sin(i * 1.7 + x1) * size * 0.5, 4, '#b8f56a', i);
            }
          });
        },
        draw(ctx) {
          const x = x0 + (x1 - x0) * this.t, y = y0 + (y1 - y0) * this.t;
          const high = Math.sin(Math.PI * Math.min(1, this.t));
          blob(ctx, x, y, 6, 'rgba(0,0,0,.3)', 0);
          blob(ctx, x, y - high * 45, 7 + high * 4, '#74d62f', this.t * 20);
          targetRing(ctx, x1, y1);
        },
      });
    },

    oljy(race, car, w) {
      sound(race, 'splat');
      const x = car.x - Math.cos(car.angle) * (w.radius + 16), y = car.y - Math.sin(car.angle) * (w.radius + 16);
      puddle(race, x, y, race.track.levelAt(x, y, car.level), w, (c, p) => {
        if (c.safe > 0 || (c === car && p.age < 1)) return false;
        c.safe = w.safe;
        c.oil = w.slippery;
        knock(race, c, 1, 0, 0, 0, w.spin, 70);
        sound(race, 'spin');
        return true;
      }, (ctx) => {
        blob(ctx, x, y, w.radius, '#121218', x);
        blob(ctx, x - 4, y - 5, w.radius * 0.45, '#2f2a4a', y);
        blob(ctx, x - 6, y - 7, w.radius * 0.2, '#6a6aa0', 0);
      });
    },

    turbo(race, car, w) {
      sound(race, 'turbo');
      car.boost = w.duration;
    },
  };
  // Puskurit: törmäyksessä toinen auto lentää. Jos molemmilla on puskurit, molemmat lentävät.
  LL.bumperHits = function (race, a, b) {
    const w = LL.WEAPONS.puskurit;
    const throws = [[a, b], [b, a]].filter(([owner, target]) => owner.weapon === 'puskurit' && target.safe <= 0);
    for (const [owner, target] of throws) {
      const dx = target.x - owner.x, dy = target.y - owner.y, d = Math.hypot(dx, dy) || 1;
      target.safe = w.safe;
      target.air = w.flight;
      knock(race, target, 0.4, w.push, dx / d, dy / d, w.spin, 180);
      sound(race, 'boing');
      if (--owner.ammo <= 0) owner.weapon = null;
    }
  };

  for (const key in fire) {
    LL.WEAPONS[key].fire = (race, car) => fire[key](race, car, LL.WEAPONS[key]);
  }

  // Alusta ja auton tilapäiset vaikutukset yhdessä.
  LL.gripUnder = function (car) {
    if (car.air > 0) return { grip: 0, speed: 9, slowdown: 0, leap: car.leap > 0 };
    const s = Object.assign({ engine: 1 }, LL.SURFACES[car.surface]);
    const offroad = LL.CARS[car.type].offroad || 0;
    s.grip += (1 - s.grip) * offroad;
    s.speed += (1 - s.speed) * offroad;
    if (car.boost > 0) { s.speed *= LL.WEAPONS.turbo.topSpeed; s.engine *= LL.WEAPONS.turbo.engine; }
    if (car.oil > 0) s.grip *= LL.WEAPONS.oljy.grip;
    if (car.slime > 0) { s.speed *= LL.WEAPONS.limapommi.slow; s.slowdown = LL.WEAPONS.limapommi.slowdown; }
    return s;
  };

  function pickWeapon(race) {
    const keys = Object.keys(LL.WEAPONS);
    let n = race.random() * keys.reduce((sum, k) => sum + LL.WEAPONS[k].weight, 0);
    return keys.find((k) => (n -= LL.WEAPONS[k].weight) < 0) || keys[0];
  }

  function boxAt(race, s, extra) {
    const p = race.track.at(s), side = (race.random() - 0.5) * 1.3 * race.track.half;
    return Object.assign({ level: p.bridge ? 1 : 0, x: p.x - p.ty * side, y: p.y + p.tx * side, age: 0 }, extra);
  }

  // Kärjessä on se, joka on edennyt pisimmälle; selvästi vasta leaderGapin verran.
  LL.leaderGap = function (race) {
    const [first, second] = LL.ranking(race).filter((c) => !c.finished);
    return { leader: first, gap: first && second ? first.dist - second.dist : 0 };
  };

  LL.stepBoxes = function (race, dt) {
    const I = LL.ITEMS, active = race.cars.filter((c) => !c.finished);

    // 1) Vakiopaikat, joista kuka tahansa saa aseen.
    race.spots.forEach((spot) => {
      spot.wait -= dt;
      if (!spot.box && spot.wait <= 0) {
        spot.box = boxAt(race, spot.at * race.track.length, { spot });
        race.boxes.push(spot.box);
      }
    });

    // 2) Kärjen perään takaa-ajajille. Laatikko vanhenee ennen kuin kärki ehtii kierroksen.
    race.catchUpIn -= dt;
    if (race.catchUpIn <= 0) {
      const { leader } = LL.leaderGap(race);
      const at = leader ? leader.dist - I.catchUpDistance : 0;
      const wanted = active.some((c) => c.dist < at - 40); // joku ehtii vielä ajaa siihen
      if (wanted && leader.lap > 0 && race.boxes.filter((b) => b.catchUp).length < I.catchUpMax) {
        const box = boxAt(race, at, { catchUp: true, life: LL.catchUpLife(race.track) });
        if (active.every((c) => Math.hypot(c.x - box.x, c.y - box.y) > 28)) {
          race.boxes.push(box);
          race.catchUpIn = I.catchUpInterval;
        }
      }
    }

    for (const box of race.boxes) {
      box.age += dt;
      if (box.catchUp && box.age > box.life) box.dead = true;
      // Aseen kantaja ajaa laatikon ohi, joten se jää muille.
      const car = active.find((c) => !c.weapon && c.air <= 0 && c.level === (box.level || 0) && Math.hypot(c.x - box.x, c.y - box.y) < 20);
      if (!car || box.dead) continue;
      box.dead = true;
      if (box.spot) { box.spot.box = null; box.spot.wait = I.respawn; }
      const { leader, gap } = LL.leaderGap(race);
      if (car === leader && gap > I.leaderGap && race.random() * 100 < I.leaderBlock) {
        car.notice = { text: 'TYHJÄ!', time: 1.3 };
        sound(race, 'empty');
      } else {
        car.weapon = pickWeapon(race);
        car.ammo = LL.WEAPONS[car.weapon].ammo;
        car.hold = LL.WEAPONS[car.weapon].holdTime || Infinity;
        car.reload = 0;
        car.notice = { text: LL.WEAPONS[car.weapon].name, time: 1.3 };
        sound(race, 'pickup');
      }
    }
    race.boxes = race.boxes.filter((b) => !b.dead);
  };

  LL.drawBox = function (ctx, box) {
    const left = box.catchUp ? box.life - box.age : 9;
    if (left < 2 && Math.floor(left * 8) % 2) return; // vilkkuu ennen katoamista
    const s = 0.4 + 0.6 * Math.min(1, box.age * 5);
    ctx.save();
    ctx.translate(Math.round(box.x), Math.round(box.y)); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-7, -7, 20, 20);
    ctx.translate(0, Math.round(Math.sin(box.age * 5) * 1.5));
    ctx.fillStyle = '#5a3410'; ctx.fillRect(-10, -10, 20, 20);
    ctx.fillStyle = box.catchUp ? '#ff9d3c' : '#ffd23f'; ctx.fillRect(-8, -8, 16, 16);
    ctx.fillStyle = '#5a3410'; // kysymysmerkki
    for (const [x, y, w, h] of [[-4, -6, 7, 2], [2, -5, 2, 4], [-1, -2, 4, 2], [-1, 0, 2, 2], [-1, 4, 2, 2]]) ctx.fillRect(x, y, w, h);
    ctx.restore();
  };
})(globalThis);
