// Ajofysiikka ja törmäykset. Arvot tulevat config.js:stä, täällä on vain kaavat.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const approach = (v, target, d) => (v < target ? Math.min(target, v + d) : Math.max(target, v - d));

  // Auto on törmäyksissä kaksi ympyrää: keula ja perä.
  const CAR_R = 7;
  const CAR_OFFSET = 6;

  LL.createCar = function (type, spot) {
    return { type, x: spot.x, y: spot.y, angle: spot.angle, px: spot.x, py: spot.y, pangle: spot.angle,
      vx: 0, vy: 0, yaw: 0, spin: 0, steer: 0, slip: 0, forward: 0, throttle: 0, surface: 'asphalt',
      heat: 0, slideTime: 0, slideDir: 0 }; // vire 0..1 ja nykyisen luisun kesto ja suunta
  };

  LL.carParams = function (type) {
    const tune = LL.CARS[type].tune;
    const p = Object.assign({}, LL.PHYSICS);
    for (const k in tune) p[k] *= tune[k];
    p.slideCarry = Math.min(1, p.slideCarry); // yli 1 kasvattaisi vauhtia luisussa
    return p;
  };

  // Vire kertyy pitkästä luisusta kaasu pohjassa. Suunnan vaihto aloittaa luisun keston
  // alusta, joten suoralla nykiminen ei kannata. Alusta ei vaikuta vireeseen, se hidastaa muutenkin.
  function stepHeat(car, ctl, p, vf, vl, dt) {
    const dir = Math.sign(vl);
    const sliding = ctl.throttle > 0.5 && vf > 0 && Math.hypot(vf, vl) > 100 &&
      Math.atan2(Math.abs(vl), vf) > p.heatAngle * Math.PI / 180;
    car.slideTime = sliding ? (dir === car.slideDir ? car.slideTime + dt : dt) : 0;
    car.slideDir = dir;
    if (Math.abs(car.spin) > 3) car.heat = 0; // pyörähdys
    else if (car.slideTime > p.heatHold) car.heat += dt / p.heatCharge;
    else car.heat -= dt / p.heatFade;
    car.heat = clamp(car.heat, 0, 1);
  }

  // ctl: { steer -1..1, throttle 0..1, brake 0..1, handbrake }
  LL.stepCar = function (car, ctl, surf, dt) {
    const p = LL.carParams(car.type);
    car.px = car.x; car.py = car.y; car.pangle = car.angle;

    // Ratti palautuu keskelle kaksi kertaa nopeammin kuin kääntyy.
    const returning = ctl.steer === 0 || ctl.steer * car.steer < 0;
    car.steer = approach(car.steer, ctl.steer, p.steerSpeed * (returning ? 2 : 1) * dt);
    car.throttle = ctl.throttle;

    // Nopeus auton suunnassa (vf) ja sivuttain (vl).
    const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
    let vf = car.vx * cos + car.vy * sin;
    let vl = -car.vx * sin + car.vy * cos;

    if (!surf.leap) stepHeat(car, ctl, p, vf, vl, dt); // vire säilyy hypyssä
    const lift = car.boost > 0 ? 1 : 1 + p.heatBoost * car.heat; // turbo ja vire eivät kertaudu
    const top = p.topSpeed * surf.speed * lift;
    if (ctl.throttle > 0 && vf < top) {
      vf += p.engine * lift * (surf.engine || 1) * ctl.throttle * (1 - (Math.max(vf, 0) / top) ** 2) * dt;
    }
    if (vf > top) vf -= (vf - top) * surf.slowdown * dt;
    if (ctl.brake > 0) {
      // Kun vauhti loppuu tällä askeleella, pakki kytkeytyy heti. Jos odotettaisiin nollaa, törmäyksestä
      // jäänyt pyöriminen ja sivuluisu antaisivat joka askeleella hitusen vauhtia, ja auto jäisi jumiin.
      const stop = p.brake * ctl.brake * dt;
      if (vf > stop) vf -= stop;
      else vf = Math.max(Math.min(vf, -p.reverseSpeed), Math.min(vf, 0) - p.engine * ctl.brake * dt);
    }
    if (!(ctl.throttle > 0) && !(ctl.brake > 0) && !surf.leap) vf = approach(vf, 0, p.coast * dt);
    if (ctl.handbrake) vf = approach(vf, 0, p.brake * 0.25 * dt);

    // Pito syö sivuttaisnopeutta rajallisella voimalla; ylimenevä osa on luisua.
    // slideCarry palauttaa osan syödystä vauhdista eteenpäin, joten hyvin
    // ajoitettu luisu kantaa mutkan läpi. Kokonaisvauhti ei koskaan kasva tästä.
    const grip = p.grip * surf.grip * (ctl.handbrake ? p.handbrakeGrip : 1);
    const before = vl;
    vl = approach(vl, 0, Math.min(Math.abs(vl) * p.gripSharpness, grip) * dt);
    if (vf > 0) {
      const kept = Math.sqrt(vf * vf + before * before - vl * vl);
      vf += (kept - vf) * p.slideCarry;
    }

    const rolling = clamp(Math.abs(vf) / 80, 0, 1) * Math.sign(vf);
    const stiff = 1 - p.highSpeedSteer * Math.min(1, Math.abs(vf) / p.topSpeed);
    // Hypyssä kääntyy vain keula: lentosuunta säilyy, eikä kääntyvyys riipu siitä, mihin keula osoittaa.
    const target = surf.leap ? car.steer * p.turnRate * (1 - p.highSpeedSteer) * p.airTurn
      : car.steer * p.turnRate * stiff * rolling * (ctl.handbrake ? p.handbrakeTurn : 1);
    car.yaw += (target - car.yaw) * (1 - Math.exp(-p.turnResponse * dt));
    car.spin *= Math.exp(-5 * dt);

    car.vx = vf * cos - vl * sin;
    car.vy = vf * sin + vl * cos;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.angle += (car.yaw + car.spin) * dt;
    car.forward = vf;
    car.slip = Math.abs(vl);
  };

  // Hyppyri: air on jäljellä oleva lentoaika kuten puskurien osumassa, leap hypyn koko kesto.
  // Lentoaika kasvaa vauhdin mukana, joten hypyn pituus kasvaa vauhdin neliössä.
  const JUMP_MIN = 120, JUMP_TIME = 0.0017, JUMP_MAX = 0.8;
  LL.JUMP_TIME = JUMP_TIME;
  LL.tryJump = function (car, jumps) {
    if (car.air > 0) return false;
    for (const j of jumps) {
      if (j.round) { // pyöreä: hyppy alkaa, kun auto tulee ympyrään mistä suunnasta tahansa
        const r = j.r * 0.85, speed = Math.hypot(car.vx, car.vy);
        if (car.level || Math.hypot(car.px - j.x, car.py - j.y) < r || Math.hypot(car.x - j.x, car.y - j.y) >= r || speed <= JUMP_MIN) continue;
        car.air = car.leap = Math.min(JUMP_MAX, speed * JUMP_TIME * LL.PHYSICS.jumpPower);
        return true;
      }
      const before = (car.px - j.x) * j.tx + (car.py - j.y) * j.ty;
      const after = (car.x - j.x) * j.tx + (car.y - j.y) * j.ty;
      const side = Math.abs(-(car.x - j.x) * j.ty + (car.y - j.y) * j.tx);
      const speed = car.vx * j.tx + car.vy * j.ty;
      if (!(before < 0 && after >= 0 && side <= j.half && speed > JUMP_MIN)) continue;
      car.air = car.leap = Math.min(JUMP_MAX, speed * JUMP_TIME * LL.PHYSICS.jumpPower);
      return true;
    }
    return false;
  };
  // Korkeus piirtoa ja esteiden ylitystä varten: 1 = puskurien lennätyksen lakikorkeus.
  LL.airHeight = function (car) {
    if (!(car.air > 0)) return 0;
    if (car.leap > 0) return Math.sin(Math.PI * car.air / car.leap) * car.leap / 0.5;
    return Math.sin(Math.PI * Math.min(1, car.air / LL.WEAPONS.puskurit.flight));
  };

  // Taso vaihtuu luiskassa. Sillan kannelle pääsee sivusta vain riittävän korkealla hypyllä,
  // muuten auto jatkaa sillan ali. Hypyllä kannelle tullut (dropIn) voi ajaa kaiteen yli alas.
  const DECK_HEIGHT = 0.5;
  LL.updateLevel = function (car, track) {
    const z = track.zoneAt(car.x, car.y);
    const fell = z === 0 && car.level === 1 && car.dropIn && !(car.air > 0);
    if (z === 0) { car.level = 0; car.dropIn = false; } else if (z === 1) { car.level = 1; car.dropIn = false; }
    else if (car.zone === 0 && car.leap > 0 && LL.airHeight(car) >= DECK_HEIGHT) { car.level = 1; car.dropIn = true; }
    car.zone = z;
    return fell; // putosi kannelta
  };
  LL.onLevel = (obstacle, level) => obstacle.level === 2 || (obstacle.level || 0) === (level || 0);

  function circles(car) {
    const cx = Math.cos(car.angle) * CAR_OFFSET, cy = Math.sin(car.angle) * CAR_OFFSET;
    return [[car.x + cx, car.y + cy], [car.x - cx, car.y - cy]];
  }

  function addSpin(car, cx, cy, ix, iy) {
    const torque = (cx - car.x) * iy - (cy - car.y) * ix;
    car.spin = clamp(car.spin + torque * 0.02 * LL.PHYSICS.bumpSpin, -6, 6);
  }

  // Työntää auton irti pinnasta (normaali n osoittaa autoon). Palauttaa osuman voiman.
  function hitSurface(car, cx, cy, nx, ny, depth) {
    car.x += nx * depth;
    car.y += ny * depth;
    const vn = car.vx * nx + car.vy * ny;
    if (vn >= 0) return 0;
    const j = -vn * (1 + LL.PHYSICS.bounce);
    car.vx += nx * j;
    car.vy += ny * j;
    addSpin(car, cx, cy, nx * j, ny * j);
    return -vn;
  }

  LL.collideWorld = function (car, obstacles) {
    let hit = 0;
    const test = (fn) => { for (const c of circles(car)) hit = Math.max(hit, fn(c[0], c[1])); };
    test((x, y) => (x < CAR_R ? hitSurface(car, x, y, 1, 0, CAR_R - x) : 0));
    test((x, y) => (x > LL.WORLD_W - CAR_R ? hitSurface(car, x, y, -1, 0, x - LL.WORLD_W + CAR_R) : 0));
    test((x, y) => (y < LL.HUD_H + CAR_R ? hitSurface(car, x, y, 0, 1, LL.HUD_H + CAR_R - y) : 0));
    test((x, y) => (y > LL.WORLD_H - CAR_R ? hitSurface(car, x, y, 0, -1, y - LL.WORLD_H + CAR_R) : 0));
    const over = car.leap > 0 && LL.airHeight(car) > 0.35; // hypyllä pääsee vallin yli
    for (const o of obstacles) {
      if ((over && !o.tall) || !LL.onLevel(o, car.level)) continue;
      if (car.dropIn && o.rail && o.level === 1) continue;
      test((x, y) => {
        const dx = o.x2 - o.x1, dy = o.y2 - o.y1, len2 = dx * dx + dy * dy;
        const t = len2 ? clamp(((x - o.x1) * dx + (y - o.y1) * dy) / len2, 0, 1) : 0;
        const ex = x - o.x1 - dx * t, ey = y - o.y1 - dy * t, d = Math.hypot(ex, ey);
        if (d >= o.r + CAR_R || d === 0) return 0;
        return hitSurface(car, x, y, ex / d, ey / d, o.r + CAR_R - d);
      });
    }
    return hit;
  };

  LL.collideCars = function (a, b) {
    let best = null;
    for (const [ax, ay] of circles(a)) {
      for (const [bx, by] of circles(b)) {
        const d = Math.hypot(bx - ax, by - ay);
        if (d > 0 && d < CAR_R * 2 && (!best || d < best.d)) {
          best = { d, nx: (bx - ax) / d, ny: (by - ay) / d, ax, ay, bx, by };
        }
      }
    }
    if (!best) return 0;
    const { nx, ny } = best;
    const ma = LL.CARS[a.type].mass, mb = LL.CARS[b.type].mass;
    const depth = CAR_R * 2 - best.d;
    a.x -= nx * depth * mb / (ma + mb); a.y -= ny * depth * mb / (ma + mb);
    b.x += nx * depth * ma / (ma + mb); b.y += ny * depth * ma / (ma + mb);
    const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (vn >= 0) return 0;
    const j = -vn * (1 + LL.PHYSICS.bounce) / (1 / ma + 1 / mb);
    a.vx -= nx * j / ma; a.vy -= ny * j / ma;
    b.vx += nx * j / mb; b.vy += ny * j / mb;
    addSpin(a, best.ax, best.ay, -nx * j / ma, -ny * j / ma);
    addSpin(b, best.bx, best.by, nx * j / mb, ny * j / mb);
    return -vn;
  };
})(globalThis);
