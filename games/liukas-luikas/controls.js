// Mitä napit tekevät tässä pelissä. Laitteen tila tulee shared/input.js:stä.
(function (root) {
  'use strict';
  const LL = root.LL = root.LL || {};

  LL.readControls = function (device) {
    const s = device.state;
    if (device.type === 'keyboard') {
      return { steer: s.x, throttle: s.y < 0 ? 1 : 0, brake: s.y > 0 ? 1 : 0, handbrake: s.c, weapon: s.d };
    }
    return {
      steer: s.x,
      throttle: s.a ? 1 : s.rt, // X tai R2
      brake: s.c ? 1 : s.lt, // neliö tai L2
      handbrake: s.b || s.r1, // ympyrä tai R1
      weapon: s.d || s.l1, // kolmio tai L1
    };
  };
})(globalThis);
