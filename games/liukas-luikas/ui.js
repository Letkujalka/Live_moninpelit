// Tulospalkki ja ruudut (aula, tauko, tulokset). Koordinaatit 1280x720.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const W = LL.WORLD_W, H = LL.WORLD_H, CX = W / 2;
  const ACCENT = '#ffd23f', DIM = '#b9b9c8';
  const seconds = (t) => (t === null ? '–' : t.toFixed(2).replace('.', ','));
  LL.formatTime = seconds;

  LL.createUI = function (r, keyboards) {
    const both = (action) => `${keyboards[0].names[action]} tai ${keyboards[1].names[action]}`;
    const { ctx, text } = r;
    const color = (p) => LL.PLAYER_COLORS[p.colorIndex];
    const nameOf = (p) => p.name || color(p).name;
    const dim = (a) => { ctx.fillStyle = `rgba(10,10,16,${a})`; ctx.fillRect(0, 0, W, H); };
    function panel(x, y, w, h, border) {
      ctx.fillStyle = 'rgba(22,22,32,.94)'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = border; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }
    function big(str, y, size, fill) {
      text(str, CX + size / 16, y + size / 16, size, 'rgba(0,0,0,.7)', 'center', 900);
      text(str, CX, y, size, fill || '#fff', 'center', 900);
    }

    function hud(race, players) {
      ctx.fillStyle = '#14141c'; ctx.fillRect(0, 0, W, LL.HUD_H);
      LL.ranking(race).forEach((car, i) => {
        const p = players[car.index], x = 8 + i * 318;
        ctx.fillStyle = color(p).main; ctx.fillRect(x, 6, 28, 28);
        text(String(i + 1), x + 14, 21, 20, '#101014', 'center', 900);
        text(car.finished ? 'MAALI' : `${Math.max(1, car.lap)}/${race.laps}`, x + 38, 21, 18);
        text(`viime ${seconds(car.lastLap)}`, x + 112, 13, 12, DIM);
        text(`paras ${seconds(car.bestLap)}`, x + 112, 28, 12, DIM);
        if (car.weapon) {
          ctx.fillStyle = '#e8e4d6'; ctx.fillRect(x + 228, 6, 28, 28);
          ctx.drawImage(r.icons[car.weapon], x + 230, 8, 24, 24);
          text(`x${car.ammo}`, x + 262, 21, 16, ACCENT);
        }
      });
    }

    function race(race, players) {
      for (const car of race.cars) {
        if (car.finished || race.time < 0) continue;
        const label = car.missedFor > 0.3 ? 'CHECKPOINT JÄI! PALAA' : car.wrongFor > 0.6 ? 'VÄÄRÄ SUUNTA' : null;
        if (!label && car.notice) {
          const x = Math.max(70, Math.min(W - 70, car.x)), y = Math.max(LL.HUD_H + 14, car.y - 26);
          text(car.notice.text, x + 1, y + 1, 14, '#000', 'center'); text(car.notice.text, x, y, 14, '#fff', 'center');
        }
        if (!label) continue;
        const main = color(players[car.index]).main;
        const x = Math.max(80, Math.min(W - 80, car.x)), y = Math.max(LL.HUD_H + 14, car.y - 26);
        text(label, x + 1, y + 1, 14, '#000', 'center'); text(label, x, y, 14, main, 'center');
        if (car.missedFor > 0.3) { // näytä portti, jonka läpi pitää vielä ajaa
          const g = race.track.gates[car.nextGate];
          ctx.strokeStyle = main; ctx.lineWidth = 4; ctx.setLineDash([10, 8]);
          ctx.beginPath();
          ctx.moveTo(g.ends[0], g.ends[1]); ctx.lineTo(g.ends[2], g.ends[3]);
          ctx.stroke(); ctx.setLineDash([]);
        }
      }
      hud(race, players);
      if (race.time < 0) {
        const lit = Math.min(3, Math.floor(race.time + 4));
        panel(CX - 260, 135, 520, 205, '#333');
        big(race.track.def.name.toUpperCase(), 180, 60, ACCENT);
        text(`${race.laps} ${race.laps === 1 ? 'kierros' : 'kierrosta'}`, CX, 230, 20, '#fff', 'center');
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i < lit ? '#ff3b30' : '#3a1a1a';
          ctx.beginPath(); ctx.arc(CX - 70 + i * 70, 292, 25, 0, 7); ctx.fill();
        }
      } else if (race.time < 1) big('AJA!', 292, 90, '#5dfc6a');
      if (race.firstFinish !== null && !race.over) {
        const left = Math.ceil(LL.RACE.finishTimeout - (race.time - race.firstFinish));
        text(`Kisa päättyy: ${left}`, CX, 58, 20, ACCENT, 'center');
      }
    }

    // Pylväät lasketaan auton arvoista, joten ne pitävät paikkansa myös säätöjen jälkeen.
    const STATS = [['nopeus', (c) => c.tune.topSpeed, 0.85, 1.15], ['kiihtyvyys', (c) => c.tune.engine, 0.7, 1.35],
      ['pito', (c) => (c.tune.grip || 1) * (1 + (c.offroad || 0) * 0.4), 0.65, 1.35], ['paino', (c) => c.mass, 0.4, 1.8]];
    function stats(car, x, y) {
      STATS.forEach(([name, value, min, max], i) => {
        const sx = x + (i % 2) * 128, sy = y + (i >> 1) * 19;
        const part = Math.max(0.08, Math.min(1, ((value(car) || 1) - min) / (max - min)));
        text(name, sx, sy, 11, DIM);
        ctx.fillStyle = '#3a3a4a'; ctx.fillRect(sx + 72, sy - 4, 44, 7);
        ctx.fillStyle = ACCENT; ctx.fillRect(sx + 72, sy - 4, Math.round(44 * part), 7);
      });
    }

    function seriesText() {
      const { tracks } = LL.series;
      const names = tracks.slice(0, 5).map((t) => t.name).join(', ') + (tracks.length > 5 ? ` ja ${tracks.length - 5} muuta` : '');
      const [only] = tracks;
      if (tracks.length > 1) return `${tracks.length} radan turnaus: ${names}`;
      const from = only.gallery ? (only.author ? ` (tekijä ${only.author})` : ' (galleria)') : only.custom ? ' (oma)' : '';
      return `Rata: ${only.name}${from}`;
    }
    const lapsText = () => {
      const laps = LL.series.tracks.length > 1 ? LL.series.laps : LL.trackLaps(LL.series.tracks[0]);
      return laps ? `${laps} ${laps === 1 ? 'kierros' : 'kierrosta'}` : 'kierrokset radan mukaan';
    };

    // next = seuraavan radan nimi, kun autoa vaihdetaan turnauksen ratojen välissä
    function lobby(players, startIn, items, next, message) {
      dim(0.72);
      if (next) {
        big(next.toUpperCase(), 105, 72, ACCENT);
        text('Seuraava rata. Vaihda autoa vasemmalla ja oikealla.', CX, 170, 20, '#fff', 'center');
      } else {
  big('LIUKAS&LUIKAS', 95, 76, ACCENT);
        text(message || seriesText(), CX, 153, 18, ACCENT, 'center');
        text(`${lapsText()} · aseet ${items ? 'päällä' : 'pois'} · vaihda kisaa: Options, ${both('start')}`, CX, 185, 17, '#fff', 'center');
      }
      for (let i = 0; i < 4; i++) {
        const p = players[i], x = 60 + i * 295, y = 215;
        panel(x, y, 275, 250, p ? color(p).main : '#444455');
        if (!p && next) { text('–', x + 137, y + 125, 26, '#8a8a9a', 'center'); continue; }
        if (!p) {
          text('VAPAA', x + 137, y + 90, 26, '#8a8a9a', 'center');
          text('Liity: paina X,', x + 137, y + 135, 17, DIM, 'center');
          text(both('a'), x + 137, y + 160, 17, DIM, 'center');
          continue;
        }
        const car = LL.CARS[p.carType];
        text(nameOf(p), x + 137, y + 25, 22, color(p).main, 'center');
        ctx.drawImage(r.sprite(p.carType, p.colorIndex), x + 137 - 60, y + 40, 120, 75);
        if (!p.ready) { text('‹', x + 30, y + 78, 44, '#fff', 'center'); text('›', x + 245, y + 78, 44, '#fff', 'center'); }
        text(car.name, x + 137, y + 128, 19, '#fff', 'center');
        text(car.info || '', x + 137, y + 148, 13, DIM, 'center');
        stats(car, x + 14, y + 170);
        const device = !p.device.connected ? 'Ohjain irti' : p.device.type === 'gamepad' ? 'Ohjain' : p.device.label;
        text(device, x + 137, y + 210, 12, DIM, 'center');
        text(p.ready ? 'VALMIS!' : next ? 'Paina: valmis' : 'Paina uudestaan: valmis', x + 137, y + 232, p.ready ? 22 : 15,
          p.ready ? '#5dfc6a' : '#fff', 'center');
      }
      if (startIn !== null) big(`Lähtö ${Math.ceil(startIn)}`, 510, 44, '#5dfc6a');
      else text(next ? `Valmis: X, ${both('a')}   Peru: ympyrä, ${both('b')}`
        : `Peli alkaa, kun kaikki ovat valmiita. Auto: vasen/oikea. Poistu: ympyrä, ${both('b')}`, CX, 510, 17, DIM, 'center');
      [['Ohjain', 'R2 / X', 'L2 / neliö', 'ympyrä / R1', 'L1 / kolmio'],
        ...keyboards.map((k, i) => [i ? 'Näpp. 2' : 'Näpp. 1', k.names.up, k.names.down, k.names.c, k.names.d])].forEach(([name, gas, brake, hand, weapon], i) => {
        const y = 565 + i * 27;
        text(name, 110, y, 17, ACCENT);
        text(`kaasu ${gas}`, 230, y, 17); text(`jarru ${brake}`, 430, y, 17);
        text(`käsijarru ${hand}`, 650, y, 17); text(`ase ${weapon}`, 940, y, 17);
      });
      text('F koko näyttö   M äänet   N näppäimet   L tulostaulu ja nimet   T ajotuntuman säädöt', CX, 670, 16, DIM, 'center');
    }

    function paused(players) {
      dim(0.65);
      big('TAUKO', 270, 80, ACCENT);
      const lost = players.filter((p) => !p.device.connected);
      if (lost.length) {
        text(`Ohjain irti: ${lost.map(nameOf).join(', ')}. Kytke ja paina nappia.`, CX, 345, 22, '#ff9d5c', 'center');
      }
      text(`Jatka: Options, ${both('start')}`, CX, 400, 20, '#fff', 'center');
      text(`Lopeta kisa: ympyrä, ${both('b')}`, CX, 432, 20, DIM, 'center');
    }

    function results(rows, players, raceNo, canContinue, boardStatus) {
      const count = LL.series.tracks.length, last = raceNo >= count;
      dim(0.78);
      const table = [...players].sort((a, b) => b.points - a.points);
      if (last) {
        const winners = table.filter((p) => p.points === table[0].points);
        big(winners.length > 1 ? 'TASAPELI!' : `${nameOf(winners[0]).toUpperCase()} VOITTI${count > 1 ? ' TURNAUKSEN' : ''}!`, 90, 52,
          winners.length > 1 ? ACCENT : color(winners[0]).main);
      } else big(`${LL.series.tracks[raceNo - 1].name.toUpperCase()} ${raceNo}/${count}`, 90, 56, ACCENT);
      panel(70, 160, 690, 350, '#444455');
      text('Kisan tulos', 95, 190, 20, DIM);
      text('aika', 470, 190, 15, DIM, 'right'); text('paras kierros', 630, 190, 15, DIM, 'right'); text('pisteet', 735, 190, 15, DIM, 'right');
      rows.forEach((row, i) => {
        const y = 240 + i * 65;
        text(`${i + 1}.`, 95, y, 26);
        ctx.drawImage(r.sprite(row.car.type, row.player.colorIndex), 143, y - 20, 64, 40);
        text(nameOf(row.player), 225, y, 20, color(row.player).main);
        text(row.car.finished ? seconds(row.car.finishTime) : 'kesken', 470, y, 19, '#fff', 'right');
        text(seconds(row.car.bestLap), 630, y, 19, '#fff', 'right');
        text(`+${row.points}`, 735, y, 22, ACCENT, 'right');
      });
      panel(790, 160, 420, 350, '#444455');
      text(last ? 'Lopputulos' : 'Turnaustilanne', 815, 190, 20, DIM);
      table.forEach((p, i) => {
        const y = 240 + i * 65;
        ctx.drawImage(r.sprite(p.carType, p.colorIndex), 818, y - 20, 64, 40);
        text(nameOf(p), 900, y, 20, color(p).main);
        text(String(p.points), 1185, y, 28, '#fff', 'right');
      });
      if (boardStatus) text(boardStatus, CX, 540, 17, DIM, 'center');
      if (canContinue) text(`${last ? 'Takaisin aulaan' : `Seuraavaksi ${LL.series.tracks[raceNo].name}`}: X, ${both('a')}`, CX, 575, 24, '#fff', 'center');
    }

    return { race, hud, lobby, paused, results };
  };
})(globalThis);
