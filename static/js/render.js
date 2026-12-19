/* render.js — Canvas 渲染：草地、田地、作物、团灵、特效。
 * 画面的 alpha 通道同时就是小窗的轮廓（透明处 = 桌面透出来），所以这里的每一笔都要想「会不会被当成实体」。 */
(function (G) {
  'use strict';
  const SN = (G.SN = G.SN || {});
  const R = (SN.R = {});
  const IMGS = {};
  const NAVY = '#2f3b57';

  R.dpr = 1; R.VW = 0; R.VH = 0; R.zoom = 1; R.oy = 0;
  R.fx = [];
  R.roomFx = [];
  R.prints = [];
  R.clouds = [];
  R.puddles = [];
  R.wDrops = [];
  R.fireflies = [];
  R.star = null;
  R._nextStarIn = 8;
  R._envKey = '';
  R._bubbles = null;
  R._lastHoverFx = 0;
  R.t = 0;
  R.toWorld = (sx, sy) => ({ x: sx / (R.zoom || 1), y: (sy - (R.oy || 0)) / (R.zoom || 1) });
  R.toScreen = (wx, wy) => ({ x: wx * (R.zoom || 1), y: (R.oy || 0) + wy * (R.zoom || 1) });

  // ------------------------------------------------------------ 素材
  R.load = function () {
    const keys = Object.keys(G.ATLAS || {});
    return Promise.all(keys.map((k) => new Promise((res) => {
      const im = new Image();
      im.onload = () => res();
      im.onerror = () => { console.warn('missing sprite', k); res(); };
      im.src = `assets/img/${k}.png?v=182`;
      IMGS[k] = im;
    })));
  };
  R.img = (k) => IMGS[k];

  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------ 初始化 / 尺寸
  R.init = function (canvas, S) {
    R.canvas = canvas; R.ctx = canvas.getContext('2d');
    R.S = S;
    R.resize();
    addEventListener('resize', R.resize);
    const r = mulberry(7);
    const cKinds = ['decor_cloud', 'decor_cloud_cat', 'decor_cloud', 'decor_cloud_rainbow', 'decor_cloud_cat', 'decor_cloud'];
    for (let i = 0; i < 6; i++) R.clouds.push({ x: r() * R.VW, y: 4 + r() * 28, s: 0.56 + r() * 0.44, v: 3 + r() * 5, k: cKinds[i % cKinds.length] });
  };

  R.hillY = (x) => SN.GROUND_TOP + 5 * Math.sin(x / 170 + 0.6) + 3 * Math.sin(x / 61 + 2.0) + 1.5 * Math.sin(x / 23);

  R.resize = function () {
    const dpr = Math.max(1, G.devicePixelRatio || 1);
    R.dpr = dpr; R.VW = Math.max(600, innerWidth); R.VH = Math.max(160, innerHeight);
    const c = R.canvas;
    c.width = Math.round(R.VW * dpr); c.height = Math.round(R.VH * dpr);
    // 窗口尺寸或场景缩放变了：用无损镜头缩放（方案 1）保护所有已有布局
    if (R.S) {
      const cam = SN.resizeViewport(R.S, R.VW, R.VH);
      R.zoom = cam.zoom; R.oy = cam.oy;
    } else {
      SN.setView(R.VW, R.VH);
      R.zoom = 1; R.oy = 0;
    }
    buildGround();
    if (SN.UI && SN.UI.applyScale) SN.UI.applyScale();
    if (SN.UI) SN.UI.dirty = true;
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 80);
  };

  function buildGround(env) {
    env = env || (R.S && SN.resolveEnv ? SN.resolveEnv(R.S) : { time: 'day', weather: 'clear' });
    R._envKey = `${env.time}_${env.weather}`;
    const W = (R.S && R.S.view) ? R.S.view.w : R.VW;
    const H = (R.S && R.S.view) ? R.S.view.h : R.VH;
    const dpr = Math.min(R.dpr, 4096 / Math.max(W, 1), 2048 / Math.max(H, 1));
    const g = document.createElement('canvas');
    g.width = Math.max(1, Math.round(W * dpr)); g.height = Math.max(1, Math.round(H * dpr));
    const c = g.getContext('2d');
    c.scale(dpr, dpr);
    const rnd = mulberry(1234);
    const isSnow = env.weather === 'snow';
    const isRain = env.weather === 'rain';
    const isMaple = env.weather === 'maple';
    const isRainbow = env.weather === 'rainbow';
    const isAurora = env.weather === 'aurora';
    const isDusk = env.time === 'dusk';
    const isNight = env.time === 'night';

    // 草地 / 雪地 / 金秋草地主体
    c.beginPath();
    c.moveTo(0, R.hillY(0));
    for (let x = 0; x <= W; x += 4) c.lineTo(x, R.hillY(x));
    c.lineTo(W, H + 4); c.lineTo(0, H + 4); c.closePath();
    const grd = c.createLinearGradient(0, SN.GROUND_TOP - 10, 0, H);
    if (isSnow) {
      if (isNight) { grd.addColorStop(0, '#c6dcf5'); grd.addColorStop(0.4, '#a8c6e8'); grd.addColorStop(1, '#8badcf'); }
      else if (isDusk) { grd.addColorStop(0, '#fff2ee'); grd.addColorStop(0.42, '#f2dde8'); grd.addColorStop(1, '#d8cbe6'); }
      else { grd.addColorStop(0, '#fafdff'); grd.addColorStop(0.38, '#e8f4ff'); grd.addColorStop(1, '#cde2fa'); }
    } else if (isMaple) {
      if (isNight) { grd.addColorStop(0, '#997a54'); grd.addColorStop(0.4, '#7d6044'); grd.addColorStop(1, '#634b38'); }
      else { grd.addColorStop(0, '#edd082'); grd.addColorStop(0.38, '#d9b56a'); grd.addColorStop(1, '#be9654'); }
    } else if (isRain) {
      if (isNight) { grd.addColorStop(0, '#5d8e7e'); grd.addColorStop(0.4, '#4c7970'); grd.addColorStop(1, '#3d6464'); }
      else if (isDusk) { grd.addColorStop(0, '#a6be7d'); grd.addColorStop(0.4, '#87a46e'); grd.addColorStop(1, '#6a8a63'); }
      else { grd.addColorStop(0, '#96d486'); grd.addColorStop(0.38, '#78be78'); grd.addColorStop(1, '#5ca36e'); }
    } else {
      if (isNight) { grd.addColorStop(0, '#6da587'); grd.addColorStop(0.38, '#588f79'); grd.addColorStop(1, '#44746a'); }
      else if (isDusk) { grd.addColorStop(0, '#cde085'); grd.addColorStop(0.38, '#b5c874'); grd.addColorStop(1, '#92ab68'); }
      else { grd.addColorStop(0, '#bdea8e'); grd.addColorStop(0.35, '#a3da7c'); grd.addColorStop(1, '#86c872'); }
    }
    c.fillStyle = grd; c.fill();
    c.save(); c.clip();

    // 优先使用无缝镜像平铺的手绘草地 / 飞雪 / 金秋贴图，质感彻底告别代码感！
    const gTex = isSnow ? IMGS.ground_snow : isMaple ? IMGS.ground_autumn : IMGS.ground_grass;
    if (gTex && gTex.complete && gTex.naturalWidth > 0) {
      const gh = Math.max(180, H - SN.GROUND_TOP + 24);
      const gw = Math.round(gh * (gTex.naturalWidth / gTex.naturalHeight));
      const gy = SN.GROUND_TOP - 14;
      for (let idx = 0, tx = 0; tx < W + gw; idx++, tx += gw) {
        c.save();
        if (idx % 2 === 1) { c.translate(tx + gw, gy); c.scale(-1, 1); c.drawImage(gTex, 0, 0, gw, gh); }
        else c.drawImage(gTex, tx, gy, gw, gh);
        c.restore();
      }
      if (isRain) { c.fillStyle = 'rgba(42, 108, 128, 0.24)'; c.fillRect(0, gy, W, gh + 20); }
      else if (env.weather === 'sakura') {
        for (let i = 0; i < W / 42; i++) {
          const px = rnd() * W, py = R.hillY(px) + 12 + rnd() * (H - SN.GROUND_TOP - 16);
          c.save(); c.translate(px, py); c.rotate(rnd() * 6.3);
          c.fillStyle = rnd() < 0.5 ? 'rgba(255,196,222,0.85)' : 'rgba(255,228,240,0.85)';
          c.beginPath(); c.ellipse(0, 0, 3.6, 1.9, 0, 0, 6.3); c.fill(); c.restore();
        }
      } else if (isRainbow) {
        // 雨后清新露珠微光
        for (let i = 0; i < W / 54; i++) {
          const px = rnd() * W, py = R.hillY(px) + 14 + rnd() * (H - SN.GROUND_TOP - 22);
          c.fillStyle = 'rgba(255,255,255,0.68)';
          c.beginPath(); c.arc(px, py, 1.8, 0, 6.3); c.fill();
        }
      } else if (isAurora) {
        const ag = c.createLinearGradient(0, gy, W, gy + gh);
        ag.addColorStop(0, 'rgba(72, 232, 206, 0.20)');
        ag.addColorStop(0.5, 'rgba(138, 126, 255, 0.22)');
        ag.addColorStop(1, 'rgba(255, 146, 224, 0.18)');
        c.fillStyle = ag; c.fillRect(0, gy, W, gh + 20);
      }
    } else {
      // 斑驳的地表纹理 / 柔软雪丘（手绘贴图未就绪时的矢量兜底）
      for (let i = 0; i < W / 6; i++) {
        const x = rnd() * W, y = SN.GROUND_TOP - 6 + rnd() * (H - SN.GROUND_TOP + 6);
        if (isSnow) {
          c.fillStyle = rnd() < 0.55 ? 'rgba(255,255,255,0.58)' : 'rgba(130,174,226,0.16)';
          c.beginPath(); c.ellipse(x, y, 16 + rnd() * 34, 4 + rnd() * 9, 0, 0, 6.3); c.fill();
        } else {
          c.fillStyle = rnd() < 0.5 ? (isNight ? 'rgba(210,245,255,0.08)' : 'rgba(255,255,210,0.16)') : 'rgba(30,95,65,0.12)';
          c.beginPath(); c.ellipse(x, y, 10 + rnd() * 26, 3 + rnd() * 7, 0, 0, 6.3); c.fill();
        }
      }
      for (let i = 0; i < W / 14; i++) {
        const x = rnd() * W, y = R.hillY(x) + 10 + rnd() * (H - SN.GROUND_TOP);
        if (isSnow) {
          if (rnd() < 0.45) {
            c.strokeStyle = 'rgba(138,180,224,0.45)'; c.lineWidth = 1.5; c.lineCap = 'round';
            c.beginPath(); c.arc(x, y, 6 + rnd() * 5, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
          }
        } else {
          c.strokeStyle = isNight ? 'rgba(34,82,72,0.55)' : 'rgba(60,140,80,0.55)'; c.lineWidth = 1.6; c.lineCap = 'round';
          c.beginPath();
          c.moveTo(x - 3, y); c.lineTo(x - 4.5, y - 5);
          c.moveTo(x, y); c.lineTo(x, y - 7);
          c.moveTo(x + 3, y); c.lineTo(x + 4.5, y - 5);
          c.stroke();
        }
      }
      const cols = isSnow ? ['#ffffff', '#dff2ff', '#ffe8f4'] : env.weather === 'sakura' ? ['#ffc4dc', '#ffe2ee', '#ffffff', '#ffd0e6'] : ['#ffd6e0', '#ffffff', '#fff2a8', '#d9ecff'];
      for (let i = 0; i < W / 60; i++) {
        const x = rnd() * W, y = R.hillY(x) + 18 + rnd() * (H - SN.GROUND_TOP - 24);
        if (isSnow) {
          c.fillStyle = cols[(rnd() * cols.length) | 0];
          c.beginPath(); c.arc(x, y, 2.2, 0, 6.3); c.fill();
        } else {
          c.fillStyle = cols[(rnd() * cols.length) | 0];
          for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.256) * 3, y + Math.sin(k * 1.256) * 3, 2.1, 0, 6.3); c.fill(); }
          c.fillStyle = '#ffcf5a'; c.beginPath(); c.arc(x, y, 1.8, 0, 6.3); c.fill();
        }
      }
    }
    // 雨天专属：地面反光小水坑（记录位置，让雨滴落进去荡起真实波纹！）
    R.puddles = [];
    if (isRain) {
      const pRnd = mulberry(7788);
      const count = Math.max(4, Math.min(8, Math.round(W / 240)));
      for (let i = 0; i < count; i++) {
        const px = 70 + (i + 0.2 + pRnd() * 0.6) * ((W - SN.TAB_W - 140) / count);
        const py = R.hillY(px) + 26 + pRnd() * Math.max(24, H - SN.GROUND_TOP - 54);
        const rx = 20 + pRnd() * 18, ry = 6 + pRnd() * 4.5;
        R.puddles.push({ x: px, y: py, rx, ry });
        const pg = c.createLinearGradient(px, py - ry, px, py + ry);
        if (isNight) { pg.addColorStop(0, 'rgba(130,192,245,0.48)'); pg.addColorStop(1, 'rgba(72,118,168,0.42)'); }
        else if (isDusk) { pg.addColorStop(0, 'rgba(255,214,178,0.52)'); pg.addColorStop(1, 'rgba(148,186,225,0.45)'); }
        else { pg.addColorStop(0, 'rgba(186,232,255,0.62)'); pg.addColorStop(1, 'rgba(116,184,235,0.48)'); }
        c.fillStyle = pg;
        c.beginPath(); c.ellipse(px, py, rx, ry, 0, 0, 6.3); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.45)'; c.lineWidth = 1.2;
        c.beginPath(); c.ellipse(px - rx * 0.16, py - ry * 0.25, rx * 0.45, ry * 0.32, 0, 0, 6.3); c.stroke();
      }
    }
    // 昼夜柔和氛围色调（限制在草地 clip 内部，绝不污染透明天空）
    if (isDusk) {
      const dg = c.createLinearGradient(0, SN.GROUND_TOP, 0, H);
      dg.addColorStop(0, 'rgba(255, 166, 114, 0.16)'); dg.addColorStop(1, 'rgba(186, 112, 168, 0.08)');
      c.fillStyle = dg; c.fillRect(0, SN.GROUND_TOP - 20, W, H);
    } else if (isNight) {
      const ng = c.createLinearGradient(0, SN.GROUND_TOP, 0, H);
      ng.addColorStop(0, 'rgba(32, 48, 108, 0.22)'); ng.addColorStop(1, 'rgba(18, 28, 72, 0.26)');
      c.fillStyle = ng; c.fillRect(0, SN.GROUND_TOP - 20, W, H);
    }
    c.restore();

    // 上沿描边 + 高光（下雪时自动铺上厚厚的奶油积雪滚边！）
    c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, R.hillY(0));
    for (let x = 0; x <= W; x += 4) c.lineTo(x, R.hillY(x));
    c.strokeStyle = isSnow ? '#5c7ea8' : isMaple ? '#7a4d2c' : isAurora ? '#3c5385' : NAVY; c.lineWidth = 3.4; c.stroke();
    c.beginPath(); c.moveTo(0, R.hillY(0) + 3.5);
    for (let x = 0; x <= W; x += 4) c.lineTo(x, R.hillY(x) + 3.5);
    c.strokeStyle = isSnow ? 'rgba(255,255,255,0.95)' : isMaple ? 'rgba(255,236,174,0.82)' : isAurora ? 'rgba(136,245,232,0.78)' : (isNight ? 'rgba(186,232,255,0.45)' : 'rgba(235,255,200,0.75)');
    c.lineWidth = isSnow ? 4.2 : 2.2; c.stroke();
    R.ground = g;
  }
  R.rebuildGround = () => buildGround();

  // ------------------------------------------------------------ 绘制小工具
  function spr(k, x, y, o) {
    const im = IMGS[k], a = G.ATLAS[k];
    if (!im || !a) return;
    const ctx = R.ctx;
    o = o || {};
    const sx = (o.sx || o.s || 1), sy = (o.sy || o.s || 1);
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.filter) ctx.filter = o.filter;
    ctx.translate(x, y);
    const pv = o.pivot || 0;                       // 旋转 / 挤压的中心：脚底向上 pivot 像素（滚动的毛球要绕身体中心转）
    if (pv) ctx.translate(0, -pv);
    if (o.rot) ctx.rotate(o.rot);
    ctx.scale(sx, sy);
    ctx.drawImage(im, -a.ax, -a.ay + pv / sy, a.w, a.h);
    ctx.restore();
  }
  R.spr = spr;

  function pill(text, x, y, o) {
    const ctx = R.ctx; o = o || {};
    ctx.save();
    ctx.font = `bold ${o.size || 13}px "Microsoft YaHei UI","Microsoft YaHei",sans-serif`;
    const tw = ctx.measureText(text).width, ic = o.icon ? 18 : 0, w = tw + 16 + ic, h = (o.size || 13) + 10;
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.fillStyle = o.bg || '#ffffff'; ctx.strokeStyle = NAVY; ctx.lineWidth = 2;
    rr(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
    if (o.icon) spr(o.icon, x - w / 2 + 14, y + 8, { s: 0.34, alpha: o.alpha });
    ctx.fillStyle = o.color || NAVY; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x - w / 2 + 8 + ic, y + 1);
    ctx.restore();
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function heart(ctx, x, y, s, col) {
    ctx.fillStyle = col; ctx.strokeStyle = NAVY; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x - s, y - s * 0.4, x - s * 0.4, y - s, x, y - s * 0.35);
    ctx.bezierCurveTo(x + s * 0.4, y - s, x + s, y - s * 0.4, x, y + s * 0.35);
    ctx.fill(); ctx.stroke();
  }
  function drop(ctx, x, y, s) {
    ctx.fillStyle = '#8fd0ff'; ctx.strokeStyle = '#3a78b8'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x, y - s * 1.4);
    ctx.bezierCurveTo(x + s, y - s * 0.2, x + s, y + s, x, y + s);
    ctx.bezierCurveTo(x - s, y + s, x - s, y - s * 0.2, x, y - s * 1.4);
    ctx.fill(); ctx.stroke();
  }

  // ------------------------------------------------------------ 几何
  R.itemRect = function (it) {
    const a = G.ATLAS[SN.spriteKey(it)] || { w: 40, h: 40, ax: 20, ay: 40 };
    return { x0: it.x - a.ax, y0: it.y - a.ay, x1: it.x - a.ax + a.w, y1: it.y - a.ay + a.h };
  };
  R.dangoRect = function (d) {
    const a = G.ATLAS[dangoKey(d)] || { w: 70, h: 62, ax: 35, ay: 62 };
    const y = d.y - (d.z || 0);
    return { x0: d.x - a.ax, y0: y - a.ay, x1: d.x - a.ax + a.w, y1: y - a.ay + a.h };
  };
  const cropAnchor = (it) => ({ x: it.x, y: it.y - (G.ATLAS[`plot_${it.k}_dry`]?.h || 90) * 0.28 });

  // ------------------------------------------------------------ 团灵表情
  // 角色素材缺哪个表情，就退到最接近的那个（职业团灵的互动表情是后补的一套）
  const FALLBACK = { held_lazy: 'idle', held_happy: 'happy', held_scared: 'idle', fly_joy: 'happy', fly_dizzy: 'fly_joy', bonk: 'idle',
    dazed: 'bonk', pet_shy: 'happy', pet_bliss: 'happy', love: 'happy', surprised: 'happy', excited: 'happy', proud: 'happy', sad: 'idle', neutral: 'idle' };
  function dangoKey(d) {
    const role = SN.ROLES[d.role], plain = role.sprite === 'plain', P = SN.PERS[d.pers] || SN.PERS.cheer;
    let e;
    if (d.st === 'held') e = P.held;
    else if (d.st === 'fly') e = d.bonkT > 0 ? 'bonk' : P.fly;
    else if (d.st === 'dazed') e = 'dazed';
    else if (d.bonkT > 0) e = 'bonk';
    else if (d.emo) e = d.emo;
    else if (d.st === 'work') e = 'working';
    else if (d.st === 'cheer') e = 'happy';
    else if (d.idleFor > P.sleepAfter && d.st === 'idle') e = 'sleepy';
    else e = 'idle';
    const mk = (x) => (plain ? `dango_plain_${x === 'idle' ? 'neutral' : x}` : `dango_${role.sprite}_${x}`);
    if (G.ATLAS[mk(e)]) return mk(e);
    const fb = FALLBACK[e] || 'idle';
    if (G.ATLAS[mk(fb)]) return mk(fb);
    return mk('idle');
  }
  R.dangoKey = dangoKey;

  // ------------------------------------------------------------ 特效
  R.spawn = function (e, S) {
    const fx = R.fx;
    const P = e.plot;
    const px = P ? P.x : 0, py = P ? P.y : 0;
    if (e.type === 'water') {
      for (let i = 0; i < 9; i++) fx.push({ k: 'drop', x: px - 16 + Math.random() * 32, y: py - 84 - Math.random() * 18, vy: 60 + Math.random() * 60, ttl: 0.9 + Math.random() * 0.3, t: 0 });
    } else if (e.type === 'sow') {
      for (let i = 0; i < 7; i++) fx.push({ k: 'dust', x: px + (Math.random() * 40 - 20), y: py - 24, vx: Math.random() * 60 - 30, vy: -30 - Math.random() * 40, ttl: 0.6, t: 0 });
    } else if (e.type === 'fert') {
      for (let i = 0; i < 8; i++) fx.push({ k: 'spark', x: px + (Math.random() * 50 - 25), y: py - 28 - Math.random() * 28, vx: 0, vy: -26, ttl: 1.1, t: 0, s: 0.18 + Math.random() * 0.12 });
    } else if (e.type === 'harvest') {
      const big = e.variant !== 'normal';
      fx.push({ k: 'text', x: px, y: py - 72, vy: -34, ttl: big ? 2.2 : 1.4, t: 0, text: `+${e.value}`, icon: 'icon_coin', bg: big ? '#fff3b0' : '#ffffff' });
      if (e.star) fx.push({ k: 'text', x: px, y: py - 92, vy: -30, ttl: 2.2, t: 0, text: `+${e.star}`, icon: 'icon_stardust', bg: '#e8f6ff' });
      const n = big ? 22 : 7;
      for (let i = 0; i < n; i++) fx.push({ k: 'spark', x: px + (Math.random() * 64 - 32), y: py - 42 - Math.random() * 36, vx: Math.random() * 80 - 40, vy: -40 - Math.random() * 40, ttl: 1.1 + Math.random() * 0.6, t: 0, s: 0.2 + Math.random() * 0.2 });
    } else if (e.type === 'ripe' && e.variant !== 'normal') {
      for (let i = 0; i < 18; i++) fx.push({ k: 'spark', x: px + (Math.random() * 56 - 28), y: py - 36 - Math.random() * 50, vx: 0, vy: -20, ttl: 1.6, t: 0, s: 0.2 + Math.random() * 0.2 });
    } else if (e.type === 'grab' && e.dango) {
      for (let i = 0; i < 5; i++) fx.push({ k: 'spark', x: e.dango.x + (Math.random() * 40 - 20), y: e.dango.y - 30 - Math.random() * 30, vx: 0, vy: -20, ttl: 0.6, t: 0, s: 0.16 });
    } else if (e.type === 'bonk' && e.dango) {
      const d = e.dango, zy = d.y - (d.z || 0) - 28;
      for (let i = 0; i < 7; i++) fx.push({ k: 'spark', x: d.x + (Math.random() * 30 - 15), y: zy + (Math.random() * 24 - 12), vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, ttl: 0.5, t: 0, s: 0.2 });
      fx.push({ k: 'text', x: d.x, y: zy - 34, vy: -22, ttl: 0.7, t: 0, text: ['Duang!', '咚！', 'Boing!', 'Pang!'][(Math.random() * 4) | 0], bg: '#fff3b0' });
    } else if ((e.type === 'bounce' || e.type === 'land') && e.dango) {
      const d = e.dango, n = e.type === 'land' ? 6 : 3;
      for (let i = 0; i < n; i++) fx.push({ k: 'dust', x: d.x + (Math.random() * 30 - 15), y: d.y - 3, vx: (Math.random() - 0.5) * 90, vy: -10 - Math.random() * 30, ttl: 0.5, t: 0 });
      if (e.type === 'land' && e.hard) for (let i = 0; i < 4; i++) fx.push({ k: 'spark', x: d.x + (Math.random() * 34 - 17), y: d.y - 56 - Math.random() * 10, vx: 0, vy: -8, ttl: 1.0, t: 0, s: 0.16 });
    } else if (e.type === 'cast' && e.pond) {
      const C = pondCenter(e.pond);
      for (let i = 0; i < 6; i++) fx.push({ k: 'drop', x: C.x - 8 + Math.random() * 16, y: C.y - 4, vy: -90 - Math.random() * 60, ttl: 0.7, t: 0 });
    } else if (e.type === 'bite' && e.pond) {
      const C = pondCenter(e.pond);
      for (let i = 0; i < 5; i++) fx.push({ k: 'drop', x: C.x - 8 + Math.random() * 16, y: C.y, vy: -110, ttl: 0.6, t: 0 });
    } else if (e.type === 'catch' && e.pond) {
      const C = pondCenter(e.pond), big = e.variant !== 'normal' || e.fish === 'koi' || e.isUr;
      for (let i = 0; i < (e.isUr ? 26 : big ? 16 : 9); i++) fx.push({ k: 'drop', x: C.x - 12 + Math.random() * 24, y: C.y, vx: Math.random() * 80 - 40, vy: -150 - Math.random() * 90, ttl: 0.9, t: 0 });
      const label = e.isUr ? `✨UR ${SN.FISH[e.fish].name} +${e.value}` : `+${e.value}`;
      fx.push({ k: 'text', x: C.x, y: C.y - 46, vy: -26, ttl: e.isUr ? 3.2 : big ? 2.4 : 1.6, t: 0, text: label, icon: SN.FISH[e.fish].ico, bg: e.isUr ? '#ffe0f6' : big ? '#fff3b0' : '#ffffff' });
      if (e.star) fx.push({ k: 'text', x: C.x, y: C.y - 70, vy: -24, ttl: 2.2, t: 0, text: `+${e.star}`, icon: 'icon_stardust', bg: '#e8f6ff' });
      if (big) for (let i = 0; i < (e.isUr ? 28 : 14); i++) fx.push({ k: 'spark', x: C.x + (Math.random() * 72 - 36), y: C.y - 20 - Math.random() * 48, vx: (Math.random() - 0.5) * 60, vy: -24 - Math.random() * 28, ttl: 1.5, t: 0, s: 0.22 + Math.random() * 0.16 });
    } else if (e.type === 'ur_crop' && e.def) {
      const x = e.plot ? e.plot.x : 300, y = e.plot ? e.plot.y : 220;
      fx.push({ k: 'text', x, y: y - 92, vy: -24, ttl: 3.4, t: 0, text: `✨UR ${e.def.name} +${e.value}`, icon: e.def.ico, bg: '#ffe0f6' });
      fx.push({ k: 'text', x, y: y - 116, vy: -22, ttl: 2.6, t: 0, text: `+${e.star}`, icon: 'icon_stardust', bg: '#e8f6ff' });
      for (let i = 0; i < 30; i++) fx.push({ k: i % 3 === 0 ? 'petal' : 'spark', x: x + (Math.random() * 76 - 38), y: y - 34 - Math.random() * 44, vx: (Math.random() - 0.5) * 110, vy: -45 - Math.random() * 65, ttl: 1.5 + Math.random() * 0.6, t: 0, s: 0.24 + Math.random() * 0.18, r: Math.random() * 6 });
    } else if (e.type === 'poke_figurine' && e.item) {
      for (let i = 0; i < 7; i++) fx.push({ k: i % 2 ? 'heart' : 'spark', x: e.item.x + (Math.random() * 42 - 21), y: e.item.y - 44 - Math.random() * 28, vx: (Math.random() - 0.5) * 32, vy: -28 - Math.random() * 22, ttl: 1.2, t: 0, s: 0.18 });
    } else if (e.type === 'poke_decor' && e.item) {
      for (let i = 0; i < 9; i++) fx.push({ k: i % 3 === 0 ? 'petal' : 'spark', x: e.item.x + (Math.random() * 54 - 27), y: e.item.y - 44 - Math.random() * 34, vx: (Math.random() - 0.5) * 44, vy: -28 - Math.random() * 26, ttl: 1.15, t: 0, s: 0.18 + Math.random() * 0.1, r: Math.random() * 6 });
    } else if (e.type === 'fishmiss' && e.pond) {
      const C = pondCenter(e.pond);
      fx.push({ k: 'text', x: C.x, y: C.y - 40, vy: -20, ttl: 1.3, t: 0, text: e.early ? '太急了，鱼吓跑啦' : '鱼跑掉了…', bg: '#ffffff' });
    } else if (e.type === 'pet' && e.dango) {
      const d = e.dango;
      if (d.inHouse) {
        for (let i = 0; i < (e.n || 4); i++) R.roomFx.push({ k: 'heart', x: d.rx + (Math.random() * 34 - 17), y: d.ry - 34, vy: -26 - Math.random() * 18, vx: Math.random() * 14 - 7, ttl: 1.1, t: 0 });
      } else {
        for (let i = 0; i < (e.n || 4); i++) fx.push({ k: 'heart', x: d.x + (Math.random() * 40 - 20), y: d.y - 44, vy: -30 - Math.random() * 20, vx: Math.random() * 16 - 8, ttl: 1.1 + Math.random() * 0.4, t: 0 });
      }
    } else if (e.type === 'feed' && e.dango && e.dish) {
      const d = e.dango, list = d.inHouse ? R.roomFx : fx;
      const bx = d.inHouse ? d.rx : d.x, by = d.inHouse ? d.ry : d.y;
      for (let i = 0; i < 6; i++) list.push({ k: 'heart', x: bx + (Math.random() * 36 - 18), y: by - 36, vy: -28 - Math.random() * 16, vx: Math.random() * 18 - 9, ttl: 1.2, t: 0 });
      list.push({ k: 'text', x: bx, y: by - 54, vy: -22, ttl: 1.7, t: 0, text: `活力×${e.dish.speedMul}`, icon: e.dish.ico, bg: '#fff4d6' });
    } else if (e.type === 'room_place' && e.item) {
      for (let i = 0; i < 8; i++) R.roomFx.push({ k: 'spark', x: e.item.x + (Math.random() * 44 - 22), y: e.item.y - 16 - Math.random() * 26, vx: Math.random() * 30 - 15, vy: -20 - Math.random() * 20, ttl: 0.9, t: 0, s: 0.18 });
    } else if (e.type === 'poke_room_furn' && e.item) {
      const ix = e.item.x, iy = e.item.y - 26, fk = e.fxKind || 'spark';
      if (fk === 'note') {
        const syms = ['♪', '♫', '♬'];
        for (let i = 0; i < 5; i++) R.roomFx.push({ k: 'note', sym: syms[i % 3], x: ix + (Math.random() * 44 - 22), y: iy - 8 - Math.random() * 16, vx: (Math.random() - 0.5) * 26, vy: -24 - Math.random() * 18, ttl: 1.35 + Math.random() * 0.3, t: 0 });
      } else if (fk === 'ember') {
        for (let i = 0; i < 12; i++) R.roomFx.push({ k: 'ember', x: ix + (Math.random() * 32 - 16), y: iy + 4, vx: (Math.random() - 0.5) * 34, vy: -28 - Math.random() * 36, ttl: 0.9 + Math.random() * 0.4, t: 0, s: 2.2 + Math.random() * 2 });
      } else if (fk === 'snow') {
        for (let i = 0; i < 14; i++) R.roomFx.push({ k: 'snowpuff', x: ix + (Math.random() * 42 - 21), y: iy - 12 + (Math.random() * 22 - 11), vx: (Math.random() - 0.5) * 42, vy: -18 - Math.random() * 26, ttl: 1.15 + Math.random() * 0.35, t: 0, s: 2.3 + Math.random() * 1.8 });
      } else if (fk === 'petal') {
        for (let i = 0; i < 12; i++) R.roomFx.push({ k: 'petal', x: ix + (Math.random() * 54 - 27), y: iy - 22 + (Math.random() * 24 - 12), vx: (Math.random() - 0.5) * 36, vy: 8 + Math.random() * 18, ttl: 1.4 + Math.random() * 0.4, t: 0, r: Math.random() * 6 });
      } else if (fk === 'drop') {
        for (let i = 0; i < 10; i++) R.roomFx.push({ k: 'drop', x: ix + (Math.random() * 32 - 16), y: iy - 6, vx: (Math.random() - 0.5) * 56, vy: -85 - Math.random() * 50, ttl: 0.75 + Math.random() * 0.25, t: 0 });
      } else if (fk === 'heart') {
        for (let i = 0; i < 6; i++) R.roomFx.push({ k: 'heart', x: ix + (Math.random() * 38 - 19), y: iy - 8, vx: (Math.random() - 0.5) * 20, vy: -26 - Math.random() * 18, ttl: 1.15 + Math.random() * 0.3, t: 0 });
      } else {
        for (let i = 0; i < 9; i++) R.roomFx.push({ k: 'spark', x: ix + (Math.random() * 48 - 24), y: iy - 10 + (Math.random() * 26 - 13), vx: (Math.random() - 0.5) * 36, vy: -24 - Math.random() * 22, ttl: 1.0, t: 0, s: 0.18 + Math.random() * 0.1 });
      }
    } else if (e.type === 'equip' && e.dango) {
      const d = e.dango;
      for (let i = 0; i < 8; i++) fx.push({ k: 'spark', x: d.x + (Math.random() * 48 - 24), y: d.y - 12 - Math.random() * 44, vx: Math.random() * 40 - 20, vy: -25 - Math.random() * 25, ttl: 0.9, t: 0, s: 0.18 + Math.random() * 0.14 });
    } else if (e.type === 'gacha_dango' && e.dango) {
      const d = e.dango, n = e.rarity === 'SSR' ? 28 : e.rarity === 'SR' ? 16 : 8;
      for (let i = 0; i < n; i++) fx.push({ k: e.dango.coat === 'sakura' && i % 2 ? 'petal' : 'spark', x: d.x + (Math.random() * 70 - 35), y: d.y - 10 - Math.random() * 54, vx: Math.random() * 90 - 45, vy: -40 - Math.random() * 55, ttl: 1.3 + Math.random() * 0.6, t: 0, s: 0.22 + Math.random() * 0.18, r: Math.random() * 6 });
    } else if (e.type === 'wish') {
      const sx = e.x || (R.S && R.S.view ? R.S.view.w * 0.45 : 420), sy = e.y || (SN.GROUND_TOP - 24);
      fx.push({ k: 'text', x: sx, y: sy - 6, vy: -24, ttl: 2.8, t: 0, text: `🌠 许愿成功 +${e.stardust}✦ +${e.coins}🪙`, bg: '#fff5cf' });
      for (let i = 0; i < 24; i++) fx.push({ k: 'spark', x: sx + (Math.random() * 60 - 30), y: sy + (Math.random() * 40 - 20), vx: (Math.random() - 0.5) * 140, vy: (Math.random() - 0.5) * 120, ttl: 1.2 + Math.random() * 0.5, t: 0, s: 0.22 + Math.random() * 0.16 });
    } else if (e.type === 'tv_reward') {
      const tx = (R.S && R.S.tv && R.S.tv.x) || 400;
      const ty = (R.S && R.S.view ? R.S.view.h - 72 : 210);
      fx.push({ k: 'text', x: tx, y: ty, vy: -22, ttl: 3.0, t: 0, text: `🍿 一起看奖励 +${e.stardust}✦ +${e.coins}🪙`, bg: '#fff3d6' });
      for (let i = 0; i < 16; i++) fx.push({ k: 'spark', x: tx + (Math.random() * 90 - 45), y: ty + 16, vx: (Math.random() - 0.5) * 80, vy: -30 - Math.random() * 50, ttl: 1.3, t: 0, s: 0.2 });
    } else if (e.type === 'catch_bug' && e.bug && e.def) {
      const bx = e.bug.x, by = e.bug.y, isUr = e.def.rarity === 'UR', isSr = e.def.rarity === 'SR';
      const label = isUr ? `✨UR ${e.def.name} +${e.value}` : `${e.def.name} +${e.value}`;
      fx.push({ k: 'text', x: bx, y: by - 22, vy: -26, ttl: isUr ? 3.2 : 1.9, t: 0, text: label, icon: e.def.ico, bg: isUr ? '#ffe0f6' : isSr ? '#fff3b0' : '#ffffff' });
      if (e.star) fx.push({ k: 'text', x: bx, y: by - 46, vy: -24, ttl: 2.3, t: 0, text: `+${e.star}`, icon: 'icon_stardust', bg: '#e8f6ff' });
      const n = isUr ? 26 : isSr ? 14 : 8;
      for (let i = 0; i < n; i++) fx.push({ k: i % 3 === 0 ? 'petal' : 'spark', x: bx + (Math.random() * 44 - 22), y: by + (Math.random() * 28 - 14), vx: (Math.random() - 0.5) * 110, vy: -30 - Math.random() * 60, ttl: 1.1 + Math.random() * 0.5, t: 0, s: 0.18 + Math.random() * 0.16, r: Math.random() * 6 });
    } else if (e.type === 'exp_claim') {
      const bp = R.balloonPos(R.S);
      fx.push({ k: 'text', x: bp.x, y: bp.y - 36, vy: -22, ttl: 3.0, t: 0, text: `🎁 探险归来 +${e.coins}🪙 +${e.star}✦`, icon: 'prop_chest', bg: '#fff3c4' });
      if (e.newRelic && e.newRelic.relic) fx.push({ k: 'text', x: bp.x, y: bp.y - 62, vy: -20, ttl: 3.4, t: 0, text: `✨ 新珍宝：${e.newRelic.relic.name}`, icon: 'prop_bottle', bg: '#ffe6f7' });
      for (let i = 0; i < 24; i++) fx.push({ k: 'spark', x: bp.x + (Math.random() * 76 - 38), y: bp.y - 20 + (Math.random() * 44 - 22), vx: (Math.random() - 0.5) * 120, vy: -20 - Math.random() * 75, ttl: 1.3 + Math.random() * 0.5, t: 0, s: 0.2 + Math.random() * 0.16 });
    } else if (e.type === 'text') {
      fx.push({ k: 'text', x: e.x, y: e.y, vy: -26, ttl: e.ttl || 1.6, t: 0, text: e.text, icon: e.icon, bg: e.bg });
    }
  };

  /** 鼠标轻轻划过草地时生成细腻交互粒子（晴天小花星光 / 雨天水波纹 / 雪天雪花尘） */
  R.spawnGrassTouch = function (wx, wy) {
    if (!R.S || wy < R.hillY(wx) + 4) return;
    const env = SN.resolveEnv ? SN.resolveEnv(R.S) : { time: 'day', weather: 'clear' };
    if (env.weather === 'rain') {
      R.fx.push({ k: 'ripple', x: wx, y: wy, maxR: 15 + Math.random() * 8, ttl: 0.75, t: 0 });
    } else if (env.weather === 'snow') {
      for (let i = 0; i < 2; i++) R.fx.push({ k: 'snowpuff', x: wx + (Math.random() * 10 - 5), y: wy, vx: (Math.random() - 0.5) * 28, vy: -14 - Math.random() * 18, ttl: 0.85, t: 0, s: 2.2 + Math.random() * 1.8 });
    } else {
      R.fx.push({ k: Math.random() < 0.55 ? 'petal' : 'spark', x: wx + (Math.random() * 12 - 6), y: wy - 2, vx: (Math.random() - 0.5) * 22, vy: -16 - Math.random() * 14, ttl: 0.9, t: 0, s: 0.14, r: Math.random() * 6 });
    }
  };

  /** 检测鼠标是否点中夜空划过的许愿流星 */
  R.hitStar = function (wx, wy) {
    const st = R.star;
    if (!st || st.wished) return false;
    return Math.hypot(wx - st.x, wy - st.y) <= 28;
  };

  /** 检测鼠标是否点中草地飞舞的灵蝶 */
  R.hitBug = function (S, wx, wy) {
    if (!S || !Array.isArray(S.bugs) || !S.bugs.length) return null;
    for (let i = S.bugs.length - 1; i >= 0; i--) {
      const b = S.bugs[i];
      if (Math.hypot(wx - b.x, wy - (b.y - 12)) <= 26) return b;
    }
    return null;
  };

  /** 星海热气球在天空中的悬浮坐标 */
  R.balloonPos = function (S) {
    const WW = (S && S.view) ? S.view.w : (R.VW || 1200);
    const x = Math.max(180, Math.min(WW - SN.TAB_W - 108, Math.round((WW - SN.TAB_W) * 0.72)));
    const y = Math.max(84, SN.GROUND_TOP - 2) + Math.sin(R.t * 1.7) * 4;
    return { x, y };
  };

  /** 星海旅商猫小货车来访时的草地坐标与点击判定 */
  R.merchantPos = function (S) {
    const WW = (S && S.view) ? S.view.w : (R.VW || 1200);
    const WH = (S && S.view) ? S.view.h : (R.VH || 300);
    const xMax = Math.max(300, WW - SN.TAB_W - 380);
    return { x: Math.max(240, Math.min(xMax, Math.round((WW - SN.TAB_W) * 0.72))), y: Math.max(SN.GROUND_TOP + 54, Math.min(WH - 14, SN.GROUND_TOP + 82)) };
  };
  R.hitMerchant = function (S, wx, wy) {
    if (!S || !SN.merchantActive || !SN.merchantActive(S)) return false;
    const mp = R.merchantPos(S);
    return Math.abs(wx - mp.x) <= 52 && wy >= mp.y - 84 && wy <= mp.y + 8;
  };

  /** 检测鼠标是否点中天空中的探险热气球 */
  R.hitBalloon = function (S, wx, wy) {
    if (!S || !S.expedition) return false;
    const bp = R.balloonPos(S);
    return Math.abs(wx - bp.x) <= 46 && wy >= bp.y - 84 && wy <= bp.y + 10;
  };

  R.update = function (dt) {
    R.t += dt;
    if (R.S) for (const d of R.S.dangos) {
      // 头饰 / 小挂件的二次弹性微晃：甩飞或拎着晃时略滞后于本体，落地弹一下
      let tgt = 0;
      if (d.st === 'fly') tgt = Math.max(-0.32, Math.min(0.32, -(d.spin || 0) * 0.05));
      else if (d.st === 'held' && d.samples && d.samples.length > 1) {
        const vx = d.samples[d.samples.length - 1].x - d.samples[0].x;
        tgt = Math.max(-0.26, Math.min(0.26, -vx / 140));
      }
      d.accLag = (d.accLag || 0) + (tgt - (d.accLag || 0)) * Math.min(1, dt * 14);
      if (d.st === 'fly' && Math.hypot(d.vx, d.vz) > 260 && Math.random() < 0.8) R.fx.push({ k: 'spark', x: d.x + (Math.random() * 16 - 8), y: d.y - (d.z || 0) - 22 + (Math.random() * 16 - 8), vx: 0, vy: 0, ttl: 0.45, t: 0, s: 0.14 });
      // SR 稀有花色 / SSR 悠怡猫猫 / 料理活力 Buff 的环境微粒
      if (d.inHouse) {
        if (d.rSt === 'nap' && Math.random() < dt * 0.9) R.roomFx.push({ k: 'zzz', x: d.rx + 12, y: d.ry - 38, vx: 6, vy: -14, ttl: 1.4, t: 0 });
        continue;
      }
      if ((d.coat === 'sakura' || d.role === 'calico' || d.role === 'ragdoll' || d.role === 'sakuracat') && Math.random() < dt * (d.coat === 'sakura' ? 1.4 : 0.85)) {
        R.fx.push({ k: 'petal', x: d.x + (Math.random() * 34 - 17), y: d.y - (d.z || 0) - 34 - Math.random() * 10, vx: 10 + Math.random() * 12, vy: 12 + Math.random() * 10, ttl: 1.5, t: 0, r: Math.random() * 6 });
      } else if ((d.coat === 'starry' || d.role === 'yui' || d.role === 'royal' || d.role === 'yuicat' || d.role === 'gemini' || d.role === 'tuxedo' || d.role === 'tabby' || d.role === 'siamese' || d.role === 'british') && Math.random() < dt * (d.role === 'yui' || d.role === 'royal' || d.role === 'yuicat' || d.role === 'gemini' ? 2.2 : 0.9)) {
        R.fx.push({ k: 'spark', x: d.x + (Math.random() * 38 - 19), y: d.y - (d.z || 0) - 10 - Math.random() * 38, vx: 0, vy: -10, ttl: 0.9, t: 0, s: 0.13 + Math.random() * 0.08 });
      } else if (d.buff && Math.random() < dt * 1.5) {
        R.fx.push({ k: 'spark', x: d.x + (Math.random() * 32 - 16), y: d.y - (d.z || 0) - 16 - Math.random() * 28, vx: 0, vy: -14, ttl: 0.8, t: 0, s: 0.14 });
      }
    }
    const cloudMax = ((R.S && R.S.view) ? R.S.view.w : R.VW) - SN.TAB_W + 80;
    const worldW = (R.S && R.S.view) ? R.S.view.w : R.VW;
    const worldH = (R.S && R.S.view) ? R.S.view.h : R.VH;
    for (const c of R.clouds) { c.x += c.v * dt; if (c.x > cloudMax) c.x = -160; }

    // 昼夜与天气环境粒子更新（雪花 / 雨丝+水坑波纹 / 樱花瓣 / 夜晚萤火虫 + 许愿流星！）
    if (R.S && SN.resolveEnv) {
      const env = SN.resolveEnv(R.S);
      const ek = `${env.time}_${env.weather}`;
      if (ek !== R._envKey) {
        buildGround(env);
        R.wDrops = [];
        R.prints = [];
        if (env.time === 'night' || env.weather === 'aurora') R._nextStarIn = Math.min(R._nextStarIn, 4);
        if (SN.SFX && SN.SFX.syncAmbient) SN.SFX.syncAmbient(R.S, env);
      }
      // 团灵生活细节：走路留雪地小爪印 / 雨天脚边水波 + 冬日呼出温暖小白雾！
      for (const d of R.S.dangos) {
        if (d.inHouse || d.st === 'held' || d.st === 'fly') continue;
        const moving = d.st === 'walk' || d.st === 'wander' || d.st === 'go_home' || d.st === 'go_watch';
        if (moving) {
          d._stepAcc = (d._stepAcc || 0) + dt;
          if (d._stepAcc >= 0.42) {
            d._stepAcc = 0;
            if (env.weather === 'snow') {
              R.prints.push({ k: 'paw', x: d.x + (Math.random() * 8 - 4), y: d.y - 2, t: 0, ttl: 4.5 });
              if (R.prints.length > 48) R.prints.shift();
            } else if (env.weather === 'rain' && Math.random() < 0.65) {
              R.fx.push({ k: 'ripple', x: d.x, y: d.y - 1, maxR: 11, ttl: 0.55, t: 0 });
            } else if (env.weather === 'maple' && Math.random() < 0.35) {
              R.fx.push({ k: 'spark', x: d.x, y: d.y - 4, vx: (Math.random() - 0.5) * 18, vy: -12, ttl: 0.65, t: 0, s: 0.12 });
            }
          }
        }
        if (env.weather === 'snow') {
          d._breathCd = (d._breathCd == null ? (1.5 + Math.random() * 3.5) : d._breathCd) - dt;
          if (d._breathCd <= 0) {
            d._breathCd = 3.4 + Math.random() * 3.6;
            R.fx.push({ k: 'breath', x: d.x + (d.dir || 1) * 12, y: d.y - 22, vx: (d.dir || 1) * 9, vy: -11, ttl: 1.25, t: 0, s: 4.2 });
          }
        }
      }
      for (let i = R.prints.length - 1; i >= 0; i--) {
        R.prints[i].t += dt;
        if (R.prints[i].t >= R.prints[i].ttl) R.prints.splice(i, 1);
      }

      // 7 种天气景深分层粒子池（轻量化，≤ 68 颗，含手绘冰晶雪花与红枫/金银杏落叶！）
      const wantN = env.weather === 'rain' ? 60 : env.weather === 'snow' ? 54 : env.weather === 'sakura' ? 30
        : env.weather === 'maple' ? 28 : env.weather === 'rainbow' ? 22 : env.weather === 'aurora' ? 30 : 0;
      const maxX = Math.max(400, worldW - SN.TAB_W);
      while (R.wDrops.length < wantN) {
        const idx = R.wDrops.length;
        R.wDrops.push({
          x: Math.random() * maxX,
          y: SN.GROUND_TOP - 28 + Math.random() * (worldH - SN.GROUND_TOP + 28),
          sp: 0.65 + Math.random() * 0.75,
          sz: 1.8 + Math.random() * 2.8,
          ph: Math.random() * 6.3,
          kind: idx % 3,
        });
      }
      if (R.wDrops.length > wantN) R.wDrops.length = wantN;
      const gust = Math.sin(R.t * 0.55) * 14;
      for (const p of R.wDrops) {
        if (env.weather === 'rain') {
          p.x -= (52 + gust * 0.4) * p.sp * dt; p.y += 290 * p.sp * dt;
          if (p.y > worldH) {
            if (Math.random() < 0.22) R.fx.push({ k: 'drop', x: p.x, y: worldH - 4 - Math.random() * 18, vx: (Math.random() - 0.5) * 28, vy: -42 - Math.random() * 24, ttl: 0.34, t: 0 });
            p.y = Math.max(SN.GROUND_TOP - 16, R.hillY(p.x) - 10);
            p.x = Math.random() * maxX;
          }
        } else if (env.weather === 'snow') {
          p.ph += dt * (1.1 + p.sp * 0.7);
          p.x += (Math.sin(p.ph) * 20 - 8 + gust * 0.5) * dt;
          p.y += (20 + 24 * p.sp) * dt;
          if (p.y > worldH) { p.y = Math.max(8, SN.GROUND_TOP - 24); p.x = Math.random() * maxX; }
          if (p.x < 0) p.x += maxX; else if (p.x > maxX) p.x -= maxX;
        } else if (env.weather === 'sakura' || env.weather === 'maple') {
          p.ph += dt * (env.weather === 'maple' ? 1.55 : 1.9);
          p.x += (24 + Math.sin(p.ph) * 18 + gust * 0.65) * p.sp * dt;
          p.y += (16 + 15 * p.sp) * dt;
          if (p.y > worldH || p.x > maxX) { p.y = Math.max(8, SN.GROUND_TOP - 22); p.x = Math.random() * maxX * 0.85; }
        } else if (env.weather === 'rainbow' || env.weather === 'aurora') {
          p.ph += dt * (1.4 + p.sp * 0.5);
          p.x += Math.cos(p.ph * 0.7) * 12 * dt;
          p.y -= (6 + 8 * p.sp) * dt;
          if (p.y < SN.GROUND_TOP - 6) { p.y = worldH - 6 - Math.random() * 24; p.x = Math.random() * maxX; }
        }
      }
      // 雨天水坑自然泛起波纹 + 偶发雨花微滴
      if (env.weather === 'rain' && R.puddles.length && Math.random() < dt * 5.2) {
        const pd = R.puddles[(Math.random() * R.puddles.length) | 0];
        R.fx.push({
          k: 'ripple',
          x: pd.x + (Math.random() * 1.4 - 0.7) * pd.rx,
          y: pd.y + (Math.random() * 1.2 - 0.6) * pd.ry,
          maxR: 10 + Math.random() * 8, ttl: 0.75, t: 0,
        });
      }
      // 星夜 / 极光萤火虫
      const wantFF = env.weather === 'aurora' ? 22 : env.time === 'night' ? 14 : 0;
      while (R.fireflies.length < wantFF) {
        R.fireflies.push({
          x: 24 + Math.random() * Math.max(200, maxX - 48),
          y: SN.GROUND_TOP + 12 + Math.random() * Math.max(40, worldH - SN.GROUND_TOP - 26),
          ph: Math.random() * 6.3, sp: 0.7 + Math.random() * 0.8,
        });
      }
      if (R.fireflies.length > wantFF) R.fireflies.length = wantFF;
      for (const ff of R.fireflies) {
        ff.ph += dt * (1.2 + ff.sp * 0.8);
        ff.x += Math.cos(ff.ph * 0.7) * 12 * dt;
        ff.y += Math.sin(ff.ph * 1.1) * 7 * dt;
      }
      // 星夜 / 极光许愿流星：星夜 38~65 秒一颗，极光星雨天象每 9~15 秒高频降临！
      if (env.time === 'night' || env.weather === 'aurora') {
        if (R.star) {
          R.star.t += dt;
          R.star.x += R.star.vx * dt;
          R.star.y += R.star.vy * dt;
          if (R.star.t >= R.star.ttl || R.star.wished) R.star = null;
        } else if ((R._nextStarIn -= dt) <= 0) {
          R._nextStarIn = env.weather === 'aurora' ? (9 + Math.random() * 6) : (38 + Math.random() * 27);
          const sx = 80 + Math.random() * Math.max(200, maxX * 0.55);
          R.star = { x: sx, y: Math.max(18, SN.GROUND_TOP - 52), vx: 115 + Math.random() * 35, vy: 18 + Math.random() * 10, t: 0, ttl: 4.8, wished: false };
        }
      } else {
        R.star = null;
      }
    }

    for (const list of [R.fx, R.roomFx]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const f = list[i];
        f.t += dt;
        if (f.t >= f.ttl) { list.splice(i, 1); continue; }
        if (f.vx) f.x += f.vx * dt;
        if (f.vy) f.y += f.vy * dt;
        if (f.k === 'drop') f.vy += 260 * dt;
      }
      if (list.length > 300) list.splice(0, list.length - 300);
    }
  };

  // ------------------------------------------------------------ 主绘制
  R.draw = function (S, UI) {
    const ctx = R.ctx, W = R.VW, H = R.VH, t = R.t;
    const WW = S.view ? S.view.w : W, WH = S.view ? S.view.h : H;
    const z = R.zoom || 1, oy = R.oy || 0;
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(0, oy);
    ctx.scale(z, z);
    // 天空天体挂件（微笑太阳 / 挂星弯月 / 雨后手绘彩虹桥）+ 多样造型手绘云（猫耳云/彩虹云）
    const curEnv = SN.resolveEnv ? SN.resolveEnv(S) : { time: 'day', weather: 'clear' };
    drawSkyProps(ctx, curEnv, t, WW, WH);
    const cloudFilter = curEnv.time === 'night' || curEnv.weather === 'aurora' ? 'brightness(0.76) hue-rotate(12deg)' : curEnv.time === 'dusk' || curEnv.weather === 'maple' ? 'sepia(0.18) saturate(1.18)' : undefined;
    for (let ci = 0; ci < R.clouds.length; ci++) {
      const c = R.clouds[ci];
      let ck = c.k || 'decor_cloud';
      if (curEnv.weather === 'rainbow' && ci % 2 === 1 && IMGS.decor_cloud_rainbow) ck = 'decor_cloud_rainbow';
      else if (ck === 'decor_cloud_rainbow' && curEnv.weather === 'rain') ck = 'decor_cloud';
      if (!IMGS[ck]) ck = 'decor_cloud';
      const cy = ck === 'decor_cloud' ? c.y + 50 * c.s : c.y + 28 * c.s;
      spr(ck, c.x, cy, { s: c.s, filter: cloudFilter });
    }
    if (R.ground) ctx.drawImage(R.ground, 0, 0, WW, WH);

    // 极光星雨：草地上沿流淌柔光极光丝带（严格限制在草地内，不干扰透明天空轮廓！）
    if (curEnv.weather === 'aurora') {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, R.hillY(0));
      for (let x = 0; x <= WW; x += 12) ctx.lineTo(x, R.hillY(x));
      ctx.lineTo(WW, WH); ctx.lineTo(0, WH); ctx.closePath(); ctx.clip();
      for (let b = 0; b < 3; b++) {
        const yOff = SN.GROUND_TOP + 8 + b * 14;
        const gr = ctx.createLinearGradient(0, yOff, WW, yOff + 40);
        const h1 = (155 + b * 45 + t * 14) % 360;
        const h2 = (265 + b * 35 + t * 18) % 360;
        gr.addColorStop(0, `hsla(${h1}, 88%, 72%, 0.16)`);
        gr.addColorStop(0.5, `hsla(${h2}, 85%, 76%, 0.20)`);
        gr.addColorStop(1, `hsla(${h1}, 88%, 72%, 0.14)`);
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(0, yOff - 12);
        for (let x = 0; x <= WW; x += 28) ctx.lineTo(x, yOff + Math.sin(x / 130 + t * 1.1 + b * 1.8) * 11);
        ctx.lineTo(WW, yOff + 48); ctx.lineTo(0, yOff + 48); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    // 雪地小爪印（随时间淡出）
    if (R.prints.length) {
      ctx.save();
      for (const pr of R.prints) {
        const a = Math.max(0, 1 - pr.t / pr.ttl) * 0.42;
        ctx.fillStyle = `rgba(118, 152, 198, ${a})`;
        ctx.beginPath(); ctx.ellipse(pr.x, pr.y, 4.2, 2.2, 0, 0, 6.3); ctx.fill();
        ctx.beginPath(); ctx.arc(pr.x - 3.2, pr.y - 2.6, 1.3, 0, 6.3); ctx.arc(pr.x, pr.y - 3.4, 1.3, 0, 6.3); ctx.arc(pr.x + 3.2, pr.y - 2.6, 1.3, 0, 6.3); ctx.fill();
      }
      ctx.restore();
    }

    // 建造模式：网格
    if (UI.building) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath();
      const g = SN.GRID * 2;
      for (let x = 0; x < WW - SN.TAB_W; x += g) { ctx.moveTo(x, SN.GROUND_TOP + 8); ctx.lineTo(x, WH); }
      for (let y = SN.GROUND_TOP + 8; y < WH; y += g) { ctx.moveTo(0, y); ctx.lineTo(WW - SN.TAB_W, y); }
      ctx.stroke();
      ctx.restore();
    }

    const plots = S.items.filter((i) => i.t === 'plot').sort((a, b) => a.y - b.y);
    // 田地（平铺，永远在所有立体物件下面）
    for (const it of plots) {
      const bad = UI.dragBad && UI.dragBad.id === it.id;
      spr(SN.spriteKey(it), it.x, it.y, { alpha: bad ? 0.55 : 1 });
      if (curEnv.weather === 'snow') {
        // 飞雪时给田框四角与上沿铺上蓬松波浪状奶油积雪堆（自然贴合不生硬！）
        ctx.save();
        ctx.fillStyle = 'rgba(250, 253, 255, 0.86)';
        for (const [dx, dy, rx, ry] of [[-28, -51, 13, 4.5], [-10, -53, 14, 4.2], [11, -52, 13, 4.4], [28, -51, 12, 4.3]]) {
          ctx.beginPath(); ctx.ellipse(it.x + dx, it.y + dy, rx, ry, 0, 0, 6.3); ctx.fill();
        }
        ctx.restore();
      }
      if (UI.hoverPlot === it.id && !UI.building) {
        const r = R.itemRect(it);
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]);
        rr(ctx, r.x0 + 6, r.y0 + 6, r.x1 - r.x0 - 12, r.y1 - r.y0 - 10, 10); ctx.stroke(); ctx.restore();
      }
    }

    // 🌱 邻田星光杂交共鸣连线：当相邻两块田种着配方作物时，亮起梦幻粉金星光连线！
    if (SN.allHybridLinks) {
      const links = SN.allHybridLinks(S);
      if (links.length) {
        ctx.save();
        for (const lk of links) {
          const ax = lk.a.x, ay = lk.a.y - 24, bx = lk.b.x, by = lk.b.y - 24;
          const mx = (ax + bx) / 2, my = (ay + by) / 2 - 18;
          const glowA = 0.34 + 0.22 * Math.sin(t * 3.4);
          ctx.setLineDash([]);
          ctx.strokeStyle = `rgba(255, 240, 175, ${glowA})`;
          ctx.lineWidth = 6.5;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
          ctx.strokeStyle = `rgba(255, 132, 206, ${0.78 + 0.2 * Math.sin(t * 3.4)})`;
          ctx.lineWidth = 2.8; ctx.setLineDash([6, 4]); ctx.lineDashOffset = -t * 20;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
          const u = (t * 0.48) % 1, iu = 1 - u;
          const sx = iu * iu * ax + 2 * iu * u * mx + u * u * bx;
          const sy = iu * iu * ay + 2 * iu * u * my + u * u * by;
          spr('icon_sparkle', sx, sy + 6, { s: 0.36, alpha: 0.95 });
        }
        ctx.restore();
      }
    }

    // 铺地装饰（如草莓野餐垫）：平铺草地上，团灵可以踩上去野餐！
    for (const it of S.items) {
      if (it.t === 'decor' && SN.CATALOG.decor[it.k] && SN.CATALOG.decor[it.k].flat) {
        const bad = UI.dragBad && UI.dragBad.id === it.id;
        spr(SN.spriteKey(it), it.x, it.y, { alpha: bad ? 0.55 : 1 });
      }
    }

    // 立体物件：按脚底 y 排序；收集室外气泡统一防重叠绘制
    R._bubbles = [];
    const up = [];
    for (const it of S.items) {
      if (it.t === 'decor' && SN.CATALOG.decor[it.k] && SN.CATALOG.decor[it.k].flat) continue;
      if (it.t === 'plot') { if (it.crop) { const a = cropAnchor(it); up.push({ y: a.y + 1, f: () => drawCrop(it, a, t) }); } }
      else if (it.t === 'figurine') up.push({ y: it.y, f: () => drawFigurine(it, t, UI.dragBad && UI.dragBad.id === it.id ? 0.55 : 1) });
      else up.push({ y: it.y, f: () => {
        const dcfg = it.t === 'decor' ? SN.CATALOG.decor[it.k] : null;
        const isWonder = !!(dcfg && dcfg.theme === 'wonder');
        const alwaysGlow = it.t === 'decor' && (isWonder || it.k === 'campfire' || it.k === 'mushroom_ring' || it.k === 'crystal_tree');
        // 奇观地标 / 篝火 / 发光树 / 星灯 / 石灯笼 / 帐篷 / 弯月星门等发光庭院装饰的氛围光晕！
        if ((curEnv.time === 'night' || curEnv.time === 'dusk' || alwaysGlow) && dcfg && dcfg.glow) {
          ctx.save();
          const pulse = it.k === 'campfire' ? (0.85 + 0.15 * Math.sin(t * 9 + it.id)) : (0.9 + 0.1 * Math.sin(t * 2.4 + it.id));
          const rad = isWonder ? 72 : (it.k === 'moon_gate' || it.k === 'crystal_tree' || it.k === 'gazebo') ? 56 : it.k === 'campfire' ? 46 : 40;
          const gy = it.y - (it.k === 'campfire' || it.k === 'mushroom_ring' ? 24 : isWonder ? 62 : 46);
          const alphaHex = curEnv.time === 'night' ? '88' : curEnv.time === 'dusk' ? '58' : (isWonder ? '42' : '38');
          const lg = ctx.createRadialGradient(it.x, gy, 3, it.x, gy, rad * pulse);
          lg.addColorStop(0, dcfg.glow + alphaHex);
          lg.addColorStop(0.55, dcfg.glow + '24');
          lg.addColorStop(1, dcfg.glow + '00');
          ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(it.x, gy, rad * pulse, 0, 6.3); ctx.fill();
          ctx.restore();
        }
        const hop = it._hopT > 0 ? Math.sin((it._hopT / 0.6) * Math.PI) * 6 : 0;
        const dsy = hop ? 1 + 0.035 * Math.sin((it._hopT / 0.6) * Math.PI) : 1;
        spr(SN.spriteKey(it), it.x, it.y - hop, { sx: 1 / Math.sqrt(dsy), sy: dsy, alpha: UI.dragBad && UI.dragBad.id === it.id ? 0.55 : 1 });
        if (it._say) {
          const a = Math.min(1, it._say.t / 0.35);
          const ay = (G.ATLAS[SN.spriteKey(it)] && G.ATLAS[SN.spriteKey(it)].ay) || 68;
          if (R._bubbles) R._bubbles.push({ text: it._say.text, x: it.x, y: it.y - Math.min(108, ay + 6) - hop, alpha: a, bg: '#fffaf0', prio: 4, t: it._say.t });
        }
        if (isWonder) {
          const sx = it.x + Math.sin(t * 2.1 + it.id) * 28;
          const sy = it.y - 74 + Math.cos(t * 2.7 + it.id) * 16;
          spr('icon_sparkle', sx, sy, { s: 0.30, alpha: 0.55 + 0.35 * Math.sin(t * 3.8 + it.id) });
        }
        // 星夜时自动点亮小屋暖黄灯光！
        if (curEnv.time === 'night' && it.t === 'house') {
          ctx.save();
          const gx = it.x, gy = it.y - 36, rad = 54;
          const lg = ctx.createRadialGradient(gx, gy, 3, gx, gy, rad);
          lg.addColorStop(0, 'rgba(255, 232, 145, 0.52)');
          lg.addColorStop(0.55, 'rgba(255, 210, 120, 0.18)');
          lg.addColorStop(1, 'rgba(255, 210, 120, 0)');
          ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(gx, gy, rad, 0, 6.3); ctx.fill();
          ctx.restore();
        }
      } });
    }
    for (const d of S.dangos) if (!d.inHouse) up.push({ y: d.y, f: () => drawDango(d, t) });
    if (SN.merchantActive && SN.merchantActive(S)) {
      const mp = R.merchantPos(S);
      up.push({
        y: mp.y,
        f: () => {
          const bob = Math.sin(t * 2.2) * 1.5;
          ctx.save();
          const lg = ctx.createRadialGradient(mp.x, mp.y - 36, 4, mp.x, mp.y - 36, 54);
          lg.addColorStop(0, 'rgba(255,232,165,0.48)'); lg.addColorStop(1, 'rgba(255,232,165,0)');
          ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(mp.x, mp.y - 36, 54, 0, 6.3); ctx.fill();
          ctx.restore();
          const mk = IMGS.decor_merchant_cart ? 'decor_merchant_cart' : 'decor_dessert_cart';
          spr(mk, mp.x, mp.y + bob);
          if (!(S.settings && S.settings.zen)) {
            pill('🛒 旅商猫来访！', mp.x, mp.y - 90 + Math.sin(t * 3) * 2, { size: 11, bg: '#fff3cf' });
          }
        },
      });
    }
    if (UI.ghost) { const gi = UI.ghost; up.push({ y: gi.y + 0.5, f: () => drawGhost(gi) }); }
    up.sort((a, b) => a.y - b.y);
    for (const u of up) u.f();

    // 天气前景粒子（雨丝 / 飞雪 / 樱花瓣）与星夜萤火虫（控制在草地区内或半透明，不破坏透明轮廓）
    drawEnvLayer(ctx, curEnv, t, WW, WH);

    // 玩法三：草地飞舞灵蝶（随手点一下就捕获收进图鉴！）
    if (Array.isArray(S.bugs) && S.bugs.length) drawBugs(ctx, S.bugs, t);

    // 玩法四：天空飘浮的猫耳探险热气球（可点击查看进度或直接收宝！）
    if (S.expedition) drawBalloon(ctx, S, t, !!(S.settings && S.settings.zen));

    // 星夜可点击许愿流星（高光星星实体可点击！）
    if (R.star && !R.star.wished) drawShootingStar(ctx, R.star, t);

    // 每间小屋里有人休息时，各自屋顶冒个温馨小气泡（专注模式下隐藏）
    if (!UI.building && !(S.settings && S.settings.zen)) {
      for (const h of SN.houses(S)) {
        const inN = SN.inHouseDangos(S, h.id).length;
        if (inN > 0) {
          const b = Math.sin(t * 2.5 + h.id) * 2;
          pill(`🏠 ${inN}只休息中`, h.x, h.y - 114 + b, { size: 11, bg: '#fff8e2' });
        }
      }
    }

    // 钓鱼：鱼线 / 浮漂（盖在池塘和团灵上面）
    for (const it of S.items) if (SN.isPond(it) && it.fs) drawFishing(S, it, t);
    // 作物上方的提示气泡 / 进度条
    for (const it of plots) drawIndicators(it, t);

    // 统一绘制防重叠团灵/手办气泡（高优先在前，碰撞自动上移，同屏最多 3 条）
    drawBubbles(ctx, R._bubbles, WW - SN.TAB_W);
    R._bubbles = null;

    // 建造：选中框 / 占地
    if (UI.building) drawBuildOverlay(S, UI);

    // 特效
    for (const f of R.fx) drawFx(f);
    // 悬停提示
    if (UI.hoverPlot && !UI.building) {
      const it = SN.item(S, UI.hoverPlot);
      if (it) drawTip(it);
    }
    ctx.restore();
  };

  function drawSkyProps(ctx, env, t, WW, WH) {
    // 1. 微笑暖阳 / 挂星弯月（手绘实体精灵挂在天空里，柔光底晕 alpha<=0.38 不干扰异形窗口轮廓）
    const sx = Math.min(WW - SN.TAB_W - 210, Math.max(380, Math.round(WW * 0.44)));
    const isNightSky = env.time === 'night' || env.weather === 'aurora';
    if (isNightSky && IMGS.sky_moon && G.ATLAS.sky_moon) {
      const sy = Math.max(36, SN.GROUND_TOP - 48) + Math.sin(t * 1.1) * 3;
      ctx.save();
      const gr = ctx.createRadialGradient(sx, sy, 6, sx, sy, 48);
      gr.addColorStop(0, 'rgba(255, 248, 198, 0.36)'); gr.addColorStop(1, 'rgba(255, 248, 198, 0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sx, sy, 48, 0, 6.3); ctx.fill();
      ctx.restore();
      spr('sky_moon', sx, sy, { s: 0.92, rot: Math.sin(t * 0.7) * 0.06 });
    } else if (!isNightSky && env.weather !== 'rain' && IMGS.sky_sun && G.ATLAS.sky_sun) {
      const isDusk = env.time === 'dusk';
      const sy = Math.max(36, SN.GROUND_TOP - (isDusk ? 34 : 46)) + Math.sin(t * 1.2) * 2.5;
      ctx.save();
      const gr = ctx.createRadialGradient(sx, sy, 8, sx, sy, 52);
      gr.addColorStop(0, isDusk ? 'rgba(255, 178, 118, 0.36)' : 'rgba(255, 238, 152, 0.36)');
      gr.addColorStop(1, 'rgba(255, 238, 152, 0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sx, sy, 52, 0, 6.3); ctx.fill();
      ctx.restore();
      spr('sky_sun', sx, sy, {
        s: 0.94, rot: Math.sin(t * 0.8) * 0.07,
        filter: isDusk ? 'sepia(0.25) saturate(1.45) hue-rotate(-14deg)' : undefined,
      });
    }
    // 2. 🌈 雨后手绘童话彩虹桥（双云端立在草地上沿后方，完整露出圆弧彩虹顶！）
    if (env.weather === 'rainbow' && IMGS.sky_rainbow && G.ATLAS.sky_rainbow) {
      const rx = Math.max(260, Math.min(WW - SN.TAB_W - 220, Math.round((WW - SN.TAB_W) * 0.56)));
      const ry = R.hillY(rx) + 26;
      const sc = Math.min(0.84, Math.max(0.68, (SN.GROUND_TOP - 2) / 132));
      spr('sky_rainbow', rx, ry + Math.sin(t * 1.1) * 1.5, { s: sc, alpha: 0.96 });
    }
  }

  function drawEnvLayer(ctx, env, t, WW, WH) {
    // 1. 7 种天气景深粒子（雨丝 / 手绘冰晶雪花 / 樱花瓣 / 手绘红枫与金银杏 / 彩虹星露 / 极光微光）
    if (R.wDrops.length) {
      ctx.save();
      if (env.weather === 'rain') {
        ctx.strokeStyle = env.time === 'night' ? 'rgba(176, 218, 255, 0.44)' : 'rgba(205, 236, 255, 0.54)';
        ctx.lineWidth = 1.3; ctx.lineCap = 'round';
        ctx.beginPath();
        for (const p of R.wDrops) {
          if (p.y < R.hillY(p.x) - 8) continue;
          ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 4.5, p.y + 13 * p.sp);
        }
        ctx.stroke();
      } else if (env.weather === 'snow') {
        for (const p of R.wDrops) {
          const onGrass = p.y >= R.hillY(p.x) - 4;
          if (p.kind === 0 && IMGS.prop_snowflake && G.ATLAS.prop_snowflake && onGrass) {
            spr('prop_snowflake', p.x, p.y, { s: 0.42 + p.sp * 0.24, rot: p.ph * 0.65, alpha: 0.88 });
          } else {
            ctx.fillStyle = onGrass ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.56)';
            ctx.beginPath(); ctx.arc(p.x, p.y, p.sz * 0.72, 0, 6.3); ctx.fill();
          }
        }
      } else if (env.weather === 'sakura') {
        for (const p of R.wDrops) {
          ctx.save();
          ctx.globalAlpha = p.y >= R.hillY(p.x) - 4 ? 0.86 : 0.56;
          ctx.translate(p.x, p.y); ctx.rotate(p.ph);
          ctx.fillStyle = p.kind === 0 ? '#ffd8ea' : '#ffb8d8'; ctx.strokeStyle = '#df82aa'; ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.ellipse(0, 0, 4.1, 2.1, 0, 0, 6.3); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      } else if (env.weather === 'maple') {
        for (const p of R.wDrops) {
          const onGrass = p.y >= R.hillY(p.x) - 4;
          const mk = p.kind === 0 ? 'prop_maple_gold' : 'prop_maple_red';
          if (IMGS[mk] && G.ATLAS[mk]) {
            spr(mk, p.x, p.y, { s: 0.56 + p.sp * 0.26, rot: Math.sin(p.ph) * 0.85, alpha: onGrass ? 0.92 : 0.58 });
          }
        }
      } else if (env.weather === 'rainbow' || env.weather === 'aurora') {
        for (const p of R.wDrops) {
          if (p.y < R.hillY(p.x) - 2) continue;
          const pulse = 0.4 + 0.6 * Math.abs(Math.sin(p.ph * 1.4));
          const hue = env.weather === 'rainbow' ? ((p.x * 0.4 + t * 50) % 360) : (155 + ((p.kind * 55 + t * 35) % 165));
          ctx.fillStyle = `hsla(${hue}, 95%, 84%, ${0.65 * pulse})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, 1.8 + p.sp * 1.4, 0, 6.3); ctx.fill();
        }
      }
      ctx.restore();
    }
    // 2. 星夜萤火虫
    if (R.fireflies.length) {
      ctx.save();
      for (const ff of R.fireflies) {
        const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.8 + ff.ph));
        const gr = ctx.createRadialGradient(ff.x, ff.y, 0.5, ff.x, ff.y, 8);
        gr.addColorStop(0, `rgba(255, 248, 168, ${0.72 * pulse})`);
        gr.addColorStop(1, 'rgba(255, 248, 168, 0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(ff.x, ff.y, 8, 0, 6.3); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawBugs(ctx, bugs, t) {
    for (const b of bugs) {
      const def = SN.BUGS && SN.BUGS[b.k];
      if (!def) continue;
      const isUr = def.rarity === 'UR', isSr = def.rarity === 'SR';
      const flap = 0.66 + 0.34 * Math.abs(Math.cos(b.ph * 2.4));
      const tilt = (b.vx >= 0 ? 0.14 : -0.14) + Math.sin(b.ph) * 0.08;
      if (isUr || isSr) {
        ctx.save();
        const gr = ctx.createRadialGradient(b.x, b.y - 14, 2, b.x, b.y - 14, isUr ? 24 : 18);
        gr.addColorStop(0, isUr ? `hsla(${(t * 110) % 360}, 95%, 82%, 0.55)` : 'rgba(255, 224, 245, 0.42)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(b.x, b.y - 14, isUr ? 24 : 18, 0, 6.3); ctx.fill();
        ctx.restore();
      }
      spr(def.ico, b.x, b.y, { sx: flap, sy: 1, rot: tilt, pivot: 14 });
    }
  }

  function drawBalloon(ctx, S, t, zen) {
    const bp = R.balloonPos(S);
    const ready = SN.expeditionReady(S);
    if (ready) {
      ctx.save();
      const pulse = 0.35 + 0.25 * Math.sin(t * 4.5);
      const gr = ctx.createRadialGradient(bp.x, bp.y - 34, 6, bp.x, bp.y - 34, 44);
      gr.addColorStop(0, `rgba(255, 236, 150, ${pulse})`);
      gr.addColorStop(1, 'rgba(255, 236, 150, 0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(bp.x, bp.y - 34, 44, 0, 6.3); ctx.fill();
      ctx.restore();
    }
    spr('prop_balloon', bp.x, bp.y, { rot: Math.sin(t * 1.4) * 0.06, pivot: 34 });
    if (!zen || ready) {
      const py = Math.max(18, bp.y - 72 + (ready ? Math.sin(t * 5) * 2 : 0));
      if (ready) {
        pill('🎁 探险归来！点我收宝', bp.x, py, { size: 11.5, bg: '#fff3b8' });
      } else {
        const left = Math.max(0, Math.ceil((S.expedition.endAt - Date.now()) / 1000));
        const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
        const rt = SN.EXPEDITIONS && SN.EXPEDITIONS[S.expedition.route];
        pill(`🎈 ${rt ? rt.name : '探险'} ${mm}:${ss}`, bp.x, py, { size: 10.5, bg: '#eef7ff' });
      }
    }
  }

  function drawShootingStar(ctx, st, t) {
    const fade = st.t < 0.35 ? st.t / 0.35 : st.t > st.ttl - 0.5 ? Math.max(0, (st.ttl - st.t) / 0.5) : 1;
    ctx.save();
    // 柔光尾迹（alpha < 0.65 不干扰轮廓）
    const tx = st.x - st.vx * 0.42, ty = st.y - st.vy * 0.42;
    const gr = ctx.createLinearGradient(st.x, st.y, tx, ty);
    gr.addColorStop(0, `rgba(255, 244, 170, ${0.62 * fade})`);
    gr.addColorStop(1, 'rgba(255, 220, 140, 0)');
    ctx.strokeStyle = gr; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(st.x, st.y); ctx.lineTo(tx, ty); ctx.stroke();
    // 可点击的实体亮星核心（优先使用手绘星星贴图！）
    ctx.globalAlpha = Math.max(0.85, fade);
    if (IMGS.prop_star && G.ATLAS.prop_star) {
      spr('prop_star', st.x, st.y, { s: 0.9, rot: t * 2.2, alpha: Math.max(0.85, fade) });
    } else {
      ctx.translate(st.x, st.y);
      ctx.rotate(t * 2.4);
      ctx.fillStyle = '#fff3a1'; ctx.strokeStyle = NAVY; ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 11 : 4.6, ang = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawBubbles(ctx, list, maxW) {
    if (!list || !list.length) return;
    list.sort((a, b) => (b.prio - a.prio) || (b.t - a.t));
    const shown = list.slice(0, 3);
    const placed = [];
    ctx.save();
    ctx.font = 'bold 12px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
    for (const b of shown) {
      const w = ctx.measureText(b.text).width + 18, h = 23;
      const bx = maxW ? Math.max(w / 2 + 6, Math.min(maxW - w / 2 - 6, b.x)) : b.x;
      let y = b.y;
      for (let tries = 0; tries < 3; tries++) {
        const hit = placed.find((p) => Math.abs(bx - p.x) < (w + p.w) * 0.5 + 6 && Math.abs(y - p.y) < h + 4);
        if (!hit) break;
        y -= (h + 5);
      }
      y = Math.max(16, y);
      placed.push({ x: bx, y, w });
      pill(b.text, bx, y, { size: 12, alpha: b.alpha, bg: b.bg });
    }
    ctx.restore();
  }

  function drawCrop(it, a, t) {
    const c = it.crop, st = SN.stageOf(it);
    const key = `crop_${c.id}_${st}`;
    const o = { };
    // 刚进入新阶段时弹一下
    if (c._st !== st) { c._st = st; c._stAt = R.t; }
    const age = R.t - (c._stAt || 0);
    if (age < 0.35) { const k = Math.sin((age / 0.35) * Math.PI); o.sy = 1 + 0.16 * k; o.sx = 1 - 0.06 * k; }
    if (st === 3 && c.variant && c.variant !== 'normal') {
      const v = c.variant;
      if (v === 'shiny') o.filter = 'hue-rotate(150deg) saturate(1.35)';
      if (v === 'giant') { o.sx = (o.sx || 1) * 1.28; o.sy = (o.sy || 1) * 1.28; }
      if (v === 'prism') o.filter = `hue-rotate(${(t * 90) % 360}deg) saturate(1.6) brightness(1.08)`;
      if (v === 'prism' || v === 'shiny') {
        const ctx = R.ctx; ctx.save();
        const gr = ctx.createRadialGradient(a.x, a.y - 40, 4, a.x, a.y - 40, 60);
        gr.addColorStop(0, v === 'prism' ? `hsla(${(t * 90) % 360},100%,80%,0.55)` : 'rgba(200,150,255,0.4)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(a.x, a.y - 40, 60, 0, 6.3); ctx.fill(); ctx.restore();
      }
    }
    spr(key, a.x, a.y, o);
  }

  function drawIndicators(it, t) {
    const ctx = R.ctx, c = it.crop;
    const top = it.y - 84;
    if (c) {
      const ripe = SN.isRipe(it);
      // 底部进度条
      const w = 44, x = it.x - w / 2, y = it.y - 9;
      const p = ripe ? 1 : c.prog / SN.CROPS[c.id].grow;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.strokeStyle = NAVY; ctx.lineWidth = 1.8;
      rr(ctx, x, y, w, 7, 3.5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ripe ? '#ffcf4a' : (c.fert > 0 ? '#c9a6ff' : '#78d27c');
      if (p > 0.02) { rr(ctx, x + 1.3, y + 1.3, Math.max(4, (w - 2.6) * p), 4.4, 2.2); ctx.fill(); }
      ctx.restore();
      if (ripe) {
        const b = Math.sin(t * 5 + it.id) * 2.5;
        spr('icon_sparkle', it.x + 24, top + 8 + b, { s: 0.4 });
      } else if (it.water <= 0) {
        const b = Math.sin(t * 6 + it.id) * 2;
        ctx.save();
        ctx.fillStyle = '#fff'; ctx.strokeStyle = NAVY; ctx.lineWidth = 1.8;
        rr(ctx, it.x + 10, top + b - 3, 22, 22, 11); ctx.fill(); ctx.stroke();
        spr('icon_drop', it.x + 21, top + b + 15, { s: 0.32 });
        ctx.restore();
      }
    }
  }

  function pondCenter(it) { const a = G.ATLAS.decor_pond || { h: 80 }; return { x: it.x + 4, y: it.y - a.h * 0.34 }; }
  function drawFishing(S, it, t) {
    const ctx = R.ctx, fs = it.fs, C = pondCenter(it);
    const dg = typeof fs.by === 'number' ? S.dangos.find((d) => d.id === fs.by) : null;
    const player = !dg;
    // 鱼竿：优先绘制手绘星星竹鱼竿，缺失时回退简约竹竿
    let tipX, tipY;
    if (dg) {
      tipX = dg.x + 22; tipY = dg.y - 42;
      if (IMGS.prop_rod && G.ATLAS.prop_rod) spr('prop_rod', dg.x + 12, dg.y - 26, { s: 0.72, rot: Math.sin(t * 2.5) * 0.04 });
      else { ctx.save(); ctx.strokeStyle = '#8c6a4a'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(dg.x + 4, dg.y - 18); ctx.lineTo(tipX, tipY); ctx.stroke(); ctx.restore(); }
    } else {
      tipX = it.x - 36; tipY = it.y - 44;
      if (IMGS.prop_rod && G.ATLAS.prop_rod) spr('prop_rod', it.x - 46, it.y - 24, { s: 0.85, rot: Math.sin(t * 2.1) * 0.03 });
      else { ctx.save(); ctx.strokeStyle = '#8c6a4a'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(it.x - 52, it.y - 4); ctx.lineTo(tipX, tipY); ctx.stroke(); ctx.restore(); }
    }
    const near = (dg ? fs.dur - fs.t : (fs.st === 'bite' ? 0 : 99)) < 1.8;      // 快上钩了
    const biting = player ? fs.st === 'bite' : near;
    const dip = biting ? 5 + Math.sin(t * 25) * 2 : Math.sin(t * 2.4 + it.id) * 1.2;
    const bx = C.x + (player ? -6 : 4), by = C.y + dip;
    ctx.save();
    ctx.strokeStyle = 'rgba(47,59,87,0.75)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.quadraticCurveTo((tipX + bx) / 2, Math.min(tipY, by) - 10, bx, by - 6); ctx.stroke();
    ctx.restore();
    // 涟漪 + 浮漂
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.4;
    const rp = (t * 0.9 + it.id) % 1;
    ctx.beginPath(); ctx.ellipse(bx, by + 2, 5 + rp * 9, 2 + rp * 3, 0, 0, 6.3); ctx.globalAlpha = 1 - rp; ctx.stroke(); ctx.restore();
    spr('icon_bobber', bx, by + 6, { s: 0.36 });
    if (biting) spr('icon_bite', bx + 4, by - 20 + Math.sin(t * 14) * 2, { s: 0.46 });
  }

  function drawTip(it) {
    const c = it.crop;
    let s;
    if (SN.isPond(it)) { const fs = it.fs; s = !fs || fs.st === 'idle' ? '钓鱼池 · 点击抛竿' : fs.by !== 'player' ? '钓手正在钓鱼～' : fs.st === 'bite' ? '上钩了！快点！' : '等鱼上钩… 浮漂下沉时再点'; }
    else if (it.t === 'house') {
      const spec = SN.houseSpec(it);
      const inN = SN.inHouseDangos(R.S, it.id).length;
      s = `${spec.name}（${spec.tier}）· 点击进屋装扮 / 做料理${inN ? '（屋里 ' + inN + ' 只）' : ''}`;
    }
    else if (!c) s = `空田 · 点击播种${SN.CROPS[R.S.settings.brush].name}`;
    else {
      const def = SN.CROPS[c.id];
      if (SN.isRipe(it)) s = `${def.name} · 成熟了！点击收获`;
      else s = `${def.name} ${Math.floor((c.prog / def.grow) * 100)}% · ${it.water > 0 ? '湿润 ' + Math.ceil(it.water) + 's' : '缺水，点击浇水'}${c.fert > 0 ? ' · 施肥中' : ''}`;
    }
    pill(s, it.x, it.y - 104, { size: 13 });
  }

  // ---- 离屏合成画布：用于 SR 花色 multiply 染色 + 小衣服 source-atop 严格轮廓裁剪 ----
  const OC_W = 100, OC_H = 100, OC_S = 2, OC_OX = 50, OC_OY = 92;
  let _oCvs, _oCtx, _tCvs, _tCtx;
  function ensureOff() {
    if (_oCvs) return;
    _oCvs = document.createElement('canvas'); _oCvs.width = OC_W * OC_S; _oCvs.height = OC_H * OC_S; _oCtx = _oCvs.getContext('2d');
    _tCvs = document.createElement('canvas'); _tCvs.width = OC_W * OC_S; _tCvs.height = OC_H * OC_S; _tCtx = _tCvs.getContext('2d');
  }
  // 职业团灵头顶自带道具高出真实麻薯头顶的偏移（避免帽子浮空或眼罩/衣服整体上移）
  const ROLE_PROP_TOP = { plain: 0, royal: 0, yuicat: 3.0, gemini: 3.5, calico: 0, tabby: 5.0, tuxedo: 0, ragdoll: 0, siamese: 0, british: 0, sakuracat: 0, harvester: 3.0, angler: 3.4, waterer: 5.2, sower: 5.2, fert: 9.0, yui: 0 };

  function composeBody(k, A, d, bx0, by0, bx1, by1, mBy0, mBh, isYui, pose) {
    ensureOff();
    const im = IMGS[k];
    const oc = _oCtx, tc = _tCtx;
    const bw = bx1 - bx0, bh = by1 - by0, cx = (bx0 + bx1) / 2;
    oc.setTransform(OC_S, 0, 0, OC_S, 0, 0);
    oc.clearRect(0, 0, OC_W, OC_H);
    oc.globalCompositeOperation = 'source-over'; oc.globalAlpha = 1;
    oc.drawImage(im, OC_OX - A.ax, OC_OY - A.ay, A.w, A.h);
    // 1. SR 花色染色：先按本体 alpha 做出色块，再用 multiply 叠加（纯白毛变色，深蓝眼线与轮廓依然锐利）
    const C = SN.COATS[d.coat];
    if (C && C.top && C.bot) {
      tc.setTransform(OC_S, 0, 0, OC_S, 0, 0);
      tc.clearRect(0, 0, OC_W, OC_H);
      tc.globalCompositeOperation = 'source-over';
      tc.drawImage(im, OC_OX - A.ax, OC_OY - A.ay, A.w, A.h);
      tc.globalCompositeOperation = 'source-in';
      const gr = tc.createLinearGradient(0, OC_OY + by0, 0, OC_OY + by1);
      gr.addColorStop(0, C.top); gr.addColorStop(1, C.bot);
      tc.fillStyle = gr; tc.fillRect(0, 0, OC_W, OC_H);
      if (d.coat === 'starry') {
        tc.globalCompositeOperation = 'source-atop';
        tc.fillStyle = 'rgba(255,255,255,0.75)';
        const pts = [[-0.26, 0.25], [0.24, 0.28], [-0.18, 0.68], [0.22, 0.72], [0.02, 0.82]];
        for (const [fx, fy] of pts) { tc.beginPath(); tc.arc(OC_OX + cx + bw * fx, OC_OY + by0 + bh * fy, 1.3, 0, 6.3); tc.fill(); }
      }
      oc.globalCompositeOperation = 'multiply'; oc.globalAlpha = 0.48;
      oc.drawImage(_tCvs, 0, 0, OC_W, OC_H);
      oc.globalCompositeOperation = 'source-over'; oc.globalAlpha = 1;
    }
    // 2. 贴身小衣服：source-atop 自动按当前姿势的团灵轮廓裁剪，不管拎长还是撞扁都绝不画出界
    const oid = d.wear && d.wear.outfit;
    const og = oid && SN.GEAR[oid];
    const oIm = og && IMGS[og.ico];
    if (oIm) {
      const flat = pose === 'bonk' || pose === 'sleepy';
      const tall = pose === 'held_lazy';
      let topF, hF, wF, oby0, obh;
      if (isYui) { topF = flat ? 0.56 : 0.48; hF = flat ? 0.46 : 0.52; wF = 0.88; oby0 = by0; obh = bh; }
      else { topF = tall ? 0.52 : 0.60; hF = tall ? 0.46 : 0.41; wF = d.role === 'all' ? 0.72 : 0.76; oby0 = mBy0; obh = mBh; }
      const ow = bw * wF, oh = obh * hF, oy = oby0 + obh * topF;
      oc.globalCompositeOperation = 'source-atop';
      oc.drawImage(oIm, OC_OX + cx - ow / 2, OC_OY + oy, ow, oh);
      oc.globalCompositeOperation = 'source-over';
    }
    return _oCvs;
  }

  function drawAcc(ctx, id, x, y, scale, rot) {
    const g = id && SN.GEAR[id];
    if (!g) return;
    const im = IMGS[g.ico], a = G.ATLAS[g.ico];
    if (!im || !a) return;
    const s = (g.s || 1) * (scale || 1);
    ctx.save();
    ctx.translate(x + (g.ox || 0), y + (g.oy || 0));
    if (rot) ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.drawImage(im, -a.ax, -a.ay, a.w, a.h);
    ctx.restore();
  }

  function drawDango(d, t, targetCtx, overrideX, overrideY, indoor) {
    const ctx = targetCtx || R.ctx;
    const prevCtx = R.ctx;
    R.ctx = ctx;
    const k = indoor ? dangoRoomKey(d) : dangoKey(d), A = G.ATLAS[k] || { w: 50, h: 44, ax: 25, ay: 44 };
    const im = IMGS[k];
    if (!im) { R.ctx = prevCtx; return; }
    const role = SN.ROLES[d.role], isYui = role && role.sprite === 'yui', isRoyal = role && (role.sprite === 'royal' || role.sprite === 'yuicat' || role.sprite === 'gemini');
    const isCatMochi = !!(role && (role.rarity === 'SR' || role.sprite === 'royal' || role.sprite === 'yuicat' || role.sprite === 'gemini'));
    const pose = k.replace(/^dango_[a-z]+_/, '');
    const b = A.b || [-A.w * 0.44, -A.h * 0.9, A.w * 0.44, 0];
    const bx0 = b[0], by0 = b[1], bx1 = b[2], by1 = b[3];
    const cx = (bx0 + bx1) / 2, bw = bx1 - bx0, bh = by1 - by0;
    const z = indoor ? 0 : (d.z || 0);
    const px = overrideX != null ? overrideX : d.x, py = overrideY != null ? overrideY : d.y;
    let bob = 0, sx = 1, sy = 1, rot = 0, jx = 0, pivot = 0;
    if (indoor) {
      if (d.rSt === 'walk') { bob = -Math.abs(Math.sin(d.age * 9)) * 2.5; rot = Math.sin(d.age * 9) * 0.04; }
      else { sy = 1 + 0.022 * Math.sin(d.age * 2.1); sx = 1 - 0.012 * Math.sin(d.age * 2.1); }
    } else if (d.st === 'held') {
      const vx = d.samples && d.samples.length > 1 ? (d.samples[d.samples.length - 1].x - d.samples[0].x) : 0;
      rot = Math.max(-0.55, Math.min(0.55, vx / 60)) + Math.sin(d.age * 5) * 0.1;     // 被拎着晃
      sy = d.pers === 'lazy' ? 1.14 : 1.06; sx = 1 / sy;                                // 软软地被拉长
      if (d.pers === 'timid') jx = Math.sin(d.age * 55) * 1.3;                         // 吓得发抖
      pivot = bh * 0.92;                                                               // 提着头顶晃，所以绕头顶摆
    } else if (d.st === 'fly') {
      rot = d.rot; pivot = bh * 0.5;                                                   // 像小毛球一样绕身体中心滚
      if (z < 3 && Math.abs(d.vz) < 140) { sy = 0.8; sx = 1.18; }                      // 落地压扁
      else { const s = Math.min(0.14, Math.abs(d.vz) / 4500); sy = 1 + s; sx = 1 - s * 0.6; }
    } else if (d.st === 'dazed') { rot = Math.sin(d.age * 9) * 0.1; sy = 0.95; sx = 1.04; }
    else if (d.st === 'walk' || d.st === 'wander' || d.st === 'go_home' || d.st === 'go_watch') {
      const hop = isCatMochi ? Math.abs(Math.sin(d.age * 10)) * 6.5 : Math.abs(Math.sin(d.age * 9)) * 3;
      bob = -hop;
      if (isCatMochi) { sy = 1 + (hop > 3 ? 0.07 : -0.06); sx = 1 / sy; }
      rot = Math.sin(d.age * 9) * 0.05 * d.dir;
    } else if (d.st === 'watch') {
      bob = -Math.abs(Math.sin(d.age * 3.8)) * 2.2;
      rot = Math.sin(d.age * 2.6 + d.id) * 0.05;
    }
    else if (d.st === 'work') {
      const w = Math.sin(d.age * 15);
      const fishing = d.task && d.task.type === 'fish';
      sy = 1 + (fishing ? 0.015 : 0.05) * w; sx = 1 - (fishing ? 0.01 : 0.03) * w;
      rot = d.task && d.task.type === 'water' ? -0.16 + 0.05 * w : fishing ? 0.02 * Math.sin(d.age * 2) : 0.03 * w;
    } else if (d.st === 'cheer') bob = -Math.abs(Math.sin(d.age * 11)) * 8;
    else { sy = 1 + 0.018 * Math.sin(d.age * 2.2); sx = 1 - 0.01 * Math.sin(d.age * 2.2); }
    // 影子：留在地面上，飞得越高越小越淡
    const sc = 1 / (1 + z / 70);
    ctx.save();
    ctx.fillStyle = `rgba(30,60,80,${(indoor ? 0.15 : 0.2) * Math.max(0.35, sc)})`;
    ctx.beginPath(); ctx.ellipse(px, py - 1, 20 * sc * (1 + bob / 60), 4.5 * sc, 0, 0, 6.3); ctx.fill();
    ctx.restore();

    // ---- 纸娃娃分层绘制：全部在同一个 translate → rotate → scale 矩阵内，甩飞转几圈都严丝合缝 ----
    const wear = d.wear || {};
    const sprName = (role && role.sprite) || 'plain';
    const propTop = ROLE_PROP_TOP[sprName] || 0;
    const mBy0 = isYui ? by0 : Math.min(by1 - 24, by0 + propTop);
    const mBh = Math.max(24, by1 - mBy0);
    const needComp = (d.coat && d.coat !== 'normal') || !!wear.outfit;
    const bodyImg = needComp ? composeBody(k, A, d, bx0, by0, bx1, by1, mBy0, mBh, isYui, pose) : null;
    const flat = pose === 'bonk' || pose === 'sleepy';
    const tall = pose === 'held_lazy';
    const fitS = Math.max(0.84, Math.min(1.08, bw / 48));
    const eyeY = isYui ? by0 + bh * (flat ? 0.54 : pose === 'fly_joy' ? 0.46 : 0.39) : mBy0 + mBh * (tall ? 0.40 : 0.50);
    const neckY = isYui ? by0 + bh * (flat ? 0.72 : 0.53) : mBy0 + mBh * (tall ? 0.56 : 0.72);
    const hatY = isYui ? by0 + (flat ? 4 : 7.5) : mBy0 + (propTop >= 7 ? 1.0 : 4.5);
    const haloY = by0 + (isYui ? (flat ? 2 : 4) : 1);
    const backY = isYui ? by0 + bh * 0.62 : mBy0 + mBh * 0.56;

    ctx.save();
    ctx.translate(px + jx, py - z + bob);
    const pv = pivot || 0;
    if (pv) ctx.translate(0, -pv);
    if (rot) ctx.rotate(rot);
    ctx.scale(sx, sy);
    if (pv) ctx.translate(0, pv / sy);
    // 0. SSR 柔和星光底晕 / 料理活力 Buff 暖光
    if (isYui || isRoyal || d.buff) {
      const gr = ctx.createRadialGradient(cx, by0 + bh * 0.5, 4, cx, by0 + bh * 0.5, bw * 0.85);
      gr.addColorStop(0, (isYui || isRoyal) ? 'rgba(255,244,190,0.42)' : 'rgba(255,232,165,0.34)');
      gr.addColorStop(0.6, (isYui || isRoyal) ? 'rgba(180,226,255,0.22)' : 'rgba(255,200,150,0.14)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, by0 + bh * 0.5, bw * 0.85, 0, 6.3); ctx.fill();
    }
    // 1. 背饰（翅膀飞起来时会扑棱加速！）
    if (wear.back && SN.GEAR[wear.back]) {
      const bg = SN.GEAR[wear.back];
      if (bg.flap) {
        const freq = (!indoor && (d.st === 'fly' || d.st === 'held')) ? 26 : 5.5;
        const fl = Math.sin(t * freq + d.id);
        ctx.save(); ctx.translate(cx + (bg.ox || 0), backY + (bg.oy || 0));
        ctx.scale(1 + 0.09 * fl, 1 - 0.06 * fl);
        drawAcc(ctx, wear.back, -(bg.ox || 0), -(bg.oy || 0), fitS, fl * 0.05);
        ctx.restore();
      } else drawAcc(ctx, wear.back, cx, backY, fitS, indoor ? 0 : (d.accLag || 0) * 0.4);
    }
    // 2. 本体（含 SR 花色与 source-atop 裁剪小衣服）
    if (bodyImg) ctx.drawImage(bodyImg, -OC_OX, -OC_OY, OC_W, OC_H);
    else ctx.drawImage(im, -A.ax, -A.ay, A.w, A.h);
    // 3. 脸 / 颈饰（墨镜 / 围巾 / 项圈）
    if (wear.face && SN.GEAR[wear.face]) {
      const fg = SN.GEAR[wear.face];
      const isNeck = fg.anchor !== 'eyes';
      const fy = isNeck ? neckY + (isYui ? -2.5 : 0) : eyeY;
      const fs = fitS * (isYui && isNeck ? 0.94 : 1);
      drawAcc(ctx, wear.face, cx, fy, fs, 0);
    }
    // 4. 头饰（皇冠 / 天使光环 / 草莓贝雷帽 / 睡帽 / 巫帽 / 厨师帽，带轻微二次弹性晃动）
    if (wear.hat && SN.GEAR[wear.hat]) {
      const hg = SN.GEAR[wear.hat];
      const baseHatY = hg.float ? haloY : hatY;
      const fy = hg.float ? Math.sin(t * 4 + d.id) * 2.2 : 0;
      drawAcc(ctx, wear.hat, cx, baseHatY + fy, fitS, indoor ? 0 : (d.accLag || 0));
    }
    ctx.restore();

    // 雨天专属生活细节：草地上的团灵自动撑起 3 款可爱手绘小雨伞！
    if (!indoor && R.S && SN.resolveEnv && SN.resolveEnv(R.S).weather === 'rain' && d.st !== 'held' && d.st !== 'fly' && d.st !== 'dazed') {
      const umbs = ['prop_umbrella_star', 'prop_umbrella_leaf', 'prop_umbrella_pink'];
      const uk = umbs[Math.abs(d.id || 0) % umbs.length];
      if (IMGS[uk] && G.ATLAS[uk]) {
        const uRot = 0.08 + Math.sin(d.age * 3.8 + d.id) * 0.06;
        spr(uk, px + 4, py - z - (bh || 46) - 10 + bob, { s: 0.98, rot: uRot });
      }
    }

    // 看电视前排氛围：给正在围观的小团灵脚边摆一桶手绘猫耳爆米花！
    if (!indoor && d.st === 'watch') {
      const side = (d.id % 2 === 0) ? 1 : -1;
      const pcx = px + side * 21, pcy = py - 1;
      if (IMGS.prop_popcorn) spr('prop_popcorn', pcx, pcy, { rot: Math.sin(t * 2.5 + d.id) * 0.04 });
    }

    if (d.say) {
      const a = Math.min(1, d.say.t / 0.35);
      const by = py - z - (bh || 48) - (wear.hat ? 22 : 12);
      if (indoor && R._roomBubbles) {
        R._roomBubbles.push({ text: d.say.text, x: px, y: by, alpha: a, prio: 2, t: d.say.t });
      } else if (!indoor && R._bubbles) {
        const prio = (d.st === 'held' || d.st === 'fly') ? 4 : d.st === 'watch' ? 3 : d.st === 'work' ? 2 : 1;
        R._bubbles.push({ text: d.say.text, x: px, y: by, alpha: a, prio, t: d.say.t });
      } else {
        pill(d.say.text, px, by, { size: 12, alpha: a });
      }
    }
    R.ctx = prevCtx;
  }

  function drawFigurine(it, t, alpha) {
    const ctx = R.ctx;
    // UR 梦幻柔和星光光环底座
    ctx.save();
    const gr = ctx.createRadialGradient(it.x, it.y - 24, 4, it.x, it.y - 24, 38);
    gr.addColorStop(0, `hsla(${(t * 40 + it.id * 47) % 360}, 95%, 84%, 0.42)`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(it.x, it.y - 24, 38, 0, 6.3); ctx.fill();
    ctx.restore();
    const hop = it._hopT > 0 ? Math.sin((it._hopT / 0.65) * Math.PI) * 9 : 0;
    const sy = 1 + 0.015 * Math.sin(t * 2.4 + it.id) + (hop ? 0.04 : 0);
    const sx = 1 / Math.sqrt(sy);
    spr(it.k, it.x, it.y - hop, { sx, sy, alpha: alpha ?? 1 });
    if (it._say) {
      const a = Math.min(1, it._say.t / 0.35);
      if (R._bubbles) R._bubbles.push({ text: it._say.text, x: it.x, y: it.y - 82 - hop, alpha: a, bg: '#fff5fc', prio: 4, t: it._say.t });
      else pill(it._say.text, it.x, it.y - 82 - hop, { size: 12, alpha: a, bg: '#fff5fc' });
    }
  }

  function dangoRoomKey(d) {
    const role = SN.ROLES[d.role], plain = role.sprite === 'plain';
    const e = d.emo ? d.emo : (d.rSt === 'nap' ? 'sleepy' : 'idle');
    const mk = (x) => (plain ? `dango_plain_${x === 'idle' ? 'neutral' : x}` : `dango_${role.sprite}_${x}`);
    if (G.ATLAS[mk(e)]) return mk(e);
    const fb = FALLBACK[e] || 'idle';
    return G.ATLAS[mk(fb)] ? mk(fb) : mk('idle');
  }

  // ------------------------------------------------------------ 多小屋独立室内实景渲染（尺寸随房屋等级扩容！）
  R.furnRect = function (it) {
    const f = SN.FURN[it.k], a = (f && G.ATLAS[f.ico]) || { w: 60, h: 50, ax: 30, ay: 50 };
    return { x0: it.x - a.ax, y0: it.y - a.ay, x1: it.x - a.ax + a.w, y1: it.y - a.ay + a.h };
  };

  R.drawRoom = function (cv, S, UI) {
    if (!cv) return;
    const { house, hid, room, spec } = SN.getRoom(S, UI.roomHouseId);
    const W = spec.w, H = spec.h, FL = spec.floor;
    const dpr = Math.max(1, G.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d'), t = R.t;
    const prevCtx = R.ctx;
    R.ctx = ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const skin = house ? house.k : 'blue';

    // 1. 墙壁与地板：优先使用精美手绘室内场景图，缺失时无缝回退矢量绘本底
    const bgIm = IMGS[`room_bg_${skin}`];
    if (bgIm && bgIm.complete && bgIm.naturalWidth > 0) {
      ctx.drawImage(bgIm, 0, 0, W, H);
      // 叠加细腻动态光尘 / 飘樱 / 星芒，让手绘小屋仿佛在呼吸！
      ctx.save();
      if (skin === 'night') {
        for (let k = 0; k < 10; k++) {
          const sx = 32 + ((k * 73) % (W - 64));
          const sy = 14 + ((k * 29) % Math.max(24, FL - 24));
          const a = 0.25 + 0.55 * Math.abs(Math.sin(t * 2.4 + k * 1.3));
          ctx.fillStyle = `rgba(255, 244, 186, ${a})`;
          ctx.beginPath(); ctx.arc(sx, sy, k % 2 ? 1.8 : 1.2, 0, 6.3); ctx.fill();
        }
      } else if (skin === 'sakura') {
        for (let k = 0; k < 7; k++) {
          const px = ((t * 16 + k * 71) % (W + 24)) - 12;
          const py = 18 + ((t * 9 + k * 33) % (H - 36));
          ctx.save(); ctx.translate(px, py); ctx.rotate(t * 1.4 + k);
          ctx.fillStyle = 'rgba(255, 184, 214, 0.72)';
          ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 1.9, 0, 0, 6.3); ctx.fill();
          ctx.restore();
        }
      } else {
        for (let k = 0; k < 8; k++) {
          const dx = 36 + ((k * 67 + t * 7) % (W - 72));
          const dy = 24 + ((k * 37) % (H - 48)) + Math.sin(t * 1.6 + k) * 5;
          const a = 0.22 + 0.32 * Math.abs(Math.sin(t * 1.8 + k * 1.7));
          ctx.fillStyle = `rgba(255, 250, 224, ${a})`;
          ctx.beginPath(); ctx.arc(dx, dy, 1.7, 0, 6.3); ctx.fill();
        }
      }
      ctx.restore();
    } else {
      ctx.fillStyle = spec.wall; ctx.fillRect(0, 0, W, FL);
      ctx.fillStyle = spec.stripe;
      for (let x = 0; x < W; x += 22) ctx.fillRect(x, 0, 10, FL);
      ctx.fillStyle = spec.trim; ctx.fillRect(0, FL - 22, W, 22);
      ctx.fillStyle = skin === 'night' ? '#5864a3' : skin === 'pink' ? '#ebb6c8' : skin === 'sakura' ? '#d4a987' : skin === 'mushroom' ? '#c2a67a' : '#d9b995';
      ctx.fillRect(0, FL - 24, W, 3);
      ctx.fillStyle = skin === 'night' ? '#48528a' : skin === 'pink' ? '#d99bb1' : skin === 'sakura' ? '#b88b68' : skin === 'mushroom' ? '#a6875c' : '#c8a178';
      ctx.fillRect(0, FL - 2, W, 3);
      const fl = ctx.createLinearGradient(0, FL, 0, H);
      fl.addColorStop(0, spec.fl0); fl.addColorStop(1, spec.fl1);
      ctx.fillStyle = fl; ctx.fillRect(0, FL, W, H - FL);
    }

    // 2. 家具与本屋团灵分层绘制
    const fItems = (room && room.items) ? room.items : [];
    const inDangos = SN.inHouseDangos(S, hid);
    // 底层地毯
    R._roomBubbles = [];
    for (const it of fItems) {
      const f = SN.FURN[it.k];
      if (f && f.layer === 'floor') {
        const hop = it._hopT > 0 ? Math.sin((it._hopT / 0.55) * Math.PI) * 3 : 0;
        spr(f.ico, it.x, it.y - hop);
        if (it._say) R._roomBubbles.push({ text: it._say.text, x: it.x, y: it.y - 26, alpha: Math.min(1, it._say.t / 0.35), bg: '#fffaf0', prio: 4, t: it._say.t });
        drawRoomSel(ctx, it, UI);
      }
    }
    // 中后景家具 + 团灵按 y 排序（坐在家具上的团灵紧跟该家具之后画）
    const mid = [];
    for (const it of fItems) {
      const f = SN.FURN[it.k];
      if (!f || f.layer === 'floor') continue;
      mid.push({
        y: it.y, ord: 0,
        f: () => {
          if (f.glow && !it.off) {
            ctx.save();
            const rad = f.rarity === 'SSR' ? 62 : 48;
            const gy = it.y - (f.isBed ? 42 : 48);
            const lg = ctx.createRadialGradient(it.x, gy, 4, it.x, gy, rad);
            lg.addColorStop(0, f.glow + '88');
            lg.addColorStop(0.55, f.glow + '30');
            lg.addColorStop(1, f.glow + '00');
            ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(it.x, gy, rad, 0, 6.3); ctx.fill();
            ctx.restore();
          }
          const hop = it._hopT > 0 ? Math.sin((it._hopT / 0.55) * Math.PI) * 5.5 : 0;
          const fsy = hop ? 1 + 0.05 * Math.sin((it._hopT / 0.55) * Math.PI) : 1;
          const shake = it._shakeT > 0 ? Math.sin(it._shakeT * 36) * 0.12 * (it._shakeT / 0.85) : 0;
          const filter = it.off ? 'brightness(0.76) saturate(0.85)' : undefined;
          spr(f.ico, it.x, it.y - hop, { sx: 1 / Math.sqrt(fsy), sy: fsy, rot: shake, filter });
          if (f.rarity === 'SSR' && !it.off) {
            const sx = it.x + Math.sin(t * 2.2 + it.id) * 18;
            const sy = it.y - 44 + Math.cos(t * 2.8 + it.id) * 10;
            spr('icon_sparkle', sx, sy, { s: 0.24, alpha: 0.55 + 0.35 * Math.sin(t * 4 + it.id) });
          }
          if (it._say) {
            const ay = (G.ATLAS[f.ico] && G.ATLAS[f.ico].ay) || 54;
            R._roomBubbles.push({ text: it._say.text, x: it.x, y: it.y - Math.min(82, ay + 6) - hop, alpha: Math.min(1, it._say.t / 0.35), bg: '#fffaf0', prio: 4, t: it._say.t });
          }
          drawRoomSel(ctx, it, UI);
        },
      });
    }
    for (const d of inDangos) {
      const seatIt = d.rSeat != null ? fItems.find((o) => o.id === d.rSeat) : null;
      const seatF = seatIt && SN.FURN[seatIt.k];
      const sortY = seatIt ? seatIt.y + 0.5 : d.ry;
      mid.push({
        y: sortY, ord: 1,
        f: () => {
          drawDango(d, t, ctx, d.rx, d.ry, true);
          // 睡在双人床上时给小肚子盖上手绘荷叶边小被子，告别代码方块感！
          if (seatF && seatF.isBed && d.rSt === 'nap') {
            const qKey = seatIt.k === 'candy_bed' ? 'quilt_candy' : seatIt.k === 'bed_canopy' ? 'quilt_canopy' : seatIt.k === 'mush_bed' ? 'quilt_mush' : 'quilt_cloud';
            if (IMGS[qKey] && G.ATLAS[qKey]) {
              spr(qKey, d.rx, d.ry - 4 + Math.sin(t * 2.1 + d.id) * 0.6, { s: 0.94 });
            } else {
              ctx.save();
              ctx.fillStyle = seatIt.k === 'candy_bed' ? 'rgba(255, 206, 226, 0.9)' : seatIt.k === 'bed_canopy' ? 'rgba(248, 206, 232, 0.86)' : seatIt.k === 'mush_bed' ? 'rgba(255, 224, 186, 0.9)' : 'rgba(176, 218, 250, 0.86)';
              ctx.strokeStyle = NAVY; ctx.lineWidth = 1.6;
              rr(ctx, d.rx - 18, d.ry - 14, 36, 15, 7);
              ctx.fill(); ctx.stroke();
              ctx.restore();
            }
          }
        },
      });
    }
    mid.sort((a, b) => (a.y - b.y) || (a.ord - b.ord));
    for (const u of mid) u.f();
    drawBubbles(ctx, R._roomBubbles, W);
    R._roomBubbles = null;

    if (!inDangos.length) {
      pill(`这间${spec.name}还空着 · 团灵累了会自动来休息`, W / 2, H - 24, { size: 11, bg: 'rgba(255,255,255,0.92)' });
    }
    if (UI.roomEdit) {
      ctx.save(); ctx.strokeStyle = 'rgba(47,111,181,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.strokeRect(4, FL, W - 8, H - FL - 4); ctx.restore();
    }
    // 3. 室内特效（爱心 / 料理 / zzz）
    for (const f of R.roomFx) drawFx(f);
    R.ctx = prevCtx;
  };

  function drawRoomSel(ctx, it, UI) {
    if (!UI.roomEdit) return;
    const r = R.furnRect(it);
    const sel = UI.roomSel === it.id;
    ctx.save();
    ctx.strokeStyle = sel ? '#2f6fb5' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = sel ? 2.4 : 1.5; ctx.setLineDash([5, 4]);
    rr(ctx, r.x0 - 2, r.y0 - 2, r.x1 - r.x0 + 4, r.y1 - r.y0 + 4, 8); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------ 🐠 活体星光生态水族馆渲染
  R.aquaSwimmers = new Map();
  R.aquaFood = [];
  R.aquaBubbles = [];
  R.aquaFx = [];

  R.dropAquaFood = function (x, y) {
    for (let i = 0; i < 4; i++) {
      R.aquaFood.push({ x: x + (Math.random() * 24 - 12), y: Math.max(18, y + (Math.random() * 10 - 5)), vy: 14 + Math.random() * 8, ttl: 8, t: 0 });
    }
  };
  R.spawnAquaPop = function (x, y, text) {
    for (let i = 0; i < 10; i++) R.aquaFx.push({ k: 'spark', x: x + (Math.random() * 26 - 13), y: y + (Math.random() * 22 - 11), vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 40, ttl: 0.9, t: 0, s: 0.18 });
    if (text) R.aquaFx.push({ k: 'text', x, y: y - 10, vy: -20, ttl: 1.5, t: 0, text, bg: '#fff5cf' });
  };
  R.hitAquaBubble = function (x, y) {
    for (let i = R.aquaBubbles.length - 1; i >= 0; i--) {
      const b = R.aquaBubbles[i];
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 8) { R.aquaBubbles.splice(i, 1); return b; }
    }
    return null;
  };

  R.drawAquarium = function (cv, S) {
    if (!cv || !S) return;
    const W = 384, H = 214, dpr = Math.max(1, G.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d'), t = R.t, dt = 1 / 60;
    const prevCtx = R.ctx; R.ctx = ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. 手绘海底星光背景（带柔和阳光水波光柱）
    const bg = IMGS.aquarium_bg;
    if (bg && bg.complete && bg.naturalWidth > 0) ctx.drawImage(bg, 0, 0, W, H);
    else {
      const gr = ctx.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#9eeeff'); gr.addColorStop(0.65, '#5caae8'); gr.addColorStop(1, '#3e7cc2');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f6dfb8'; ctx.fillRect(0, H - 36, W, 36);
    }
    // 动态水波斜光柱
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const rx = 50 + i * 95 + Math.sin(t * 0.7 + i) * 14;
      const g = ctx.createLinearGradient(rx, 0, rx + 26, H * 0.78);
      g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(rx - 14, 0); ctx.lineTo(rx + 20, 0); ctx.lineTo(rx + 46, H * 0.78); ctx.lineTo(rx - 2, H * 0.78); ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // 2. 更新并绘制鱼粮
    for (let i = R.aquaFood.length - 1; i >= 0; i--) {
      const f = R.aquaFood[i];
      f.t += dt; f.y = Math.min(H - 22, f.y + f.vy * dt);
      if (f.t >= f.ttl) { R.aquaFood.splice(i, 1); continue; }
      ctx.save(); ctx.fillStyle = '#ffe082'; ctx.strokeStyle = '#9c6820'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, 6.3); ctx.fill(); ctx.stroke(); ctx.restore();
    }

    // 3. 活体游动小鱼（支持异色/硕大/炫彩变体渲染 + 自动游向鱼粮！）
    const fishList = (S.aquarium && Array.isArray(S.aquarium.fish)) ? S.aquarium.fish : [];
    const aliveIds = new Set(fishList.map((f) => f.id));
    for (const id of Array.from(R.aquaSwimmers.keys())) if (!aliveIds.has(id)) R.aquaSwimmers.delete(id);
    for (const f of fishList) {
      let sw = R.aquaSwimmers.get(f.id);
      if (!sw) {
        sw = { x: 54 + Math.random() * (W - 108), y: 42 + Math.random() * (H - 96), vx: (Math.random() < 0.5 ? 1 : -1) * (18 + Math.random() * 16), vy: 0, ph: Math.random() * 6.3, dir: 1 };
        R.aquaSwimmers.set(f.id, sw);
      }
      sw.ph += dt * 3.0;
      if (R.aquaFood.length) {
        const tgt = R.aquaFood[0];
        const dx = tgt.x - sw.x, dy = tgt.y - sw.y, dd = Math.hypot(dx, dy);
        if (dd < 14) R.aquaFood.shift();
        else { sw.vx += ((dx / dd) * 48 - sw.vx) * dt * 2.5; sw.vy += ((dy / dd) * 34 - sw.vy) * dt * 2.5; }
      } else {
        sw.vy += (Math.sin(sw.ph * 0.6) * 8 - sw.vy) * dt * 1.6;
        if (Math.abs(sw.vx) < 12) sw.vx = (sw.vx >= 0 ? 1 : -1) * 18;
      }
      sw.x += sw.vx * dt; sw.y += sw.vy * dt;
      if (sw.x < 34) { sw.x = 34; sw.vx = Math.abs(sw.vx); }
      else if (sw.x > W - 34) { sw.x = W - 34; sw.vx = -Math.abs(sw.vx); }
      if (sw.y < 30) { sw.y = 30; sw.vy = Math.abs(sw.vy); }
      else if (sw.y > H - 40) { sw.y = H - 40; sw.vy = -Math.abs(sw.vy); }
      sw.dir = sw.vx >= 0 ? 1 : -1;

      const def = SN.FISH[f.k];
      if (!def) continue;
      const sc = (def.rarity === 'UR' ? 0.92 : 0.78) * (f.variant === 'giant' ? 1.24 : 1);
      const filt = f.variant === 'shiny' ? 'hue-rotate(150deg) saturate(1.35)' : f.variant === 'prism' ? `hue-rotate(${(t * 95) % 360}deg) saturate(1.55)` : undefined;
      spr(def.ico, sw.x, sw.y + Math.sin(sw.ph) * 2.5, { sx: -sw.dir * sc, sy: sc, rot: Math.sin(sw.ph * 1.4) * 0.07, filter: filt });
    }

    // 4. 漂浮可点击星光泡泡（与 S.aquarium.bubbles 数量同步！）
    const wantB = (S.aquarium && S.aquarium.bubbles) || 0;
    while (R.aquaBubbles.length < wantB) {
      R.aquaBubbles.push({ x: 46 + Math.random() * (W - 92), y: H - 46 - Math.random() * 75, r: 12 + Math.random() * 3, ph: Math.random() * 6.3 });
    }
    if (R.aquaBubbles.length > wantB) R.aquaBubbles.length = wantB;
    for (const b of R.aquaBubbles) {
      b.ph += dt * 2.4;
      b.y = Math.max(30, b.y - 4.5 * dt);
      if (b.y <= 32) b.y = H - 48;
      const bx = b.x + Math.sin(b.ph) * 5;
      ctx.save();
      const gr = ctx.createRadialGradient(bx - 3, b.y - 3, 2, bx, b.y, b.r);
      gr.addColorStop(0, 'rgba(255,255,255,0.92)');
      gr.addColorStop(0.55, 'rgba(215,245,255,0.58)');
      gr.addColorStop(1, 'rgba(255,212,248,0.72)');
      ctx.fillStyle = gr; ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(bx, b.y, b.r, 0, 6.3); ctx.fill(); ctx.stroke();
      spr('icon_sparkle', bx, b.y + 4, { s: 0.25, alpha: 0.9 });
      ctx.restore();
    }

    if (!fishList.length) pill('点右侧「放养」把钓到的奇幻小鱼放进星光水族馆吧！', W / 2, H / 2, { size: 11.5, bg: 'rgba(255,255,255,0.92)' });
    for (let i = R.aquaFx.length - 1; i >= 0; i--) {
      const fx = R.aquaFx[i]; fx.t += dt;
      if (fx.t >= fx.ttl) { R.aquaFx.splice(i, 1); continue; }
      if (fx.vx) fx.x += fx.vx * dt;
      if (fx.vy) fx.y += fx.vy * dt;
      drawFx(fx);
    }
    R.ctx = prevCtx;
  };

  function drawGhost(g) {
    const ok = g.ok !== false;
    spr(SN.spriteKey(g), g.x, g.y, { alpha: 0.78, filter: ok ? 'none' : 'sepia(1) saturate(4) hue-rotate(-50deg)' });
  }

  function drawBuildOverlay(S, UI) {
    const ctx = R.ctx;
    const mark = (it, col) => {
      const f = SN.footprint(it);
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]);
      rr(ctx, f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0, 6); ctx.stroke(); ctx.restore();
    };
    if (UI.ghost) mark(UI.ghost, UI.ghost.ok === false ? '#ff5a6e' : '#5ad07a');
    const sel = UI.sel != null ? SN.item(S, UI.sel) : null;
    if (sel) {
      mark(sel, UI.dragBad && UI.dragBad.id === sel.id ? '#ff5a6e' : '#ffffff');
      const r = R.itemRect(sel);
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
      rr(ctx, r.x0 - 3, r.y0 - 3, r.x1 - r.x0 + 6, r.y1 - r.y0 + 6, 8); ctx.stroke(); ctx.restore();
    }
  }

  function drawFx(f) {
    const ctx = R.ctx, p = f.t / f.ttl;
    const fade = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
    if (f.k === 'drop') { ctx.save(); ctx.globalAlpha = fade; drop(ctx, f.x, f.y, 3.2); ctx.restore(); }
    else if (f.k === 'dust') { ctx.save(); ctx.globalAlpha = 0.6 * fade; ctx.fillStyle = '#b98a5a'; ctx.beginPath(); ctx.arc(f.x, f.y, 3 + p * 5, 0, 6.3); ctx.fill(); ctx.restore(); }
    else if (f.k === 'spark') { spr('icon_sparkle', f.x, f.y + 12, { s: f.s * (0.6 + 0.6 * Math.sin(p * Math.PI)), alpha: fade, rot: f.t * 2 }); }
    else if (f.k === 'heart') { ctx.save(); ctx.globalAlpha = fade; heart(ctx, f.x, f.y, 7 + p * 2, '#ff8fb0'); ctx.restore(); }
    else if (f.k === 'petal') {
      ctx.save(); ctx.globalAlpha = 0.85 * fade; ctx.translate(f.x, f.y); ctx.rotate((f.r || 0) + f.t * 2.2);
      ctx.fillStyle = '#ffb8d4'; ctx.strokeStyle = '#d4749c'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.ellipse(0, 0, 4.2, 2.3, 0, 0, 6.3); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    else if (f.k === 'zzz') {
      ctx.save(); ctx.globalAlpha = 0.85 * fade; ctx.font = 'bold 12px "Microsoft YaHei UI",sans-serif';
      ctx.fillStyle = '#6da8db'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
      ctx.strokeText('z', f.x, f.y); ctx.fillText('z', f.x, f.y); ctx.restore();
    }
    else if (f.k === 'ripple') {
      const rad = 2 + (f.maxR || 14) * p;
      ctx.save();
      ctx.strokeStyle = `rgba(232, 248, 255, ${0.72 * (1 - p)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, rad, rad * 0.36, 0, 0, 6.3); ctx.stroke();
      ctx.restore();
    }
    else if (f.k === 'snowpuff') {
      ctx.save();
      ctx.fillStyle = `rgba(255, 255, 255, ${0.88 * fade})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, (f.s || 2.6) * (1 - 0.3 * p), 0, 6.3); ctx.fill();
      ctx.restore();
    }
    else if (f.k === 'note') {
      ctx.save(); ctx.globalAlpha = fade; ctx.font = 'bold 14px "Microsoft YaHei UI",sans-serif';
      ctx.fillStyle = '#f5a623'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
      ctx.strokeText(f.sym || '♪', f.x, f.y); ctx.fillText(f.sym || '♪', f.x, f.y); ctx.restore();
    }
    else if (f.k === 'ember') {
      ctx.save(); ctx.globalAlpha = 0.9 * fade;
      ctx.fillStyle = p < 0.45 ? '#ffe066' : '#ff7b3b';
      ctx.beginPath(); ctx.arc(f.x, f.y, (f.s || 2.5) * (1 - 0.4 * p), 0, 6.3); ctx.fill(); ctx.restore();
    }
    else if (f.k === 'breath') {
      ctx.save(); ctx.globalAlpha = 0.52 * (1 - p);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(f.x, f.y, (f.s || 4) * (0.7 + p * 0.9), 0, 6.3); ctx.fill(); ctx.restore();
    }
    else if (f.k === 'text') { pill(f.text, f.x, f.y, { icon: f.icon, alpha: fade, bg: f.bg }); }
  }

  /** 鼠标划过草地时的轻互动反馈（按天气轻扬蒲公英星点 / 樱瓣 / 雪粉 / 水波） */
  R.onMeadowHover = function (wx, wy, S) {
    const now = performance.now();
    if (now - R._lastHoverFx < 110) return;
    if (wy < R.hillY(wx) + 6) return;
    R._lastHoverFx = now;
    const env = (S && SN.resolveEnv) ? SN.resolveEnv(S) : { weather: 'clear' };
    if (env.weather === 'rain') {
      R.fx.push({ k: 'ripple', x: wx, y: wy, maxR: 13, ttl: 0.55, t: 0 });
    } else if (env.weather === 'snow') {
      R.fx.push({ k: 'snowpuff', x: wx, y: wy - 4, vx: (Math.random() - 0.5) * 26, vy: -18 - Math.random() * 14, ttl: 0.75, t: 0, s: 2.8 });
    } else if (env.weather === 'sakura') {
      R.fx.push({ k: 'petal', x: wx, y: wy - 4, vx: 12 + Math.random() * 14, vy: -16 - Math.random() * 14, ttl: 0.95, t: 0, r: Math.random() * 6 });
    } else {
      R.fx.push({ k: 'spark', x: wx, y: wy - 5, vx: (Math.random() - 0.5) * 22, vy: -18 - Math.random() * 14, ttl: 0.78, t: 0, s: 0.14 });
    }
  };

  /** 📷 小窝明信片导出器：一键合成带梦幻天空底色 + 绘本相框 + 日期印章的高清 PNG 明信片！ */
  R.exportPostcard = function (S, UI, skyStyle) {
    if (!R.canvas) return null;
    const sw = R.VW || 1200, sh = R.VH || 300;
    const pad = skyStyle === 'transparent' ? 0 : 14;
    const sc = 2;
    const out = document.createElement('canvas');
    out.width = Math.round((sw + pad * 2) * sc);
    out.height = Math.round((sh + pad * 2) * sc);
    const c = out.getContext('2d');
    c.scale(sc, sc);
    if (skyStyle !== 'transparent') {
      // 奶油明信片外框 + 梦幻天空背景
      c.fillStyle = '#fffdf8';
      rr(c, 0, 0, sw + pad * 2, sh + pad * 2, 18); c.fill();
      c.save();
      rr(c, pad, pad, sw, sh, 12); c.clip();
      const g = c.createLinearGradient(0, pad, 0, pad + sh);
      if (skyStyle === 'night') { g.addColorStop(0, '#1e2754'); g.addColorStop(0.55, '#3b4a8a'); g.addColorStop(1, '#5869ab'); }
      else if (skyStyle === 'dusk') { g.addColorStop(0, '#ff9f87'); g.addColorStop(0.5, '#ffd0a8'); g.addColorStop(1, '#ffeec8'); }
      else if (skyStyle === 'sakura') { g.addColorStop(0, '#ffc4df'); g.addColorStop(0.55, '#ffe3f1'); g.addColorStop(1, '#fff6fa'); }
      else if (skyStyle === 'aurora') { g.addColorStop(0, '#18244a'); g.addColorStop(0.42, '#2a6f7f'); g.addColorStop(0.75, '#6b5399'); g.addColorStop(1, '#2c3d72'); }
      else { g.addColorStop(0, '#8ad3ff'); g.addColorStop(0.55, '#c8eeff'); g.addColorStop(1, '#eefaff'); }
      c.fillStyle = g; c.fillRect(pad, pad, sw, sh);
      // 夜晚/极光天空点缀闪烁小星星
      if (skyStyle === 'night' || skyStyle === 'aurora') {
        const sr = mulberry(9021);
        for (let i = 0; i < 65; i++) {
          c.fillStyle = `rgba(255,252,224,${0.35 + sr() * 0.6})`;
          c.beginPath(); c.arc(pad + sr() * sw, pad + sr() * sh * 0.55, 0.9 + sr() * 1.4, 0, 6.3); c.fill();
        }
      }
      c.drawImage(R.canvas, pad, pad, sw, sh);
      // 右下角绘本明信片印章
      const dt = new Date();
      const ds = `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, '0')}.${String(dt.getDate()).padStart(2, '0')}`;
      const stamp = `✦ 星屑小窝 · ${ds} · 🐾 ${S ? S.dangos.length : 1}只团灵`;
      c.font = 'bold 12px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
      const tw = c.measureText(stamp).width + 20;
      const sx = pad + sw - tw - 12, sy = pad + sh - 32;
      c.fillStyle = 'rgba(255,253,248,0.88)'; c.strokeStyle = NAVY; c.lineWidth = 1.6;
      rr(c, sx, sy, tw, 24, 12); c.fill(); c.stroke();
      c.fillStyle = NAVY; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(stamp, sx + tw / 2, sy + 12.5);
      c.restore();
    } else {
      c.drawImage(R.canvas, 0, 0, sw, sh);
    }
    const stampName = `stardust_nest_${new Date().toISOString().slice(0, 10)}.png`;
    return { dataUrl: out.toDataURL('image/png'), filename: stampName };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);

