const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
for (const f of ['config', 'track', 'online', 'trackfile', 'tracks']) require(`../games/liukas-luikas/${f}.js`);

// Jäljitelmä niistä Googlen palveluista, joita server/tulostaulu.gs käyttää.
function server() {
  const sheets = {}, cache = {};
  const makeSheet = () => {
    const data = [];
    return {
      data,
      appendRow(r) { data.push([...r]); },
      setFrozenRows() {},
      getDataRange: () => ({ getValues: () => data.map((r) => [...r]) }),
      getLastRow: () => data.length,
      getRange: (row, col) => ({
        setNumberFormat() {},
        insertCheckboxes() { data[row - 1][col - 1] = false; },
        setRichTextValue(v) { data[row - 1][col - 1] = v; },
        setValues(v) { const r = data[row - 1] = data[row - 1] || []; v[0].forEach((x, i) => { r[col - 1 + i] = x; }); },
      }),
    };
  };
  const book = { getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = makeSheet()) };
  const context = vm.createContext({
    SpreadsheetApp: { getActive: () => book, flush() {},
      newRichTextValue: () => { const v = {}; const b = { setText(t) { v.text = t; return b; }, setLinkUrl(u) { v.url = u; return b; }, build: () => v }; return b; } },
    CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType: () => ({ text: t }) }) },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../server/tulostaulu.gs'), 'utf8'), context);
  context.setup();
  return {
    sheets, cache, context,
    post: (body) => JSON.parse(context.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text),
    get: (rules = '1', track) => JSON.parse(context.doGet({ parameter: { rules, track } }).text),
  };
}
const lap = (name, time, more) => ({ track: 'koti', car: 'perus', name, time, ...more });
const send = (s, ...times) => s.post({ rules: 1, times });

test('palvelin tallentaa ajan, pitää vain parhaan ja laskee sijan', () => {
  const s = server();
  assert.deepEqual(send(s, lap('Aku', 15)).saved, [{ track: 'koti', name: 'Aku', rank: 1 }]);
  assert.equal(send(s, lap('Iines', 14)).saved[0].rank, 1);
  assert.equal(send(s, lap('aku', 16)).saved[0].rank, 2);
  send(s, lap('AKU', 13.5));
  assert.equal(s.sheets.Ajat.data.length, 3); // otsikko ja kaksi pelaajaa
  assert.deepEqual(s.get().times.map((t) => [t.name, t.time]), [['Aku', 13.5], ['Iines', 14]]);
});

test('palvelin hylkää kelvottomat tiedot', () => {
  const s = server();
  const bad = [lap('', 15), lap('=1+1', 15), lap('<b>x</b>', 15), lap('Yksitoista1', 15), lap('Aku', 3), lap('Aku', 'x'),
    lap('Aku', 999), lap('Aku', 15, { track: 'olematon' }), lap('Aku', 15, { track: 'constructor' }), lap('Aku', 15, { car: '=A1' }), null];
  assert.deepEqual(s.post({ rules: 1, times: bad }).saved, []);
  assert.equal(s.sheets.Ajat.data.length, 1);
  assert.equal(s.post('ei jsonia').ok, false);
  assert.equal(s.post({ rules: 1, times: Array(21).fill(lap('Aku', 15)) }).ok, false);
});

test('piilotettu aika ja vanhat säännöt eivät näy', () => {
  const s = server();
  send(s, lap('Tuhma', 12), lap('Aku', 15));
  s.sheets.Ajat.data[1][6] = 'x';
  delete s.cache.top1;
  assert.deepEqual(s.get().times.map((t) => t.name), ['Aku']);
  assert.equal(send(s, lap('Tuhma', 11)).saved[0].rank, 0);
  assert.deepEqual(s.get('2').times, []);
});

test('oman radan ajat tallentuvat, rata saa nimen taulukkoon ja ajat haetaan erikseen', () => {
  const s = server(), id = 'oma-0123456789a', own = (name, time, more) => lap(name, time, { track: id, trackName: 'Iso lenkki', ...more });
  assert.equal(send(s, own('Aku', 12), lap('Iines', 15)).saved.length, 2);
  assert.equal(send(s, own('Iines', 11)).saved[0].rank, 1);
  assert.deepEqual(s.sheets.Radat.data.filter((r) => r[0] === id), [[id, 3, 'Iso lenkki']]);
  assert.deepEqual(s.get('1', id).times.map((t) => t.name), ['Iines', 'Aku']);
  assert.deepEqual(s.get('1').times.map((t) => t.track), ['koti']);
  // Kelvoton aika tai tunnus ei luo rataa, eikä nimi voi olla kaava.
  send(s, own('Aku', 1, { track: 'oma-bbbbbbbbbbb' }), lap('Aku', 9, { track: 'oma-X' }), own('Aku', 9, { track: 'oma-ccccccccccc', trackName: '=HYPERLINK("x")' }));
  assert.deepEqual(s.sheets.Radat.data.filter((r) => /^oma/.test(r[0])).map((r) => r[2]), ['Iso lenkki', 'HYPERLINKx']);
});

test('galleria: rata näkyy vasta hyväksyttynä, mutta sen voi koeajaa tunnuksella', () => {
  const s = server(), def = LL.cleanTrack({ ...LL.TRACKS[0], name: 'Mutkamäki' }), code = LL.encodeTrack(def);
  const get = (gallery) => JSON.parse(s.context.doGet({ parameter: { rules: '4', gallery } }).text).tracks;
  const add = (more) => s.post({ rules: 4, gallery: { id: def.id, name: def.name, author: 'Aku', code, ...more } });
  assert.deepEqual(add(), { ok: true, status: 'odottaa' });
  assert.equal(add().status, 'odottaa');
  assert.equal(s.sheets.Galleria.data.length, 2); // sama rata vain kerran
  assert.match(s.sheets.Galleria.data[1][3].url, new RegExp(`#galleria=${def.id}$`));
  assert.deepEqual(get('kaikki'), []);
  assert.equal(get(def.id)[0].code, code);
  assert.deepEqual(get('oma-00000000000'), []);

  s.sheets.Galleria.data[1][0] = true;
  s.sheets.Galleria.data[1][1] = 'Korjattu nimi';
  delete s.cache.gallery;
  assert.equal(add().status, 'hyväksytty');
  const [track] = LL.galleryTracks(get('kaikki'));
  assert.deepEqual([track.id, track.name, track.author, track.gallery], [def.id, 'Korjattu nimi', 'Aku', true]);

  for (const bad of [{ id: 'koti' }, { code: '=1+1' }, { code: 'Wz' + 'a'.repeat(12001) }, { name: '=' }, { author: '<b>' }]) {
    assert.equal(add({ id: 'oma-bbbbbbbbbbb', ...bad }).ok, false, JSON.stringify(bad).slice(0, 40));
  }
  assert.equal(s.sheets.Galleria.data.length, 2);
  assert.equal(s.get('4').ok, true); // tulostaulu toimii kuten ennen
});

test('galleriaan mahtuu rajattu määrä odottavia, ja rikkinäiset rivit ohitetaan', () => {
  const s = server(), code = LL.encodeTrack(LL.cleanTrack(LL.TRACKS[0]));
  const add = (i) => { delete s.cache.posts; return s.post({ rules: 4, gallery: { id: `oma-${String(i).padStart(11, '0')}`, name: 'Rata', author: '', code } }); };
  for (let i = 0; i < 50; i++) assert.equal(add(i).ok, true);
  assert.match(add(50).error, /täynnä/);
  assert.deepEqual(LL.galleryTracks([null, { code: 'x' }, { code: 5 }]), []);
  assert.equal(LL.galleryTracks([{ code }, { code }]).length, 1);
});

test('ruuhkaraja pyytää yrittämään myöhemmin', () => {
  const s = server();
  s.cache.posts = '60';
  assert.deepEqual([send(s, lap('Aku', 15)).ok, send(s, lap('Aku', 15)).retry], [false, true]);
});

test('jokainen pysyvän tunnuksen rata on palvelimen listalla, ja raja on alle todellisten aikojen', () => {
  const rows = server().sheets.Radat.data.slice(1);
  assert.deepEqual(rows.map((r) => r[0]), LL.TRACKS.map((t) => t.id).filter((id) => !id.startsWith('oma-')));
  for (const [id, min] of rows) {
    const { length } = LL.buildTrack(LL.TRACKS.find((t) => t.id === id));
    assert.ok(min < length / (LL.PHYSICS.topSpeed * 1.09 * (1 + LL.PHYSICS.heatBoost)), id); // koko matka Kilpurilla täydessä vireessä
  }
});

function memory() {
  const d = {};
  return { d, getItem: (k) => d[k] || null, setItem: (k, v) => { d[k] = v; } };
}
test('peli ja palvelin toimivat yhdessä, ja katkos lähetetään myöhemmin', async () => {
  const s = server(), storage = memory();
  let down = true;
  const real = LL.ONLINE.url;
  LL.ONLINE.url = 'https://esimerkki/exec';
  const fetch = async (url, init) => {
    if (down) throw new Error('ei verkkoa');
    return { json: async () => (init.method === 'POST' ? s.post(init.body) : s.get(new URL(url).searchParams.get('rules'))) };
  };
  await assert.rejects(LL.createOnline({ fetch, storage }).submit([lap('Aku', 15)]));
  down = false;
  const online = LL.createOnline({ fetch, storage }); // selain avattu uudelleen
  const saved = await online.submit([lap('Iines', 14)]);
  assert.deepEqual(saved.map((x) => x.rank), [2, 1]);
  assert.equal(storage.d['liukas-luikas.pending'], '[]');
  assert.equal((await online.load()).length, 2);
  LL.ONLINE.url = real;
});

test('nimi siistitään samoihin sääntöihin kuin palvelimella', () => {
  assert.equal(LL.cleanName('  =Äijä<3 '), 'Äijä3');
  assert.equal(LL.cleanName('Pitkänimi12345'), 'Pitkänimi1');
  assert.equal(LL.cleanName('😀'), '');
});

test('taulussa jokainen nimi on kerran, autolla rajattuna auton ajat', () => {
  const times = [lap('Aku', 15), lap('aku', 14, { car: 'kirppu' }), lap('Iines', 14.5)];
  assert.deepEqual(LL.boardRows(times, 'koti', '').map((t) => t.time), [14, 14.5]);
  assert.deepEqual(LL.boardRows(times, 'koti', 'perus').map((t) => t.time), [14.5, 15]);
});
