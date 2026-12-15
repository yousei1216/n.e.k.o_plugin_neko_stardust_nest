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
  R.clouds = [];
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
      im.src = `assets/img/${k}.png`;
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
    for (let i = 0; i < 6; i++) R.clouds.push({ x: r() * R.VW, y: 4 + r() * 30, s: 0.55 + r() * 0.5, v: 3 + r() * 5 });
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

  function buildGround() {
    const W = (R.S && R.S.view) ? R.S.view.w : R.VW;
    const H = (R.S && R.S.view) ? R.S.view.h : R.VH;
    const dpr = Math.min(R.dpr, 4096 / Math.max(W, 1), 2048 / Math.max(H, 1));
    const g = document.createElement('canvas');
    g.width = Math.max(1, Math.round(W * dpr)); g.height = Math.max(1, Math.round(H * dpr));
    const c = g.getContext('2d');
    c.scale(dpr, dpr);
    const rnd = mulberry(1234);
    // 草地主体
    c.beginPath();
    c.moveTo(0, R.hillY(0));
    for (let x = 0; x <= W; x += 4) c.lineTo(x, R.hillY(x));
    c.lineTo(W, H + 4); c.lineTo(0, H + 4); c.closePath();
    const grd = c.createLinearGradient(0, SN.GROUND_TOP - 10, 0, H);
    grd.addColorStop(0, '#bdea8e'); grd.addColorStop(0.35, '#a3da7c'); grd.addColorStop(1, '#86c872');
    c.fillStyle = grd; c.fill();
    c.save(); c.clip();
    // 斑驳的草地纹理
    for (let i = 0; i < W / 6; i++) {
      const x = rnd() * W, y = SN.GROUND_TOP - 6 + rnd() * (H - SN.GROUND_TOP + 6);
      c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,210,0.16)' : 'rgba(40,120,70,0.10)';
      c.beginPath(); c.ellipse(x, y, 10 + rnd() * 26, 3 + rnd() * 7, 0, 0, 6.3); c.fill();
    }
    // 小草丛
    for (let i = 0; i < W / 14; i++) {
      const x = rnd() * W, y = R.hillY(x) + 10 + rnd() * (H - SN.GROUND_TOP);
      c.strokeStyle = 'rgba(60,140,80,0.55)'; c.lineWidth = 1.6; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x - 3, y); c.lineTo(x - 4.5, y - 5);
      c.moveTo(x, y); c.lineTo(x, y - 7);
      c.moveTo(x + 3, y); c.lineTo(x + 4.5, y - 5);
      c.stroke();
    }
    // 小花
    const cols = ['#ffd6e0', '#ffffff', '#fff2a8', '#d9ecff'];
    for (let i = 0; i < W / 60; i++) {
      const x = rnd() * W, y = R.hillY(x) + 18 + rnd() * (H - SN.GROUND_TOP - 24);
      c.fillStyle = cols[(rnd() * cols.length) | 0];
      for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.256) * 3, y + Math.sin(k * 1.256) * 3, 2.1, 0, 6.3); c.fill(); }
      c.fillStyle = '#ffcf5a'; c.beginPath(); c.arc(x, y, 1.8, 0, 6.3); c.fill();
    }
    c.restore();
    // 上沿描边 + 高光
    c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, R.hillY(0));
    for (let x = 0; x <= W; x += 4) c.lineTo(x, R.hillY(x));
    c.strokeStyle = NAVY; c.lineWidth = 3.4; c.stroke();
    c.beginPath(); c.moveTo(0, R.hillY(0) + 3.5);
    for (let x = 0; x <= W; x += 4) c.lineTo(x, R.hillY(x) + 3.5);
    c.strokeStyle = 'rgba(235,255,200,0.75)'; c.lineWidth = 2; c.stroke();
    R.ground = g;
  }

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
    } else if (e.type === 'equip' && e.dango) {
      const d = e.dango;
      for (let i = 0; i < 8; i++) fx.push({ k: 'spark', x: d.x + (Math.random() * 48 - 24), y: d.y - 12 - Math.random() * 44, vx: Math.random() * 40 - 20, vy: -25 - Math.random() * 25, ttl: 0.9, t: 0, s: 0.18 + Math.random() * 0.14 });
    } else if (e.type === 'gacha_dango' && e.dango) {
      const d = e.dango, n = e.rarity === 'SSR' ? 28 : e.rarity === 'SR' ? 16 : 8;
      for (let i = 0; i < n; i++) fx.push({ k: e.dango.coat === 'sakura' && i % 2 ? 'petal' : 'spark', x: d.x + (Math.random() * 70 - 35), y: d.y - 10 - Math.random() * 54, vx: Math.random() * 90 - 45, vy: -40 - Math.random() * 55, ttl: 1.3 + Math.random() * 0.6, t: 0, s: 0.22 + Math.random() * 0.18, r: Math.random() * 6 });
    } else if (e.type === 'text') {
      fx.push({ k: 'text', x: e.x, y: e.y, vy: -26, ttl: e.ttl || 1.6, t: 0, text: e.text, icon: e.icon, bg: e.bg });
    }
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
      if (d.coat === 'sakura' && Math.random() < dt * 1.4) {
        R.fx.push({ k: 'petal', x: d.x + (Math.random() * 34 - 17), y: d.y - (d.z || 0) - 34 - Math.random() * 10, vx: 10 + Math.random() * 12, vy: 12 + Math.random() * 10, ttl: 1.5, t: 0, r: Math.random() * 6 });
      } else if ((d.coat === 'starry' || d.role === 'yui' || d.role === 'royal') && Math.random() < dt * (d.role === 'yui' || d.role === 'royal' ? 2.2 : 1.3)) {
        R.fx.push({ k: 'spark', x: d.x + (Math.random() * 38 - 19), y: d.y - (d.z || 0) - 10 - Math.random() * 38, vx: 0, vy: -10, ttl: 0.9, t: 0, s: 0.13 + Math.random() * 0.08 });
      } else if (d.buff && Math.random() < dt * 1.5) {
        R.fx.push({ k: 'spark', x: d.x + (Math.random() * 32 - 16), y: d.y - (d.z || 0) - 16 - Math.random() * 28, vx: 0, vy: -14, ttl: 0.8, t: 0, s: 0.14 });
      }
    }
    const cloudMax = ((R.S && R.S.view) ? R.S.view.w : R.VW) - SN.TAB_W + 80;
    for (const c of R.clouds) { c.x += c.v * dt; if (c.x > cloudMax) c.x = -160; }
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
    // 云（飘在天空里，天空本来是透明的 → 它们会成为「凸出来」的轮廓）
    for (const c of R.clouds) spr('decor_cloud', c.x, c.y + 50 * c.s, { s: c.s });
    ctx.drawImage(R.ground, 0, 0, WW, WH);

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
      if (UI.hoverPlot === it.id && !UI.building) {
        const r = R.itemRect(it);
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]);
        rr(ctx, r.x0 + 6, r.y0 + 6, r.x1 - r.x0 - 12, r.y1 - r.y0 - 10, 10); ctx.stroke(); ctx.restore();
      }
    }

    // 立体物件：按脚底 y 排序
    const up = [];
    for (const it of S.items) {
      if (it.t === 'plot') { if (it.crop) { const a = cropAnchor(it); up.push({ y: a.y + 1, f: () => drawCrop(it, a, t) }); } }
      else if (it.t === 'figurine') up.push({ y: it.y, f: () => drawFigurine(it, t, UI.dragBad && UI.dragBad.id === it.id ? 0.55 : 1) });
      else up.push({ y: it.y, f: () => spr(SN.spriteKey(it), it.x, it.y, { alpha: UI.dragBad && UI.dragBad.id === it.id ? 0.55 : 1 }) });
    }
    for (const d of S.dangos) if (!d.inHouse) up.push({ y: d.y, f: () => drawDango(d, t) });
    if (UI.ghost) { const gi = UI.ghost; up.push({ y: gi.y + 0.5, f: () => drawGhost(gi) }); }
    up.sort((a, b) => a.y - b.y);
    for (const u of up) u.f();

    // 小屋里有人休息时，屋顶冒个温馨小气泡
    const house = SN.house && SN.house(S);
    if (house && !UI.building) {
      const inN = S.dangos.filter((d) => d.inHouse).length;
      if (inN > 0) {
        const b = Math.sin(t * 2.5) * 2;
        pill(`🏠 ${inN}只休息中`, house.x, house.y - 114 + b, { size: 11, bg: '#fff8e2' });
      }
    }

    // 钓鱼：鱼线 / 浮漂（盖在池塘和团灵上面）
    for (const it of S.items) if (SN.isPond(it) && it.fs) drawFishing(S, it, t);
    // 作物上方的提示气泡 / 进度条
    for (const it of plots) drawIndicators(it, t);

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
    // 鱼竿：团灵手里一根小棍；玩家抛竿则立在池塘左边
    let tipX, tipY;
    if (dg) { tipX = dg.x + 20; tipY = dg.y - 38; ctx.save(); ctx.strokeStyle = '#8c6a4a'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(dg.x + 4, dg.y - 18); ctx.lineTo(tipX, tipY); ctx.stroke(); ctx.restore(); }
    else { tipX = it.x - 40; tipY = it.y - 40; ctx.save(); ctx.strokeStyle = '#8c6a4a'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(it.x - 52, it.y - 4); ctx.lineTo(tipX, tipY); ctx.stroke(); ctx.restore(); }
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
      const inN = R.S.dangos.filter((d) => d.inHouse).length;
      s = `${SN.CATALOG.house[it.k].name} · 点击进屋看看 / 做料理${inN ? '（屋里 ' + inN + ' 只）' : ''}`;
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
  function composeBody(k, A, d, bx0, by0, bx1, by1, isYui, pose) {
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
      oc.globalCompositeOperation = 'multiply'; oc.globalAlpha = 0.88;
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
      let topF, hF, wF;
      if (isYui) { topF = flat ? 0.56 : 0.48; hF = flat ? 0.46 : 0.52; wF = 0.88; }
      else { topF = tall ? 0.48 : 0.56; hF = tall ? 0.48 : 0.45; wF = d.role === 'all' ? 0.72 : 0.78; }
      const ow = bw * wF, oh = bh * hF, oy = by0 + bh * topF;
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
    const role = SN.ROLES[d.role], isYui = role && role.sprite === 'yui', isRoyal = role && role.sprite === 'royal';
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
      const hop = isRoyal ? Math.abs(Math.sin(d.age * 10)) * 7 : Math.abs(Math.sin(d.age * 9)) * 3;
      bob = -hop;
      if (isRoyal) { sy = 1 + (hop > 3 ? 0.08 : -0.07); sx = 1 / sy; }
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
    const needComp = (d.coat && d.coat !== 'normal') || !!wear.outfit;
    const bodyImg = needComp ? composeBody(k, A, d, bx0, by0, bx1, by1, isYui, pose) : null;
    const flat = pose === 'bonk' || pose === 'sleepy';
    const tall = pose === 'held_lazy';
    const fitS = Math.max(0.84, Math.min(1.08, bw / 48));
    const eyeY = isYui ? by0 + bh * (flat ? 0.54 : pose === 'fly_joy' ? 0.46 : 0.36) : by0 + bh * (tall ? 0.38 : 0.50);
    const neckY = isYui ? by0 + bh * (flat ? 0.72 : 0.54) : by0 + bh * (tall ? 0.55 : 0.74);
    const hatY = by0 + (isYui ? (flat ? 2 : 5) : 1);
    const backY = by0 + bh * (isYui ? 0.62 : 0.56);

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
      drawAcc(ctx, wear.face, cx, fg.anchor === 'eyes' ? eyeY : neckY, fitS, 0);
    }
    // 4. 头饰（皇冠 / 天使光环 / 草莓贝雷帽，带轻微二次弹性晃动）
    if (wear.hat && SN.GEAR[wear.hat]) {
      const hg = SN.GEAR[wear.hat];
      const fy = hg.float ? Math.sin(t * 4 + d.id) * 2.2 : 0;
      drawAcc(ctx, wear.hat, cx, hatY + fy, fitS, indoor ? 0 : (d.accLag || 0));
    }
    ctx.restore();

    // 看电视前排氛围：给正在围观的小团灵脚边摆一桶手绘猫耳爆米花！
    if (!indoor && d.st === 'watch') {
      const side = (d.id % 2 === 0) ? 1 : -1;
      const pcx = px + side * 21, pcy = py - 1;
      if (IMGS.prop_popcorn) spr('prop_popcorn', pcx, pcy, { rot: Math.sin(t * 2.5 + d.id) * 0.04 });
    }

    if (d.say) {
      const a = Math.min(1, d.say.t / 0.35);
      pill(d.say.text, px, py - z - (bh || 48) - (wear.hat ? 22 : 12), { size: 12, alpha: a });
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
      pill(it._say.text, it.x, it.y - 82 - hop, { size: 12, alpha: a, bg: '#fff5fc' });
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

  // ------------------------------------------------------------ 小屋室内实景渲染（340×208）
  R.furnRect = function (it) {
    const f = SN.FURN[it.k], a = (f && G.ATLAS[f.ico]) || { w: 60, h: 50, ax: 30, ay: 50 };
    return { x0: it.x - a.ax, y0: it.y - a.ay, x1: it.x - a.ax + a.w, y1: it.y - a.ay + a.h };
  };

  R.drawRoom = function (cv, S, UI) {
    if (!cv) return;
    const W = SN.ROOM_W, H = SN.ROOM_H, dpr = Math.max(1, G.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ctx = cv.getContext('2d'), t = R.t;
    const prevCtx = R.ctx;
    R.ctx = ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const house = SN.house && SN.house(S);
    const skin = house ? house.k : 'blue';
    // 1. 墙壁（随房屋皮肤换配色！）
    const wallBg = skin === 'pink' ? '#fff0f5' : skin === 'night' ? '#e6ecfa' : '#edf7ff';
    const stripe = skin === 'pink' ? 'rgba(255,195,215,0.3)' : skin === 'night' ? 'rgba(155,175,230,0.28)' : 'rgba(165,212,245,0.28)';
    ctx.fillStyle = wallBg; ctx.fillRect(0, 0, W, SN.ROOM_FLOOR);
    ctx.fillStyle = stripe;
    for (let x = 0; x < W; x += 22) ctx.fillRect(x, 0, 10, SN.ROOM_FLOOR);
    // 墙裙 + 踢脚线
    ctx.fillStyle = '#fff9ef'; ctx.fillRect(0, SN.ROOM_FLOOR - 22, W, 22);
    ctx.fillStyle = '#d9b995'; ctx.fillRect(0, SN.ROOM_FLOOR - 24, W, 3);
    ctx.fillStyle = '#c8a178'; ctx.fillRect(0, SN.ROOM_FLOOR - 2, W, 3);
    // 温馨窗户（窗外飘云）
    const wx = 128, wy = 16, ww = 84, wh = 54;
    ctx.save();
    rr(ctx, wx, wy, ww, wh, 10); ctx.fillStyle = skin === 'night' ? '#3d4c7a' : '#bce4ff'; ctx.fill();
    ctx.clip();
    if (skin === 'night') {
      ctx.fillStyle = '#fff3a8';
      for (const [sx, sy] of [[144, 30], [166, 24], [192, 36], [178, 50]]) { ctx.beginPath(); ctx.arc(sx, sy, 2, 0, 6.3); ctx.fill(); }
    } else {
      const cx = wx + ((t * 6) % (ww + 36)) - 18;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath(); ctx.arc(cx, wy + 22, 9, 0, 6.3); ctx.arc(cx + 9, wy + 20, 11, 0, 6.3); ctx.arc(cx + 18, wy + 23, 8, 0, 6.3); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = NAVY; ctx.lineWidth = 2.4; rr(ctx, wx, wy, ww, wh, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke();
    // 暖木地板
    const fl = ctx.createLinearGradient(0, SN.ROOM_FLOOR, 0, H);
    fl.addColorStop(0, '#f3d9b5'); fl.addColorStop(1, '#e4bf91');
    ctx.fillStyle = fl; ctx.fillRect(0, SN.ROOM_FLOOR, W, H - SN.ROOM_FLOOR);
    ctx.strokeStyle = 'rgba(155,108,65,0.22)'; ctx.lineWidth = 1;
    for (let y = SN.ROOM_FLOOR + 16; y < H; y += 17) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // 门口小垫子
    ctx.fillStyle = 'rgba(255,244,218,0.8)'; ctx.strokeStyle = '#c49664'; ctx.lineWidth = 1.6;
    rr(ctx, W / 2 - 26, H - 14, 52, 12, 6); ctx.fill(); ctx.stroke();

    // 2. 家具与屋里团灵分层绘制
    const fItems = (S.room && S.room.items) ? S.room.items : [];
    const inDangos = S.dangos.filter((d) => d.inHouse);
    // 底层地毯
    for (const it of fItems) {
      const f = SN.FURN[it.k];
      if (f && f.layer === 'floor') { spr(f.ico, it.x, it.y); drawRoomSel(ctx, it, UI); }
    }
    // 中后景家具 + 团灵按 y 排序（坐在家具上的团灵紧跟该家具之后画）
    const mid = [];
    for (const it of fItems) {
      const f = SN.FURN[it.k];
      if (!f || f.layer === 'floor') continue;
      mid.push({
        y: it.y, ord: 0,
        f: () => {
          if (it.k === 'lamp_star') {
            ctx.save();
            const lg = ctx.createRadialGradient(it.x, it.y - 68, 4, it.x, it.y - 68, 52);
            lg.addColorStop(0, 'rgba(255,232,145,0.48)');
            lg.addColorStop(1, 'rgba(255,232,145,0)');
            ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(it.x, it.y - 68, 52, 0, 6.3); ctx.fill();
            ctx.restore();
          }
          spr(f.ico, it.x, it.y);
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
          // 睡在双人床上时给小肚子盖上一条柔柔的小被角，超级治愈！
          if (seatF && seatF.isBed && d.rSt === 'nap') {
            ctx.save();
            ctx.fillStyle = seatIt.k === 'bed_canopy' ? 'rgba(248, 206, 232, 0.86)' : 'rgba(176, 218, 250, 0.86)';
            ctx.strokeStyle = NAVY; ctx.lineWidth = 1.6;
            rr(ctx, d.rx - 18, d.ry - 14, 36, 15, 7);
            ctx.fill(); ctx.stroke();
            ctx.restore();
          }
        },
      });
    }
    mid.sort((a, b) => (a.y - b.y) || (a.ord - b.ord));
    for (const u of mid) u.f();

    if (!inDangos.length) {
      pill('屋里空荡荡的 · 团灵累了会自动回来休息', W / 2, H - 24, { size: 11, bg: 'rgba(255,255,255,0.92)' });
    }
    if (UI.roomEdit) {
      ctx.save(); ctx.strokeStyle = 'rgba(47,111,181,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.strokeRect(4, SN.ROOM_FLOOR, W - 8, H - SN.ROOM_FLOOR - 4); ctx.restore();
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
    else if (f.k === 'text') { pill(f.text, f.x, f.y, { icon: f.icon, alpha: fade, bg: f.bg }); }
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

