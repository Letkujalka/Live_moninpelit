/**
 * Liukas&Luikas: tulostaulu Google Sheetsiin. Ohjeet: docs/tulostaulu.md
 * Liitä koko tiedosto taulukon Apps Script -editoriin ja aja ensin funktio "setup".
 *
 * @OnlyCurrentDoc  (ohjelma pääsee vain tähän taulukkoon, ei muihin tiedostoihisi)
 */
const TIMES = 'Ajat';
const TRACKS = 'Radat';
const HEADERS = ['Rata', 'Auto', 'Nimi', 'Aika', 'Säännöt', 'Päivä', 'Piilota'];
const MAX_ROWS = 5000;
const MAX_POSTS_PER_MINUTE = 60;
const TOP = 10; // näin monta aikaa rataa ja autoa kohden
const OWN_TRACK = /^oma-[a-z0-9]{11}$/; // pelaajien tekemät radat
const OWN_TRACK_MIN = 3; // s, nopein hyväksytty kierros, kunnes muutat sitä Radat-välilehdellä
const MAX_TRACKS = 500;
const GALLERY = 'Galleria'; // pelaajien galleriaan lähettämät radat
const MAX_WAITING = 50; // näin monta rataa voi odottaa hyväksyntää yhtä aikaa
const MAX_GALLERY = 300;
const GAME_URL = 'https://letkujalka.github.io/Live_moninpelit/games/liukas-luikas/index.html';
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,9}$/u;

// Aja tämä kerran käsin. Voi ajaa uudestaan, olemassa olevia tietoja ei poisteta.
function setup() {
  const book = SpreadsheetApp.getActive();
  if (!book.getSheetByName(TIMES)) {
    const sheet = book.insertSheet(TIMES);
    sheet.getRange('A:C').setNumberFormat('@'); // nimi on aina tekstiä, ei kaava tai päivämäärä
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  if (!book.getSheetByName(TRACKS)) {
    const sheet = book.insertSheet(TRACKS);
    sheet.appendRow(['Rata', 'Nopein mahdollinen kierros (s)', 'Nimi']);
    [['koti', 7], ['aavikko', 6], ['talvi', 9], ['metsa', 8], ['hyppy', 7], ['kahdeksikko', 5]].forEach((row) => sheet.appendRow(row));
    sheet.setFrozenRows(1);
  }
  gallerySheet();
}

function doGet(e) {
  return answer(() => {
    const wanted = String((e && e.parameter && e.parameter.gallery) || '');
    if (wanted) return { ok: true, tracks: galleryTracks(wanted) };
    const rules = Number(e && e.parameter && e.parameter.rules) || 1;
    const track = String((e && e.parameter && e.parameter.track) || '');
    const own = OWN_TRACK.test(track) ? track : '';
    const cache = CacheService.getScriptCache(), key = 'top' + rules + own;
    const saved = cache.get(key);
    if (saved) return { ok: true, times: JSON.parse(saved) };
    // Omien ratojen ajat haetaan rata kerrallaan, pelin radat yhdessä.
    const times = topTimes(readTimes().filter((r) => (own ? r.track === own : !OWN_TRACK.test(r.track))), rules);
    const text = JSON.stringify(times);
    if (text.length < 90000) cache.put(key, text, 60); // välimuistin raja on 100 kt
    return { ok: true, times: times };
  });
}

function doPost(e) {
  return answer(() => {
    const data = JSON.parse(e.postData.contents);
    const rules = Number(data.rules);
    if (!Number.isInteger(rules) || rules < 1 || rules > 999) throw new Error('Virheelliset säännöt');
    if (data.gallery) return addToGallery(data.gallery);
    if (!Array.isArray(data.times) || !data.times.length || data.times.length > 20) throw new Error('Virheelliset ajat');

    const lock = LockService.getScriptLock(); // kaksi peliä ei kirjoita päällekkäin
    lock.waitLock(10000);
    try {
      const cache = CacheService.getScriptCache();
      if (tooBusy(cache)) return { ok: false, retry: true, error: 'Ruuhkaa, yritä myöhemmin' };

      const limits = readTracks();
      const rows = readTimes();
      data.times.forEach((t) => addOwnTrack(t, limits));
      const accepted = data.times.map((t) => validTime(t, limits)).filter(Boolean);
      accepted.forEach((t) => save(rows, t, rules));
      SpreadsheetApp.flush();
      cache.remove('top' + rules);
      accepted.forEach((t) => cache.remove('top' + rules + t.track));
      return { ok: true, saved: accepted.map((t) => ({ track: t.track, name: t.name, rank: rankOf(rows, t, rules) })) };
    } finally {
      lock.releaseLock();
    }
  });
}

function tooBusy(cache) {
  const posts = Number(cache.get('posts')) || 0;
  if (posts >= MAX_POSTS_PER_MINUTE) return true;
  cache.put('posts', String(posts + 1), 60);
  return false;
}

// Välilehti syntyy itsestään ensimmäisestä radasta, joten setupia ei tarvitse ajaa uudestaan.
function gallerySheet() {
  const book = SpreadsheetApp.getActive();
  let sheet = book.getSheetByName(GALLERY);
  if (!sheet) {
    sheet = book.insertSheet(GALLERY);
    sheet.getRange('B:C').setNumberFormat('@');
    sheet.getRange('F:G').setNumberFormat('@');
    sheet.appendRow(['Hyväksy', 'Nimi', 'Tekijä', 'Koeaja', 'Lähetetty', 'Tunnus', 'Koodi']);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readGallery() {
  return gallerySheet().getDataRange().getValues().slice(1).map((r) => ({
    approved: r[0] === true || /^(x|ok|kyllä)$/i.test(String(r[0]).trim()),
    name: String(r[1]), author: String(r[2]), id: String(r[5]), code: String(r[6]) })).filter((r) => r.code);
}

// 'kaikki' = hyväksytyt radat uusin ensin. Tunnuksella saa myös odottavan radan koeajoa varten.
function galleryTracks(wanted) {
  const pick = (r) => ({ id: r.id, name: r.name, author: r.author, code: r.code });
  if (wanted !== 'kaikki') return readGallery().filter((r) => r.id === wanted).slice(0, 1).map(pick);
  const cache = CacheService.getScriptCache(), saved = cache.get('gallery');
  if (saved) return JSON.parse(saved);
  const tracks = readGallery().filter((r) => r.approved).reverse().map(pick);
  const text = JSON.stringify(tracks);
  if (text.length < 90000) cache.put('gallery', text, 60);
  return tracks;
}

function addToGallery(g) {
  const id = String(g.id), code = String(g.code), name = cleanTrackName(g.name);
  const author = String(g.author || '').trim();
  if (!OWN_TRACK.test(id) || !/^Wz[A-Za-z0-9_-]{20,12000}$/.test(code) || !name || (author && !NAME.test(author))) {
    return { ok: false, error: 'Rata ei kelpaa galleriaan' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (tooBusy(CacheService.getScriptCache())) return { ok: false, error: 'Ruuhkaa, yritä myöhemmin' };
    const rows = readGallery(), old = rows.find((r) => r.id === id);
    if (old) return { ok: true, status: old.approved ? 'hyväksytty' : 'odottaa' };
    if (rows.length >= MAX_GALLERY || rows.filter((r) => !r.approved).length >= MAX_WAITING) return { ok: false, error: 'Galleria on juuri nyt täynnä' };
    const sheet = gallerySheet(), row = sheet.getLastRow() + 1;
    sheet.getRange(row, 2, 1, 6).setValues([[name, author, '', new Date(), id, code]]);
    sheet.getRange(row, 4).setRichTextValue(SpreadsheetApp.newRichTextValue().setText('Avaa pelissä')
      .setLinkUrl(GAME_URL + '#galleria=' + id).build());
    sheet.getRange(row, 1).insertCheckboxes();
    SpreadsheetApp.flush();
    return { ok: true, status: 'odottaa' };
  } finally {
    lock.releaseLock();
  }
}

function cleanTrackName(text) {
  return String(text || '').replace(/[^\p{L}\p{N} ._!&-]/gu, '').replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 20).trim();
}

function answer(work) {
  let result;
  try { result = work(); } catch (error) { result = { ok: false, error: String(error.message || error) }; }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function readTracks() {
  const limits = {};
  SpreadsheetApp.getActive().getSheetByName(TRACKS).getDataRange().getValues().slice(1)
    .forEach((r) => { limits[String(r[0])] = Number(r[1]); });
  return limits;
}

// Uusi oma rata saa rivin Radat-välilehdelle, kun sen ensimmäinen kelvollinen aika tulee.
function addOwnTrack(t, limits) {
  if (!t || !OWN_TRACK.test(String(t.track)) || Object.prototype.hasOwnProperty.call(limits, t.track)) return;
  const count = Object.keys(limits).length;
  const trial = {};
  trial[t.track] = OWN_TRACK_MIN;
  if (count >= MAX_TRACKS || !validTime(t, trial)) return;
  const name = cleanTrackName(t.trackName);
  SpreadsheetApp.getActive().getSheetByName(TRACKS).appendRow([t.track, OWN_TRACK_MIN, name || 'Oma rata']);
  limits[t.track] = OWN_TRACK_MIN;
}

function readTimes() {
  return SpreadsheetApp.getActive().getSheetByName(TIMES).getDataRange().getValues().slice(1)
    .map((r, i) => ({ row: i + 2, track: String(r[0]), car: String(r[1]), name: String(r[2]), time: Number(r[3]),
      rules: Number(r[4]), hidden: String(r[6] || '').trim() !== '' }));
}

// Palauttaa tarkistetun ajan tai null, jos tieto ei kelpaa.
function validTime(t, limits) {
  if (!t || typeof t !== 'object') return null;
  const name = String(t.name || '').trim().replace(/\s+/g, ' ');
  const time = Math.round(Number(t.time) * 1000) / 1000;
  const known = Object.prototype.hasOwnProperty.call(limits, t.track);
  if (!NAME.test(name) || !known || !/^[a-z0-9]{1,20}$/.test(String(t.car))) return null;
  if (!(time >= limits[t.track] && time <= 300)) return null;
  return { track: t.track, car: t.car, name: name, time: time };
}

// Yksi rivi pelaajaa, autoa ja rataa kohden: vain parempi aika korvaa vanhan.
function save(rows, t, rules) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(TIMES);
  const old = rows.find((r) => r.track === t.track && r.car === t.car && r.rules === rules &&
    r.name.toLowerCase() === t.name.toLowerCase());
  if (old) {
    if (t.time >= old.time) return;
    old.time = t.time;
    sheet.getRange(old.row, 4, 1, 3).setValues([[t.time, rules, new Date()]]);
    return;
  }
  if (rows.length >= MAX_ROWS) throw new Error('Tulostaulu on täynnä');
  const row = rows.length + 2;
  sheet.getRange(row, 1, 1, 7).setValues([[t.track, t.car, t.name, t.time, rules, new Date(), '']]);
  rows.push({ row: row, track: t.track, car: t.car, name: t.name, time: t.time, rules: rules, hidden: false });
}

function visible(rows, rules) {
  return rows.filter((r) => r.rules === rules && !r.hidden && r.time > 0).sort((a, b) => a.time - b.time);
}

function topTimes(rows, rules) {
  const count = {};
  return visible(rows, rules).filter((r) => {
    const key = r.track + '/' + r.car;
    count[key] = (count[key] || 0) + 1;
    return count[key] <= TOP;
  }).map((r) => ({ track: r.track, car: r.car, name: r.name, time: r.time }));
}

// Sija radalla kaikkien autojen joukossa, jokainen nimi lasketaan kerran.
function rankOf(rows, t, rules) {
  const names = [];
  visible(rows, rules).filter((r) => r.track === t.track).forEach((r) => {
    const name = r.name.toLowerCase();
    if (names.indexOf(name) < 0) names.push(name);
  });
  return names.indexOf(t.name.toLowerCase()) + 1; // 0 = piilotettu
}
