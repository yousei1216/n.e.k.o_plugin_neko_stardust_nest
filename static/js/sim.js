/* sim.js — 游戏逻辑（不碰 DOM / Canvas，可在 Node 里直接跑测试）。
 *
 * 核心约定
 *  - 一切「位置」都是窗口 CSS 像素。田地 / 房子 / 装饰统一叫 item：{id,t,k,x,y}，(x,y)=底边中点。
 *  - 团灵找活不记坐标，只记 plotId；每一帧都用田地「当前」位置算工位 → 田地被拖动后，
 *    团灵会自动去新位置（这是布局 DIY 的基础）。
 *  - 一块田同一时刻只能被一只团灵「认领」，避免两只抢同一件活。
 *  - 离线结算复用同一套 tick（headless 模式：团灵不走路，按时间折算）。
 */
(function (G) {
  'use strict';
  const SN = (G.SN = G.SN || {});
  const rnd = () => (SN.rng ? SN.rng() : Math.random());

  // ------------------------------------------------------------------ 状态
  SN.defaultItems = function (H) {
    H = H || SN.DEFAULT_H;
    const it = [];
    let id = 1;
    const add = (t, k, x, y) => it.push(Object.assign({ id: id++, t, k, x, y }, t === 'plot' ? { crop: null, water: 0 } : {}));
    const b = H - 4;                        // 所有坐标都相对窗口底边，窗口高度变了也不会错位
    add('house', 'blue', 112, b - 144);
    // 两排 × 三列的初始田地（后面的空位留给玩家自己建）
    for (const dy of [124, 52]) for (const x of [272, 376, 480]) add('plot', 'wood', x, b - dy);
    add('decor', 'tree_round', 30, b - 124);
    add('decor', 'pine', 214, b - 128);
    add('decor', 'cherry', 612, b - 136);
    add('decor', 'fence', 178, b - 60);
    add('decor', 'flowers', 218, b - 20);
    add('decor', 'bush', 584, b - 36);
    add('decor', 'mailbox', 40, b - 66);
    return { items: it, nextId: id };
  };

  SN.defaultRoom = function () {
    return {
      nextId: 10,
      items: [
        { id: 1, k: 'rug', x: 182, y: 182 },
        { id: 2, k: 'catbed', x: 78, y: 164 },
      ],
    };
  };

  SN.newState = function () {
    SN.setView(2048, SN.DEFAULT_H);
    const lay = SN.defaultItems(SN.DEFAULT_H);
    return {
      v: SN.VER, savedAt: Date.now(), coins: 60, stardust: 0, fertStock: 3,
      nextId: lay.nextId, items: lay.items,
      dangos: [SN.makeDango({ id: 1, role: 'all', name: '团团', x: 230, y: SN.DEFAULT_H - 40 })],
      wardrobe: ['neck_scarf'],
      figurines: [],
      gacha: { pulls: 0, pity: 0, gotYui: false },
      room: SN.defaultRoom(),
      pantry: { carrot: 2, tomato: 1, strawberry: 0, carp: 0, star: 0, koi: 0 },
      dishes: { carrot_cake: 1 },
      settings: {
        autoSow: 'carrot', autoFert: true, snap: true, brush: 'carrot', tab: 'farm', open: true, theme: 'sky',
        win: { h: SN.DEFAULT_H, wp: 100, al: 'left', op: 100, ui: 100, zoom: 100 },
        tv: { size: 'm', al: 'center', lift: 212 },
        neko: { mode: 'quiet', night: true },                      // 猫娘联动：安静档 + 0~7 点免打扰     // 小窗外观：高度 / 宽度% / 靠哪边 / 不透明度%
      },
      stats: { harv: {}, fish: {}, earned: 0, tasks: 0, rare: 0 },
      view: { w: 2048, h: SN.DEFAULT_H },
    };
  };

  SN.sanitizeWear = function (w) {
    const out = { hat: null, face: null, back: null, outfit: null };
    if (!w || typeof w !== 'object') return out;
    for (const sl of SN.SLOTS) {
      const id = w[sl];
      if (id && SN.GEAR[id] && SN.GEAR[id].slot === sl) out[sl] = id;
    }
    return out;
  };

  SN.makeDango = function (d) {
    const out = Object.assign({
      id: 0, role: 'all', name: '团灵', x: 300, y: 300,
      coat: 'normal', wear: null, stamina: 100, mood: 85, buff: null,
      // —— 运行时（不存档）——
      st: 'idle', task: null, t: 0, think: 0, idleFor: 0, age: 0, tx: 0, ty: 0,
      emo: null, emoT: 0, dir: 1, done: 0, hadWork: false,
      // —— 互动 / 物理 / 小屋室内（不存档）——
      pers: 'cheer', z: 0, vx: 0, vz: 0, spin: 0, rot: 0, bonkT: 0, say: null, chat: 25 + Math.random() * 50,
      samples: [], heldT: 0, flyT: 0, bounces: 0, accLag: 0,
      inHouse: false, rx: 170, ry: 185, rtx: 170, rty: 165, rSt: 'idle', rT: 0, rSeat: null, stayHome: 0,
    }, d);
    out.coat = SN.COATS[out.coat] ? out.coat : 'normal';
    out.wear = SN.sanitizeWear(out.wear);
    out.stamina = Math.max(0, Math.min(100, Number.isFinite(+out.stamina) ? +out.stamina : 100));
    out.mood = Math.max(0, Math.min(100, Number.isFinite(+out.mood) ? +out.mood : 85));
    if (out.buff && (!SN.DISHES[out.buff.dish] || !(out.buff.t > 0))) out.buff = null;
    return out;
  };

  SN.serialize = function (S) {
    return {
      v: SN.VER, k: SN.K, vh: Math.round(S.view.h), savedAt: Date.now(), coins: S.coins, stardust: S.stardust, fertStock: S.fertStock,
      nextId: S.nextId, settings: S.settings, stats: S.stats,
      wardrobe: Array.isArray(S.wardrobe) ? S.wardrobe.slice() : [],
      figurines: Array.isArray(S.figurines) ? S.figurines.slice() : [],
      gacha: S.gacha ? Object.assign({}, S.gacha) : { pulls: 0, pity: 0, gotYui: false },
      room: S.room ? { nextId: S.room.nextId, items: S.room.items.map((f) => ({ id: f.id, k: f.k, x: Math.round(f.x), y: Math.round(f.y) })) } : SN.defaultRoom(),
      pantry: Object.assign({}, S.pantry || {}),
      dishes: Object.assign({}, S.dishes || {}),
      items: S.items.map((i) => {
        const o = { id: i.id, t: i.t, k: i.k, x: Math.round(i.x), y: Math.round(i.y) };
        if (i.t === 'plot') { o.water = Math.round(i.water * 10) / 10; o.crop = i.crop ? Object.assign({}, i.crop) : null; }
        return o;
      }),
      dangos: S.dangos.map((d) => ({
        id: d.id, role: d.role, name: d.name, pers: d.pers, coat: d.coat || 'normal', wear: SN.sanitizeWear(d.wear),
        stamina: Math.round(d.stamina), mood: Math.round(d.mood),
        buff: d.buff && d.buff.t > 0 ? { dish: d.buff.dish, mul: d.buff.mul, t: Math.round(d.buff.t) } : null,
        x: Math.round(d.x), y: Math.round(d.y),
      })),
    };
  };

  const num = (v, d) => (Number.isFinite(+v) ? +v : (d || 0));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  SN.sanitizeWin = function (w) {
    w = w || {};
    return {
      h: clamp(Math.round(num(w.h, SN.DEFAULT_H)), 200, 520),
      wp: clamp(Math.round(num(w.wp, 100)), 35, 100),
      al: ['left', 'center', 'right'].includes(w.al) ? w.al : 'left',
      op: clamp(Math.round(num(w.op, 100)), 30, 100),
      ui: clamp(Math.round(num(w.ui, 100)), 60, 130),
      zoom: clamp(Math.round(num(w.zoom, 100)), 55, 120),
    };
  };

  /** 从存档恢复。对脚下的数据一律不信任：任何字段坏了都换成安全默认值，绝不抛异常。
   *  view = 当前窗口 {w,h}；旧存档（没有 k）会自动按 K 缩小并贴底对齐。 */
  SN.restore = function (raw, view) {
    view = view || { w: 2048, h: SN.DEFAULT_H };
    const S = SN.newState();
    SN.setView(view.w, view.h);              // newState 会按默认高度设置，这里要改回真实窗口高度
    S.view = { w: view.w, h: view.h };
    S.items = []; S.dangos = [];
    if (!raw || typeof raw !== 'object' || raw.v !== SN.VER) {
      SN.resetLayout(S);
      S.dangos.push(SN.makeDango({ id: S.nextId++, role: 'all', name: '团团', x: 230, y: view.h - 40 }));
      SN.reflow(S);
      return S;
    }
    S.coins = Math.max(0, num(raw.coins)); S.stardust = Math.max(0, num(raw.stardust)); S.fertStock = Math.max(0, Math.floor(num(raw.fertStock)));
    S.nextId = Math.max(1000, Math.floor(num(raw.nextId, 1000))); S.savedAt = num(raw.savedAt, Date.now());
    if (Array.isArray(raw.wardrobe)) {
      const ws = new Set();
      for (const id of raw.wardrobe) if (typeof id === 'string' && SN.GEAR[id]) ws.add(id);
      S.wardrobe = Array.from(ws);
    } else S.wardrobe = ['neck_scarf'];      // 旧存档升级送一条入门围巾，马上就能试换装
    if (Array.isArray(raw.figurines)) {
      const fs = new Set();
      for (const id of raw.figurines) if (typeof id === 'string' && SN.FIGURINES[id]) fs.add(id);
      S.figurines = Array.from(fs);
    } else S.figurines = [];
    const gc = raw.gacha && typeof raw.gacha === 'object' ? raw.gacha : {};
    S.gacha = { pulls: Math.max(0, Math.floor(num(gc.pulls))), pity: clamp(Math.floor(num(gc.pity)), 0, SN.GACHA.dango.pity), gotYui: !!gc.gotYui };
    // 小屋室内家具 / 食材篮 / 料理
    if (raw.room && typeof raw.room === 'object' && Array.isArray(raw.room.items)) {
      const rSeen = new Set(), rItems = [];
      let rNext = Math.max(10, Math.floor(num(raw.room.nextId, 10)));
      for (const f of raw.room.items.slice(0, 40)) {
        if (!f || !SN.FURN[f.k]) continue;
        let fid = Math.floor(num(f.id, 0)); if (fid <= 0 || rSeen.has(fid)) fid = rNext++;
        rSeen.add(fid);
        const it = { id: fid, k: f.k, x: num(f.x, 160), y: num(f.y, 160) };
        SN.clampRoomItem(it);
        rItems.push(it);
      }
      S.room = { nextId: rNext, items: rItems };
    } else S.room = SN.defaultRoom();
    if (raw.pantry && typeof raw.pantry === 'object') {
      S.pantry = {};
      for (const k of Object.keys(SN.ING_NAME)) S.pantry[k] = clamp(Math.floor(num(raw.pantry[k])), 0, 99);
    } else S.pantry = { carrot: 2, tomato: 1, strawberry: 0, carp: 0, star: 0, koi: 0 };
    if (raw.dishes && typeof raw.dishes === 'object') {
      S.dishes = {};
      for (const k of SN.DISH_ORDER) { const n = clamp(Math.floor(num(raw.dishes[k])), 0, 99); if (n > 0) S.dishes[k] = n; }
    } else S.dishes = { carrot_cake: 1 };
    const st = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    S.settings.autoSow = SN.CROPS[st.autoSow] ? st.autoSow : null;
    S.settings.brush = SN.CROPS[st.brush] ? st.brush : 'carrot';
    S.settings.autoFert = st.autoFert !== false; S.settings.snap = st.snap !== false; S.settings.open = st.open !== false;
    S.settings.tab = ['farm', 'dango', 'build', 'codex', 'settings'].includes(st.tab) ? st.tab : 'farm';
    S.settings.theme = SN.THEMES[st.theme] ? st.theme : 'sky';
    S.settings.win = SN.sanitizeWin(st.win);
    const tvc = st.tv && typeof st.tv === 'object' ? st.tv : {};
    S.settings.tv = {
      size: ['s', 'm', 'l'].includes(tvc.size) ? tvc.size : 'm',
      al: ['left', 'center', 'right'].includes(tvc.al) ? tvc.al : 'center',
      lift: clamp(Math.round(num(tvc.lift, 212)), 40, 420),
    };
    const nk = st.neko && typeof st.neko === 'object' ? st.neko : {};
    S.settings.neko = { mode: ['off', 'quiet', 'normal', 'chatty'].includes(nk.mode) ? nk.mode : 'quiet', night: nk.night !== false };
    const sx = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
    S.stats = { harv: {}, fish: {}, urCrops: {}, earned: Math.max(0, num(sx.earned)), tasks: Math.max(0, num(sx.tasks)), rare: Math.max(0, num(sx.rare)) };
    for (const u of SN.UR_CROP_ORDER) {
      const n = Math.floor(num(sx.urCrops && sx.urCrops[u]));
      if (n > 0) S.stats.urCrops[u] = n;
    }
    for (const c of SN.FISH_ORDER) {
      const h = sx.fish && sx.fish[c];
      if (h && typeof h === 'object') { S.stats.fish[c] = {}; for (const v of SN.VARIANT_ORDER) if (num(h[v]) > 0) S.stats.fish[c][v] = Math.floor(num(h[v])); }
    }
    for (const c of SN.CROP_ORDER) {
      const h = sx.harv && sx.harv[c];
      if (h && typeof h === 'object') { S.stats.harv[c] = {}; for (const v of SN.VARIANT_ORDER) if (num(h[v]) > 0) S.stats.harv[c][v] = Math.floor(num(h[v])); }
    }
    // 坐标迁移：旧版（没有 k）的素材是 100% 尺寸、窗口高 320；新版直接保留原世界高度，不挤乱高处布局
    const legacy = !raw.k;
    const oldK = raw.k ? clamp(num(raw.k, 1), 0.2, 4) : 1;
    const oldH = clamp(num(raw.vh, legacy ? 320 : view.h), 160, 1200);
    const loadH = legacy ? view.h : Math.max(SN.DEFAULT_H, oldH);
    S.view = { w: Math.max(view.w, 1200), h: loadH };
    SN.setView(S.view.w, S.view.h);
    const mx = (x) => num(x) * (SN.K / oldK);
    const my = (y) => loadH - (oldH - num(y)) * (SN.K / oldK);
    const seen = new Set();
    for (const i of Array.isArray(raw.items) ? raw.items.slice(0, 400) : []) {
      if (!i || !SN.validKind(i.t, i.k)) continue;
      let id = Math.floor(num(i.id, 0)); if (id <= 0 || seen.has(id)) id = S.nextId++;
      seen.add(id);
      const o = { id, t: i.t, k: i.k, x: mx(i.x), y: my(i.y) };
      if (i.t === 'plot') {
        o.water = clamp(num(i.water), 0, SN.WATER_MAX); o.crop = null;
        const c = i.crop;
        if (c && typeof c === 'object' && SN.CROPS[c.id]) {
          const g = SN.CROPS[c.id].grow;
          o.crop = { id: c.id, prog: clamp(num(c.prog), 0, g), fert: clamp(num(c.fert), 0, SN.FERT_TIME), fertUsed: !!c.fertUsed,
            variant: SN.VARIANTS[c.variant] ? c.variant : null };
          if (o.crop.prog >= g && !o.crop.variant) o.crop.variant = 'normal';
        }
      }
      S.items.push(o);
    }
    for (const d of Array.isArray(raw.dangos) ? raw.dangos.slice(0, 60) : []) {
      if (!d || !SN.ROLES[d.role]) continue;
      let id = Math.floor(num(d.id, 0)); if (id <= 0 || seen.has(id)) id = S.nextId++;
      seen.add(id);
      S.dangos.push(SN.makeDango({
        id, role: d.role, name: String(d.name || '团灵').slice(0, 8),
        pers: SN.PERS[d.pers] ? d.pers : SN.PERS_ORDER[id % 3],
        coat: SN.COATS[d.coat] ? d.coat : 'normal',
        wear: SN.sanitizeWear(d.wear),
        stamina: d.stamina != null ? clamp(num(d.stamina, 100), 0, 100) : 100,
        mood: d.mood != null ? clamp(num(d.mood, 85), 0, 100) : 85,
        buff: d.buff && typeof d.buff === 'object' && SN.DISHES[d.buff.dish] && num(d.buff.t) > 0
          ? { dish: d.buff.dish, mul: clamp(num(d.buff.mul, SN.DISHES[d.buff.dish].speedMul), 1, 3), t: clamp(num(d.buff.t), 1, 3600) } : null,
        x: mx(d.x), y: my(d.y),
      }));
    }
    if (!S.dangos.length) S.dangos.push(SN.makeDango({ id: S.nextId++, role: 'all', name: '团团', x: 230, y: view.h - 40 }));
    if (!S.items.length) SN.resetLayout(S);
    if (!SN.plots(S).length) {                // 没有任何田就没法玩：补上默认的田
      for (const p of SN.defaultItems(loadH).items) if (p.t === 'plot') { p.id = S.nextId++; S.items.push(p); }
    }
    SN.resizeViewport(S, view.w, view.h);
    if (legacy || S.items.some((it) => !SN.canPlace(S, it))) SN.reflow(S);
    return S;
  };

  const ringOffsets = (r) => {
    const out = [];
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) out.push([dx, dy]);
    return out;
  };

  /** 窗口尺寸变了 / 迁移后：把所有东西夹回草地范围，并把重叠的物件就近挨开。 */
  SN.reflow = function (S) {
    for (const it of S.items) SN.clampItem(S, it);
    const order = { house: 0, plot: 1, decor: 2, figurine: 3 };
    const placed = [];
    const hit = (it) => { const f = SN.footprint(it); return placed.some((o) => { const g = SN.footprint(o); return f.x0 < g.x1 && f.x1 > g.x0 && f.y0 < g.y1 && f.y1 > g.y0; }); };
    for (const it of S.items.slice().sort((a, b) => order[a.t] - order[b.t])) {
      if (hit(it)) {
        const ox = it.x, oy = it.y;
        let found = false;
        for (let r = 1; r <= 24 && !found; r++) {
          for (const [dx, dy] of ringOffsets(r)) {
            it.x = ox + dx * SN.GRID; it.y = oy + dy * SN.GRID; SN.clampItem(S, it);
            if (!hit(it)) { found = true; break; }
          }
        }
        if (!found) { it.x = ox; it.y = oy; SN.clampItem(S, it); }
      }
      placed.push(it);
    }
    for (const d of S.dangos) {
      d.x = clamp(d.x, 14, S.view.w - SN.TAB_W - 14);
      d.y = clamp(d.y, SN.GROUND_TOP + 28, S.view.h - 3);
    }
  };

  /** 算当前布局真正需要多大的世界（高度 / 可玩宽度），用来在缩矮或变窄时等比缩放，绝不挤乱布局。 */
  SN.layoutExtent = function (S) {
    const A = G.ATLAS || {};
    const H = (S.view && S.view.h) || SN.DEFAULT_H;
    const grassFrac = 1 - SN.GROUND_FRAC;
    let needH = 200, needW = 600;
    for (const it of S.items) {
      const dy = Math.max(0, H - it.y);
      let w = 40, h = 40;
      if (it.t === 'plot') { const a = A[`plot_${it.k}_dry`]; if (a) { w = a.w; h = a.h; } }
      else if (it.t === 'house') { const a = A[`house_${it.k}`]; if (a) { w = a.w; h = a.h; } }
      else if (it.t === 'figurine') { const a = A[it.k]; if (a) { w = a.w; h = a.h; } }
      else { const a = A[`decor_${it.k}`]; if (a) { w = a.w; h = a.h; } }
      const reqH = it.t === 'plot' ? Math.ceil((dy + h + 4) / grassFrac) : Math.ceil((dy - 4) / grassFrac);
      const hx = it.t === 'plot' ? w / 2 : it.t === 'house' ? w / 2 : 16;
      if (reqH > needH) needH = reqH;
      if (it.x + hx + 6 > needW) needW = Math.ceil(it.x + hx + 6);
    }
    return { needH, needW };
  };

  /** 视口尺寸或「场景缩放」变化（方案 1）：
   *  - 拉高窗口 / 调小场景缩放 → 世界长高，物件贴底平移，高处多出新空地；
   *  - 缩矮 / 变窄窗口 → 世界绝不小于已有布局的 needH / needW，改为镜头等比缩小，
   *    所有物件零挤压、零重叠；再拉高回来 100% 精确还原原位！ */
  SN.resizeViewport = function (S, screenW, screenH) {
    const userZoom = ((S.settings && S.settings.win && S.settings.win.zoom) || 100) / 100;
    const playScreenW = Math.max(260, screenW - SN.TAB_W);
    const ext = SN.layoutExtent(S);
    const targetH = Math.round(screenH / userZoom);
    const newH = Math.max(targetH, ext.needH);
    const zoom = clamp(Math.min(userZoom, screenH / newH, playScreenW / ext.needW), 0.35, 1.25);
    const newW = Math.round(playScreenW / zoom) + SN.TAB_W;
    const dh = newH - (S.view ? S.view.h : newH);
    S.view = { w: newW, h: newH };
    SN.setView(newW, newH);
    if (dh) {
      for (const it of S.items) it.y += dh;
      for (const d of S.dangos) d.y += dh;
    }
    for (const d of S.dangos) {
      d.x = clamp(d.x, 14, newW - SN.TAB_W - 14);
      d.y = clamp(d.y, SN.GROUND_TOP + 28, newH - 3);
    }
    S.cam = { zoom, oy: screenH - newH * zoom, screenW, screenH };
    return S.cam;
  };

  /** 兼容旧调用：转到无损的 resizeViewport。 */
  SN.resizeView = function (S, w, h) {
    return SN.resizeViewport(S, w, h);
  };

  SN.validKind = (t, k) => !!(SN.CATALOG[t] && SN.CATALOG[t][k]);
  SN.item = (S, id) => S.items.find((i) => i.id === id);
  SN.plots = (S) => S.items.filter((i) => i.t === 'plot');

  // ------------------------------------------------------------------ 田地
  SN.stageOf = function (it) {
    const c = it.crop;
    if (!c) return -1;
    const p = c.prog / SN.CROPS[c.id].grow;
    return p >= 1 ? 3 : p >= 0.45 ? 2 : p >= 0.12 ? 1 : 0;
  };
  SN.isRipe = (it) => !!(it.crop && it.crop.prog >= SN.CROPS[it.crop.id].grow);

  /** 工位：田的正前方一点点（每次现算 —— 田地被挪动后团灵自然去新位置） */
  SN.spot = function (S, it) {
    const maxY = (S.view ? S.view.h : 320) - 4;
    if (SN.isPond(it)) return { x: it.x - 34, y: Math.min(it.y + 5, maxY) };     // 蹲在池塘左前方
    return { x: it.x + 13, y: Math.min(it.y + 7, maxY) };
  };

  function rollVariant(crop) {
    const luck = crop.fertUsed ? 3 : 1;
    const V = SN.VARIANTS;
    if (rnd() < V.prism.p * luck) return 'prism';
    if (rnd() < V.giant.p * luck) return 'giant';
    if (rnd() < V.shiny.p * luck) return 'shiny';
    return 'normal';
  }

  function growPlot(S, it, dt, emit) {
    const c = it.crop;
    // 只在「湿」的那段时间里生长：这一步里水还剩多少秒，就长多少秒
    const wetFor = Math.min(dt, it.water);
    if (it.water > 0) it.water = Math.max(0, it.water - dt);
    if (!c || SN.isRipe(it) || wetFor <= 0) return;
    const boost = c.fert > 0 ? 1.6 : 1;
    c.prog += wetFor * boost;
    if (c.fert > 0) c.fert = Math.max(0, c.fert - dt);
    if (c.prog >= SN.CROPS[c.id].grow) {
      c.prog = SN.CROPS[c.id].grow;
      c.variant = rollVariant(c);
      emit({ type: 'ripe', plot: it, crop: c.id, variant: c.variant });
    }
  }

  // ------------------------------------------------------------------ 动作（手动与团灵共用）
  const Act = (SN.act = {});

  Act.water = function (S, it, emit) {
    if (!it.crop || SN.isRipe(it)) return false;
    it.water = SN.WATER_MAX;
    emit({ type: 'water', plot: it });
    return true;
  };

  Act.sow = function (S, it, cropId, emit) {
    const def = SN.CROPS[cropId];
    if (!def || it.crop) return false;
    if (S.coins < def.seed) { emit({ type: 'broke', plot: it }); return false; }
    S.coins -= def.seed;
    it.crop = { id: cropId, prog: 0, fert: 0, fertUsed: false, variant: null };
    emit({ type: 'sow', plot: it, crop: cropId, cost: def.seed });
    return true;
  };

  Act.fert = function (S, it, emit) {
    if (!it.crop || SN.isRipe(it) || it.crop.fertUsed || S.fertStock <= 0) return false;
    S.fertStock -= 1;
    it.crop.fert = SN.FERT_TIME; it.crop.fertUsed = true;
    emit({ type: 'fert', plot: it });
    return true;
  };

  SN.figurineAura = function (S) {
    const out = { ur: 0, coins: 0, stam: 0, mood: 0, speed: 0, fish: 0 };
    const owned = Array.isArray(S && S.figurines) ? S.figurines : [];
    for (const id of owned) {
      const f = SN.FIGURINES[id];
      if (!f || !f.aura) continue;
      for (const [k, v] of Object.entries(f.aura)) out[k] = (out[k] || 0) + v;
    }
    return out;
  };

  SN.activeGearSet = function (d) {
    if (!d || !d.wear) return null;
    const equipped = new Set(Object.values(d.wear).filter(Boolean));
    for (const sid of SN.GEAR_SET_ORDER) {
      const set = SN.GEAR_SETS[sid];
      if (set.items.every((g) => equipped.has(g))) return { id: sid, set };
    }
    return null;
  };

  function rollUrCrop() {
    let r = rnd() * SN.UR_CROP_ORDER.reduce((s, k) => s + SN.UR_CROPS[k].w, 0);
    for (const k of SN.UR_CROP_ORDER) { r -= SN.UR_CROPS[k].w; if (r < 0) return k; }
    return SN.UR_CROP_ORDER[0];
  }

  Act.harvest = function (S, it, emit, by) {
    if (!it.crop || !SN.isRipe(it)) return false;
    const c = it.crop, def = SN.CROPS[c.id], v = SN.VARIANTS[c.variant || 'normal'];
    const aura = SN.figurineAura(S);
    const value = Math.round(def.sell * v.mult * (1 + aura.coins));
    S.coins += value; S.stats.earned += value;
    S.stardust += v.star;
    S.pantry = S.pantry || {};
    S.pantry[c.id] = Math.min(99, (S.pantry[c.id] || 0) + 1);
    const h = (S.stats.harv[c.id] = S.stats.harv[c.id] || {});
    h[c.variant || 'normal'] = (h[c.variant || 'normal'] || 0) + 1;
    if (c.variant && c.variant !== 'normal') S.stats.rare = (S.stats.rare || 0) + 1;
    const fertUsed = !!c.fertUsed;
    it.crop = null;
    emit({ type: 'harvest', plot: it, crop: c.id, variant: c.variant || 'normal', value, star: v.star, by });
    // 超低概率触发 UR 奇迹作物伴生（种什么菜都有机会出宝石萝卜 / 糖果萝卜 / 月光水晶瓜！）
    const urP = SN.UR_CROP_BASE_P * (fertUsed ? 2.5 : 1) * (1 + aura.ur);
    if (rnd() < urP) {
      const urId = rollUrCrop(), udef = SN.UR_CROPS[urId];
      const uVal = Math.round(udef.sell * (1 + aura.coins));
      S.coins += uVal; S.stats.earned += uVal; S.stardust += udef.star;
      S.stats.urCrops = S.stats.urCrops || {};
      S.stats.urCrops[urId] = (S.stats.urCrops[urId] || 0) + 1;
      S.stats.rare = (S.stats.rare || 0) + 1;
      if (!S._headless) {
        const dg = typeof by === 'number' ? S.dangos.find((x) => x.id === by) : S.dangos[0];
        if (dg) SN.say(dg, 'ur');
      }
      emit({ type: 'ur_crop', plot: it, urId, def: udef, value: uVal, star: udef.star, by });
    }
    return true;
  };

  /** 玩家点田：成熟→收；缺水→浇；空→播种(画笔) */
  Act.click = function (S, it, emit) {
    if (it.crop && SN.isRipe(it)) return Act.harvest(S, it, emit, 'player');
    if (it.crop) {
      if (it.water < SN.WATER_MAX - 5) return Act.water(S, it, emit);
      return false;
    }
    return Act.sow(S, it, S.settings.brush, emit);
  };

  // ---- 钓鱼
  function rollFish(fishAura) {
    const mult = 1 + (fishAura || 0);
    const ws = SN.FISH_ORDER.map((k) => {
      const f = SN.FISH[k];
      return (f.rarity === 'SR' || f.rarity === 'UR') ? f.w * mult : f.w;
    });
    let r = rnd() * ws.reduce((s, w) => s + w, 0);
    for (let i = 0; i < SN.FISH_ORDER.length; i++) { r -= ws[i]; if (r < 0) return SN.FISH_ORDER[i]; }
    return 'carp';
  }
  Act.catchFish = function (S, pond, emit, by, luck) {
    const aura = SN.figurineAura(S);
    const id = rollFish(aura.fish), variant = rollVariant({ fertUsed: !!luck });
    const def = SN.FISH[id], v = SN.VARIANTS[variant];
    const value = Math.round(def.sell * v.mult * (1 + aura.coins));
    const star = (v.star || 0) + (def.star || 0);
    S.coins += value; S.stats.earned += value; S.stardust += star;
    S.pantry = S.pantry || {};
    S.pantry[id] = Math.min(99, (S.pantry[id] || 0) + 1);
    const f = (S.stats.fish = S.stats.fish || {}), r = (f[id] = f[id] || {});
    r[variant] = (r[variant] || 0) + 1;
    if (variant !== 'normal' || def.rarity === 'UR') S.stats.rare = (S.stats.rare || 0) + 1;
    if (def.rarity === 'UR' && !S._headless) {
      const dg = typeof by === 'number' ? S.dangos.find((x) => x.id === by) : S.dangos[0];
      if (dg) SN.say(dg, 'ur');
    }
    emit({ type: 'catch', pond, fish: id, variant, value, star, by, isUr: def.rarity === 'UR' });
    return true;
  };
  Act.cast = function (S, pond, emit) {
    if (!SN.isPond(pond) || (pond.fs && pond.fs.st !== 'idle')) return false;
    pond.fs = { st: 'cast', t: 0, dur: 3 + rnd() * 6, by: 'player' };
    emit({ type: 'cast', pond });
    return true;
  };
  /** 玩家点钓鱼池：空闲→抛竿；浮漂沉下去（咬钩）的那 1.8 秒里再点→收竿；太早点→鱼吓跑 */
  Act.pondClick = function (S, pond, emit) {
    const fs = pond.fs;
    if (!fs || fs.st === 'idle') return Act.cast(S, pond, emit);
    if (fs.by !== 'player') return false;
    if (fs.st === 'bite') { pond.fs = null; return Act.catchFish(S, pond, emit, 'player', true); }
    pond.fs = null; emit({ type: 'fishmiss', pond, early: true });
    return true;
  };
  function tickPond(S, it, dt, emit) {
    const fs = it.fs;
    if (!fs) return;
    fs.t += dt;
    if (fs.by !== 'player') return;               // 团灵的由团灵自己计时，这里只推进动画时间
    if (fs.st === 'cast' && fs.t >= fs.dur) { fs.st = 'bite'; fs.t = 0; fs.dur = 1.8; emit({ type: 'bite', pond: it }); }
    else if (fs.st === 'bite' && fs.t >= fs.dur) { it.fs = null; emit({ type: 'fishmiss', pond: it }); }
  }

  // ------------------------------------------------------------------ 团灵
  function needs(S, it, type, d) {
    const c = it.crop;
    switch (type) {
      case 'harvest': return !!c && SN.isRipe(it);
      case 'water': return !!c && !SN.isRipe(it) && it.water < 14;
      case 'sow': {
        const id = S.settings.autoSow;
        return !c && !!id && !!SN.CROPS[id] && S.coins >= SN.CROPS[id].seed;
      }
      case 'fert':
        return !!c && !SN.isRipe(it) && !c.fertUsed && !!S.settings.autoFert && S.fertStock > 0 &&
          c.prog / SN.CROPS[c.id].grow < 0.7;
      case 'fish':
        return SN.isPond(it) && (!it.fs || it.fs.st === 'idle' || (!!d && it.fs.by === d.id));
    }
    return false;
  }
  SN.needs = needs;

  function findTask(S, d, claims) {
    const R = SN.ROLES[d.role];
    let best = null, bestScore = Infinity;
    for (const it of S.items) {
      if ((it.t !== 'plot' && !SN.isPond(it)) || claims.has(it.id)) continue;
      const sp = SN.spot(S, it);
      const dist = Math.hypot(sp.x - d.x, sp.y - d.y);
      for (const type of R.skills) {
        if (!needs(S, it, type, d)) continue;
        const score = dist + SN.TASK_BIAS[type];
        if (score < bestScore) { bestScore = score; best = { type, plotId: it.id }; }
      }
    }
    return best;
  }

  function release(S, d) {
    const claims = S._claims;
    if (claims && d.task && claims.get(d.task.plotId) === d.id) claims.delete(d.task.plotId);
    if (d.task) { const pit = SN.item(S, d.task.plotId); if (pit && pit.fs && pit.fs.by === d.id) pit.fs = null; }
    d.task = null;
  }

  function moveToward(d, tx, ty, speed, dt, view) {
    const dx = tx - d.x, dy = ty - d.y, dist = Math.hypot(dx, dy);
    if (dist < 2) return true;
    const step = Math.min(dist, speed * dt);
    d.x += (dx / dist) * step; d.y += (dy / dist) * step;
    if (Math.abs(dx) > 1) d.dir = dx > 0 ? 1 : -1;
    d.x = Math.max(14, Math.min(view.w - SN.TAB_W - 14, d.x));
    d.y = Math.max(SN.GROUND_TOP + 28, Math.min(view.h - 3, d.y));
    return dist - step < 2;
  }

  function finishTask(S, d, emit) {
    const it = SN.item(S, d.task.plotId);
    const type = d.task.type;
    let ok = false;
    if (it && needs(S, it, type, d)) {
      if (type === 'fish') ok = Act.catchFish(S, it, emit, d.id, false);
      else if (type === 'water') ok = Act.water(S, it, emit);
      else if (type === 'sow') ok = Act.sow(S, it, S.settings.autoSow, emit);
      else if (type === 'fert') ok = Act.fert(S, it, emit);
      else if (type === 'harvest') ok = Act.harvest(S, it, emit, d.id);
    }
    release(S, d);   // 同时清掉池塘上的鱼线
    if (ok) {
      d.done++; S.stats.tasks = (S.stats.tasks || 0) + 1; d.st = 'cheer'; d.t = 0.7; d.emo = null;
      if (!S._headless) {
        d.stamina = Math.max(0, (d.stamina == null ? 100 : d.stamina) - (type === 'fish' ? 7 : 6));
        d.mood = Math.max(0, (d.mood == null ? 85 : d.mood) - 1.2);
      }
      emit({ type: 'done', dango: d, task: type });
    }
    else { d.st = 'idle'; d.think = 0.2; }
  }

  function stepDango(S, d, dt, env, emit) {
    const R = SN.ROLES[d.role], P = SN.PERS[d.pers] || SN.PERS.cheer, C = SN.COATS[d.coat] || SN.COATS.normal;
    if (d.buff) { if ((d.buff.t -= dt) <= 0) d.buff = null; }
    const moodMul = (d.mood == null ? 85 : d.mood) >= 75 ? 1.08 : (d.mood < 30 ? 0.86 : 1.0);
    const buffMul = d.buff ? d.buff.mul : 1.0;
    const setInfo = SN.activeGearSet(d);
    const setMul = setInfo ? setInfo.set.speedMul : 1.0;
    const aura = SN.figurineAura(S);
    const sp = R.speed * P.speedMul * (C.speedMul || 1) * moodMul * buffMul * setMul * (1 + aura.speed), view = S.view;
    const claims = S._claims || (S._claims = new Map());
    d.age += dt;
    if (d.emoT > 0 && (d.emoT -= dt) <= 0) d.emo = null;
    if (d.bonkT > 0) d.bonkT -= dt;
    if (d.say && (d.say.t -= dt) <= 0) d.say = null;
    if (d.inHouse) {
      if (env.headless) { d.inHouse = false; d.stamina = 100; d.mood = Math.max(d.mood || 85, 85); }
      else { stepInHouse(S, d, dt, emit); return; }
    }
    if (d.st === 'held') { if ((d.heldT += dt) > 25) SN.letGo(S, d, emit); return; }
    if (d.st === 'fly') { flyStep(S, d, dt, emit); return; }
    if (d.st === 'dazed') { d.rot *= Math.pow(0.002, dt); if ((d.t -= dt) <= 0) { d.st = 'idle'; d.think = 0.2; d.rot = 0; } return; }
    if (d.st === 'go_home') {
      const h = SN.house(S);
      if (!h) { d.st = 'idle'; return; }
      if (moveToward(d, h.x, Math.min(view.h - 4, h.y + 4), 56 * sp, dt, view)) SN.enterHouse(S, d, emit);
      return;
    }
    if (!env.headless && (d.chat -= dt) <= 0) { d.chat = 45 + rnd() * 70; if (d.st === 'idle' && !d.say) SN.say(d, 'idle'); }

    if (d.st === 'idle') {
      d.idleFor += dt;
      // 在草地发呆也会极慢地恢复体力
      if (!env.headless && d.idleFor > 4) d.stamina = Math.min(100, (d.stamina ?? 100) + dt * 0.45);
      // 累了或心情低落 → 自己回小屋打盹充电！
      if (!env.headless && ((d.stamina ?? 100) <= 18 || (d.mood ?? 85) <= 22) && SN.house(S)) {
        SN.sendHome(S, d, emit, false);
        return;
      }
      if ((d.think -= dt) <= 0) {
        d.think = env.headless ? 0 : 0.45 + rnd() * 0.4;
        const task = findTask(S, d, claims);
        if (task) {
          d.task = task; claims.set(task.plotId, d.id); d.idleFor = 0;
          if (env.headless) { d.st = 'work'; d.t = (task.type === 'fish' ? (SN.FISH_WAIT[0] + SN.FISH_WAIT[1]) / 2 : SN.TASK_TIME[task.type]) / sp + 2.5; }
          else d.st = 'walk';
        } else if (!env.headless && S.tv && S.tv.open && d.idleFor > 2 && rnd() < 0.35) {
          d.tx = clamp(S.tv.x + (rnd() * 190 - 95), 34, view.w - SN.TAB_W - 34);
          d.ty = clamp(view.h - 6 - rnd() * 20, SN.GROUND_TOP + 30, view.h - 4);
          d.st = 'go_watch';
        } else if (!env.headless && d.idleFor > 2.5 && rnd() < (d.pers === 'lazy' ? 0.12 : 0.3)) {
          d.tx = Math.max(30, Math.min(view.w - SN.TAB_W - 30, d.x + (rnd() * 260 - 130)));
          d.ty = SN.GROUND_TOP + 40 + rnd() * Math.max(10, view.h - SN.GROUND_TOP - 46);
          d.st = 'wander';
        }
      }
    } else if (d.st === 'go_watch') {
      if (!S.tv || !S.tv.open) { d.st = 'idle'; return; }
      if (moveToward(d, d.tx, d.ty, 52 * sp, dt, view)) {
        d.st = 'watch'; d.t = 12 + rnd() * 14; d.chat = 2 + rnd() * 5;
      }
    } else if (d.st === 'watch') {
      if (!S.tv || !S.tv.open) { d.st = 'idle'; d.think = 0.2; return; }
      d.mood = Math.min(100, (d.mood ?? 85) + dt * 1.4);
      if ((d.chat -= dt) <= 0) {
        d.chat = 11 + rnd() * 14;
        SN.say(d, 'watch');
      }
      if ((d.t -= dt) <= 0) {
        if (findTask(S, d, claims)) { d.st = 'idle'; d.think = 0; }
        else d.t = 10 + rnd() * 10;
      }
    } else if (d.st === 'wander') {
      if (moveToward(d, d.tx, d.ty, 28 * sp, dt, view)) { d.st = 'idle'; d.think = 1 + rnd() * 2; }
      else if (((d.think -= dt) <= 0)) { d.think = 0.6; if (findTask(S, d, claims)) d.st = 'idle'; }
    } else if (d.st === 'walk') {
      const it = d.task && SN.item(S, d.task.plotId);
      if (!it || !needs(S, it, d.task.type, d)) { release(S, d); d.st = 'idle'; d.think = 0.1; return; }
      const spt = SN.spot(S, it);
      if (moveToward(d, spt.x, spt.y, 66 * sp, dt, view)) {
        d.st = 'work';
        if (d.task.type === 'fish') {
          d.t = (SN.FISH_WAIT[0] + rnd() * (SN.FISH_WAIT[1] - SN.FISH_WAIT[0])) / sp;
          it.fs = { st: 'cast', t: 0, dur: d.t, by: d.id };
          emit({ type: 'cast', pond: it, by: d.id });
        } else {
          d.t = SN.TASK_TIME[d.task.type] / sp;
          if (!env.headless && !d.say && rnd() < 0.22) SN.say(d, 'work');
        }
      }
    } else if (d.st === 'work') {
      d.t -= dt;
      if (d.t <= 0) finishTask(S, d, emit);
    } else if (d.st === 'cheer') {
      if ((d.t -= dt) <= 0) { d.st = 'idle'; d.think = 0.1; }
    }
  }

  // ------------------------------------------------------------------ 主循环
  SN.tick = function (S, dt, env) {
    env = env || {};
    S._headless = !!env.headless;
    const emit = env.emit || (() => {});
    for (const it of S.items) {
      if (it.t === 'plot') growPlot(S, it, dt, emit);
      else if (it.fs) { if (env.headless && it.fs.by === 'player') it.fs = null; else tickPond(S, it, dt, emit); }
      if (it._hopT > 0) it._hopT = Math.max(0, it._hopT - dt);
      if (it._say && (it._say.t -= dt) <= 0) it._say = null;
    }
    for (const d of S.dangos) stepDango(S, d, dt, env, emit);
    S._headless = false;
  };

  /** 离线结算：重放最多 OFFLINE_CAP 秒。返回给「欢迎回来」用的摘要。 */
  SN.catchUp = function (S, seconds) {
    const total = Math.max(0, Math.min(seconds, SN.OFFLINE_CAP));
    const before = { coins: S.coins, star: S.stardust };
    const rare = [];
    let harvested = 0, fished = 0;
    const emit = (e) => {
      if (e.type === 'harvest') { harvested++; if (e.variant !== 'normal') rare.push(e); }
      else if (e.type === 'ur_crop') { rare.push(e); }
      else if (e.type === 'catch') { fished++; if (e.variant !== 'normal' || e.isUr) rare.push(e); }
    };
    S._claims = new Map();
    for (const d of S.dangos) { d.st = 'idle'; d.task = null; d.think = 0; d.z = 0; d.rot = 0; d.vx = d.vz = 0; }
    for (const it of S.items) if (it.fs) it.fs = null;
    for (let t = 0; t < total; t += 2) SN.tick(S, 2, { headless: true, emit });
    return { seconds: total, coins: S.coins - before.coins, stardust: S.stardust - before.star, harvested, fished, rare };
  };

  // ------------------------------------------------------------------ 互动：说话（带防重复记忆） / 摸 / 抓起 / 甩飞
  SN.say = function (d, key) {
    const P = SN.PERS[d.pers] || SN.PERS.cheer, arr = P.lines[key];
    if (!arr || !arr.length) return;
    d._recentSay = d._recentSay || [];
    const fresh = arr.filter((line) => !d._recentSay.includes(line));
    const pool = fresh.length ? fresh : arr;
    const text = pool[Math.floor(rnd() * pool.length)];
    d._recentSay.push(text);
    if (d._recentSay.length > 6) d._recentSay.shift();
    d.say = { text, t: 2.2 };
  };

  SN.pet = function (S, d, emit) {
    d.emo = d.pers === 'lazy' ? 'pet_bliss' : d.pers === 'timid' ? 'pet_shy' : 'love';
    d.emoT = 2.4;
    d.mood = Math.min(100, (d.mood == null ? 85 : d.mood) + 12);
    d.stamina = Math.min(100, (d.stamina == null ? 100 : d.stamina) + 4);
    if (!d.inHouse && (d.st === 'idle' || d.st === 'wander')) { d.st = 'cheer'; d.t = d.pers === 'lazy' ? 0.25 : 0.8; d.task = null; }
    SN.say(d, 'pet');
    emit({ type: 'pet', dango: d, n: d.pers === 'cheer' ? 6 : d.pers === 'lazy' ? 2 : 3 });
  };

  const GRAV = 1500, VMAX = 560;
  SN.grab = function (S, d, px, py, tms, emit) {
    release(S, d);
    d.st = 'held'; d.heldT = 0; d.vx = d.vz = 0; d.spin = 0; d.samples = []; d.emo = null; d.bounces = 0;
    SN.dragTo(S, d, px, py, tms);
    SN.say(d, 'grab');
    emit({ type: 'grab', dango: d });
  };
  /** 指针到哪，团灵就被「拎」到哪：脚在指针下方一点；指针在天上就是被举高（z>0），投影在草地上 */
  SN.dragTo = function (S, d, px, py, tms) {
    const v = S.view, minLane = SN.GROUND_TOP + 30, maxLane = v.h - 3, hang = 26;
    const feet = py + hang;
    d.x = Math.max(14, Math.min(v.w - SN.TAB_W - 14, px));
    if (feet >= minLane) { d.y = Math.min(feet, maxLane); d.z = 10; }
    else { d.y = minLane; d.z = minLane - feet + 10; }
    d.samples.push({ t: tms, x: d.x, y: d.y - d.z });
    while (d.samples.length > 2 && tms - d.samples[0].t > 110) d.samples.shift();
  };
  SN.letGo = function (S, d, emit) {
    const s = d.samples || [];
    let vx = 0, vy = 0;
    if (s.length >= 2) {
      const a = s[0], b = s[s.length - 1], dt = (b.t - a.t) / 1000;
      if (dt > 0.015) { vx = (b.x - a.x) / dt; vy = (b.y - a.y) / dt; }
    }
    const sp = Math.hypot(vx, vy);
    if (sp > VMAX) { vx *= VMAX / sp; vy *= VMAX / sp; }
    d.vx = vx; d.vz = -vy; d.spin = vx / 55;
    d.st = 'fly'; d.flyT = 0; d.bounces = 0; d.bonkT = 0;
    const thrown = Math.min(sp, VMAX) > 170;
    d.thrown = thrown;
    SN.say(d, thrown ? 'throw' : 'land');
    emit({ type: thrown ? 'throw' : 'drop', dango: d, speed: Math.min(sp, VMAX) });
    return thrown;
  };

  function bonk(d, kind, emit) {
    if (d.bonkT > 0.2) return;
    d.bonkT = 0.55; d.bounces++;
    if (d.bounces <= 3 || kind === 'wall') SN.say(d, 'bonk');
    emit({ type: 'bonk', dango: d, kind });
  }
  function flyStep(S, d, dt, emit) {
    const v = S.view, xmin = 16, xmax = v.w - SN.TAB_W - 16;
    d.flyT += dt;
    d.vz -= GRAV * dt; d.z += d.vz * dt; d.x += d.vx * dt; d.rot += d.spin * dt;
    if (d.x < xmin) { d.x = xmin; if (Math.abs(d.vx) > 150) bonk(d, 'wall', emit); d.vx = Math.abs(d.vx) * 0.72; d.spin = -d.spin * 0.6; }
    else if (d.x > xmax) { d.x = xmax; if (Math.abs(d.vx) > 150) bonk(d, 'wall', emit); d.vx = -Math.abs(d.vx) * 0.72; d.spin = -d.spin * 0.6; }
    const zmax = Math.max(24, d.y - 44);                 // 头顶不要飞出窗口
    if (d.z > zmax) { d.z = zmax; if (d.vz > 200) bonk(d, 'ceiling', emit); d.vz = -Math.abs(d.vz) * 0.5; }
    if (d.z <= 0) {
      d.z = 0;
      const imp = Math.abs(d.vz);
      if (imp > 110) {
        d.vz = imp * 0.62; d.vx *= 0.86; d.spin *= 0.6;
        if (imp > 300) bonk(d, 'floor', emit);
        emit({ type: 'bounce', dango: d, power: imp });
      } else {
        d.vz = 0;
        d.vx *= Math.pow(0.03, dt); d.spin *= Math.pow(0.03, dt);
        if (Math.abs(d.vx) < 16) {
          d.vx = 0; d.spin = 0;
          const hard = d.thrown && (d.bounces >= 1 || d.flyT > 0.9);
          if (d.thrown) {
            const dm = d.pers === 'cheer' ? 2 : d.pers === 'timid' ? -6 : -2;
            d.mood = clamp((d.mood == null ? 85 : d.mood) + dm, 0, 100);
          }
          if (hard) { d.st = 'dazed'; d.t = (SN.PERS[d.pers] || SN.PERS.cheer).daze; SN.say(d, 'land'); }
          else { d.st = 'cheer'; d.t = 0.5; d.rot = 0; }
          d.think = 0.2; d.idleFor = 0;
          emit({ type: 'land', dango: d, hard });
        }
      }
    }
  }

  // ------------------------------------------------------------------ 经济 / 建造
  SN.hireCost = function (S, role) {
    const n = S.dangos.filter((d) => d.role === role).length;
    return Math.round(SN.ROLES[role].cost * Math.pow(SN.HIRE_GROWTH, n));
  };
  SN.hire = function (S, role) {
    const cost = SN.hireCost(S, role);
    if (!SN.ROLES[role] || role === 'all' || role === 'yui' || role === 'royal' || S.coins < cost) return null;
    S.coins -= cost;
    const names = ['团团', '糯糯', '饭团', '汤圆', '年糕', '麻薯', '布丁', '奶盖', '星星', '云朵'];
    const d = SN.makeDango({ id: S.nextId++, role, name: names[(S.dangos.length) % names.length], pers: SN.PERS_ORDER[Math.floor(rnd() * 3)], x: 150 + rnd() * 160, y: S.view.h - 30 });
    S.dangos.push(d);
    return d;
  };

  // ------------------------------------------------------------------ 换装 / 盲盒
  SN.dangoRarity = function (d) {
    if (d.role === 'yui' || d.role === 'royal') return 'SSR';
    if (d.coat && d.coat !== 'normal') return 'SR';
    if (d.role !== 'all') return 'R';
    return 'N';
  };

  SN.equip = function (S, dangoId, gearId, emit) {
    const d = S.dangos.find((x) => x.id === dangoId);
    const g = SN.GEAR[gearId];
    if (!d || !g || !Array.isArray(S.wardrobe) || !S.wardrobe.includes(gearId)) return null;
    d.wear = SN.sanitizeWear(d.wear);
    const same = d.wear[g.slot] === gearId;
    d.wear[g.slot] = same ? null : gearId;
    if (!same) {
      d.emo = 'happy'; d.emoT = 2.0;
      if (emit) emit({ type: 'equip', dango: d, gearId, item: g });
    }
    return { equipped: !same, slot: g.slot, gearId: d.wear[g.slot] };
  };

  SN.unequip = function (S, dangoId, slot) {
    const d = S.dangos.find((x) => x.id === dangoId);
    if (!d || !SN.SLOTS.includes(slot)) return false;
    d.wear = SN.sanitizeWear(d.wear);
    d.wear[slot] = null;
    return true;
  };

  function payGacha(S, cfg, payBy) {
    if (payBy === 'star') {
      if (S.stardust < cfg.star) return false;
      S.stardust -= cfg.star; return true;
    }
    if (S.coins < cfg.coins) return false;
    S.coins -= cfg.coins; return true;
  }

  /** 装扮盲盒：未拥有的权重 ×3，减少重复挫败；抽到重复返 1 星屑 + 40 金币。 */
  SN.rollGear = function (S, payBy, emit) {
    const cfg = SN.GACHA.gear;
    if (!payGacha(S, cfg, payBy)) return { ok: false, error: payBy === 'star' ? '星屑不够啦' : '金币不够啦' };
    S.wardrobe = Array.isArray(S.wardrobe) ? S.wardrobe : [];
    const weights = SN.GEAR_ORDER.map((id) => {
      const base = SN.GEAR[id].rarity === 'SR' ? 1 : 2;
      return S.wardrobe.includes(id) ? base : base * 3;
    });
    let r = rnd() * weights.reduce((a, b) => a + b, 0), picked = SN.GEAR_ORDER[0];
    for (let i = 0; i < SN.GEAR_ORDER.length; i++) { r -= weights[i]; if (r <= 0) { picked = SN.GEAR_ORDER[i]; break; } }
    const isNew = !S.wardrobe.includes(picked);
    if (isNew) S.wardrobe.push(picked);
    else { S.stardust += 1; S.coins += 40; }
    const res = { ok: true, id: picked, item: SN.GEAR[picked], isNew, refundStar: isNew ? 0 : 1, refundCoins: isNew ? 0 : 40 };
    if (emit) emit(Object.assign({ type: 'gacha_gear' }, res));
    return res;
  };

  /** 星愿盲盒：抽稀有花色团灵与 SSR 悠怡猫猫（10 抽硬保底）。 */
  SN.rollDango = function (S, payBy, emit) {
    const cfg = SN.GACHA.dango;
    if (S.dangos.length >= cfg.maxDangos) return { ok: false, error: `草地上最多 ${cfg.maxDangos} 只团灵（可以先让多余的休息）` };
    if (!payGacha(S, cfg, payBy)) return { ok: false, error: payBy === 'star' ? '星屑不够啦' : '金币不够啦' };
    S.gacha = S.gacha || { pulls: 0, pity: 0, gotYui: false };
    S.gacha.pulls++; S.gacha.pity++;
    let rarity, role, coat = 'normal', name;
    const names = ['樱桃', '星光', '麻薯', '布丁', '奶盖', '汤圆', '云朵', '年糕', '糯米', '泡芙'];
    const roll = rnd();
    if (S.gacha.pity >= cfg.pity || roll < 0.09) {
      rarity = 'SSR'; coat = 'normal';
      // 优先出还没抽到的那只 SSR（悠怡猫猫 / 皇家麻薯），全都有则 50/50
      const hasYui = S.dangos.some((x) => x.role === 'yui');
      const hasRoyal = S.dangos.some((x) => x.role === 'royal');
      if (!hasYui && hasRoyal) role = 'yui';
      else if (hasYui && !hasRoyal) role = 'royal';
      else role = rnd() < 0.5 ? 'yui' : 'royal';
      name = role === 'yui' ? (hasYui ? '小悠怡' : '悠怡猫') : (hasRoyal ? '小麻薯' : '皇家麻薯');
      S.gacha.pity = 0;
      if (role === 'yui') S.gacha.gotYui = true;
      else S.gacha.gotRoyal = true;
    } else if (roll < 0.42) {
      rarity = 'SR';
      const pool = ['all', ...SN.ROLE_ORDER];
      role = pool[Math.floor(rnd() * pool.length)];
      coat = rnd() < 0.5 ? 'sakura' : 'starry';
      name = (coat === 'sakura' ? '樱' : '星') + names[S.dangos.length % names.length].slice(0, 1);
    } else {
      rarity = 'R';
      role = SN.ROLE_ORDER[Math.floor(rnd() * SN.ROLE_ORDER.length)];
      name = names[S.dangos.length % names.length];
    }
    const vw = S.view ? S.view.w : 1200, vh = S.view ? S.view.h : SN.DEFAULT_H;
    const d = SN.makeDango({
      id: S.nextId++, role, coat, name,
      pers: SN.PERS_ORDER[Math.floor(rnd() * 3)],
      x: Math.min(vw - SN.TAB_W - 60, 160 + rnd() * 240), y: vh - 26 - rnd() * 24,
      st: 'cheer', t: 1.4,
    });
    S.dangos.push(d);
    let bonusGear = null;
    if (rarity === 'R' && rnd() < 0.45) {
      const unowned = SN.GEAR_ORDER.filter((id) => !S.wardrobe.includes(id));
      if (unowned.length) {
        bonusGear = unowned[Math.floor(rnd() * unowned.length)];
        S.wardrobe.push(bonusGear);
        d.wear[SN.GEAR[bonusGear].slot] = bonusGear;
      }
    }
    const res = { ok: true, rarity, dango: d, bonusGear };
    if (emit) emit(Object.assign({ type: 'gacha_dango' }, res));
    return res;
  };

  /** 官方 UR 猫娘手办盲盒：8 尊高颜值 Q 版猫娘，未拥有的权重 ×5，每尊自带永久全农场光环，可摆草地上！ */
  SN.rollFigurine = function (S, payBy, emit) {
    const cfg = SN.GACHA.figurine;
    if (!payGacha(S, cfg, payBy)) return { ok: false, error: payBy === 'star' ? '星屑不够啦' : '金币不够啦' };
    S.figurines = Array.isArray(S.figurines) ? S.figurines : [];
    const weights = SN.FIGURINE_ORDER.map((id) => (S.figurines.includes(id) ? 1 : 5));
    let r = rnd() * weights.reduce((a, b) => a + b, 0), picked = SN.FIGURINE_ORDER[0];
    for (let i = 0; i < SN.FIGURINE_ORDER.length; i++) { r -= weights[i]; if (r <= 0) { picked = SN.FIGURINE_ORDER[i]; break; } }
    const isNew = !S.figurines.includes(picked);
    if (isNew) S.figurines.push(picked);
    else { S.stardust += 4; S.coins += 300; }
    const res = { ok: true, id: picked, fig: SN.FIGURINES[picked], isNew, refundStar: isNew ? 0 : 4, refundCoins: isNew ? 0 : 300 };
    if (emit) emit(Object.assign({ type: 'gacha_figurine' }, res));
    return res;
  };

  /** 点一下摆在草地上的 UR 猫娘手办：冒星光气泡 + 说她的专属台词！ */
  SN.pokeFigurine = function (S, it, emit) {
    if (!it || it.t !== 'figurine' || !SN.FIGURINES[it.k]) return null;
    const f = SN.FIGURINES[it.k];
    it._hopT = 0.65;
    const line = f.lines[Math.floor(rnd() * f.lines.length)];
    it._say = { text: line, t: 2.8 };
    if (emit) emit({ type: 'poke_figurine', item: it, fig: f, text: line });
    return line;
  };

  SN.sendAllHome = function (S, emit) {
    let n = 0;
    for (const d of S.dangos) {
      if (!d.inHouse && d.st !== 'held' && d.st !== 'fly') {
        SN.sendHome(S, d, emit, true);
        SN.say(d, 'sleep');
        n++;
      }
    }
    return n;
  };

  SN.wakeAll = function (S, emit) {
    let n = 0;
    for (const d of S.dangos) if (d.inHouse) { SN.leaveHouse(S, d, emit); n++; }
    return n;
  };

  SN.retireDango = function (S, dangoId) {
    if (S.dangos.length <= 1) return { ok: false, error: '至少要留一只团灵看家哦' };
    const i = S.dangos.findIndex((x) => x.id === dangoId);
    if (i < 0) return { ok: false, error: '找不到这只团灵' };
    const d = S.dangos[i];
    release(S, d);
    S.dangos.splice(i, 1);
    const rar = SN.dangoRarity(d);
    const star = rar === 'SSR' ? 8 : rar === 'SR' ? 4 : 2;
    S.stardust += star;
    return { ok: true, star, name: d.name };
  };

  // ------------------------------------------------------------------ 小屋室内 DIY / 休息 / 料理系统
  SN.house = (S) => S.items.find((i) => i.t === 'house') || null;
  SN.inHouseDangos = (S) => S.dangos.filter((d) => d.inHouse);

  SN.clampRoomItem = function (it) {
    const f = SN.FURN[it.k];
    const minY = f && f.wall ? 108 : SN.ROOM_FLOOR + 18;
    const maxY = f && f.wall ? 128 : SN.ROOM_H - 6;
    it.x = clamp(Math.round(it.x), 36, SN.ROOM_W - 36);
    it.y = clamp(Math.round(it.y), minY, maxY);
    return it;
  };

  /** 小屋舒适度与恢复倍率：不同家具按 100% 累加，重复同款按 35% 累加，鼓励多样性 DIY。 */
  SN.roomStats = function (S) {
    const items = (S.room && Array.isArray(S.room.items)) ? S.room.items : [];
    const seen = new Set();
    let comfort = 0, stam = 0, mood = 0, food = 0, seats = 0;
    for (const it of items) {
      const f = SN.FURN[it.k];
      if (!f) continue;
      const w = seen.has(it.k) ? 0.35 : 1.0;
      seen.add(it.k);
      comfort += f.comfort * w;
      stam += (f.stam || 0) * w;
      mood += (f.mood || 0) * w;
      food += (f.foodMul || 0) * w;
      seats += (f.seats || 0);
    }
    comfort = Math.round(comfort);
    const grade = comfort >= 120 ? '星光豪宅' : comfort >= 75 ? '温馨小家' : comfort >= 35 ? '舒适小屋' : '简约小窝';
    return {
      comfort, grade, seats,
      stamMul: Math.min(3.5, +(1 + stam).toFixed(2)),
      moodMul: Math.min(3.5, +(1 + mood).toFixed(2)),
      foodMul: Math.min(1.6, +(1 + food).toFixed(2)),
    };
  };

  SN.roomPlace = function (S, k, x, y, emit) {
    const f = SN.FURN[k];
    if (!f) return { ok: false, error: '未知家具' };
    S.room = S.room || SN.defaultRoom();
    if (S.room.items.length >= 24) return { ok: false, error: '屋里摆得太满啦（最多 24 件）' };
    if (S.coins < f.cost) return { ok: false, error: '金币不够啦' };
    S.coins -= f.cost;
    const it = SN.clampRoomItem({ id: S.room.nextId++, k, x: x == null ? 90 + rnd() * 160 : x, y: y == null ? (f.wall ? 118 : 148 + rnd() * 42) : y });
    S.room.items.push(it);
    if (emit) emit({ type: 'room_place', item: it, furn: f });
    return { ok: true, item: it };
  };

  SN.roomMove = function (S, id, x, y) {
    const it = S.room && S.room.items.find((o) => o.id === id);
    if (!it) return false;
    it.x = x; it.y = y;
    SN.clampRoomItem(it);
    return true;
  };

  SN.roomRemove = function (S, id) {
    if (!S.room) return { ok: false };
    const i = S.room.items.findIndex((o) => o.id === id);
    if (i < 0) return { ok: false };
    const it = S.room.items[i], f = SN.FURN[it.k];
    S.room.items.splice(i, 1);
    const refund = f ? Math.floor(f.cost * 0.5) : 0;
    S.coins += refund;
    for (const d of S.dangos) if (d.rSeat === id) { d.rSeat = null; d.rSt = 'idle'; }
    return { ok: true, refund, name: f ? f.name : '家具' };
  };

  function pickRoomSeat(S, d) {
    const items = (S.room && S.room.items) || [];
    const counts = new Map();
    for (const o of S.dangos) if (o.inHouse && o.id !== d.id && o.rSeat != null) counts.set(o.rSeat, (counts.get(o.rSeat) || 0) + 1);
    const cands = items.filter((it) => {
      const f = SN.FURN[it.k];
      return f && f.seats > 0 && (counts.get(it.id) || 0) < f.seats;
    });
    if (!cands.length) return null;
    // 优先挑恢复最好的家具（沙发 > 猫窝 > 抱枕）
    cands.sort((a, b) => (SN.FURN[b.k].stam + SN.FURN[b.k].mood) - (SN.FURN[a.k].stam + SN.FURN[a.k].mood));
    const chosen = cands[0], idx = counts.get(chosen.id) || 0;
    const f = SN.FURN[chosen.k];
    const ox = f.seats === 2 ? (idx === 0 ? -18 : 18) : 0;
    return { id: chosen.id, x: chosen.x + ox, y: chosen.y + (f.seatDy || -14) };
  }

  SN.sendHome = function (S, d, emit, manual) {
    if (!d || d.inHouse) return false;
    release(S, d);
    d.stayHome = manual ? 25 : 0;
    if (manual) {
      SN.enterHouse(S, d, emit);
      d.say = { text: '回屋歇会儿啦～', t: 2.0 };
      return true;
    }
    if (!SN.house(S)) return false;
    d.st = 'go_home';
    d.say = { text: (d.stamina ?? 100) <= 18 ? '好累呀，回屋歇会儿～' : '想回屋窝一会儿…', t: 2.2 };
    return true;
  };

  SN.enterHouse = function (S, d, emit) {
    release(S, d);
    d.inHouse = true; d.st = 'idle'; d.z = 0; d.rot = 0; d.vx = d.vz = 0;
    d.rx = 165 + (rnd() * 30 - 15); d.ry = SN.ROOM_H - 12;
    const seat = pickRoomSeat(S, d);
    if (seat) { d.rSeat = seat.id; d.rtx = seat.x; d.rty = seat.y; d.rSt = 'walk'; }
    else { d.rSeat = null; d.rtx = 70 + rnd() * 200; d.rty = SN.ROOM_FLOOR + 34 + rnd() * 58; d.rSt = 'walk'; }
    d.rT = 4 + rnd() * 4;
    if (emit) emit({ type: 'enter_house', dango: d });
  };

  SN.leaveHouse = function (S, d, emit) {
    if (!d || !d.inHouse) return false;
    d.inHouse = false; d.rSeat = null; d.stayHome = 0;
    const h = SN.house(S);
    if (h) { d.x = clamp(h.x + (rnd() * 24 - 12), 20, S.view.w - SN.TAB_W - 20); d.y = clamp(h.y + 8, SN.GROUND_TOP + 30, S.view.h - 4); }
    d.st = 'cheer'; d.t = 0.8; d.idleFor = 0;
    d.say = { text: '充好电啦，出门干活！', t: 2.0 };
    if (emit) emit({ type: 'leave_house', dango: d });
    return true;
  };

  function stepInHouse(S, d, dt, emit) {
    const rs = SN.roomStats(S);
    const aura = SN.figurineAura(S);
    const onSeat = d.rSeat != null && d.rSt === 'nap';
    const seatBonus = onSeat ? 1.25 : 1.0;
    d.stamina = Math.min(100, (d.stamina ?? 100) + dt * 3.2 * rs.stamMul * seatBonus * (1 + aura.stam));
    d.mood = Math.min(100, (d.mood ?? 85) + dt * 2.2 * rs.moodMul * seatBonus * (1 + aura.mood));
    if (onSeat && (d.chat -= dt) <= 0) { d.chat = 14 + rnd() * 18; SN.say(d, 'sleep'); }
    if (d.stayHome > 0) d.stayHome = Math.max(0, d.stayHome - dt);
    if (d.rSt === 'walk') {
      const dx = d.rtx - d.rx, dy = d.rty - d.ry, dist = Math.hypot(dx, dy);
      if (dist < 2.5) {
        d.rx = d.rtx; d.ry = d.rty;
        d.rSt = d.rSeat != null ? 'nap' : 'idle';
        d.rT = 5 + rnd() * 6;
      } else {
        const step = Math.min(dist, 46 * dt);
        d.rx += (dx / dist) * step; d.ry += (dy / dist) * step;
      }
    } else {
      d.rT -= dt;
      if (d.rSeat != null) {
        // 确认家具还在，并且家具被拖动时跟着移过去
        const fIt = S.room && S.room.items.find((o) => o.id === d.rSeat);
        if (!fIt) { d.rSeat = null; d.rSt = 'idle'; }
        else {
          const f = SN.FURN[fIt.k];
          const mates = S.dangos.filter((o) => o.inHouse && o.rSeat === fIt.id);
          const idx = mates.indexOf(d);
          const ox = f.seats === 2 ? (idx === 0 ? -18 : 18) : 0;
          d.rx = fIt.x + ox; d.ry = fIt.y + (f.seatDy || -14);
        }
      } else if (d.rT <= 0) {
        const seat = pickRoomSeat(S, d);
        if (seat) { d.rSeat = seat.id; d.rtx = seat.x; d.rty = seat.y; d.rSt = 'walk'; }
        else { d.rtx = 52 + rnd() * (SN.ROOM_W - 104); d.rty = SN.ROOM_FLOOR + 34 + rnd() * 60; d.rSt = 'walk'; }
      }
    }
    if (d.stamina >= 94 && d.mood >= 78 && d.stayHome <= 0) SN.leaveHouse(S, d, emit);
  }

  SN.canCook = function (S, dishId, useCoins) {
    const def = SN.DISHES[dishId];
    if (!def) return false;
    if (useCoins) return S.coins >= def.buyCoins;
    const p = S.pantry || {};
    return Object.entries(def.ing).every(([k, n]) => (p[k] || 0) >= n);
  };

  SN.cook = function (S, dishId, useCoins, emit) {
    const def = SN.DISHES[dishId];
    if (!def) return { ok: false, error: '未知料理' };
    if (useCoins) {
      if (S.coins < def.buyCoins) return { ok: false, error: '金币不够啦' };
      S.coins -= def.buyCoins;
    } else {
      if (!SN.canCook(S, dishId, false)) return { ok: false, error: '食材不够（种菜/钓鱼可获得，或用金币现买）' };
      for (const [k, n] of Object.entries(def.ing)) S.pantry[k] -= n;
    }
    S.dishes = S.dishes || {};
    S.dishes[dishId] = Math.min(99, (S.dishes[dishId] || 0) + 1);
    const res = { ok: true, dishId, dish: def, count: S.dishes[dishId] };
    if (emit) emit(Object.assign({ type: 'cook' }, res));
    return res;
  };

  SN.feed = function (S, dangoId, dishId, emit) {
    const d = S.dangos.find((x) => x.id === dangoId);
    const def = SN.DISHES[dishId];
    if (!d || !def) return { ok: false, error: '找不到团灵或料理' };
    S.dishes = S.dishes || {};
    if ((S.dishes[dishId] || 0) <= 0) return { ok: false, error: '这份料理还没有做呢' };
    S.dishes[dishId]--;
    const fm = SN.roomStats(S).foodMul || 1;
    d.stamina = Math.min(100, (d.stamina ?? 100) + Math.round(def.stam * fm));
    d.mood = Math.min(100, (d.mood ?? 85) + Math.round(def.mood * fm));
    d.buff = { dish: dishId, mul: def.speedMul, t: Math.round(def.dur * fm) };
    d.emo = 'love'; d.emoT = 3.0;
    const eatLines = d.pers === 'lazy' ? ['…好好吃，精神了点。', '嗯…再来一口…'] :
      d.pers === 'timid' ? ['谢、谢谢主人！超好吃～', '暖呼呼的好开心！'] :
      ['好好吃！满血复活～', `${def.name}最棒啦！冲呀！`];
    d.say = { text: eatLines[Math.floor(rnd() * eatLines.length)], t: 2.3 };
    const res = { ok: true, dango: d, dishId, dish: def };
    if (emit) emit(Object.assign({ type: 'feed' }, res));
    return res;
  };

  // ------------------------------------------------------------------ 小电视围观互动
  SN.tvAnchorX = function (S) {
    const pw = Math.max(400, (S.view ? S.view.w : 1200) - SN.TAB_W);
    const al = (S.settings && S.settings.tv && S.settings.tv.al) || 'center';
    return al === 'left' ? pw * 0.22 : al === 'right' ? pw * 0.78 : pw * 0.5;
  };

  SN.setTvOpen = function (S, open, emit) {
    S.tv = { open: !!open, x: SN.tvAnchorX(S) };
    if (!open) {
      for (const d of S.dangos) if (d.st === 'watch' || d.st === 'go_watch') { d.st = 'idle'; d.think = 0.2; }
    } else if (emit) emit({ type: 'tv_open' });
  };

  SN.gatherWatch = function (S) {
    if (!S.tv || !S.tv.open) return 0;
    S.tv.x = SN.tvAnchorX(S);
    const outs = S.dangos.filter((d) => !d.inHouse && d.st !== 'held' && d.st !== 'fly');
    let n = 0;
    outs.forEach((d, idx) => {
      release(S, d);
      const spread = (idx - (outs.length - 1) / 2) * 46;
      d.tx = clamp(S.tv.x + spread, 34, S.view.w - SN.TAB_W - 34);
      // 坐到草地最前排（小电视正下方露出完整小脑袋，绝不被电视挡住）
      d.ty = clamp(S.view.h - 6 - (idx % 2) * 14, SN.GROUND_TOP + 30, S.view.h - 4);
      d.st = 'go_watch';
      d.say = { text: idx === 0 ? '看电视去咯～' : '等等我我也看！', t: 1.8 };
      n++;
    });
    return n;
  };

  SN.buyFert = function (S, n, price) {
    price = price || SN.FERT_PRICE;
    if (S.coins < price) return false;
    S.coins -= price; S.fertStock += n; return true;
  };

  SN.itemCost = function (S, t, k) {
    const base = SN.CATALOG[t][k].cost;
    if (t === 'plot') { const n = SN.plots(S).length; return Math.round(base * Math.pow(1.2, Math.max(0, n - 6)) / 10) * 10; }
    return base;
  };

  SN.bounds = function (S, it) {
    const A = G.ATLAS || {};
    const vw = S.view.w - SN.TAB_W, vh = S.view.h;
    let w = 40, h = 40;
    if (it.t === 'plot') { const a = A[`plot_${it.k}_dry`]; if (a) { w = a.w; h = a.h; } }
    else if (it.t === 'house') { const a = A[`house_${it.k}`]; if (a) { w = a.w; h = a.h; } }
    else if (it.t === 'figurine') { const a = A[it.k]; if (a) { w = a.w; h = a.h; } }
    else { const a = A[`decor_${it.k}`]; if (a) { w = a.w; h = a.h; } }
    const minY = it.t === 'plot' ? SN.GROUND_TOP + h + 2 : SN.GROUND_TOP - 6;
    // 装饰/房子的左右可以略微探出窗口边缘（树冠被裁一点没关系），田地必须完整在里面
    const hx = it.t === 'plot' ? w / 2 : it.t === 'house' ? w / 2 : 14;
    return { x0: hx, x1: vw - hx, y0: minY, y1: vh - 4 };
  };

  SN.clampItem = function (S, it) {
    const b = SN.bounds(S, it);
    it.x = Math.max(b.x0, Math.min(b.x1, it.x));
    it.y = Math.max(b.y0, Math.min(b.y1, it.y));
  };

  const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

  /** 摆放是否合法：田 / 房 / 装饰的占地互相不能压在一起 */
  SN.canPlace = function (S, it) {
    const b = SN.bounds(S, it);
    if (it.x < b.x0 - 0.5 || it.x > b.x1 + 0.5 || it.y < b.y0 - 0.5 || it.y > b.y1 + 0.5) return false;
    const fp = SN.footprint(it);
    for (const o of S.items) {
      if (o.id === it.id) continue;
      if (overlap(fp, SN.footprint(o))) return false;
    }
    return true;
  };

  SN.place = function (S, t, k, x, y) {
    if (!SN.validKind(t, k)) return null;
    if (t === 'figurine') {
      if (!Array.isArray(S.figurines) || !S.figurines.includes(k)) return null;
      if (S.items.some((o) => o.t === 'figurine' && o.k === k)) return null;
    }
    const cost = SN.itemCost(S, t, k);
    if (S.coins < cost) return null;
    const it = { id: S.nextId++, t, k, x, y };
    if (t === 'plot') { it.crop = null; it.water = 0; }
    SN.clampItem(S, it);
    if (!SN.canPlace(S, it)) return null;
    S.coins -= cost;
    S.items.push(it);
    return it;
  };

  SN.remove = function (S, id) {
    const i = S.items.findIndex((o) => o.id === id);
    if (i < 0) return false;
    const it = S.items[i];
    S.coins += Math.floor(SN.CATALOG[it.t][it.k].cost * 0.5);
    S.items.splice(i, 1);
    if (S._claims) S._claims.delete(id);
    for (const d of S.dangos) if (d.task && d.task.plotId === id) { d.task = null; d.st = 'idle'; }
    return true;
  };

  SN.nextSkin = function (it) {
    const keys = Object.keys(SN.CATALOG[it.t]);
    if (keys.length < 2) return false;
    it.k = keys[(keys.indexOf(it.k) + 1) % keys.length];
    return true;
  };

  // ------------------------------------------------------------------ 布局 DIY：导出 / 导入
  SN.layoutExport = function (S) {
    return JSON.stringify({
      sn: 'stardust-nest-layout', v: 1,
      items: S.items.map((i) => ({ t: i.t, k: i.k, x: Math.round(i.x), y: Math.round(i.y) })),
    });
  };

  /** 导入布局：逐项校验，坏数据只会被跳过，不会把存档弄坏；失败时原布局完全不动。 */
  SN.layoutImport = function (S, text) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, error: '剪贴板是空的' };
    if (text.length > 200000) return { ok: false, error: '文本太长，不像是布局' };
    let j;
    try { j = JSON.parse(text); } catch (e) { return { ok: false, error: '不是有效的布局文本' }; }
    if (!j || typeof j !== 'object' || j.sn !== 'stardust-nest-layout' || j.v !== 1 || !Array.isArray(j.items)) return { ok: false, error: '不是星屑小窝的布局' };
    const keep = SN.plots(S).filter((p) => p.crop);     // 已有作物的田不丢：优先复用
    const order = { house: 0, plot: 1, decor: 2, figurine: 3 };
    const rows = j.items.slice(0, 300).filter((r) => r && typeof r === 'object' && SN.validKind(r.t, r.k) &&
      Number.isFinite(+r.x) && Number.isFinite(+r.y) && Math.abs(+r.x) < 1e5 && Math.abs(+r.y) < 1e5)
      .sort((a, b) => order[a.t] - order[b.t]);
    const out = [];
    let id = S.nextId, skipped = 0, plots = 0;
    const backupItems = S.items;
    S.items = out;                         // 临时让 canPlace 只看新布局
    try {
      for (const r of rows) {
        if (r.t === 'plot' && plots >= 80) { skipped++; continue; }
        const it = { id: id++, t: r.t, k: r.k, x: +r.x, y: +r.y };
        if (r.t === 'plot') { it.water = 0; it.crop = null; }
        SN.clampItem(S, it);
        if (!SN.canPlace(S, it)) { skipped++; continue; }
        if (r.t === 'plot') { plots++; const old = keep.shift(); if (old) { it.water = old.water; it.crop = old.crop; } }
        out.push(it);
      }
    } finally { S.items = backupItems; }
    if (!plots) return { ok: false, error: '布局里一块田都没有（或全部放不下），已取消导入' };
    S._layoutBackup = backupItems;
    S.nextId = id;
    S.items = out;
    S._claims = new Map();
    for (const d of S.dangos) { d.task = null; d.st = 'idle'; }
    return { ok: true, count: out.length, skipped };
  };

  SN.layoutUndo = function (S) {
    if (!S._layoutBackup) return false;
    S.items = S._layoutBackup; S._layoutBackup = null; S._claims = new Map();
    for (const d of S.dangos) { d.task = null; d.st = 'idle'; }
    SN.reflow(S);
    return true;
  };

  SN.resetLayout = function (S) {
    const keep = SN.plots(S).filter((p) => p.crop);
    const lay = SN.defaultItems(S.view ? S.view.h : SN.DEFAULT_H);
    for (const it of lay.items) if (it.t === 'plot') { const old = keep.shift(); if (old) { it.crop = old.crop; it.water = old.water; } }
    S.items = lay.items; S.nextId = Math.max(S.nextId, lay.nextId + 1000);
    S._claims = new Map();
    for (const d of S.dangos) { d.task = null; d.st = 'idle'; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
