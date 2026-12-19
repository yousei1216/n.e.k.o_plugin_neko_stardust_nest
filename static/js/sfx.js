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

  // ---- 🎧 零依赖 Web Audio 治愈环境白噪音引擎（柔雨声 / 暖炉火 / 微风虫鸣，随天气自动切换） ----
  let amb = null; // { src, filter, filter2, gain, timer, mode }

  function makeNoiseBuf(c, sec) {
    const len = Math.floor(c.sampleRate * (sec || 3));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const out = buf.getChannelData(0);
    // 温和粉红/布朗混合噪声，无刺耳高频嘶嘶声
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.996 * b0 + w * 0.045;
      b1 = 0.985 * b1 + w * 0.085;
      b2 = 0.940 * b2 + w * 0.14;
      out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2) * 0.42));
    }
    return buf;
  }

  function resolveAmbMode(S, env) {
    const m = (S && S.settings && S.settings.ambientMode) || 'auto';
    if (m !== 'auto') return m;
    const w = (env && env.weather) || 'clear';
    if (w === 'rain') return 'rain';
    if (w === 'snow' || w === 'maple') return 'fire';
    return 'breeze';
  }

  function stopAmbient() {
    if (!amb) return;
    try {
      if (amb.timer) clearInterval(amb.timer);
      if (amb.gain && ctx) amb.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      const oldSrc = amb.src;
      setTimeout(() => { try { oldSrc.stop(); oldSrc.disconnect(); } catch (e) { /* ignore */ } }, 450);
    } catch (e) { /* ignore */ }
    amb = null;
  }

  function syncAmbient(S, env) {
    if (!S || !S.settings || !S.settings.ambient) { stopAmbient(); return false; }
    const c = ensure();
    if (!c) return false;
    const mode = resolveAmbMode(S, env);
    const vol = Math.max(0, Math.min(1, ((S.settings.ambientVol ?? 35) / 100))) * 0.16;
    if (!amb) {
      const src = c.createBufferSource();
      src.buffer = makeNoiseBuf(c, 3.5);
      src.loop = true;
      const filter = c.createBiquadFilter();
      const filter2 = c.createBiquadFilter();
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, c.currentTime);
      src.connect(filter); filter.connect(filter2); filter2.connect(gain); gain.connect(c.destination);
      src.start();
      const timer = setInterval(() => {
        if (!amb || !ctx || ctx.state !== 'running') return;
        const gVol = amb.vol || 0.03;
        if (amb.mode === 'rain' && Math.random() < 0.45) {
          // 轻柔雨滴入水声
          bell(ctx, 900 + Math.random() * 750, 0, 0.075, gVol * 0.14, 'sine');
        } else if (amb.mode === 'fire' && Math.random() < 0.35) {
          // 温柔炉火轻噼啪
          bell(ctx, 160 + Math.random() * 140, 0, 0.045, gVol * 0.18, 'triangle');
        } else if (amb.mode === 'breeze' && Math.random() < 0.14) {
          // 远方风铃轻轻响一声
          const ns = [784.0, 880.0, 1046.5, 1174.7, 1318.5];
          bell(ctx, ns[(Math.random() * ns.length) | 0], 0, 0.55, gVol * 0.12, 'sine');
        }
      }, 650);
      amb = { src, filter, filter2, gain, timer, mode: '', vol };
    }
    amb.vol = vol;
    if (amb.mode !== mode) {
      amb.mode = mode;
      const now = c.currentTime;
      if (mode === 'rain') {
        amb.filter.type = 'bandpass'; amb.filter.frequency.setTargetAtTime(1150, now, 0.25); amb.filter.Q.setTargetAtTime(0.55, now, 0.25);
        amb.filter2.type = 'lowpass'; amb.filter2.frequency.setTargetAtTime(2400, now, 0.25);
      } else if (mode === 'fire') {
        amb.filter.type = 'lowpass'; amb.filter.frequency.setTargetAtTime(340, now, 0.25); amb.filter.Q.setTargetAtTime(0.7, now, 0.25);
        amb.filter2.type = 'highpass'; amb.filter2.frequency.setTargetAtTime(55, now, 0.25);
      } else {
        amb.filter.type = 'bandpass'; amb.filter.frequency.setTargetAtTime(520, now, 0.25); amb.filter.Q.setTargetAtTime(0.9, now, 0.25);
        amb.filter2.type = 'lowpass'; amb.filter2.frequency.setTargetAtTime(1250, now, 0.25);
      }
    }
    amb.gain.gain.setTargetAtTime(Math.max(0.0001, vol), c.currentTime, 0.22);
    return true;
  }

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
    syncAmbient,
    stopAmbient,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
