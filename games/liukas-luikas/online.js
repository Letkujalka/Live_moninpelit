// Yhteys tulostauluun (server/tulostaulu.gs). Peli toimii myös ilman verkkoa:
// epäonnistuneet lähetykset jäävät odottamaan seuraavaa kertaa.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};
  const PENDING = 'liukas-luikas.pending', NAMES = 'liukas-luikas.names';
  const TIMEOUT = 20000; // Google vastaa joskus hitaasti

  LL.cleanName = (text) => String(text).replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/^[ ._-]+/, '')
    .replace(/\s+/g, ' ').slice(0, 10).trim();

  LL.createOnline = function (options) {
    const { url, rules } = LL.ONLINE;
    const opts = options || {};
    const request = opts.fetch || ((...args) => root.fetch(...args));
    let storage = opts.storage;
    try { storage = storage || root.localStorage; } catch (e) { /* selain estää tallennuksen */ }

    function read(key, fallback) {
      try {
        const value = JSON.parse(storage.getItem(key));
        return Array.isArray(value) ? value : fallback;
      } catch (e) { return fallback; }
    }
    function write(key, value) {
      try { storage.setItem(key, JSON.stringify(value)); } catch (e) { /* voimassa tämän kerran */ }
    }

    async function call(address, init) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), TIMEOUT);
      try {
        const response = await request(address, { ...init, signal: abort.signal });
        return await response.json();
      } finally { clearTimeout(timer); }
    }

    const names = [0, 1, 2, 3].map((i) => LL.cleanName(read(NAMES, [])[i] || ''));
    let pending = read(PENDING, []);
    let sending = Promise.resolve(); // lähetykset yksi kerrallaan

    async function send(times) {
      pending = pending.concat(times).slice(-20);
      write(PENDING, pending);
      const batch = pending;
      // Merkkijono ilman otsakkeita on "text/plain", jonka Apps Script ottaa vastaan muualtakin.
      const result = await call(url, { method: 'POST', body: JSON.stringify({ rules, times: batch }) });
      if (!result.ok && result.retry) throw new Error(result.error);
      pending = []; // palvelin on käsitellyt nämä, hylättyjäkään ei lähetetä uudestaan
      write(PENDING, pending);
      if (!result.ok) throw new Error(result.error);
      return result.saved;
    }

    return {
      enabled: !!url,
      names,
      setName(i, text) { names[i] = LL.cleanName(text); write(NAMES, names); return names[i]; },
      // track: oman radan tunnus, tai tyhjä = pelin valmiit radat
      async load(track) {
        const result = await call(`${url}?rules=${rules}${track ? `&track=${encodeURIComponent(track)}` : ''}`);
        if (!result.ok) throw new Error(result.error);
        return result.times;
      },
      // Kenttägalleria. id: yksi rata, myös hyväksyntää odottava; tyhjä = kaikki hyväksytyt.
      async gallery(id) {
        const result = await call(`${url}?rules=${rules}&gallery=${encodeURIComponent(id || 'kaikki')}`);
        if (!result.ok || !result.tracks) throw new Error(result.error || 'Ohjelma on vanha');
        return result.tracks;
      },
      // Palauttaa 'odottaa' tai 'hyväksytty'.
      async sendTrack(def, author) {
        const gallery = { id: def.id, name: def.name, author: LL.cleanName(author), code: LL.encodeTrack(def) };
        const result = await call(url, { method: 'POST', body: JSON.stringify({ rules, gallery }) });
        if (!result.ok) throw new Error(result.error);
        return result.status;
      },
      // times: [{ track, car, name, time, trackName }], trackName vain rataeditorin radoilla.
      // Palauttaa [{ track, name, rank }]
      submit(times) {
        const job = sending.then(() => send(times));
        sending = job.catch(() => {});
        return job;
      },
    };
  };

  // Näytettävä lista: yhden auton ajat, tai kaikki autot niin, että jokainen nimi on kerran.
  LL.boardRows = function (times, track, car) {
    const seen = new Set();
    return times.filter((t) => t.track === track && (!car || t.car === car))
      .sort((a, b) => a.time - b.time)
      .filter((t) => { const n = String(t.name).toLowerCase(); return !seen.has(n) && seen.add(n); })
      .slice(0, 10);
  };
})(globalThis);
