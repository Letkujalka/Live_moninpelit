// Säätöpaneeli: muuttaa ajotuntumaa kesken pelin. Muutokset jäävät selaimen
// muistiin; pysyviksi oletuksiksi ne siirretään config.js:ään "Kopioi"-napilla.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const KEY = 'liukas-luikas.tuning';

  LL.createTuningPanel = function () {
    const surfaceFields = [['speed', 'nopeus'], ['grip', 'pito'], ['slowdown', 'hidastuvuus']];
    const items = LL.TUNING.map((t) => ({ ...t, id: t.key, target: LL.PHYSICS }));
    for (const s of Object.keys(LL.SURFACES)) {
      if (s === 'asphalt') continue; // vertailutaso, säädetään yllä olevilla arvoilla
      for (const [key, name] of surfaceFields) {
        items.push({ id: `${s}.${key}`, key, target: LL.SURFACES[s], value: LL.SURFACES[s][key],
          min: 0.1, max: key === 'slowdown' ? 6 : 1.2, step: key === 'slowdown' ? 0.1 : 0.02,
          label: `${LL.SURFACES[s].label}: ${name}`, help: '' });
      }
    }

    for (const [key, min, max, step, label, help] of [
      ['leaderBlock', 0, 100, 5, 'Aseet: kärjen tyhjät %', 'Kuinka usein kärjessä ajavan laatikko on tyhjä'],
      ['catchUpInterval', 1, 20, 0.5, 'Aseet: takaa-ajajien väli', 'Sekunteja kärjen perään syntyvien laatikoiden välissä'],
      ['respawn', 1, 30, 1, 'Aseet: vakiopaikan väli', 'Sekunteja, kunnes laatikko palaa paikalleen'],
    ]) items.push({ id: `items.${key}`, key, target: LL.ITEMS, value: LL.ITEMS[key], min, max, step, label, help });

    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* muisti ei käytössä */ }
    for (const it of items) {
      const v = saved[it.id];
      if (Number.isFinite(v)) it.target[it.key] = Math.max(it.min, Math.min(it.max, v));
    }

    const panel = document.getElementById('tuning');
    const list = panel.querySelector('.list'), out = panel.querySelector('textarea');
    const changes = () => Object.fromEntries(items
      .filter((it) => it.target[it.key] !== it.value).map((it) => [it.id, it.target[it.key]]));

    function refresh() {
      for (const it of items) {
        const v = it.target[it.key];
        it.input.value = v;
        it.show.textContent = String(v).replace('.', ',');
        it.row.classList.toggle('changed', v !== it.value);
      }
      const c = changes();
      out.value = Object.keys(c).length ? JSON.stringify(c, null, 1) : 'Kaikki oletusarvoissa';
    }
    function save() {
      try { localStorage.setItem(KEY, JSON.stringify(changes())); } catch (e) { /* muisti ei käytössä */ }
      refresh();
    }

    for (const it of items) {
      it.row = document.createElement('label');
      it.row.title = it.help;
      it.show = document.createElement('b');
      it.input = document.createElement('input');
      Object.assign(it.input, { type: 'range', min: it.min, max: it.max, step: it.step });
      it.input.addEventListener('input', () => { it.target[it.key] = Number(it.input.value); save(); });
      it.row.append(it.label, it.show, it.input);
      if (it.help) it.row.append(Object.assign(document.createElement('small'), { textContent: it.help }));
      list.append(it.row);
    }
    // Kohdistus pois, etteivät ajonäppäimet painaisi nappeja.
    panel.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') e.target.blur(); });
    panel.querySelector('.reset').addEventListener('click', () => {
      for (const it of items) it.target[it.key] = it.value;
      save();
    });
    panel.querySelector('.copy').addEventListener('click', () => {
      out.select();
      document.execCommand('copy'); // toimii myös file://-osoitteessa
      out.blur();
    });
    const toggle = () => {
      panel.hidden = !panel.hidden;
      document.body.classList.toggle('tuning', !panel.hidden); // rata väistää paneelia
    };
    panel.querySelector('.close').addEventListener('click', toggle);
    refresh();
    // Tulostaululle kelpaavat vain oletussäädöillä ajetut ajat. Myös laatikoiden asetukset
    // lasketaan, koska niillä saisi turboja lähes rajattomasti.
    const isDefault = () => items.every((it) => it.target[it.key] === it.value);
    return { toggle, isDefault };
  };
})(globalThis);
