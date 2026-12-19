/* sfx.js — 零依赖治愈系五声音阶风铃/八音盒轻量音效（Web Audio API 合成，默认关闭，设置页一键开启）。 */
(function (G) {
  'use strict';
  const SN = (G.SN = G.SN || {});
  let ctx = null;
  let lastAt = 0;

  function ensure() {
    const AC = G.AudioContext || G.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) { /* ignore */ }
    }
    return ctx;
  }

  // 五声音阶（C5 D5 E5 G5 A5 C6 D6 E6 G6）轻柔八音盒单音
  function bell(c, freq, delay, dur, vol, type) {
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  const PATTERNS = {
    pet:     [[587.3, 0, 0.22, 0.055], [784.0, 0.07, 0.28, 0.05]],
    harvest: [[523.3, 0, 0.18, 0.05], [659.3, 0.06, 0.24, 0.05]],
    bug:     [[659.3, 0, 0.18, 0.05], [880.0, 0.06, 0.22, 0.05], [1046.5, 0.12, 0.30, 0.045]],
    chime:   [[784.0, 0, 0.35, 0.05], [1046.5, 0.10, 0.40, 0.045], [1174.7, 0.21, 0.45, 0.04], [1568.0, 0.32, 0.55, 0.032]],
    piano:   [[523.3, 0, 0.36, 0.055], [659.3, 0.09, 0.36, 0.05], [784.0, 0.18, 0.38, 0.05], [987.8, 0.27, 0.42, 0.045], [1046.5, 0.37, 0.56, 0.045]],
    jingle:  [[1318.5, 0, 0.16, 0.04], [1318.5, 0.11, 0.16, 0.04], [1568.0, 0.22, 0.24, 0.045], [1046.5, 0.32, 0.26, 0.04], [1318.5, 0.42, 0.42, 0.045]],
    toggle:  [[880.0, 0, 0.12, 0.04], [1046.5, 0.05, 0.16, 0.035]],
    splash:  [[659.3, 0, 0.14, 0.04], [784.0, 0.05, 0.16, 0.04], [1046.5, 0.10, 0.22, 0.038], [1318.5, 0.16, 0.26, 0.032]],
    clock:   [[784.0, 0, 0.38, 0.05], [659.3, 0.24, 0.50, 0.045]],
    soft:    [[440.0, 0, 0.16, 0.045], [523.3, 0.06, 0.20, 0.04]],
    rare:    [[523.3, 0, 0.22, 0.055], [659.3, 0.07, 0.24, 0.055], [784.0, 0.14, 0.28, 0.055], [1046.5, 0.21, 0.42, 0.05]],
    ur:      [[523.3, 0, 0.24, 0.06], [659.3, 0.07, 0.24, 0.06], [784.0, 0.14, 0.28, 0.06], [1046.5, 0.22, 0.34, 0.055], [1318.5, 0.30, 0.46, 0.05], [1568.0, 0.38, 0.60, 0.045]],
    ui:      [[659.3, 0, 0.10, 0.028]],
  };

  const COMBO_NOTES = [523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1174.7, 1318.5];

  SN.SFX = {
    play(S, kind, force) {
      if (!force && (!S || !S.settings || !S.settings.sfx)) return false;
      const now = Date.now();
      if (!force && now - lastAt < 80) return false;
      lastAt = now;
      const c = ensure();
      if (!c) return false;
      const notes = PATTERNS[kind] || PATTERNS.chime;
      for (const [f, d, dur, v] of notes) bell(c, f, d, dur, v, 'sine');
      return true;
    },
    playCombo(S, step) {
      if (!S || !S.settings || !S.settings.sfx) return false;
      const c = ensure();
      if (!c) return false;
      const idx = Math.max(0, Math.min(COMBO_NOTES.length - 1, (step || 1) - 1));
      const f = COMBO_NOTES[idx];
      bell(c, f, 0, 0.24, 0.055, 'sine');
      bell(c, f * 1.25, 0.06, 0.28, 0.04, 'sine');
      return true;
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
