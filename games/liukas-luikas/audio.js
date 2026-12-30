// Äänet tuotetaan WebAudiolla, äänitiedostoja ei ole.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};

  LL.createAudio = function () {
    let ac = null, master, noise, engines = [], muted = false;

    // Selain sallii äänen vasta näppäimen tai hiiren painalluksesta.
    function unlock() {
      if (!ac) {
        const AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = muted ? 0 : 0.5;
        master.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
    }

    function noiseSource(freq, q) {
      const src = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
      src.buffer = noise; src.loop = true;
      filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(master);
      src.start();
      return { src, gain };
    }

    function engine(i) {
      if (!engines[i]) {
        const osc = ac.createOscillator(), filter = ac.createBiquadFilter(), gain = ac.createGain();
        osc.type = 'sawtooth'; filter.type = 'lowpass'; gain.gain.value = 0;
        osc.connect(filter).connect(gain).connect(master);
        osc.start();
        engines[i] = { osc, filter, gain, skid: noiseSource(1500 + i * 120, 5) };
      }
      return engines[i];
    }

    function tone(freq, length, volume) {
      if (!ac) return;
      const osc = ac.createOscillator(), gain = ac.createGain(), t = ac.currentTime;
      osc.type = 'square'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + length);
      osc.connect(gain).connect(master);
      osc.start(t); osc.stop(t + length);
    }

    return {
      unlock, tone,
      toggleMute() { muted = !muted; if (ac) master.gain.value = muted ? 0 : 0.5; },
      bump(force) {
        if (!ac) return;
        const n = noiseSource(260, 0.8), t = ac.currentTime;
        n.gain.gain.setValueAtTime(Math.min(1, force / 200), t);
        n.gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        n.src.stop(t + 0.2);
      },
      // cars = [] hiljentää moottorit (tauko, aula, tulokset)
      update(cars) {
        if (!ac) return;
        const t = ac.currentTime;
        cars.forEach((_, i) => engine(i));
        engines.forEach((e, i) => {
          const car = cars[i], on = car && !car.finished;
          const speed = on ? Math.abs(car.forward) / 330 : 0;
          e.osc.frequency.setTargetAtTime(48 + i * 5 + speed * 130 + (on ? car.throttle * 14 : 0), t, 0.05);
          e.filter.frequency.setTargetAtTime(350 + speed * 900, t, 0.05);
          e.gain.gain.setTargetAtTime(on ? 0.05 + car.throttle * 0.04 : 0, t, 0.05);
          const skid = on && car.surface === 'asphalt' ? Math.max(0, car.slip - 50) / 200 : 0;
          e.skid.gain.gain.setTargetAtTime(Math.min(0.35, skid), t, 0.04);
        });
      },
    };
  };
})(globalThis);
