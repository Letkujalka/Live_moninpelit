// Pelin runko: aula -> kisa -> tulokset -> auton valinta ja seuraava rata, tai uusi turnaus.
(function () {
  'use strict';
  const built = new WeakMap(); // rata lasketaan vasta, kun sitä tarvitaan
  function getTrack(raceIndex) {
    const def = LL.seriesTracks()[raceIndex];
    if (!built.has(def)) built.set(def, LL.buildTrack(def));
    return built.get(def);
  }
  const input = GameInput.create({ maxPlayers: 4 });
  const tuning = LL.createTuningPanel(); // ennen piirtoa: lataa tallennetut säädöt
  const renderer = LL.createRenderer(document.getElementById('game'));
  renderer.setTrack(getTrack(0));
  const ui = LL.createUI(renderer, input.keyboards);
  const keyPanel = LL.createKeyPanel(input);
  const audio = LL.createAudio();
  const links = document.getElementById('links');
  const online = LL.createOnline();
  const store = LL.createTrackStore();
  const board = LL.createBoard(online, store);
  const editor = LL.createEditor(store, { play: (def) => { LL.chosenTrack = def; toLobby(); },
    send: online.sendTrack, author: () => online.names.find(Boolean) || '' });
  const gallery = LL.createGallery(online, (def) => { if (screen === 'lobby') { LL.chosenTrack = def; linkMessage = ''; toLobby(); } });
  let linkMessage = '';
  // Jaettu rata tallentuu omiin ratoihin ja valitaan aulassa.
  function openLink() {
    const wanted = /^#galleria=(oma-[a-z0-9]{11})$/.exec(location.hash);
    if (wanted) { openFromGallery(wanted[1]); return; }
    const def = LL.trackFromLink(location.hash);
    if (def === false) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (def) LL.chosenTrack = store.add(def).def;
    linkMessage = def ? `Rata "${def.name}" lisättiin omiin ratoihin.` : 'Linkin rata on rikki. Pyydä linkki uudestaan.';
    if (screen === 'lobby') renderer.setTrack(getTrack(0));
  }

  // Taulukon koeajolinkki: avaa radan myös ennen hyväksyntää, mutta ei tallenna sitä.
  async function openFromGallery(id) {
    history.replaceState(null, '', location.pathname + location.search);
    linkMessage = 'Haetaan rataa galleriasta…';
    let def = null;
    try { [def] = LL.galleryTracks(await online.gallery(id)); } catch (e) { /* ei yhteyttä */ }
    linkMessage = def ? '' : 'Rataa ei löytynyt galleriasta, tai siihen ei saatu yhteyttä.';
    if (def && screen === 'lobby') { LL.chosenTrack = def; renderer.setTrack(getTrack(0)); }
  }

  let screen = 'lobby', paused = false, items = true;
  let players = []; // { device, colorIndex, carType, ready, points }
  let race = null, raceNo = 0, rows = [];
  let cleanTuning = true, boardStatus = ''; // tulostaulu
  let trackDir = 0; // ratavalinnan suunta edellisessä ruudussa
  let startIn = null, resultAge = 0, accumulator = 0, last = performance.now();

  // Valikoissa kelpaa mikä tahansa laite, myös sellainen, jolla ei pelata.
  const anyPressed = (button) => [...input.devices.values()].some((d) => d.pressed[button]);

  function toLobby() {
    screen = 'lobby'; paused = false; race = null; raceNo = 0; startIn = null;
    for (const p of players) { p.ready = false; p.points = 0; }
    renderer.setTrack(getTrack(0));
  }

  function startRace() {
    const track = getTrack(raceNo);
    raceNo++;
    // Turnauksen johtaja lähtee viimeisenä, niin kisat pysyvät tasaisina.
    const grid = players.map((_, i) => i).sort((a, b) => players[a].points - players[b].points);
    race = LL.createRace(track, players.map((p) => p.carType), grid, { items });
    race.cars.forEach((car, i) => { car.colorIndex = players[i].colorIndex; });
    renderer.setTrack(track);
    accumulator = 0;
    cleanTuning = true;
    screen = 'race';
    audio.tone(330, 0.25, 0.25);
  }

  // Ratojen välissä voi vaihtaa autoa. Mukaan ei enää liitytä eikä poistuta.
  function toGarage() {
    screen = 'garage'; race = null; startIn = null;
    for (const p of players) { p.ready = false; p.lastDir = null; }
    renderer.setTrack(getTrack(raceNo));
  }

  function chooseCar(p) {
    const { x } = p.device.state;
    const dir = Math.abs(x) > 0.5 ? Math.sign(x) : 0;
    // null: suunta oli jo painettuna ruutuun tultaessa, odotetaan vapautusta
    if (dir && p.lastDir === 0 && !p.ready) {
      const types = Object.keys(LL.CARS);
      p.carType = types[(types.indexOf(p.carType) + dir + types.length) % types.length];
      audio.tone(520, 0.05, 0.1);
    }
    if (!dir) p.lastDir = 0;
    else if (p.lastDir !== null) p.lastDir = dir;
  }

  function countdown(dt, seconds) {
    if (!players.length || !players.every((p) => p.ready)) { startIn = null; return; }
    startIn = startIn === null ? seconds : startIn - dt;
    if (startIn <= 0) { startIn = null; startRace(); }
  }

  function updateGarage(dt) {
    for (const p of players) {
      if (p.device.pressed.b) p.ready = false;
      // Irronnut ohjain ei jumita ruutua: kisa alkaa tauolta, jossa kytkentää odotetaan.
      else if (p.device.pressed.a || !p.device.connected) p.ready = true;
      chooseCar(p);
    }
    countdown(dt, 1);
  }

  // Ylös ja alas selaavat: turnaus, sitten jokainen rata yksittäin.
  function chooseTrack() {
    const y = players.reduce((v, p) => v || (!p.ready && Math.abs(p.device.state.y) > 0.5 ? Math.sign(p.device.state.y) : 0), 0);
    if (y && !trackDir) {
      const list = [null, ...LL.TRACKS, ...store.defs()];
      if (LL.chosenTrack && LL.chosenTrack.gallery) list.push(LL.chosenTrack);
      linkMessage = '';
      LL.chosenTrack = list[(list.indexOf(LL.chosenTrack) + y + list.length) % list.length];
      renderer.setTrack(getTrack(0));
      audio.tone(620, 0.05, 0.1);
    }
    trackDir = y;
  }

  function updateLobby(dt) {
    chooseTrack();
    if (anyPressed('start')) items = !items;
    for (const p of [...players]) {
      const { device } = p;
      if (!device.connected || (device.pressed.b && !p.ready)) {
        input.leave(device);
        players.splice(players.indexOf(p), 1);
      } else if (device.pressed.b) p.ready = false;
      else if (device.pressed.a) p.ready = true;
      chooseCar(p);
    }
    for (const device of input.joinPressed()) {
      const colorIndex = [0, 1, 2, 3].find((c) => !players.some((p) => p.colorIndex === c));
      players.push({ device, colorIndex, carType: Object.keys(LL.CARS)[0], ready: false, points: 0, lastDir: 0 });
      input.rumble(device, 0.6, 150);
      audio.tone(440 + colorIndex * 110, 0.15, 0.2);
    }
    countdown(dt, 3);
  }

  function handleEvents() {
    for (const e of race.events) {
      if (e.type === 'beep') audio.tone(330, 0.25, 0.25);
      else if (e.type === 'go') audio.tone(660, 0.6, 0.25);
      else if (e.type === 'checkpoint') audio.tone(990, 0.05, 0.07);
      else if (e.type === 'lap') audio.tone(880, 0.12, 0.15);
      else if (e.type === 'finish') { audio.tone(784, 0.5, 0.2); audio.tone(1175, 0.7, 0.15); }
      else if (e.type === 'sound') audio.effect(e.name);
      else if (e.type === 'land') { audio.bump(110); renderer.shake(2); renderer.land(e.car); }
      else if (e.type === 'hit') {
        audio.bump(e.force);
        renderer.shake(e.force / 80);
        input.rumble(players[e.car.index].device, Math.min(1, e.force / 200), 60 + e.force);
      } else if (e.type === 'bump') {
        audio.bump(e.force);
        renderer.shake(e.force / 80);
        for (const car of e.cars) input.rumble(players[car.index].device, Math.min(1, e.force / 220), 120);
      }
    }
    race.events.length = 0;
  }

  function updateRace(dt) {
    const connected = players.every((p) => p.device.connected);
    if (paused) {
      if (anyPressed('b')) toLobby();
      else if (anyPressed('start') && connected) paused = false;
      return;
    }
    if (!connected || anyPressed('start')) { paused = true; return; }
    cleanTuning = cleanTuning && tuning.isDefault();
    const controls = players.map((p) => LL.readControls(p.device));
    accumulator += dt;
    while (accumulator >= LL.DT) { LL.stepRace(race, controls); accumulator -= LL.DT; }
    handleEvents();
    renderer.effects(race, dt);
    if (race.over) {
      rows = LL.awardPoints(race, players);
      resultAge = 0;
      screen = 'results';
      sendTimes();
    }
  }

  function sendTimes() {
    boardStatus = '';
    if (!online.enabled) return;
    const { def } = race.track;
    if (def.custom && LL.checkTrack(race.track).some((p) => p.error)) { boardStatus = 'Radassa on korjattavaa (Rataeditori), joten aikoja ei lähetetty.'; return; }
    if (!cleanTuning) { boardStatus = 'Säätöjä on muutettu (T), joten aikoja ei lähetetty tulostaululle.'; return; }
    const times = rows.filter((r) => r.car.bestLap !== null && online.names[r.player.colorIndex])
      .map((r) => ({ track: def.id, ...(def.custom && { trackName: def.name }), car: r.car.type, name: online.names[r.player.colorIndex],
        time: Math.round(r.car.bestLap * 1000) / 1000 }));
    if (!times.length) { boardStatus = 'Anna nimi aulassa (L), niin aikasi pääsee tulostaululle.'; return; }
    const sentFrom = race;
    const show = (text) => { if (race === sentFrom) boardStatus = text; }; // ei myöhemmän kisan ruutuun
    show('Lähetetään aikoja tulostaululle…');
    online.submit(times).then((saved) => {
      const own = saved.filter((s) => s.track === sentFrom.track.def.id && s.rank > 0);
      show(own.length ? `Sija tulostaululla: ${own.map((s) => `${s.name} ${s.rank}.`).join('  ')}` : 'Aikoja ei hyväksytty tulostaululle.');
    }, () => show('Tulostauluun ei saatu yhteyttä. Ajat lähetetään myöhemmin.'));
  }

  function updateResults(dt) {
    resultAge += dt;
    // Viive, ettei kaasunapin (X) näpyttely ohita tuloksia.
    if (resultAge < 2 || !anyPressed('a')) return;
    if (raceNo >= LL.seriesTracks().length) toLobby();
    else toGarage();
  }

  function frame(now) {
    // Pitkän katkon jälkeen peli jatkuu siitä mihin jäi eikä kelaa eteenpäin.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    input.poll();
    if (editor.isOpen()) { requestAnimationFrame(frame); return; }
    if (screen === 'lobby') updateLobby(dt);
    else if (screen === 'garage') updateGarage(dt);
    else if (screen === 'race') updateRace(dt);
    else updateResults(dt);

    audio.update(screen === 'race' && !paused ? race.cars : []);
    renderer.frame(() => {
      for (const p of players) p.name = online.names[p.colorIndex];
      renderer.drawWorld(race, paused ? 1 : accumulator / LL.DT);
      if (screen === 'lobby') ui.lobby(players, startIn, items, null, linkMessage);
      else if (screen === 'garage') ui.lobby(players, startIn, items, LL.seriesTracks()[raceNo].name);
      else if (screen === 'race') {
        ui.race(race, players);
        if (paused) ui.paused(players);
      } else ui.results(rows, players, raceNo, resultAge >= 2, boardStatus);
    });
    links.hidden = screen !== 'lobby'; // linkit vain aulassa
    requestAnimationFrame(frame);
  }

  addEventListener('blur', () => { if (screen === 'race') paused = true; });
  addEventListener('pointerdown', audio.unlock);
  const openPanel = (panel) => { if (panel.toggle() && screen === 'race') paused = true; };
  document.getElementById('open-board').addEventListener('click', (e) => { e.target.blur(); openPanel(board); });
  document.getElementById('open-gallery').addEventListener('click', (e) => {
    e.target.blur();
    for (const p of players) p.ready = false;
    gallery.toggle();
  });
  document.getElementById('open-editor').addEventListener('click', (e) => {
    e.target.blur();
    for (const p of players) p.ready = false; // kisa ei ala editorin aikana
    editor.toggle(LL.chosenTrack);
  });
  document.querySelector('#editor [data-id=close]').addEventListener('click', () => {
    if (LL.chosenTrack && LL.chosenTrack.custom && !LL.chosenTrack.gallery && !store.defs().includes(LL.chosenTrack)) LL.chosenTrack = null;
    renderer.setTrack(getTrack(0));
  });
  addEventListener('hashchange', openLink);
  openLink();
  // Muut kuin peliohjauksen näppäimet; pelaajien ohjaus kulkee GameInputin kautta.
  addEventListener('keydown', (e) => {
    audio.unlock();
    if (editor.isOpen() || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.type === 'text') return;
    if (input.keyboards.some((k) => Object.values(k.codes).includes(e.code))) return; // pelaajan oma näppäin
    if (e.code === 'KeyT') tuning.toggle();
    else if (e.code === 'KeyN') openPanel(keyPanel);
    else if (e.code === 'KeyL') openPanel(board);
    else if (e.code === 'KeyM') audio.toggleMute();
    else if (e.code === 'KeyF') {
      const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      if (done) done.catch(() => {});
    }
  });
  requestAnimationFrame(frame);
})();
