/* OpenCell-OS — XMB-style UI sounds, synthesized with WebAudio (no assets) */
(function () {
  let ctx = null;
  let enabled = true;
  let volume = 0.22;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function blip(freq, dur, type, gain, slideTo) {
    if (!enabled) return;
    const ac = ensure();
    if (!ac) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime((gain || 1) * volume, ac.currentTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur + 0.02);
  }

  window.Sound = {
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; },
    setVolume: function (v) { volume = Math.max(0, Math.min(1, v)); },
    unlock: function () { ensure(); },
    nav: function () { blip(1180, 0.05, 'sine', 0.32, 980); },
    ok: function () { blip(740, 0.09, 'sine', 0.5, 1480); },
    back: function () { blip(520, 0.1, 'sine', 0.4, 340); },
    open: function () { blip(620, 0.12, 'triangle', 0.35, 1080); },
    error: function () { blip(220, 0.18, 'square', 0.25, 160); },
    boot: function () {
      blip(330, 0.5, 'sine', 0.4, 660);
      setTimeout(function () { blip(660, 0.7, 'sine', 0.3, 990); }, 160);
    },
    led: function () { blip(1580, 0.06, 'sine', 0.3, 2100); },
  };
})();
