/* bridge.js — 与插件宿主（Python）的本地通信：轮廓、存档、指令。
 * 在没有宿主的环境（直接用浏览器打开页面调试）里自动降级：存档走 localStorage，不推送轮廓。 */
(function (G) {
  'use strict';
  const SN = (G.SN = G.SN || {});
  const Q = new URLSearchParams(location.search);
  const B = (SN.Bridge = {
    port: Q.get('b'), token: Q.get('k'), ok: false,
    get base() { return `http://127.0.0.1:${B.port}`; },
  });

  async function req(method, path, body) {
    const r = await fetch(B.base + path, {
      method, headers: { 'Content-Type': 'application/json', 'X-Token': B.token },
      body: body == null ? undefined : JSON.stringify(body), cache: 'no-store',
    });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }

  B.init = async function () {
    if (!B.port || !B.token) return false;
    try { const i = await req('GET', '/info'); B.ok = !!i.ok; B.info = i; } catch (e) { B.ok = false; }
    return B.ok;
  };
  B.ping = () => req('GET', '/info');

  B.load = async function () {
    if (B.ok) { try { const r = await req('GET', '/load'); return r.save || null; } catch (e) { /* 落到本地 */ } }
    try { return JSON.parse(localStorage.getItem('sn.save') || 'null'); } catch (e) { return null; }
  };

  B.save = async function (data) {
    try { localStorage.setItem('sn.save', JSON.stringify(data)); } catch (e) { /* 满了就算了 */ }
    if (B.ok) { try { await req('POST', '/save', data); return true; } catch (e) { return false; } }
    return true;
  };

  /** 页面关闭时的最后一次存档（sendBeacon 不能带自定义头，所以 token 走 query） */
  B.beacon = function (data) {
    if (!B.ok) return;
    try { navigator.sendBeacon(`${B.base}/save?k=${encodeURIComponent(B.token)}`, new Blob([JSON.stringify(data)], { type: 'text/plain' })); } catch (e) { /* ignore */ }
  };

  B.cmd = async function (cmd, extra) {
    if (!B.ok) return null;
    try { const r = await req('POST', '/cmd', Object.assign({ cmd }, extra || {})); return r.result || { ok: true }; } catch (e) { return null; }
  };

  // ------------------------------------------------------------ 实时轮廓
  // 把「当前画面」按 1/MASK_DIV 缩小成遮罩 → 行程编码成矩形 → 发给宿主去裁窗口。
  // 遮罩 = 画布 alpha（草地、田、房子、云……）∪ 所有 .solid 的 DOM 面板。
  const Shape = (SN.Shape = { DIV: 1, ALPHA: 200, last: '', busy: false, fast: false, _at: 0 });

  Shape.start = function (canvas) {
    const m = document.createElement('canvas');
    const ctx = m.getContext('2d', { willReadFrequently: true });
    let timer = 0;

    function compute() {
      const mw = Math.ceil(innerWidth / Shape.DIV), mh = Math.ceil(innerHeight / Shape.DIV);
      if (m.width !== mw || m.height !== mh) { m.width = mw; m.height = mh; }
      ctx.clearRect(0, 0, mw, mh);
      ctx.drawImage(canvas, 0, 0, mw, mh);
      ctx.fillStyle = '#000';
      document.querySelectorAll('.solid').forEach((el) => {
        if (el.hidden || !el.offsetWidth) return;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el), rad = parseFloat(cs.borderTopLeftRadius) || 0;
        if (rad > 0 && ctx.roundRect) { ctx.beginPath(); ctx.roundRect(r.left / Shape.DIV, r.top / Shape.DIV, r.width / Shape.DIV, r.height / Shape.DIV, rad / Shape.DIV); ctx.fill(); }
        else ctx.fillRect(r.left / Shape.DIV, r.top / Shape.DIV, r.width / Shape.DIV, r.height / Shape.DIV);
      });
      const px = ctx.getImageData(0, 0, mw, mh).data;
      const rects = [];
      let open = new Map();     // "x0,x1" -> y0
      for (let y = 0; y < mh; y++) {
        const cur = new Set();
        let x = 0;
        const row = y * mw * 4;
        while (x < mw) {
          if (px[row + x * 4 + 3] >= Shape.ALPHA) {
            let x1 = x + 1;
            while (x1 < mw && px[row + x1 * 4 + 3] >= Shape.ALPHA) x1++;
            cur.add(x + ',' + x1);
            x = x1;
          } else x++;
        }
        for (const [k, y0] of open) if (!cur.has(k)) { const [a, b] = k.split(','); rects.push([+a, y0, +b, y]); open.delete(k); }
        for (const k of cur) if (!open.has(k)) open.set(k, y);
      }
      for (const [k, y0] of open) { const [a, b] = k.split(','); rects.push([+a, y0, +b, mh]); }
      return { mw, mh, rects };
    }

    async function tick() {
      if (Shape.busy) return;
      const nowt = performance.now();
      if (nowt - Shape._at < (Shape.fast ? 30 : 105)) return;      // 团灵被拎起 / 甩飞时轮廓要跟得更紧
      Shape._at = nowt;
      Shape.DIV = Shape.fast ? 2 : 1;
      let msg;
      try { msg = compute(); } catch (e) { return; }
      const s = JSON.stringify(msg);
      if (s === Shape.last) return;
      Shape.last = s;
      if (!B.ok) return;
      Shape.busy = true;
      try { await req('POST', '/shape', msg); } catch (e) { Shape.last = ''; }
      Shape.busy = false;
    }
    Shape.now = tick;
    timer = setInterval(tick, 30);
    return () => clearInterval(timer);
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
