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
    return reqRaw(method, path, body == null ? undefined : JSON.stringify(body));
  }
  async function reqRaw(method, path, rawBody) {
    const r = await fetch(B.base + path, {
      method, headers: { 'Content-Type': 'application/json', 'X-Token': B.token },
      body: rawBody, cache: 'no-store',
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
  // 拖动 / 甩飞团灵在非草地透明天空里移动时：
  //   1. 与 rAF 同步推送（DIV=2，整数键 RLE <0.6ms，松手后保持 350ms 热尾立即清理）
  //   2. 在 Shape 采完纯净遮罩之后，用 destination-over 把「宿主当前 Win32 Region 对应的那帧天空」垫在后面，
  //      彻底杜绝旧轮廓在 5~10ms 切换间隙露出底色 #2f3b57 形成黑色剪影残影！
  const Shape = (SN.Shape = {
    DIV: 1, ALPHA: 200, last: '', busy: false, fast: false, _at: 0,
    _fastUntil: 0, _pending: false, _seq: 0, _appliedSeq: 0,
  });

  Shape.start = function (canvas) {
    const m = document.createElement('canvas');
    const ctx = m.getContext('2d', { willReadFrequently: true });
    const skyA = document.createElement('canvas');   // 当前 Win32 SetWindowRgn 对应的天空画面
    const skyB = document.createElement('canvas');   // 正在 POST /shape 中的天空画面
    const skyACtx = skyA.getContext('2d');
    const skyBCtx = skyB.getContext('2d');
    let skyHasA = false, skyHApplied = 0, skyHPending = 0;
    let timer = 0;

    function compute() {
      const div = Shape.DIV;
      const mw = Math.ceil(innerWidth / div), mh = Math.ceil(innerHeight / div);
      if (m.width !== mw || m.height !== mh) { m.width = mw; m.height = mh; }
      ctx.clearRect(0, 0, mw, mh);
      ctx.drawImage(canvas, 0, 0, mw, mh);
      ctx.fillStyle = '#000';
      const solids = document.querySelectorAll('.solid');
      for (let i = 0; i < solids.length; i++) {
        const el = solids[i];
        if (el.hidden || !el.offsetWidth) continue;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el), rad = parseFloat(cs.borderTopLeftRadius) || 0;
        if (rad > 0 && ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(r.left / div, r.top / div, r.width / div, r.height / div, rad / div);
          ctx.fill();
        } else {
          ctx.fillRect(r.left / div, r.top / div, r.width / div, r.height / div);
        }
      }
      const px = ctx.getImageData(0, 0, mw, mh).data;
      const alphaTh = Shape.ALPHA;
      const flat = [];
      const open = new Map();     // (x0 << 16) | x1 -> y0
      const cur = new Set();
      for (let y = 0; y < mh; y++) {
        cur.clear();
        let x = 0;
        const row = y * mw * 4;
        while (x < mw) {
          if (px[row + (x << 2) + 3] >= alphaTh) {
            let x1 = x + 1;
            while (x1 < mw && px[row + (x1 << 2) + 3] >= alphaTh) x1++;
            cur.add((x << 16) | x1);
            x = x1;
          } else x++;
        }
        for (const [k, y0] of open) {
          if (!cur.has(k)) {
            flat.push(k >>> 16, y0, k & 0xffff, y);
            open.delete(k);
          }
        }
        for (const k of cur) {
          if (!open.has(k)) open.set(k, y);
        }
      }
      for (const [k, y0] of open) flat.push(k >>> 16, y0, k & 0xffff, mh);
      return { mw, mh, r: flat };
    }

    function snapSkyTo(dst, dstCtx, skyCssH) {
      const dpr = Math.max(1, G.devicePixelRatio || 1);
      const cw = canvas.width, ch = Math.min(canvas.height, Math.max(1, Math.ceil(skyCssH * dpr)));
      if (dst.width !== cw || dst.height !== ch) { dst.width = cw; dst.height = ch; }
      dstCtx.clearRect(0, 0, cw, ch);
      dstCtx.drawImage(canvas, 0, 0, cw, ch, 0, 0, cw, ch);
      return ch;
    }

    function copySky(src, dst, dstCtx, ch) {
      const cw = src.width;
      if (dst.width !== cw || dst.height !== ch) { dst.width = cw; dst.height = ch; }
      dstCtx.clearRect(0, 0, cw, ch);
      dstCtx.drawImage(src, 0, 0, cw, ch, 0, 0, cw, ch);
    }

    async function sendMask(skyCssH, isFast) {
      Shape.DIV = isFast ? 2 : 1;
      let msg;
      try { msg = compute(); } catch (e) { return; }
      const raw = JSON.stringify(msg);
      if (raw === Shape.last) return;
      Shape.last = raw;
      if (!B.ok) return;
      const mySeq = ++Shape._seq;
      const trackSky = skyCssH > 0 && (isFast || skyHasA);
      if (trackSky) skyHPending = snapSkyTo(skyB, skyBCtx, skyCssH);
      Shape.busy = true;
      try {
        await reqRaw('POST', '/shape', raw);
        Shape._appliedSeq = mySeq;
        if (trackSky) {
          copySky(skyB, skyA, skyACtx, skyHPending);
          skyHApplied = skyHPending;
          skyHasA = isFast;   // 退出高速模式后最后一次静帧应用完毕即可停用垫底
        }
      } catch (e) {
        Shape.last = '';
      } finally {
        Shape.busy = false;
      }
    }

    function tick(skyCssH) {
      if (skyHasA) return;
      const nowt = performance.now();
      if (Shape.fast) Shape._fastUntil = nowt + 360;
      const isFast = Shape.fast || nowt < Shape._fastUntil;
      if (Shape.busy) {
        if (isFast) Shape._pending = true;
        return;
      }
      if (nowt - Shape._at < (isFast ? 14 : 105)) return;
      Shape._at = nowt;
      sendMask(skyCssH || 0, isFast);
    }

    /** 由 main.js 在 R.draw() 后紧接调用：rAF 同帧更新轮廓 + 为天空旧区域垫底防黑影。 */
    Shape.onFrame = function (skyCssH) {
      const nowt = performance.now();
      if (Shape.fast) Shape._fastUntil = nowt + 360;
      const isFast = Shape.fast || nowt < Shape._fastUntil;
      if (isFast) {
        if (Shape.busy) Shape._pending = true;
        else { Shape._at = nowt; sendMask(skyCssH, true); }
      } else if (skyHasA) {
        // 刚离开高速模式：立刻发一帧精细 DIV=1 轮廓并清掉旧垫底
        if (!Shape.busy) { Shape._at = nowt; sendMask(skyCssH, false); }
        else Shape._pending = true;
      }
      // 宿主 Win32 Region 切换前的 ~5ms 窗口内，把旧天空像素以 destination-over 垫在当前画布背后
      if (B.ok && skyHasA && skyHApplied > 0 && Shape._appliedSeq < Shape._seq) {
        const cctx = canvas.getContext('2d');
        cctx.save();
        cctx.setTransform(1, 0, 0, 1, 0, 0);
        cctx.globalCompositeOperation = 'destination-over';
        cctx.drawImage(skyA, 0, 0, skyA.width, skyHApplied, 0, 0, skyA.width, skyHApplied);
        cctx.restore();
      }
    };

    Shape.now = () => { Shape._at = 0; tick(0); };
    timer = setInterval(() => tick(0), 60);
    return () => clearInterval(timer);
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
