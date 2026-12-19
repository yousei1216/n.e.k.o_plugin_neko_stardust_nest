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
    const add = (t, k, x, y) => it.push(Object.assign({ id: id++, t, k, x, y, paid: 0 }, t === 'plot' ? { crop: null, water: 0 } : {}));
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
      furnBag: {},
      furnOwned: ['rug', 'catbed'],
      relics: [],
      expedition: null,
      upgrades: { soil: 0, fish: 0, balloon: 0, training: 0 },
      tickets: 0,
      daily: { loginDays: 0, lastLogin: '', taskDate: '', tasks: [] },
      achClaimed: [],
      aquarium: { fish: [], bubbles: 0, acc: 0, nextFid: 1 },
      merchant: null,
      merchantMeta: { nextAt: Date.now() + 180000, lastBellAt: 0 },
      arcade: { date: '', rewarded: 0, wins: 0, bestMoves: 0 },
      cheerBuff: { t: 0, mul: 1.12 },
      hybridsFound: [],
      gacha: { pulls: 0, pity: 0, gotYui: false, luxPitySsr: 0, luxPityUr: 0 },
      room: SN.defaultRoom(),
      rooms: { 1: SN.defaultRoom() },
      pantry: { carrot: 2, tomato: 1, strawberry: 0, carp: 0, star: 0, koi: 0 },
      dishes: { carrot_cake: 1 },
      settings: {
        autoSow: 'carrot', autoFert: true, snap: true, brush: 'carrot', tab: 'farm', open: true, theme: 'sky',
        zen: false, sfx: false, ambient: false, ambientVol: 35, ambientMode: 'auto',
        env: { time: 'auto', weather: 'auto' },
        win: { h: SN.DEFAULT_H, wp: 100, al: 'left', op: 100, ui: 100, zoom: 100 },
        tv: { size: 'm', al: 'center', lift: 212 },
        neko: { mode: 'quiet', night: true },                      // 猫娘联动：安静档 + 0~7 点免打扰
      },
      stats: { harv: {}, fish: {}, urCrops: {}, bugs: {}, earned: 0, tasks: 0, rare: 0, watchSec: 0, wishes: 0, exps: 0 },
      view: { w: 2048, h: SN.DEFAULT_H },
      bugs: [],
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
      furnBag: Object.assign({}, S.furnBag || {}),
      furnOwned: Array.isArray(S.furnOwned) ? S.furnOwned.slice() : [],
      relics: Array.isArray(S.relics) ? S.relics.slice() : [],
      expedition: S.expedition ? Object.assign({}, S.expedition) : null,
      upgrades: Object.assign({ soil: 0, fish: 0, balloon: 0, training: 0 }, S.upgrades || {}),
      tickets: Math.max(0, Math.floor(S.tickets || 0)),
      daily: S.daily ? {
        loginDays: S.daily.loginDays || 0, lastLogin: S.daily.lastLogin || '',
        taskDate: S.daily.taskDate || '', tasks: Array.isArray(S.daily.tasks) ? S.daily.tasks.map((t) => Object.assign({}, t)) : [],
      } : { loginDays: 0, lastLogin: '', taskDate: '', tasks: [] },
      achClaimed: Array.isArray(S.achClaimed) ? S.achClaimed.slice() : [],
      aquarium: S.aquarium ? {
        nextFid: S.aquarium.nextFid || 1,
        bubbles: Math.max(0, Math.min(SN.AQUA_BUBBLE_MAX || 8, Math.floor(S.aquarium.bubbles || 0))),
        acc: Math.max(0, Math.floor(S.aquarium.acc || 0)),
        fish: Array.isArray(S.aquarium.fish) ? S.aquarium.fish.map((f) => ({ id: f.id, k: f.k, variant: f.variant || 'normal' })) : [],
      } : { fish: [], bubbles: 0, acc: 0, nextFid: 1 },
      merchant: S.merchant ? JSON.parse(JSON.stringify(S.merchant)) : null,
      merchantMeta: S.merchantMeta ? Object.assign({}, S.merchantMeta) : { nextAt: Date.now() + 180000, lastBellAt: 0 },
      arcade: S.arcade ? Object.assign({}, S.arcade) : { date: '', rewarded: 0, wins: 0, bestMoves: 0 },
      cheerBuff: S.cheerBuff && S.cheerBuff.t > 0 ? { t: Math.round(S.cheerBuff.t), mul: S.cheerBuff.mul || 1.12 } : { t: 0, mul: 1.12 },
      hybridsFound: Array.isArray(S.hybridsFound) ? S.hybridsFound.slice() : [],
      gacha: S.gacha ? Object.assign({}, S.gacha) : { pulls: 0, pity: 0, gotYui: false, luxPitySsr: 0, luxPityUr: 0 },
      room: S.room ? { nextId: S.room.nextId, items: S.room.items.map((f) => Object.assign({ id: f.id, k: f.k, x: Math.round(f.x), y: Math.round(f.y) }, f.off ? { off: true } : {})) } : SN.defaultRoom(),
      rooms: (() => {
        const out = {};
        if (S.rooms && typeof S.rooms === 'object') {
          for (const [hid, rm] of Object.entries(S.rooms)) {
            if (!rm || !Array.isArray(rm.items)) continue;
            out[hid] = { nextId: rm.nextId || 10, items: rm.items.map((f) => Object.assign({ id: f.id, k: f.k, x: Math.round(f.x), y: Math.round(f.y) }, f.off ? { off: true } : {})) };
          }
        }
        return out;
      })(),
      pantry: Object.assign({}, S.pantry || {}),
      dishes: Object.assign({}, S.dishes || {}),
      items: S.items.map((i) => {
        const o = { id: i.id, t: i.t, k: i.k, x: Math.round(i.x), y: Math.round(i.y) };
        if (typeof i.paid === 'number') o.paid = Math.max(0, Math.round(i.paid));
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
    S.furnBag = {};
    if (raw.furnBag && typeof raw.furnBag === 'object') {
      for (const k of SN.FURN_ORDER) {
        const n = clamp(Math.floor(num(raw.furnBag[k])), 0, 99);
        if (n > 0) S.furnBag[k] = n;
      }
    }
    const ownedFSet = new Set();
    if (Array.isArray(raw.furnOwned)) {
      for (const k of raw.furnOwned) if (typeof k === 'string' && SN.FURN[k]) ownedFSet.add(k);
    }
    S.relics = [];
    if (Array.isArray(raw.relics)) {
      const rls = new Set();
      for (const id of raw.relics) if (typeof id === 'string' && SN.RELICS && SN.RELICS[id]) rls.add(id);
      S.relics = Array.from(rls);
    }
    if (raw.expedition && typeof raw.expedition === 'object' && SN.EXPEDITIONS && SN.EXPEDITIONS[raw.expedition.route]) {
      const ex = raw.expedition;
      S.expedition = {
        route: ex.route,
        startAt: num(ex.startAt, Date.now()),
        endAt: num(ex.endAt, Date.now()),
        names: Array.isArray(ex.names) ? ex.names.slice(0, 3).map((x) => String(x).slice(0, 8)) : ['团团'],
      };
    } else S.expedition = null;
    S.upgrades = { soil: 0, fish: 0, balloon: 0, training: 0 };
    if (raw.upgrades && typeof raw.upgrades === 'object') {
      for (const k of (SN.UPGRADE_ORDER || [])) {
        const mx = (SN.UPGRADES[k] && SN.UPGRADES[k].max) || 10;
        S.upgrades[k] = clamp(Math.floor(num(raw.upgrades[k])), 0, mx);
      }
    }
    S.tickets = clamp(Math.floor(num(raw.tickets)), 0, 999);
    const dl = raw.daily && typeof raw.daily === 'object' ? raw.daily : {};
    S.daily = {
      loginDays: Math.max(0, Math.floor(num(dl.loginDays))),
      lastLogin: typeof dl.lastLogin === 'string' ? dl.lastLogin.slice(0, 16) : '',
      taskDate: typeof dl.taskDate === 'string' ? dl.taskDate.slice(0, 16) : '',
      tasks: Array.isArray(dl.tasks) ? dl.tasks.slice(0, 5).filter((t) => t && SN.DAILY_TASKS && SN.DAILY_TASKS[t.k]).map((t) => ({
        k: t.k, prog: Math.max(0, Math.floor(num(t.prog))), claimed: !!t.claimed,
      })) : [],
    };
    S.achClaimed = [];
    if (Array.isArray(raw.achClaimed)) {
      const validA = new Set((SN.ACHIEVEMENTS || []).map((a) => a.id));
      S.achClaimed = Array.from(new Set(raw.achClaimed.filter((x) => typeof x === 'string' && validA.has(x))));
    }
    const aq = raw.aquarium && typeof raw.aquarium === 'object' ? raw.aquarium : {};
    const aqFish = [];
    let aqNid = Math.max(1, Math.floor(num(aq.nextFid, 1)));
    for (const f of (Array.isArray(aq.fish) ? aq.fish : []).slice(0, SN.AQUA_MAX || 12)) {
      if (!f || !SN.FISH[f.k]) continue;
      aqFish.push({ id: Math.floor(num(f.id, aqNid++)), k: f.k, variant: SN.VARIANTS[f.variant] ? f.variant : 'normal' });
    }
    S.aquarium = {
      nextFid: Math.max(aqNid, aqFish.length + 1),
      bubbles: clamp(Math.floor(num(aq.bubbles)), 0, SN.AQUA_BUBBLE_MAX || 8),
      acc: clamp(num(aq.acc), 0, SN.AQUA_BUBBLE_SEC || 60),
      fish: aqFish,
    };
    S.merchant = (raw.merchant && typeof raw.merchant === 'object' && num(raw.merchant.until) > 0 && Array.isArray(raw.merchant.orders))
      ? JSON.parse(JSON.stringify(raw.merchant)) : null;
    const mm = raw.merchantMeta && typeof raw.merchantMeta === 'object' ? raw.merchantMeta : {};
    S.merchantMeta = { nextAt: num(mm.nextAt, Date.now() + 180000), lastBellAt: num(mm.lastBellAt, 0) };
    const ar = raw.arcade && typeof raw.arcade === 'object' ? raw.arcade : {};
    S.arcade = {
      date: typeof ar.date === 'string' ? ar.date.slice(0, 16) : '',
      rewarded: clamp(Math.floor(num(ar.rewarded)), 0, 20),
      wins: Math.max(0, Math.floor(num(ar.wins))),
      bestMoves: Math.max(0, Math.floor(num(ar.bestMoves))),
    };
    const cb = raw.cheerBuff && typeof raw.cheerBuff === 'object' ? raw.cheerBuff : {};
    S.cheerBuff = { t: clamp(num(cb.t), 0, 3600), mul: clamp(num(cb.mul, 1.12), 1, 1.5) };
    const validH = new Set((SN.HYBRIDS || []).map((h) => h.id));
    S.hybridsFound = Array.isArray(raw.hybridsFound) ? Array.from(new Set(raw.hybridsFound.filter((x) => validH.has(x)))) : [];
    const gc = raw.gacha && typeof raw.gacha === 'object' ? raw.gacha : {};
    const validCats = new Set(SN.SR_CAT_ROLES || ['calico', 'tabby', 'tuxedo', 'ragdoll', 'siamese', 'british', 'sakuracat']);
    S.gacha = {
      pulls: Math.max(0, Math.floor(num(gc.pulls))),
      pity: clamp(Math.floor(num(gc.pity)), 0, SN.GACHA.dango.pity),
      gotYui: !!gc.gotYui,
      gotRoyal: !!gc.gotRoyal,
      gotYuicat: !!gc.gotYuicat,
      gotGemini: !!gc.gotGemini,
      catsFound: Array.isArray(gc.catsFound) ? Array.from(new Set(gc.catsFound.filter((x) => validCats.has(x)))) : [],
      luxPitySsr: clamp(Math.floor(num(gc.luxPitySsr)), 0, (SN.GACHA.figurine && SN.GACHA.figurine.pitySsr) || 15),
      luxPityUr: clamp(Math.floor(num(gc.luxPityUr)), 0, (SN.GACHA.figurine && SN.GACHA.figurine.pityUr) || 36),
    };
    const parseRoomObj = (robj, spec) => {
      const rSeen = new Set(), rItems = [];
      let rNext = Math.max(10, Math.floor(num(robj && robj.nextId, 10)));
      for (const f of ((robj && Array.isArray(robj.items)) ? robj.items : []).slice(0, 40)) {
        if (!f || !SN.FURN[f.k]) continue;
        let fid = Math.floor(num(f.id, 0)); if (fid <= 0 || rSeen.has(fid)) fid = rNext++;
        rSeen.add(fid);
        ownedFSet.add(f.k);
        const it = Object.assign({ id: fid, k: f.k, x: num(f.x, 160), y: num(f.y, 160) }, f.off ? { off: true } : {});
        SN.clampRoomItem(it, spec);
        rItems.push(it);
      }
      return { nextId: rNext, items: rItems };
    };
    // 小屋室内家具（兼容旧版单间 S.room → 迁移到多小屋 S.rooms[houseId]）
    if (raw.room && typeof raw.room === 'object' && Array.isArray(raw.room.items)) {
      S.room = parseRoomObj(raw.room, SN.HOUSE_SPECS.blue);
    } else S.room = SN.defaultRoom();
    S.rooms = {};
    if (raw.rooms && typeof raw.rooms === 'object') {
      for (const [hid, robj] of Object.entries(raw.rooms)) {
        if (!robj || typeof robj !== 'object') continue;
        S.rooms[hid] = parseRoomObj(robj, SN.HOUSE_SPECS.night); // 下面读完 S.items 后按对应房屋规格精确夹取
      }
    }
    for (const k of Object.keys(S.furnBag)) ownedFSet.add(k);
    S.furnOwned = Array.from(ownedFSet);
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
    S.settings.zen = !!st.zen;
    S.settings.sfx = !!st.sfx;
    S.settings.ambient = !!st.ambient;
    S.settings.ambientVol = clamp(Math.round(num(st.ambientVol, 35)), 0, 100);
    S.settings.ambientMode = SN.AMBIENT_MODES && SN.AMBIENT_MODES[st.ambientMode] ? st.ambientMode : 'auto';
    const evc = st.env && typeof st.env === 'object' ? st.env : {};
    S.settings.env = {
      time: SN.ENV_TIMES && SN.ENV_TIMES[evc.time] ? evc.time : 'auto',
      weather: SN.ENV_WEATHERS && SN.ENV_WEATHERS[evc.weather] ? evc.weather : 'auto',
    };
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
    S.stats = {
      harv: {}, fish: {}, urCrops: {}, bugs: {},
      earned: Math.max(0, num(sx.earned)), tasks: Math.max(0, num(sx.tasks)), rare: Math.max(0, num(sx.rare)),
      watchSec: Math.max(0, Math.floor(num(sx.watchSec))), wishes: Math.max(0, Math.floor(num(sx.wishes))),
      exps: Math.max(0, Math.floor(num(sx.exps))),
    };
    if (SN.BUG_ORDER) {
      for (const b of SN.BUG_ORDER) {
        const n = Math.floor(num(sx.bugs && sx.bugs[b]));
        if (n > 0) S.stats.bugs[b] = n;
      }
    }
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
      if (typeof i.paid === 'number' && Number.isFinite(i.paid)) o.paid = Math.max(0, Math.round(i.paid));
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
    // 同步每一座小屋对应的独立室内布局（旧存档自动把 S.room 挂到第一座小屋）
    const hs = S.items.filter((x) => x.t === 'house');
    if (hs.length) {
      const h0 = hs[0];
      if (!S.rooms[h0.id]) S.rooms[h0.id] = S.room || SN.defaultRoom();
      S.room = S.rooms[h0.id];
      for (const h of hs) {
        if (!S.rooms[h.id]) S.rooms[h.id] = { nextId: 10, items: [] };
        const sp = SN.houseSpec(h.k);
        for (const fi of S.rooms[h.id].items) SN.clampRoomItem(fi, sp);
      }
    }
    S.bugs = [];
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

  function rollVariant(crop, soilBonus) {
    const luck = (crop.fertUsed ? 3 : 1) * (1 + (soilBonus || 0));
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
    const ga = SN.gardenAura ? SN.gardenAura(S) : { grow: 0 };
    const boost = (c.fert > 0 ? 1.6 : 1) * (1 + (ga.grow || 0));
    c.prog += wetFor * boost;
    if (c.fert > 0) c.fert = Math.max(0, c.fert - dt);
    if (c.prog >= SN.CROPS[c.id].grow) {
      c.prog = SN.CROPS[c.id].grow;
      c.variant = rollVariant(c, SN.upgradeVal ? SN.upgradeVal(S, 'soil') : 0);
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

  SN.gardenAura = function (S) {
    const out = { grow: 0, coins: 0, ur: 0, mood: 0, bug: 0, counts: {}, active: [] };
    if (!S || !Array.isArray(S.items) || !SN.DECOR_THEMES) return out;
    const seenByTheme = {};
    const seenWonder = new Set();
    for (const it of S.items) {
      if (it.t !== 'decor') continue;
      const cfg = SN.CATALOG.decor[it.k];
      if (!cfg) continue;
      if (cfg.theme) (seenByTheme[cfg.theme] = seenByTheme[cfg.theme] || new Set()).add(it.k);
      if (cfg.wonderAura && !seenWonder.has(it.k)) {
        seenWonder.add(it.k);
        for (const [k, v] of Object.entries(cfg.wonderAura)) out[k] = (out[k] || 0) + v;
      }
    }
    for (const tid of (SN.DECOR_THEME_ORDER || [])) {
      const th = SN.DECOR_THEMES[tid];
      const cnt = seenByTheme[tid] ? seenByTheme[tid].size : 0;
      out.counts[tid] = cnt;
      if (th && cnt >= (th.need || 3)) {
        for (const [k, v] of Object.entries(th.aura || {})) out[k] = (out[k] || 0) + v;
        out.active.push({ id: tid, name: th.name, count: cnt, need: th.need || 3, bonusText: th.bonusText });
      }
    }
    return out;
  };

  SN.upgradeVal = (S, id) => {
    const u = SN.UPGRADES && SN.UPGRADES[id];
    const lv = (S && S.upgrades && S.upgrades[id]) || 0;
    return u ? lv * u.step : 0;
  };
  SN.upgradeCost = (S, id) => {
    const u = SN.UPGRADES && SN.UPGRADES[id];
    if (!u) return Infinity;
    const lv = (S && S.upgrades && S.upgrades[id]) || 0;
    return Math.round((u.base * Math.pow(u.growth, lv)) / 50) * 50;
  };
  SN.maxDangos = (S) => (SN.GACHA.dango.maxDangos || 16) + Math.floor(((S && S.upgrades && S.upgrades.training) || 0) / 2);

  SN.figurineAura = function (S) {
    const out = { ur: 0, coins: 0, stam: 0, mood: 0, speed: 0, fish: 0 };
    const owned = Array.isArray(S && S.figurines) ? S.figurines : [];
    for (const id of owned) {
      const f = SN.FIGURINES[id];
      if (!f || !f.aura) continue;
      for (const [k, v] of Object.entries(f.aura)) out[k] = (out[k] || 0) + v;
    }
    const ga = SN.gardenAura(S);
    out.coins += ga.coins; out.ur += ga.ur + SN.upgradeVal(S, 'soil');
    out.mood += ga.mood;
    out.fish += SN.upgradeVal(S, 'fish');
    out.speed += SN.upgradeVal(S, 'training');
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

  // ---- 🌱 邻田星光杂交检测（两块相邻田地 ≤ 140px 种着指定配方作物时激活星光共鸣！） ----
  SN.plotHybridMatches = function (S, plot) {
    if (!S || !plot || plot.t !== 'plot' || !plot.crop || !SN.HYBRIDS) return [];
    const cid = plot.crop.id, out = [];
    for (const o of SN.plots(S)) {
      if (o.id === plot.id || !o.crop) continue;
      if (Math.hypot(o.x - plot.x, o.y - plot.y) > 140) continue;
      const oid = o.crop.id;
      for (const h of SN.HYBRIDS) {
        if ((h.pair[0] === cid && h.pair[1] === oid) || (h.pair[1] === cid && h.pair[0] === oid)) {
          out.push({ hybrid: h, partner: o });
        }
      }
    }
    return out;
  };

  SN.allHybridLinks = function (S) {
    if (!S || !SN.HYBRIDS) return [];
    const ps = SN.plots(S).filter((p) => p.crop);
    const links = [];
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) > 140) continue;
        const h = SN.HYBRIDS.find((x) => (x.pair[0] === a.crop.id && x.pair[1] === b.crop.id) || (x.pair[1] === a.crop.id && x.pair[0] === b.crop.id));
        if (h) links.push({ a, b, hybrid: h });
      }
    }
    return links;
  };

  function rollUrCrop(preferUr) {
    if (preferUr && SN.UR_CROPS[preferUr] && rnd() < 0.72) return preferUr;
    let r = rnd() * SN.UR_CROP_ORDER.reduce((s, k) => s + SN.UR_CROPS[k].w, 0);
    for (const k of SN.UR_CROP_ORDER) { r -= SN.UR_CROPS[k].w; if (r < 0) return k; }
    return SN.UR_CROP_ORDER[0];
  }

  Act.harvest = function (S, it, emit, by) {
    if (!it.crop || !SN.isRipe(it)) return false;
    const c = it.crop, def = SN.CROPS[c.id], v = SN.VARIANTS[c.variant || 'normal'];
    const aura = SN.figurineAura(S);
    const hybMatches = SN.plotHybridMatches(S, it);
    const hyb = hybMatches.length ? hybMatches[0].hybrid : null;
    const value = Math.round(def.sell * v.mult * (1 + aura.coins));
    // 短周期入门作物适当平滑异色星屑，防止 3 分钟胡萝卜倒挂吊打高阶作物
    const starGain = v.star > 0 ? (v.star > 1 || def.grow >= 600 || rnd() < def.grow / 600 ? v.star : 0) : 0;
    S.coins += value; S.stats.earned += value;
    S.stardust += starGain;
    S.pantry = S.pantry || {};
    S.pantry[c.id] = Math.min(99, (S.pantry[c.id] || 0) + 1);
    const h = (S.stats.harv[c.id] = S.stats.harv[c.id] || {});
    h[c.variant || 'normal'] = (h[c.variant || 'normal'] || 0) + 1;
    if (c.variant && c.variant !== 'normal') S.stats.rare = (S.stats.rare || 0) + 1;
    const fertUsed = !!c.fertUsed;
    it.crop = null;
    if (!S._headless) SN.trackDaily(S, 'harvest', 1);
    if (hyb) {
      S.hybridsFound = Array.isArray(S.hybridsFound) ? S.hybridsFound : [];
      const firstHyb = !S.hybridsFound.includes(hyb.id);
      if (firstHyb) S.hybridsFound.push(hyb.id);
      if (firstHyb) emit({ type: 'hybrid_unlock', plot: it, hybrid: hyb });
    }
    emit({ type: 'harvest', plot: it, crop: c.id, variant: c.variant || 'normal', value, star: starGain, by, hybrid: hyb });
    // 超低概率触发 UR 奇迹作物伴生（按生长时长阶梯缩放 + 邻田星光杂交共鸣 ×5 + 施肥 ×2.5 + 手办与祈愿光环！）
    const growScale = Math.max(0.25, Math.min(4.5, def.grow / 900));
    const urP = SN.UR_CROP_BASE_P * growScale * (fertUsed ? 2.5 : 1) * (hyb ? 5 : 1) * (1 + aura.ur);
    if (rnd() < urP) {
      const urId = rollUrCrop(hyb && hyb.ur), udef = SN.UR_CROPS[urId];
      const uVal = Math.round(udef.sell * (1 + aura.coins));
      S.coins += uVal; S.stats.earned += uVal; S.stardust += udef.star;
      S.stats.urCrops = S.stats.urCrops || {};
      S.stats.urCrops[urId] = (S.stats.urCrops[urId] || 0) + 1;
      S.stats.rare = (S.stats.rare || 0) + 1;
      if (!S._headless) {
        const dg = typeof by === 'number' ? S.dangos.find((x) => x.id === by) : S.dangos[0];
        if (dg) SN.say(dg, 'ur');
      }
      emit({ type: 'ur_crop', plot: it, urId, def: udef, value: uVal, star: udef.star, by, hybrid: hyb });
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
    if (!S._headless) SN.trackDaily(S, 'fish', 1);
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
    const cheerMul = (S.cheerBuff && S.cheerBuff.t > 0) ? (S.cheerBuff.mul || 1.12) : 1.0;
    const sp = R.speed * P.speedMul * (C.speedMul || 1) * moodMul * buffMul * setMul * cheerMul * (1 + aura.speed), view = S.view;
    const claims = S._claims || (S._claims = new Map());
    d.age += dt;
    if (d.emoT > 0 && (d.emoT -= dt) <= 0) d.emo = null;
    if (d.bonkT > 0) d.bonkT -= dt;
    if (d.say && (d.say.t -= dt) <= 0) d.say = null;
    if (d._reply && (d._reply.delay -= dt) <= 0) {
      const rep = d._reply; d._reply = null;
      if (!d.inHouse && !d.say && !(S.settings && S.settings.zen)) {
        d.say = { text: rep.text, t: 2.8 }; d.emo = 'happy'; d.emoT = 1.6;
      }
    }
    if (d.inHouse) {
      if (env.headless) { d.inHouse = false; d.stamina = 100; d.mood = Math.max(d.mood || 85, 85); }
      else { stepInHouse(S, d, dt, emit); return; }
    }
    if (d.st === 'held') { if ((d.heldT += dt) > 25) SN.letGo(S, d, emit); return; }
    if (d.st === 'fly') { flyStep(S, d, dt, emit); return; }
    if (d.st === 'dazed') { d.rot *= Math.pow(0.002, dt); if ((d.t -= dt) <= 0) { d.st = 'idle'; d.think = 0.2; d.rot = 0; } return; }
    if (d.st === 'go_home') {
      const h = (d.targetHouseId && SN.item(S, d.targetHouseId)) || SN.house(S);
      if (!h || h.t !== 'house') { d.st = 'idle'; d.targetHouseId = null; return; }
      if (moveToward(d, h.x, Math.min(view.h - 4, h.y + 4), 56 * sp, dt, view)) SN.enterHouse(S, d, emit, h.id);
      return;
    }
    if (!env.headless && (d.chat -= dt) <= 0) {
      d.chat = 45 + rnd() * 70;
      if (d.st === 'idle' && !d.say && !(S.settings && S.settings.zen)) {
        const curEnv = SN.resolveEnv(S);
        let ck = 'idle';
        if (curEnv.weather === 'rain' && rnd() < 0.5) ck = 'weather_rain';
        else if (curEnv.weather === 'snow' && rnd() < 0.55) ck = 'weather_snow';
        else if (curEnv.weather === 'maple' && rnd() < 0.55) ck = 'weather_maple';
        else if (curEnv.weather === 'rainbow' && rnd() < 0.6) ck = 'weather_rainbow';
        else if (curEnv.weather === 'aurora' && rnd() < 0.65) ck = 'weather_aurora';
        else if (curEnv.time === 'night' && rnd() < 0.45) ck = 'weather_night';
        SN.say(d, ck);
      }
    }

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
        if (!(S.settings && S.settings.zen)) SN.say(d, S.tv && S.tv.paused ? 'watch_pause' : 'watch');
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

  // ------------------------------------------------------------------ 昼夜与四季天气系统
  /** 解析当前生效的昼夜与天气。auto 模式下：时间同步本机小时；天气按季节 25 分钟温和轮换（冬季高概率浪漫飞雪！）。 */
  SN.resolveEnv = function (S, nowDate) {
    const cfg = (S && S.settings && S.settings.env) || { time: 'auto', weather: 'auto' };
    const d = nowDate instanceof Date ? nowDate : new Date();
    let time = cfg.time || 'auto';
    if (time === 'auto' || !SN.ENV_TIMES || !SN.ENV_TIMES[time]) {
      const h = d.getHours();
      time = (h >= 6 && h < 16) ? 'day' : (h >= 16 && h < 19) ? 'dusk' : 'night';
    }
    let weather = cfg.weather || 'auto';
    if (weather === 'auto' || !SN.ENV_WEATHERS || !SN.ENV_WEATHERS[weather]) {
      const slot = Math.floor(d.getTime() / (25 * 60 * 1000));
      const m = d.getMonth() + 1;
      const winter = (m === 12 || m === 1 || m === 2);
      const spring = (m >= 3 && m <= 5);
      const autumn = (m >= 9 && m <= 11);
      const table = winter
        ? ['snow', 'clear', 'snow', 'aurora', 'snow', 'rain', 'rainbow', 'snow']
        : spring
          ? ['clear', 'sakura', 'clear', 'rain', 'rainbow', 'sakura', 'clear', 'aurora']
          : autumn
            ? ['maple', 'clear', 'maple', 'rain', 'rainbow', 'maple', 'clear', 'aurora']
            : ['clear', 'clear', 'rain', 'rainbow', 'sakura', 'maple', 'clear', 'aurora'];
      weather = table[((slot % table.length) + table.length) % table.length];
    }
    return { time, weather };
  };

  /** 点击夜空划过的流星 → 许愿成功奖励星屑与金币！ */
  SN.wishStar = function (S, emit) {
    const star = rnd() < 0.25 ? 2 : 1;
    const coins = 50 + Math.floor(rnd() * 51);
    S.stardust = (S.stardust || 0) + star;
    S.coins = (S.coins || 0) + coins;
    S.stats = S.stats || {};
    S.stats.earned = (S.stats.earned || 0) + coins;
    S.stats.wishes = (S.stats.wishes || 0) + 1;
    const outs = S.dangos.filter((d) => !d.inHouse && d.st !== 'held' && d.st !== 'fly');
    outs.slice(0, 2).forEach((d, idx) => {
      d.emo = 'excited'; d.emoT = 3.0;
      d.mood = Math.min(100, (d.mood ?? 85) + 15);
      d.say = { text: idx === 0 ? '哇流星！！许愿成功啦！' : '亮晶晶的！愿主人天天开心～', t: 2.8 };
    });
    const res = { type: 'wish', stardust: star, coins };
    if (emit) emit(res);
    return res;
  };

  // ------------------------------------------------------------------ 主循环
  SN.tick = function (S, dt, env) {
    env = env || {};
    S._headless = !!env.headless;
    const emit = env.emit || (() => {});
    const curEnv = env.headless ? null : SN.resolveEnv(S);
    const raining = !!(curEnv && curEnv.weather === 'rain');
    const moodyW = curEnv ? (curEnv.weather === 'rainbow' ? 0.55 : (curEnv.weather === 'sakura' || curEnv.weather === 'maple' || curEnv.weather === 'aurora') ? 0.35 : 0) : 0;
    for (const it of S.items) {
      if (it.t === 'plot') {
        if (raining && it.crop && it.water < SN.WATER_MAX) it.water = Math.min(SN.WATER_MAX, it.water + dt * 14);
        growPlot(S, it, dt, emit);
      } else if (it.fs) { if (env.headless && it.fs.by === 'player') it.fs = null; else tickPond(S, it, dt, emit); }
      if (it._hopT > 0) it._hopT = Math.max(0, it._hopT - dt);
      if (it._say && (it._say.t -= dt) <= 0) it._say = null;
    }
    for (const d of S.dangos) {
      if (moodyW > 0 && !d.inHouse) d.mood = Math.min(100, (d.mood ?? 85) + dt * moodyW);
      stepDango(S, d, dt, env, emit);
    }
    if (S.cheerBuff && S.cheerBuff.t > 0) S.cheerBuff.t = Math.max(0, S.cheerBuff.t - dt);
    tickAquarium(S, dt);
    if (!env.headless) {
      tickBugs(S, dt, curEnv);
      tickDangoChats(S, dt);
      tickMerchant(S, Date.now(), emit);
      if (S.rooms) {
        for (const rm of Object.values(S.rooms)) {
          if (!rm || !Array.isArray(rm.items)) continue;
          for (const fi of rm.items) {
            if (fi._hopT > 0) fi._hopT = Math.max(0, fi._hopT - dt);
            if (fi._shakeT > 0) fi._shakeT = Math.max(0, fi._shakeT - dt);
            if (fi._say && (fi._say.t -= dt) <= 0) fi._say = null;
          }
        }
      }
    }
    // 一起看 B 站真实陪伴奖励：小电视真正在播放视频时，每满 3 分钟送爆米花星屑！
    if (!env.headless && S.tv && S.tv.open && S.tv.playing) {
      S.stats = S.stats || {};
      S.stats.watchSec = (S.stats.watchSec || 0) + dt;
      S.tv.watchAcc = (S.tv.watchAcc || 0) + dt;
      S.tv.videoWatchSec = (S.tv.videoWatchSec || 0) + dt;
      if (S.tv.watchAcc >= 180) {
        S.tv.watchAcc -= 180;
        const rStar = 1, rCoins = 60;
        S.stardust += rStar; S.coins += rCoins;
        S.stats.earned = (S.stats.earned || 0) + rCoins;
        for (const d of S.dangos) {
          if (d.st === 'watch' || d.st === 'go_watch') {
            d.mood = Math.min(100, (d.mood ?? 85) + 15);
            d.emo = 'love'; d.emoT = 2.6;
          }
        }
        emit({ type: 'tv_reward', stardust: rStar, coins: rCoins, watchSec: Math.floor(S.stats.watchSec), title: S.tv.title || '' });
      }
      // 同一视频看满 18 秒后，通知猫娘本体一次（由 neko.js 严格限频，绝不刷屏）
      if (S.tv.bvid && S.tv.title && S.tv.videoWatchSec >= 18 && S.tv.nekoSentBvid !== S.tv.bvid) {
        S.tv.nekoSentBvid = S.tv.bvid;
        emit({
          type: 'tv_watch',
          bvid: S.tv.bvid, title: S.tv.title, up: S.tv.up || '',
          time: S.tv.time || 0, duration: S.tv.duration || 0,
          dmLines: Array.isArray(S.tv.dmLines) ? S.tv.dmLines.slice(0, 3) : [],
        });
      }
    }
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
    const P = SN.PERS[d.pers] || SN.PERS.cheer;
    const gArr = (d.role === 'gemini' && SN.GEMINI_LINES && SN.GEMINI_LINES[key]) ? SN.GEMINI_LINES[key]
      : (d.role === 'yuicat' && SN.YUICAT_LINES && SN.YUICAT_LINES[key]) ? SN.YUICAT_LINES[key]
      : null;
    const arr = (gArr && gArr.length && rnd() < 0.65) ? gArr : P.lines[key];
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
    SN.trackDaily(S, 'pet', 1);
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
    if (!SN.ROLES[role] || role === 'all' || SN.ROLES[role].rarity || S.dangos.length >= SN.maxDangos(S) || S.coins < cost) return null;
    S.coins -= cost;
    const names = ['团团', '糯糯', '饭团', '汤圆', '年糕', '麻薯', '布丁', '奶盖', '星星', '云朵'];
    const d = SN.makeDango({ id: S.nextId++, role, name: names[(S.dangos.length) % names.length], pers: SN.PERS_ORDER[Math.floor(rnd() * 3)], x: 150 + rnd() * 160, y: S.view.h - 30 });
    S.dangos.push(d);
    return d;
  };

  // ------------------------------------------------------------------ 换装 / 盲盒
  SN.dangoRarity = function (d) {
    const r = SN.ROLES[d.role] && SN.ROLES[d.role].rarity;
    if (r === 'SSR') return 'SSR';
    if (r === 'SR') return 'SR';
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
    SN.trackDaily(S, 'gacha', 1);
    if (emit) emit(Object.assign({ type: 'gacha_gear' }, res));
    return res;
  };

  SN.rollGear5 = function (S, payBy, emit) {
    const cfg = SN.GACHA.gear;
    const costC = cfg.coins5 || 850, costS = cfg.star5 || 9;
    if (payBy === 'star') { if (S.stardust < costS) return { ok: false, error: '星屑不够啦' }; S.stardust -= costS; }
    else { if (S.coins < costC) return { ok: false, error: '金币不够啦' }; S.coins -= costC; }
    S.wardrobe = Array.isArray(S.wardrobe) ? S.wardrobe : [];
    const results = [];
    for (let k = 0; k < 5; k++) {
      const weights = SN.GEAR_ORDER.map((id) => {
        const base = SN.GEAR[id].rarity === 'SR' ? 1 : 2;
        return S.wardrobe.includes(id) ? base : base * 3;
      });
      let r = rnd() * weights.reduce((a, b) => a + b, 0), picked = SN.GEAR_ORDER[0];
      for (let i = 0; i < SN.GEAR_ORDER.length; i++) { r -= weights[i]; if (r <= 0) { picked = SN.GEAR_ORDER[i]; break; } }
      const isNew = !S.wardrobe.includes(picked);
      if (isNew) S.wardrobe.push(picked); else { S.stardust += 1; S.coins += 40; }
      results.push({ id: picked, item: SN.GEAR[picked], rarity: SN.GEAR[picked].rarity, isNew });
    }
    SN.trackDaily(S, 'gacha', 5);
    return { ok: true, results };
  };

  /** 星愿盲盒：抽稀有花色团灵与 SSR 悠怡猫猫（10 抽硬保底）。 */
  SN.rollDango = function (S, payBy, emit) {
    const cfg = SN.GACHA.dango;
    const maxD = SN.maxDangos(S);
    if (S.dangos.length >= maxD) return { ok: false, error: `草地上最多 ${maxD} 只团灵（可升级「团灵轻特训」扩容或让多余的休息）` };
    if (!payGacha(S, cfg, payBy)) return { ok: false, error: payBy === 'star' ? '星屑不够啦' : '金币不够啦' };
    S.gacha = S.gacha || { pulls: 0, pity: 0, gotYui: false };
    S.gacha.pulls++; S.gacha.pity++;
    let rarity, role, coat = 'normal', name;
    const names = ['樱桃', '星光', '麻薯', '布丁', '奶盖', '汤圆', '云朵', '年糕', '糯米', '泡芙'];
    const roll = rnd();
    if (S.gacha.pity >= cfg.pity || roll < 0.09) {
      rarity = 'SSR'; coat = 'normal';
      // 优先出还没抽到的那只 SSR（悠怡猫猫 / 皇家麻薯 / 双马尾林悠怡 / 彩蛋杰米尼），全都有则均分
      const ssrList = SN.SSR_CAT_ROLES || ['yui', 'royal', 'yuicat', 'gemini'];
      const ownedSsr = new Set(S.dangos.map((x) => x.role));
      const freshSsr = ssrList.filter((k) => !ownedSsr.has(k));
      const ssrPool = freshSsr.length ? freshSsr : ssrList;
      role = ssrPool[Math.floor(rnd() * ssrPool.length)];
      const hasSame = ownedSsr.has(role);
      name = role === 'yui' ? (hasSame ? '小悠怡' : '悠怡猫')
        : role === 'royal' ? (hasSame ? '小麻薯' : '皇家麻薯')
        : role === 'yuicat' ? (hasSame ? '小双马尾悠怡' : '林悠怡')
        : (hasSame ? '小杰米尼' : '杰米尼');
      S.gacha.pity = 0;
      if (role === 'yui') S.gacha.gotYui = true;
      else if (role === 'royal') S.gacha.gotRoyal = true;
      else if (role === 'yuicat') S.gacha.gotYuicat = true;
      else S.gacha.gotGemini = true;
    } else if (roll < 0.48) {
      rarity = 'SR';
      coat = 'normal';
      const cats = SN.SR_CAT_ROLES || ['calico', 'tabby', 'tuxedo', 'ragdoll', 'siamese', 'british', 'sakuracat'];
      const ownedSet = new Set(S.dangos.map((x) => x.role));
      const fresh = cats.filter((k) => !ownedSet.has(k));
      const pool = fresh.length ? fresh : cats;
      role = pool[Math.floor(rnd() * pool.length)];
      const catNames = {
        calico: ['三花', '奶糖', '花卷'],
        tabby:  ['橘宝', '蜜柑', '大橘'],
        tuxedo: ['奥利奥', '奶牛', '黑芝麻'],
        ragdoll: ['海盐', '蓝莓', '棉花糖'],
        siamese: ['拿铁', '摩卡', '焦糖'],
        british: ['银宝', '圆圆', '银丝'],
        sakuracat: ['樱饼', '花见', '桃折'],
      };
      const nList = catNames[role] || names;
      name = nList[S.dangos.filter((x) => x.role === role).length % nList.length];
      S.gacha.catsFound = Array.isArray(S.gacha.catsFound) ? S.gacha.catsFound : [];
      if (!S.gacha.catsFound.includes(role)) S.gacha.catsFound.push(role);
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
    SN.trackDaily(S, 'gacha', 1);
    if (emit) emit(Object.assign({ type: 'gacha_dango' }, res));
    return res;
  };

  function rollLuxuryOne(S, forceSrPlus, emit) {
    const cfg = SN.GACHA.figurine;
    S.figurines = Array.isArray(S.figurines) ? S.figurines : [];
    S.furnBag = S.furnBag || {};
    S.furnOwned = Array.isArray(S.furnOwned) ? S.furnOwned : [];
    S.dishes = S.dishes || {};
    S.gacha = S.gacha || { pulls: 0, pity: 0, gotYui: false, luxPitySsr: 0, luxPityUr: 0 };
    S.gacha.luxPitySsr = (S.gacha.luxPitySsr || 0) + 1;
    S.gacha.luxPityUr = (S.gacha.luxPityUr || 0) + 1;

    const r = rnd();
    const hitUr = S.gacha.luxPityUr >= (cfg.pityUr || 36) || r < 0.028;
    const hitSsr = !hitUr && (S.gacha.luxPitySsr >= (cfg.pitySsr || 15) || r < 0.11);
    const hitSr = !hitUr && !hitSsr && (forceSrPlus || r < 0.36);

    const addFurn = (k) => {
      S.furnBag[k] = Math.min(99, (S.furnBag[k] || 0) + 1);
      const isNew = !S.furnOwned.includes(k);
      if (isNew) S.furnOwned.push(k);
      return isNew;
    };

    if (hitUr) {
      S.gacha.luxPityUr = 0; S.gacha.luxPitySsr = 0;
      const weights = SN.FIGURINE_ORDER.map((id) => (S.figurines.includes(id) ? 1 : 5));
      let rr = rnd() * weights.reduce((a, b) => a + b, 0), picked = SN.FIGURINE_ORDER[0];
      for (let i = 0; i < SN.FIGURINE_ORDER.length; i++) { rr -= weights[i]; if (rr <= 0) { picked = SN.FIGURINE_ORDER[i]; break; } }
      const isNew = !S.figurines.includes(picked);
      if (isNew) S.figurines.push(picked);
      else { S.stardust += 8; S.coins += 600; }
      const res = { ok: true, kind: 'figurine', rarity: 'UR', id: picked, fig: SN.FIGURINES[picked], isNew, refundStar: isNew ? 0 : 8, refundCoins: isNew ? 0 : 600 };
      if (emit) emit(Object.assign({ type: 'gacha_figurine' }, res));
      return res;
    }
    if (hitSsr) {
      S.gacha.luxPitySsr = 0;
      const pool = SN.FURN_ORDER.filter((k) => SN.FURN[k].rarity === 'SSR');
      const weights = pool.map((k) => (S.furnOwned.includes(k) ? 1 : 4));
      let rr = rnd() * weights.reduce((a, b) => a + b, 0), picked = pool[0];
      for (let i = 0; i < pool.length; i++) { rr -= weights[i]; if (rr <= 0) { picked = pool[i]; break; } }
      const isNew = addFurn(picked);
      const res = { ok: true, kind: 'furn', rarity: 'SSR', id: picked, furn: SN.FURN[picked], isNew };
      if (emit) emit(Object.assign({ type: 'gacha_luxury' }, res));
      return res;
    }
    if (hitSr) {
      const pool = SN.FURN_ORDER.filter((k) => SN.FURN[k].rarity === 'SR');
      const weights = pool.map((k) => (S.furnOwned.includes(k) ? 1 : 3));
      let rr = rnd() * weights.reduce((a, b) => a + b, 0), picked = pool[0];
      for (let i = 0; i < pool.length; i++) { rr -= weights[i]; if (rr <= 0) { picked = pool[i]; break; } }
      const isNew = addFurn(picked);
      const res = { ok: true, kind: 'furn', rarity: 'SR', id: picked, furn: SN.FURN[picked], isNew };
      if (emit) emit(Object.assign({ type: 'gacha_luxury' }, res));
      return res;
    }
    if (rnd() < 0.55) {
      const pool = SN.FURN_ORDER.filter((k) => SN.FURN[k].rarity === 'N' || SN.FURN[k].rarity === 'R');
      const picked = pool[Math.floor(rnd() * pool.length)];
      const isNew = addFurn(picked);
      const res = { ok: true, kind: 'furn', rarity: SN.FURN[picked].rarity, id: picked, furn: SN.FURN[picked], isNew };
      if (emit) emit(Object.assign({ type: 'gacha_luxury' }, res));
      return res;
    }
    const dishId = SN.DISH_ORDER[Math.floor(rnd() * SN.DISH_ORDER.length)];
    const qty = SN.DISHES[dishId].rarity === 'N' ? 2 : 1;
    S.dishes[dishId] = Math.min(99, (S.dishes[dishId] || 0) + qty);
    const res = { ok: true, kind: 'dish', rarity: SN.DISHES[dishId].rarity, id: dishId, dish: SN.DISHES[dishId], qty, isNew: false };
    if (emit) emit(Object.assign({ type: 'gacha_luxury' }, res));
    return res;
  }

  /** ✨ 星光奢华宝匣（单抽，支持免费宝匣券 / 金币 / 星屑） */
  SN.rollLuxury = function (S, payBy, emit) {
    const cfg = SN.GACHA.figurine;
    if (payBy === 'ticket') {
      if ((S.tickets || 0) < 1) return { ok: false, error: '没有免费宝匣券啦' };
      S.tickets -= 1;
    } else if (!payGacha(S, cfg, payBy)) return { ok: false, error: payBy === 'star' ? '星屑不够啦' : '金币不够啦' };
    SN.trackDaily(S, 'gacha', 1);
    return rollLuxuryOne(S, false, emit);
  };

  /** ✨ 星光奢华宝匣十连抽（9 折金币/星屑，保底至少 1 件 SR+！） */
  SN.rollLuxury10 = function (S, payBy, emit) {
    const cfg = SN.GACHA.figurine;
    const costC = cfg.coins10 || 5400, costS = cfg.star10 || 36;
    if (payBy === 'star') { if (S.stardust < costS) return { ok: false, error: '星屑不够啦' }; S.stardust -= costS; }
    else { if (S.coins < costC) return { ok: false, error: '金币不够啦' }; S.coins -= costC; }
    const results = [];
    let gotSrPlus = false;
    for (let i = 0; i < 10; i++) {
      const force = (i === 9 && !gotSrPlus);
      const r = rollLuxuryOne(S, force, i === 9 ? emit : (ev) => { if (ev.rarity === 'UR' || ev.rarity === 'SSR') emit && emit(ev); });
      if (r.rarity === 'UR' || r.rarity === 'SSR' || r.rarity === 'SR') gotSrPlus = true;
      results.push(r);
    }
    SN.trackDaily(S, 'gacha', 10);
    return { ok: true, results };
  };

  /** 官方 UR 猫娘手办直抽（保留供旧测试兼容；正式 UI 走 SN.rollLuxury 多档宝匣） */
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

  const DECOR_POKE = {
    windchime:       { sfx: 'chime',  lines: ['叮铃铃～风吹过猫耳风铃真好听♪', '叮当～清脆的风铃声带来好运！'] },
    carousel:        { sfx: 'piano',  lines: ['♪ 星河旋转木马亮起梦幻彩灯！', '叮咚～像在童话游乐园里转圈圈♪'] },
    ferris_wheel:    { sfx: 'chime',  lines: ['✨ 梦幻摩天轮缓缓闪烁星光～', '从摩天轮顶端能看见整片星海！'] },
    golden_cat:      { sfx: 'jingle', lines: ['招财猫摇摇小爪：财运滚滚来喵～', '金光闪闪！今天也会大丰收！'] },
    fountain_cat:    { sfx: 'splash', lines: ['哗啦啦～喷泉溅起亮晶晶的水花～', '清凉的星水池，团灵们最爱围观！'] },
    bamboo_fountain: { sfx: 'clock',  lines: ['咚——清脆的竹筒敲石声好治愈～', '咕嘟咕嘟…和风庭院好安静呀'] },
    windmill:        { sfx: 'soft',   lines: ['呼呼～小风车迎着微风转起来啦！', '微风吹过麦田和花圃～'] },
    campfire:        { sfx: 'toggle', lines: ['🔥 添了根小柴火，顺便烤颗棉花糖～', '噼啪噼啪…暖橘火光好舒服！'] },
    telescope:       { sfx: 'chime',  lines: ['🔭 透过望远镜发现了猫耳星座！', '✨ 星星今天眨眼睛眨得格外亮～'] },
    mailbox:         { sfx: 'soft',   lines: ['💌 信箱里塞着团灵画给主人的涂鸦～', '📬 收到一封来自星海云岛的明信片！'] },
    well:            { sfx: 'splash', lines: ['🪙 往石井投进一颗星愿币，泛起涟漪～', '叮咚…井水映出了亮晶晶的天空！'] },
    scarecrow:       { sfx: 'soft',   lines: ['🌾 猫耳稻草人晃了晃草帽：一切平安！', '鸟儿都被这顶可爱草帽逗笑啦～'] },
    lantern:         { sfx: 'toggle', lines: ['🏮 星灯轻轻晃了晃，暖光更亮啦～', '✨ 小星灯正守护着主人的农庄！'] },
    stone_lantern:   { sfx: 'toggle', lines: ['🏮 苔藓石灯笼透出温柔的暖光～', '和风庭院里弥漫着宁静气息…'] },
    moon_gate:       { sfx: 'chime',  lines: ['🌙 穿过弯月星门，洒下满天碎星！', '✨ 弯月魔力轻轻共鸣起来啦～'] },
    crystal_tree:    { sfx: 'chime',  lines: ['💎 星晶树梢发出风铃般的微响♪', '晶莹星叶在微风里闪烁极光～'] },
    swing_bench:     { sfx: 'soft',   lines: ['🌸 花藤秋千轻轻荡了起来～', '坐在这里吹吹微风好惬意呀！'] },
    gazebo:          { sfx: 'soft',   lines: ['🍰 奶油凉亭摆好下午茶，随时欢迎！', '微风带着茶香穿过花藤凉亭～'] },
    dessert_cart:    { sfx: 'heart',  lines: ['🧁 甜品推车今天供应新鲜草莓蛋糕！', '叮当～甜品车香气飘了半个草地！'] },
    picnic_blanket:  { sfx: 'soft',   lines: ['🧺 草莓野餐垫铺得平平整整啦～', '好适合和团灵们一起晒太阳！'] },
  };
  SN.isInteractiveDecor = (it) => !!(it && it.t === 'decor' && DECOR_POKE[it.k]);

  SN.pokeDecor = function (S, it, emit) {
    if (!SN.isInteractiveDecor(it)) return null;
    const cfg = DECOR_POKE[it.k];
    const text = cfg.lines[Math.floor(rnd() * cfg.lines.length)];
    it._hopT = 0.6;
    it._say = { text, t: 2.6 };
    if (emit) emit({ type: 'poke_decor', item: it, text, sfx: cfg.sfx || 'chime' });
    return text;
  };

  /** 点击小屋室内家具互动：开关暖灯、弹奏星光钢琴、摇水晶雪球、报时猫钟、添壁炉柴火、拍松软床与茶点互动！ */
  const LAMP_KEYS = new Set(['lamp_star', 'mush_lamp', 'zen_lamp', 'candy_lamp']);
  SN.pokeRoomFurn = function (S, it, houseId, emit) {
    if (!it || !SN.FURN[it.k]) return null;
    const f = SN.FURN[it.k];
    const { hid } = SN.getRoom(S, houseId);
    const k = it.k;
    let text = '', sfx = 'soft', fxKind = 'spark', moodAdd = 0;
    it._hopT = 0.55;

    if (LAMP_KEYS.has(k)) {
      it.off = !it.off;
      sfx = 'toggle';
      fxKind = it.off ? 'dust' : 'spark';
      text = it.off ? `🌙 关掉了${f.name}，换个静谧氛围～` : `💡 点亮${f.name}，屋里暖融融啦！`;
    } else if (k === 'star_piano') {
      sfx = 'piano'; fxKind = 'note'; moodAdd = 4;
      const songs = ['♪ 弹了一段《星屑摇篮曲》～', '♫ 叮咚～琴键流淌出温柔星光！', '♪ 团灵们跟着钢琴声轻轻晃脑袋～'];
      text = songs[Math.floor(rnd() * songs.length)];
    } else if (k === 'xmas_tree') {
      sfx = 'jingle'; fxKind = 'spark'; moodAdd = 3;
      text = '🎄 铃儿响叮当～圣诞树亮起七彩星灯！';
    } else if (k === 'xmas_fireplace') {
      sfx = 'toggle'; fxKind = 'ember'; moodAdd = 3;
      text = '🔥 添了把松木柴火，壁炉噼啪作响暖呼呼！';
    } else if (k === 'xmas_globe') {
      it._shakeT = 0.85; sfx = 'chime'; fxKind = 'snow';
      text = '❄️ 摇一摇水晶雪球，飘起迷你暴风雪～';
    } else if (k === 'xmas_snowman') {
      it._shakeT = 0.65; sfx = 'soft'; fxKind = 'snow';
      text = '⛄ 别戳我圆圆的鼻尖呀，会害羞化掉的～';
    } else if (k === 'star_fountain') {
      sfx = 'splash'; fxKind = 'drop'; moodAdd = 4;
      text = '💧 月光喷泉溅起闪亮星水，全屋神清气爽！';
    } else if (k === 'zen_bonsai') {
      it._shakeT = 0.65; sfx = 'chime'; fxKind = 'petal'; moodAdd = 2;
      text = '🌸 轻摇樱花古盆景，洒下一场粉色樱花雨～';
    } else if (k === 'zen_table') {
      sfx = 'soft'; fxKind = 'heart'; moodAdd = 3;
      text = '🍊 钻进暖暖被炉剥颗甜橘子，太幸福啦～';
    } else if (k === 'clock_cat') {
      sfx = 'clock'; fxKind = 'note';
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0'), mm = String(now.getMinutes()).padStart(2, '0');
      text = `🕰️ 喵呜报时：现在是 ${hh}:${mm}，主人辛苦啦～`;
    } else if (k === 'bookshelf' || k === 'mush_shelf') {
      sfx = 'soft'; fxKind = 'spark';
      const books = [
        '📖 翻开《团灵种田日记》：今天萝卜格外甜！',
        '📖 《星海图鉴秘录》：流星出现时快点它许愿！',
        '📖 《猫娘茶话会》：草莓配奶油永远第一名～',
      ];
      text = books[Math.floor(rnd() * books.length)];
    } else if (k === 'star_vanity') {
      sfx = 'chime'; fxKind = 'spark'; moodAdd = 2;
      text = '✨ 贝壳魔镜说：今天的主人和团灵世界第一可爱！';
    } else if (k === 'plant_cat') {
      sfx = 'splash'; fxKind = 'drop';
      text = '🌿 给猫耳小盆栽喷了点水雾，叶子绿油油的～';
    } else if (k === 'candy_fridge' || k === 'candy_table' || k === 'teatable' || k === 'mush_table' || k === 'zen_tea') {
      sfx = 'pet'; fxKind = 'heart'; moodAdd = 2;
      const treats = {
        candy_fridge: '🧁 偷偷数了数冷柜里的纸杯蛋糕，全都完好！',
        candy_table:  '🍰 切下一块草莓奶油蛋糕，香气扑鼻～',
        teatable:     '☕ 倒好一杯暖呼呼的猫爪拉花奶茶！',
        mush_table:   '🍄 森林蘑菇茶桌上摆满了坚果小饼干～',
        zen_tea:      '🍵 现刷一碗翠绿樱花抹茶，好清香呀～',
      };
      text = treats[k];
    } else if (f.isBed || f.seats > 0) {
      sfx = 'soft'; fxKind = 'heart';
      text = f.isBed ? `☁️ 拍松${f.name}的小枕头，躺着更香甜啦～` : `🛋️ 揉了揉${f.name}，软乎乎超有弹性！`;
    } else {
      sfx = 'soft'; fxKind = 'spark';
      text = `✨ 擦拭了一下${f.name}，亮晶晶的好温馨～`;
    }

    it._say = { text, t: 2.6 };
    if (moodAdd > 0) {
      for (const d of SN.inHouseDangos(S, hid)) {
        d.mood = Math.min(100, (d.mood ?? 85) + moodAdd);
        d.emo = 'happy'; d.emoT = 2.0;
      }
    }
    const res = { type: 'poke_room_furn', item: it, furn: f, text, sfx, fxKind, houseId: hid };
    if (emit) emit(res);
    return res;
  };

  function tickDangoChats(S, dt) {
    if (!SN.DANGO_CHATS || !SN.DANGO_CHATS.length || (S.settings && S.settings.zen)) return;
    S._pairChatCd = (S._pairChatCd == null ? 22 : S._pairChatCd) - dt;
    if (S._pairChatCd > 0) return;
    S._pairChatCd = 34 + rnd() * 26;
    const outs = S.dangos.filter((d) => !d.inHouse && (d.st === 'idle' || d.st === 'wander') && !d.say && !d._reply);
    if (outs.length < 2) return;
    for (let i = 0; i < outs.length; i++) {
      for (let j = i + 1; j < outs.length; j++) {
        const a = outs[i], b = outs[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) <= 135) {
          const pair = SN.DANGO_CHATS[Math.floor(rnd() * SN.DANGO_CHATS.length)];
          a.say = { text: pair[0], t: 2.8 };
          a.emo = 'happy'; a.emoT = 1.6;
          b._reply = { text: pair[1], delay: 1.5 };
          return;
        }
      }
    }
  }
  SN.tickDangoChats = tickDangoChats;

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

  // ------------------------------------------------------------------ 多小屋独立室内 DIY / 休息 / 料理系统
  SN.houses = (S) => S.items.filter((i) => i.t === 'house');
  SN.house = (S, hid) => (hid != null ? S.items.find((i) => i.t === 'house' && i.id === hid) : null) || S.items.find((i) => i.t === 'house') || null;
  SN.houseSpec = (skinOrHouse) => {
    const k = typeof skinOrHouse === 'string' ? skinOrHouse : (skinOrHouse && skinOrHouse.k);
    return (SN.HOUSE_SPECS && SN.HOUSE_SPECS[k]) || SN.HOUSE_SPECS.blue;
  };
  SN.inHouseDangos = (S, hid) => (hid == null ? S.dangos.filter((d) => !!d.inHouse) : S.dangos.filter((d) => d.inHouse === hid || (d.inHouse === true && SN.house(S) && SN.house(S).id === hid)));

  SN.getRoom = function (S, houseId) {
    const h = SN.house(S, houseId);
    const hid = h ? h.id : 1;
    const spec = SN.houseSpec(h);
    S.rooms = S.rooms || {};
    if (!S.rooms[hid]) {
      const hs = SN.houses(S);
      if (hs.length && hs[0].id === hid && S.room && Array.isArray(S.room.items)) S.rooms[hid] = S.room;
      else S.rooms[hid] = { nextId: 10, items: [] };
    }
    const h0 = SN.house(S);
    if (h0 && h0.id === hid) S.room = S.rooms[hid];
    return { house: h, hid, room: S.rooms[hid], spec };
  };

  SN.clampRoomItem = function (it, spec) {
    spec = spec || SN.HOUSE_SPECS.blue;
    const f = SN.FURN[it.k];
    const minY = f && f.wall ? spec.floor + 4 : spec.floor + 18;
    const maxY = f && f.wall ? spec.floor + 24 : spec.h - 6;
    it.x = clamp(Math.round(it.x), 36, spec.w - 36);
    it.y = clamp(Math.round(it.y), minY, maxY);
    return it;
  };

  /** 小屋舒适度、恢复倍率与主题家具套装共鸣（同屋集齐 3 件 / 6 件触发额外套装加成！） */
  SN.roomStats = function (S, houseId) {
    const { room, spec } = SN.getRoom(S, houseId);
    const items = (room && Array.isArray(room.items)) ? room.items : [];
    const seen = new Set();
    const setCounts = {};
    let comfort = 0, stam = 0, mood = 0, food = 0, seats = 0;
    for (const it of items) {
      const f = SN.FURN[it.k];
      if (!f) continue;
      const first = !seen.has(it.k);
      const w = first ? 1.0 : 0.35;
      seen.add(it.k);
      if (first && f.set) setCounts[f.set] = (setCounts[f.set] || 0) + 1;
      comfort += f.comfort * w;
      stam += (f.stam || 0) * w;
      mood += (f.mood || 0) * w;
      food += (f.foodMul || 0) * w;
      seats += (f.seats || 0);
    }
    const sets = [];
    for (const sid of (SN.FURN_SET_ORDER || [])) {
      const cnt = setCounts[sid] || 0;
      const sd = SN.FURN_SETS[sid];
      if (!sd || cnt < 3) continue;
      const tier = cnt >= 6 ? 6 : 3;
      const b = tier === 6 ? sd.bonus6 : sd.bonus3;
      comfort += b.comfort; stam += b.stam; mood += b.mood;
      sets.push({ id: sid, name: sd.name, count: cnt, tier });
    }
    comfort = Math.round(comfort);
    const grade = comfort >= 220 ? '梦境宫殿' : comfort >= 120 ? '星光豪宅' : comfort >= 75 ? '温馨小家' : comfort >= 35 ? '舒适小屋' : '简约小窝';
    return {
      comfort, grade, seats, sets, maxFurn: spec.maxFurn, count: items.length,
      stamMul: Math.min(2.8, +(1 + stam * 0.72).toFixed(2)),
      moodMul: Math.min(2.8, +(1 + mood * 0.72).toFixed(2)),
      foodMul: Math.min(1.45, +(1 + food * 0.75).toFixed(2)),
    };
  };

  SN.roomPlace = function (S, k, x, y, emit, houseId) {
    const f = SN.FURN[k];
    if (!f) return { ok: false, error: '未知家具' };
    const { room, spec } = SN.getRoom(S, houseId);
    if (room.items.length >= spec.maxFurn) return { ok: false, error: `这间屋子放满啦（最多 ${spec.maxFurn} 件，换更大的小屋可放更多哦！）` };
    S.furnBag = S.furnBag || {};
    S.furnOwned = Array.isArray(S.furnOwned) ? S.furnOwned : [];
    const fromBag = (S.furnBag[k] || 0) > 0;
    if (fromBag) {
      S.furnBag[k]--;
      if (S.furnBag[k] <= 0) delete S.furnBag[k];
    } else {
      if (f.gachaOnly) return { ok: false, error: '这是「星光奢华宝匣」限定华丽家具，去盲盒里抽到后可免费摆进屋里！' };
      if (S.coins < f.cost) return { ok: false, error: '金币不够啦' };
      S.coins -= f.cost;
    }
    if (!S.furnOwned.includes(k)) S.furnOwned.push(k);
    const it = SN.clampRoomItem({
      id: room.nextId++, k,
      x: x == null ? 64 + rnd() * (spec.w - 128) : x,
      y: y == null ? (f.wall ? spec.floor + 14 : spec.floor + 36 + rnd() * Math.max(24, spec.h - spec.floor - 54)) : y,
    }, spec);
    room.items.push(it);
    SN.trackDaily(S, 'build', 1);
    if (emit) emit({ type: 'room_place', item: it, furn: f, fromBag });
    return { ok: true, item: it, fromBag };
  };

  SN.roomMove = function (S, id, x, y, houseId) {
    const { room, spec } = SN.getRoom(S, houseId);
    const it = room && room.items.find((o) => o.id === id);
    if (!it) return false;
    it.x = x; it.y = y;
    SN.clampRoomItem(it, spec);
    return true;
  };

  SN.roomRemove = function (S, id, houseId, toBag) {
    const { room, hid } = SN.getRoom(S, houseId);
    if (!room) return { ok: false };
    const i = room.items.findIndex((o) => o.id === id);
    if (i < 0) return { ok: false };
    const it = room.items[i], f = SN.FURN[it.k];
    room.items.splice(i, 1);
    const keepBag = !!(toBag || (f && f.gachaOnly));
    let refund = 0;
    if (keepBag) {
      S.furnBag = S.furnBag || {};
      S.furnBag[it.k] = Math.min(99, (S.furnBag[it.k] || 0) + 1);
    } else {
      refund = f ? Math.floor(f.cost * 0.5) : 0;
      S.coins += refund;
    }
    for (const d of S.dangos) if ((d.inHouse === hid || d.inHouse === true) && d.rSeat === id) { d.rSeat = null; d.rSt = 'idle'; }
    return { ok: true, refund, bagged: keepBag, name: f ? f.name : '家具' };
  };

  function pickHouseForDango(S, preferHid) {
    const hs = SN.houses(S);
    if (!hs.length) return null;
    if (preferHid != null) {
      const exact = hs.find((h) => h.id === preferHid);
      if (exact) return exact;
    }
    if (hs.length === 1) return hs[0];
    // 团灵自由挑选最舒服、还有空床/空座的小屋串门！
    const scored = hs.map((h) => {
      const rs = SN.roomStats(S, h.id);
      const inside = SN.inHouseDangos(S, h.id).length;
      const freeSeats = Math.max(0, rs.seats - inside);
      return { h, score: freeSeats * 45 + rs.comfort * 0.4 + rnd() * 28 - inside * 12 };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].h;
  }

  function pickRoomSeat(S, d, houseId) {
    const { room, hid } = SN.getRoom(S, houseId);
    const items = (room && room.items) || [];
    const counts = new Map();
    for (const o of SN.inHouseDangos(S, hid)) if (o.id !== d.id && o.rSeat != null) counts.set(o.rSeat, (counts.get(o.rSeat) || 0) + 1);
    const cands = items.filter((it) => {
      const f = SN.FURN[it.k];
      return f && f.seats > 0 && (counts.get(it.id) || 0) < f.seats;
    });
    if (!cands.length) return null;
    cands.sort((a, b) => (SN.FURN[b.k].stam + SN.FURN[b.k].mood) - (SN.FURN[a.k].stam + SN.FURN[a.k].mood));
    const chosen = cands[0], idx = counts.get(chosen.id) || 0;
    const f = SN.FURN[chosen.k];
    const ox = f.seats === 2 ? (idx === 0 ? -18 : 18) : 0;
    return { id: chosen.id, x: chosen.x + ox, y: chosen.y + (f.seatDy || -14) };
  }

  SN.sendHome = function (S, d, emit, manual, houseId) {
    if (!d || d.inHouse) return false;
    const h = pickHouseForDango(S, houseId);
    if (!h) return false;
    release(S, d);
    d.stayHome = manual ? 25 : 0;
    d.targetHouseId = h.id;
    if (manual) {
      SN.enterHouse(S, d, emit, h.id);
      d.say = { text: `去${SN.houseSpec(h).name}歇会儿啦～`, t: 2.0 };
      return true;
    }
    d.st = 'go_home';
    d.say = { text: (d.stamina ?? 100) <= 18 ? '好累呀，回屋歇会儿～' : '想回屋窝一会儿…', t: 2.2 };
    return true;
  };

  SN.enterHouse = function (S, d, emit, houseId) {
    const { hid, spec } = SN.getRoom(S, houseId != null ? houseId : d.targetHouseId);
    release(S, d);
    d.inHouse = hid; d.targetHouseId = null; d.st = 'idle'; d.z = 0; d.rot = 0; d.vx = d.vz = 0;
    d.rx = spec.w / 2 + (rnd() * 30 - 15); d.ry = spec.h - 12;
    const seat = pickRoomSeat(S, d, hid);
    if (seat) { d.rSeat = seat.id; d.rtx = seat.x; d.rty = seat.y; d.rSt = 'walk'; }
    else { d.rSeat = null; d.rtx = 60 + rnd() * (spec.w - 120); d.rty = spec.floor + 32 + rnd() * Math.max(24, spec.h - spec.floor - 48); d.rSt = 'walk'; }
    d.rT = 4 + rnd() * 4;
    if (emit) emit({ type: 'enter_house', dango: d, houseId: hid });
  };

  SN.leaveHouse = function (S, d, emit) {
    if (!d || !d.inHouse) return false;
    const hid = typeof d.inHouse === 'number' ? d.inHouse : null;
    d.inHouse = false; d.rSeat = null; d.stayHome = 0;
    const h = SN.house(S, hid);
    if (h) { d.x = clamp(h.x + (rnd() * 24 - 12), 20, S.view.w - SN.TAB_W - 20); d.y = clamp(h.y + 8, SN.GROUND_TOP + 30, S.view.h - 4); }
    d.st = 'cheer'; d.t = 0.8; d.idleFor = 0;
    d.say = { text: '充好电啦，出门干活！', t: 2.0 };
    if (emit) emit({ type: 'leave_house', dango: d });
    return true;
  };

  function stepInHouse(S, d, dt, emit) {
    const hid = typeof d.inHouse === 'number' ? d.inHouse : null;
    const { room, spec } = SN.getRoom(S, hid);
    const rs = SN.roomStats(S, hid);
    const aura = SN.figurineAura(S);
    const onSeat = d.rSeat != null && d.rSt === 'nap';
    const seatBonus = onSeat ? 1.25 : 1.0;
    d.stamina = Math.min(100, (d.stamina ?? 100) + dt * 3.2 * rs.stamMul * seatBonus * (1 + aura.stam));
    d.mood = Math.min(100, (d.mood ?? 85) + dt * 2.2 * rs.moodMul * seatBonus * (1 + aura.mood));
    if (onSeat && (d.chat -= dt) <= 0) { d.chat = 14 + rnd() * 18; if (!(S.settings && S.settings.zen)) SN.say(d, 'sleep'); }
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
        const fIt = room && room.items.find((o) => o.id === d.rSeat);
        if (!fIt) { d.rSeat = null; d.rSt = 'idle'; }
        else {
          const f = SN.FURN[fIt.k];
          const mates = SN.inHouseDangos(S, hid).filter((o) => o.rSeat === fIt.id);
          const idx = mates.indexOf(d);
          const ox = f.seats === 2 ? (idx === 0 ? -18 : 18) : 0;
          d.rx = fIt.x + ox; d.ry = fIt.y + (f.seatDy || -14);
        }
      } else if (d.rT <= 0) {
        const seat = pickRoomSeat(S, d, hid);
        if (seat) { d.rSeat = seat.id; d.rtx = seat.x; d.rty = seat.y; d.rSt = 'walk'; }
        else { d.rtx = 52 + rnd() * (spec.w - 104); d.rty = spec.floor + 32 + rnd() * Math.max(24, spec.h - spec.floor - 48); d.rSt = 'walk'; }
      }
    }
    if (d.stamina >= 94 && d.mood >= 78 && d.stayHome <= 0) SN.leaveHouse(S, d, emit);
  }

  // ------------------------------------------------------------------ 玩法三：草地灵蝶捕虫
  let _bugId = 1;
  function pickBugKind(env, bugAura) {
    const rareMul = 1 + (bugAura || 0);
    const ws = SN.BUG_ORDER.map((k) => {
      let w = SN.BUGS[k].w;
      if (SN.BUGS[k].rarity === 'SR' || SN.BUGS[k].rarity === 'UR') w *= rareMul;
      if (env && env.weather === 'sakura' && k === 'sakura') w *= 3;
      if (env && env.weather === 'snow' && k === 'frost') w *= 3;
      if (env && env.weather === 'rain' && k === 'raindrop') w *= 3;
      if (env && env.weather === 'maple' && k === 'amber') w *= 3.2;
      if (env && env.weather === 'rainbow' && (SN.BUGS[k].rarity === 'SR' || SN.BUGS[k].rarity === 'UR')) w *= 1.45;
      if (env && env.weather === 'aurora' && (k === 'nebula' || k === 'star_dragonfly' || k === 'firefly_queen')) w *= 3;
      if (env && env.time === 'dusk' && k === 'amber') w *= 2.5;
      if (env && env.time === 'night' && k === 'moonmoth') w *= 4;
      if (env && env.time === 'night' && k === 'firefly_queen') w *= 3;
      if (env && env.time === 'night' && (k === 'nebula' || k === 'star_dragonfly')) w *= 2;
      return w;
    });
    let r = rnd() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < SN.BUG_ORDER.length; i++) { r -= ws[i]; if (r <= 0) return SN.BUG_ORDER[i]; }
    return SN.BUG_ORDER[0];
  }
  SN.pickBugKind = pickBugKind;

  function tickBugs(S, dt, env) {
    S.bugs = S.bugs || [];
    const maxX = Math.max(320, (S.view ? S.view.w : 1200) - SN.TAB_W - 24);
    const maxY = (S.view ? S.view.h : SN.DEFAULT_H) - 18;
    const minY = SN.GROUND_TOP - 8;
    for (let i = S.bugs.length - 1; i >= 0; i--) {
      const b = S.bugs[i];
      b.t += dt; b.ph += dt * 4.2;
      b.x += b.vx * dt;
      b.y = clamp(b.by + Math.sin(b.ph * 0.7) * 14, minY, maxY);
      if (b.t >= b.ttl || b.x < -30 || b.x > maxX + 40) S.bugs.splice(i, 1);
    }
    const cdScale = (env && env.weather === 'rainbow') ? 1.35 : 1.0;
    S._bugCd = (S._bugCd == null ? 6 : S._bugCd) - dt * cdScale;
    if (S._bugCd <= 0 && S.bugs.length < 2) {
      S._bugCd = 15 + rnd() * 14;
      const fromLeft = rnd() < 0.5;
      const k = pickBugKind(env, SN.gardenAura ? SN.gardenAura(S).bug : 0);
      const by = minY + 18 + rnd() * Math.max(24, maxY - minY - 34);
      S.bugs.push({
        id: _bugId++, k,
        x: fromLeft ? 10 : maxX - 10, y: by, by,
        vx: (fromLeft ? 1 : -1) * (18 + rnd() * 18),
        ph: rnd() * 6.3, t: 0, ttl: 26 + rnd() * 10,
      });
    }
  }

  SN.catchBug = function (S, bugId, emit) {
    S.bugs = S.bugs || [];
    const idx = S.bugs.findIndex((b) => b.id === bugId);
    if (idx < 0) return null;
    const bug = S.bugs.splice(idx, 1)[0];
    const def = SN.BUGS[bug.k];
    if (!def) return null;
    const aura = SN.figurineAura(S);
    const value = Math.round(def.sell * (1 + aura.coins));
    const star = def.star || 0;
    S.coins += value; S.stardust += star;
    S.stats = S.stats || {};
    S.stats.earned = (S.stats.earned || 0) + value;
    S.stats.bugs = S.stats.bugs || {};
    const first = !S.stats.bugs[bug.k];
    S.stats.bugs[bug.k] = (S.stats.bugs[bug.k] || 0) + 1;
    if (def.rarity === 'SR' || def.rarity === 'UR') S.stats.rare = (S.stats.rare || 0) + 1;
    const res = { type: 'catch_bug', bug, k: bug.k, def, value, star, first };
    SN.trackDaily(S, 'bug', 1);
    if (emit) emit(res);
    return res;
  };

  // ------------------------------------------------------------------ 玩法四：星海热气球探险（挂机收宝 + 秘境珍宝）
  SN.expeditionReady = (S, nowMs) => !!(S && S.expedition && (nowMs || Date.now()) >= S.expedition.endAt);

  SN.startExpedition = function (S, routeId, emit, nowMs) {
    const rt = SN.EXPEDITIONS && SN.EXPEDITIONS[routeId];
    if (!rt) return { ok: false, error: '未知航线' };
    if (S.expedition) return { ok: false, error: '热气球已经在星海探险中啦～' };
    if (S.dangos.length < rt.need) return { ok: false, error: `这条航线至少需要 ${rt.need} 只团灵同行哦` };
    const t0 = nowMs || Date.now();
    const names = S.dangos.slice(0, rt.need).map((d) => d.name);
    const durScale = Math.max(0.65, 1 - SN.upgradeVal(S, 'balloon'));
    S.expedition = { route: routeId, startAt: t0, endAt: t0 + Math.round(rt.dur * durScale) * 1000, names };
    SN.trackDaily(S, 'exp', 1);
    if (emit) emit({ type: 'exp_start', route: routeId, def: rt, names });
    return { ok: true, expedition: S.expedition };
  };

  SN.claimExpedition = function (S, emit, nowMs) {
    if (!S.expedition) return { ok: false, error: '当前没有进行中的探险' };
    if (!SN.expeditionReady(S, nowMs)) return { ok: false, error: '热气球还在返航路上，稍等一下哦～' };
    const exp = S.expedition;
    const rt = SN.EXPEDITIONS[exp.route];
    S.expedition = null;
    if (!rt) return { ok: false, error: '航线无效' };
    S.relics = Array.isArray(S.relics) ? S.relics : [];
    const relicMul = 1 + S.relics.length * 0.025;
    const coins = Math.round((rt.coins[0] + rnd() * (rt.coins[1] - rt.coins[0])) * relicMul);
    const star = Math.round(rt.star[0] + rnd() * (rt.star[1] - rt.star[0]));
    S.coins += coins; S.stardust += star;
    S.stats = S.stats || {};
    S.stats.earned = (S.stats.earned || 0) + coins;
    S.stats.exps = (S.stats.exps || 0) + 1;
    // 概率带回一件主题家具或一份暖心料理
    let bonusFurn = null, bonusDish = null;
    if (rnd() < rt.furnP) {
      const preferSets = exp.route === 'mushroom' ? ['mushroom'] : exp.route === 'aurora' ? ['winter'] : exp.route === 'galaxy' ? ['starry', 'zen'] : ['candy', 'cozy'];
      const pool = SN.FURN_ORDER.filter((k) => !SN.FURN[k].gachaOnly && preferSets.includes(SN.FURN[k].set));
      if (pool.length) {
        const fk = pool[Math.floor(rnd() * pool.length)];
        S.furnBag = S.furnBag || {}; S.furnOwned = Array.isArray(S.furnOwned) ? S.furnOwned : [];
        S.furnBag[fk] = Math.min(99, (S.furnBag[fk] || 0) + 1);
        if (!S.furnOwned.includes(fk)) S.furnOwned.push(fk);
        bonusFurn = { id: fk, furn: SN.FURN[fk] };
      }
    } else {
      const dk = SN.DISH_ORDER[Math.floor(rnd() * SN.DISH_ORDER.length)];
      S.dishes = S.dishes || {}; S.dishes[dk] = Math.min(99, (S.dishes[dk] || 0) + 1);
      bonusDish = { id: dk, dish: SN.DISHES[dk] };
    }
    // 概率解锁该航线的秘境纪念珍宝！
    let newRelic = null;
    const relP = Math.min(0.95, rt.relicP + SN.upgradeVal(S, 'balloon') * 0.5);
    if (rnd() < relP) {
      const rPool = SN.RELIC_ORDER.filter((k) => SN.RELICS[k].route === exp.route && !S.relics.includes(k));
      if (rPool.length) {
        const rk = rPool[Math.floor(rnd() * rPool.length)];
        S.relics.push(rk);
        newRelic = { id: rk, relic: SN.RELICS[rk] };
      }
    }
    const res = { ok: true, type: 'exp_claim', route: exp.route, def: rt, coins, star, bonusFurn, bonusDish, newRelic };
    if (emit) emit(res);
    return res;
  };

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
    SN.trackDaily(S, 'cook', 1);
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
    SN.trackDaily(S, 'cook', 1);
    if (emit) emit(Object.assign({ type: 'feed' }, res));
    return res;
  };

  // ------------------------------------------------------------------ 星屑祈愿升级 / 金币换星屑 / 累计来访礼 / 今日小事 / 荣誉里程碑
  SN.buyUpgrade = function (S, id, emit) {
    const u = SN.UPGRADES && SN.UPGRADES[id];
    if (!u) return { ok: false, error: '未知祈愿项' };
    S.upgrades = Object.assign({ soil: 0, fish: 0, balloon: 0, training: 0 }, S.upgrades || {});
    if (S.upgrades[id] >= u.max) return { ok: false, error: '这项祈愿已经满级啦～' };
    const cost = SN.upgradeCost(S, id);
    if (S.coins < cost) return { ok: false, error: '金币不够啦' };
    S.coins -= cost;
    S.upgrades[id] += 1;
    const res = { ok: true, id, lv: S.upgrades[id], cost, name: u.name };
    if (emit) emit(Object.assign({ type: 'upgrade' }, res));
    return res;
  };

  SN.exchangeStardust = function (S, idx, emit) {
    const ex = SN.EXCHANGE && SN.EXCHANGE[idx];
    if (!ex) return { ok: false, error: '无效兑换项' };
    if (S.coins < ex.coins) return { ok: false, error: '金币不够啦' };
    S.coins -= ex.coins;
    S.stardust += ex.star;
    const res = { ok: true, coins: ex.coins, star: ex.star };
    if (emit) emit(Object.assign({ type: 'exchange' }, res));
    return res;
  };

  SN.todayStr = function (nowDate) {
    const d = nowDate instanceof Date ? nowDate : new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  SN.ensureDaily = function (S, nowDate) {
    S.daily = Object.assign({ loginDays: 0, lastLogin: '', taskDate: '', tasks: [] }, S.daily || {});
    const today = SN.todayStr(nowDate);
    if (S.daily.taskDate !== today || !Array.isArray(S.daily.tasks) || S.daily.tasks.length !== 3) {
      let seed = 0;
      for (let i = 0; i < today.length; i++) seed = (seed * 31 + today.charCodeAt(i)) >>> 0;
      const pool = (SN.DAILY_TASK_ORDER || []).slice();
      const picked = [];
      for (let i = 0; i < 3 && pool.length; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const k = pool.splice(seed % pool.length, 1)[0];
        picked.push({ k, prog: 0, claimed: false });
      }
      S.daily.taskDate = today;
      S.daily.tasks = picked;
    }
    return S.daily;
  };

  SN.canClaimLogin = function (S, nowDate) {
    const dl = SN.ensureDaily(S, nowDate);
    return dl.lastLogin !== SN.todayStr(nowDate);
  };

  SN.claimLogin = function (S, emit, nowDate) {
    const dl = SN.ensureDaily(S, nowDate);
    const today = SN.todayStr(nowDate);
    if (dl.lastLogin === today) return { ok: false, error: '今天的来访礼已经领过啦，明天再来哦～' };
    const idx = dl.loginDays % SN.LOGIN_REWARDS.length;
    const rw = SN.LOGIN_REWARDS[idx];
    dl.loginDays += 1;
    dl.lastLogin = today;
    if (rw.coins) { S.coins += rw.coins; S.stats.earned = (S.stats.earned || 0) + rw.coins; }
    if (rw.star) S.stardust += rw.star;
    if (rw.fert) S.fertStock += rw.fert;
    if (rw.tickets) S.tickets = (S.tickets || 0) + rw.tickets;
    if (rw.dish) { S.dishes = S.dishes || {}; S.dishes[rw.dish] = Math.min(99, (S.dishes[rw.dish] || 0) + (rw.qty || 1)); }
    let furnGot = null;
    if (rw.furnRandom) {
      const pool = SN.FURN_ORDER.filter((k) => !SN.FURN[k].gachaOnly);
      const fk = pool[Math.floor(rnd() * pool.length)];
      S.furnBag = S.furnBag || {}; S.furnOwned = Array.isArray(S.furnOwned) ? S.furnOwned : [];
      S.furnBag[fk] = Math.min(99, (S.furnBag[fk] || 0) + 1);
      if (!S.furnOwned.includes(fk)) S.furnOwned.push(fk);
      furnGot = SN.FURN[fk];
    }
    const res = { ok: true, day: rw.day, totalDays: dl.loginDays, reward: rw, furnGot };
    if (emit) emit(Object.assign({ type: 'daily_login' }, res));
    return res;
  };

  SN.trackDaily = function (S, kind, n, nowDate) {
    if (!S || !SN.DAILY_TASKS || !SN.DAILY_TASKS[kind]) return;
    const dl = SN.ensureDaily(S, nowDate);
    for (const t of dl.tasks) {
      if (t.k === kind && !t.claimed) {
        const goal = SN.DAILY_TASKS[kind].goal;
        t.prog = Math.min(goal, (t.prog || 0) + (n || 1));
      }
    }
  };

  SN.claimDailyTask = function (S, idx, emit, nowDate) {
    const dl = SN.ensureDaily(S, nowDate);
    const t = dl.tasks[idx];
    const def = t && SN.DAILY_TASKS[t.k];
    if (!t || !def) return { ok: false, error: '找不到该小事' };
    if (t.claimed) return { ok: false, error: '已经领过啦' };
    if ((t.prog || 0) < def.goal) return { ok: false, error: `还差 ${def.goal - (t.prog || 0)} 次就完成啦` };
    t.claimed = true;
    S.stardust += def.star || 0;
    S.coins += def.coins || 0;
    S.stats.earned = (S.stats.earned || 0) + (def.coins || 0);
    const res = { ok: true, task: t, def, star: def.star || 0, coins: def.coins || 0 };
    if (emit) emit(Object.assign({ type: 'daily_task' }, res));
    return res;
  };

  SN.achProgress = function (S, ach) {
    const st = (S && S.stats) || {};
    const sumMap = (m) => Object.values(m || {}).reduce((s, r) => s + (typeof r === 'number' ? r : Object.values(r || {}).reduce((a, b) => a + (b || 0), 0)), 0);
    switch (ach.metric) {
      case 'harv': return sumMap(st.harv);
      case 'fish': return sumMap(st.fish);
      case 'bugs': return sumMap(st.bugs);
      case 'exps': return st.exps || 0;
      case 'furn': return Array.isArray(S.furnOwned) ? S.furnOwned.length : 0;
      case 'houses': return SN.houses(S).length;
      case 'figs': return Array.isArray(S.figurines) ? S.figurines.length : 0;
      case 'earned': return Math.floor(st.earned || 0);
      default: return 0;
    }
  };

  SN.claimAch = function (S, id, emit) {
    const ach = (SN.ACHIEVEMENTS || []).find((a) => a.id === id);
    if (!ach) return { ok: false, error: '未知里程碑' };
    S.achClaimed = Array.isArray(S.achClaimed) ? S.achClaimed : [];
    if (S.achClaimed.includes(id)) return { ok: false, error: '已经领过啦' };
    if (SN.achProgress(S, ach) < ach.goal) return { ok: false, error: '还未达成目标哦' };
    S.achClaimed.push(id);
    if (ach.star) S.stardust += ach.star;
    if (ach.tickets) S.tickets = (S.tickets || 0) + ach.tickets;
    const res = { ok: true, ach };
    if (emit) emit(Object.assign({ type: 'ach_claim' }, res));
    return res;
  };

  SN.dailyBadgeCount = function (S, nowDate) {
    if (!S) return 0;
    let n = SN.canClaimLogin(S, nowDate) ? 1 : 0;
    const dl = SN.ensureDaily(S, nowDate);
    for (const t of dl.tasks) if (!t.claimed && SN.DAILY_TASKS[t.k] && t.prog >= SN.DAILY_TASKS[t.k].goal) n++;
    const claimed = Array.isArray(S.achClaimed) ? S.achClaimed : [];
    for (const a of (SN.ACHIEVEMENTS || [])) if (!claimed.includes(a.id) && SN.achProgress(S, a) >= a.goal) n++;
    return n;
  };

  // ------------------------------------------------------------------ 🐠 活体星光水族馆
  function tickAquarium(S, dt) {
    const aq = S.aquarium;
    if (!aq || !Array.isArray(aq.fish) || !aq.fish.length) return;
    const cap = SN.AQUA_BUBBLE_MAX || 8;
    if ((aq.bubbles || 0) >= cap) return;
    const rate = 1 + Math.min(1.2, (aq.fish.length - 1) * 0.12);
    aq.acc = (aq.acc || 0) + dt * rate;
    const step = SN.AQUA_BUBBLE_SEC || 60;
    while (aq.acc >= step && (aq.bubbles || 0) < cap) {
      aq.acc -= step;
      aq.bubbles = (aq.bubbles || 0) + 1;
    }
  }

  SN.aquaAddFish = function (S, fishId, variant, emit) {
    if (!SN.FISH[fishId]) return { ok: false, error: '未知水产' };
    variant = SN.VARIANTS[variant] ? variant : 'normal';
    const rec = S.stats && S.stats.fish && S.stats.fish[fishId];
    if (!rec || !(rec[variant] > 0)) return { ok: false, error: '还没钓到过这条鱼的该变体哦～' };
    S.aquarium = S.aquarium || { fish: [], bubbles: 0, acc: 0, nextFid: 1 };
    if (S.aquarium.fish.length >= (SN.AQUA_MAX || 12)) return { ok: false, error: `水族馆最多放养 ${SN.AQUA_MAX || 12} 条鱼哦（点已放养的鱼可收回图鉴）` };
    const sameCnt = S.aquarium.fish.filter((x) => x.k === fishId && x.variant === variant).length;
    const sameCap = Math.min(SN.AQUA_SAME_MAX || 2, rec[variant]);
    if (sameCnt >= sameCap) return { ok: false, error: `同品种该变体最多放 ${sameCap} 条（多放不同奇幻鱼更热闹哦～）` };
    const f = { id: S.aquarium.nextFid++, k: fishId, variant };
    S.aquarium.fish.push(f);
    if (emit) emit({ type: 'aqua_add', fish: f });
    return { ok: true, fish: f };
  };

  SN.aquaRemoveFish = function (S, fid) {
    if (!S.aquarium || !Array.isArray(S.aquarium.fish)) return false;
    const i = S.aquarium.fish.findIndex((x) => x.id === fid);
    if (i < 0) return false;
    S.aquarium.fish.splice(i, 1);
    return true;
  };

  SN.aquaPopBubble = function (S, emit) {
    const aq = S.aquarium;
    if (!aq || !(aq.bubbles > 0) || !aq.fish.length) return { ok: false, error: '还没有星光泡泡，等小鱼吐泡泡吧～' };
    aq.bubbles -= 1;
    const valMap = SN.AQUA_BUBBLE_VAL || { N: 12, R: 22, SR: 42, UR: 80 };
    const total = aq.fish.reduce((s, f) => {
      const def = SN.FISH[f.k];
      const vMul = f.variant === 'prism' ? 1.8 : f.variant === 'giant' ? 1.3 : f.variant === 'shiny' ? 1.25 : 1;
      return s + (valMap[(def && def.rarity) || 'N'] || 12) * vMul;
    }, 0);
    const coins = Math.max(12, Math.round(total * 0.25));
    const star = rnd() < 0.14 ? 1 : 0;
    S.coins += coins; S.stats.earned = (S.stats.earned || 0) + coins; S.stardust += star;
    const res = { ok: true, type: 'aqua_bubble', coins, star, left: aq.bubbles };
    if (emit) emit(res);
    return res;
  };

  SN.aquaFeed = function (S, emit) {
    const aq = S.aquarium;
    if (!aq || !aq.fish.length) return { ok: false, error: '先放几条小鱼进水族馆吧～' };
    const now = Date.now();
    if (now - (aq._lastFeed || 0) < 20000) return { ok: false, error: '小鱼刚吃过啦，稍等 20 秒再撒粮～' };
    aq._lastFeed = now;
    aq.acc = (aq.acc || 0) + 20;
    tickAquarium(S, 0);
    if (emit) emit({ type: 'aqua_feed' });
    return { ok: true };
  };

  // ------------------------------------------------------------------ 🛒 星海旅商猫（定时来访 + 高价订单 + 7 折特卖 + 奇遇）
  SN.merchantActive = (S, nowMs) => !!(S && S.merchant && (nowMs || Date.now()) < S.merchant.until);

  SN.spawnMerchant = function (S, nowMs, emit) {
    const t0 = nowMs || Date.now();
    const cropPool = SN.CROP_ORDER.slice();
    const pickCrop = () => cropPool.splice(Math.floor(rnd() * cropPool.length), 1)[0];
    const c1 = pickCrop(), c2 = pickCrop();
    const d1 = SN.DISH_ORDER[Math.floor(rnd() * SN.DISH_ORDER.length)];
    const q1 = SN.CROPS[c1].grow <= 900 ? 3 : 2;
    const q2 = SN.CROPS[c2].grow <= 900 ? 3 : 2;
    const orders = [
      { kind: 'crop', id: c1, qty: q1, coins: Math.round(SN.CROPS[c1].sell * q1 * 2.5), star: 1, done: false },
      { kind: 'crop', id: c2, qty: q2, coins: Math.round(SN.CROPS[c2].sell * q2 * 2.5), star: 1, done: false },
      { kind: 'dish', id: d1, qty: 1,  coins: Math.round(SN.DISHES[d1].buyCoins * 1.35), star: 1, done: false },
    ];
    const nonGachaFurn = SN.FURN_ORDER.filter((k) => !SN.FURN[k].gachaOnly);
    const fk = nonGachaFurn[Math.floor(rnd() * nonGachaFurn.length)];
    const deals = [
      { kind: 'fert', qty: 5, coins: 55, label: '星屑肥 ×5（7 折）', ico: 'icon_fert', bought: false },
      { kind: 'furn', id: fk, coins: Math.round(SN.FURN[fk].cost * 0.7), label: `${SN.FURN[fk].name}（7 折进背包）`, ico: SN.FURN[fk].ico, bought: false },
      { kind: 'ticket', qty: 1, coins: 420, label: '奢华宝匣券 ×1（特惠）', ico: 'prop_chest', bought: false },
    ];
    const ev = SN.MERCHANT_EVENTS[Math.floor(rnd() * SN.MERCHANT_EVENTS.length)];
    S.merchant = { until: t0 + 8 * 60 * 1000, orders, deals, event: ev, eventDone: false, eventReply: '' };
    S.merchantMeta = Object.assign({ nextAt: t0 + 20 * 60 * 1000, lastBellAt: 0 }, S.merchantMeta || {}, { nextAt: t0 + 20 * 60 * 1000 });
    if (emit) emit({ type: 'merchant_arrive' });
    return S.merchant;
  };

  function tickMerchant(S, nowMs, emit) {
    S.merchantMeta = S.merchantMeta || { nextAt: nowMs + 180000, lastBellAt: 0 };
    if (S.merchant && nowMs >= S.merchant.until) S.merchant = null;
    if (!S.merchant && nowMs >= (S.merchantMeta.nextAt || 0)) {
      SN.spawnMerchant(S, nowMs, emit);
    }
  }

  SN.summonMerchant = function (S, nowMs, emit) {
    const t0 = nowMs || Date.now();
    if (SN.merchantActive(S, t0)) return { ok: true, already: true, merchant: S.merchant };
    S.merchantMeta = S.merchantMeta || { nextAt: 0, lastBellAt: 0 };
    const cd = 5 * 60 * 1000;
    if (t0 - (S.merchantMeta.lastBellAt || 0) < cd) {
      const left = Math.ceil((cd - (t0 - S.merchantMeta.lastBellAt)) / 1000);
      return { ok: false, error: `旅商猫刚走没多久，${left} 秒后再摇铃呼唤吧～` };
    }
    S.merchantMeta.lastBellAt = t0;
    const m = SN.spawnMerchant(S, t0, emit);
    return { ok: true, merchant: m };
  };

  SN.merchantFillOrder = function (S, idx, emit) {
    if (!SN.merchantActive(S)) return { ok: false, error: '旅商猫已经收摊离开啦～' };
    const od = S.merchant.orders[idx];
    if (!od || od.done) return { ok: false, error: '这笔订单已经交货啦' };
    if (od.kind === 'crop') {
      S.pantry = S.pantry || {};
      if ((S.pantry[od.id] || 0) < od.qty) return { ok: false, error: `食材篮里「${SN.CROPS[od.id].name}」还不够 ${od.qty} 个` };
      S.pantry[od.id] -= od.qty;
    } else {
      S.dishes = S.dishes || {};
      if ((S.dishes[od.id] || 0) < od.qty) return { ok: false, error: `厨房里还没有现成的「${SN.DISHES[od.id].name}」` };
      S.dishes[od.id] -= od.qty;
    }
    od.done = true;
    S.coins += od.coins; S.stats.earned = (S.stats.earned || 0) + od.coins; S.stardust += od.star || 0;
    const res = { ok: true, type: 'merchant_order', order: od, coins: od.coins, star: od.star || 0 };
    if (emit) emit(res);
    return res;
  };

  SN.merchantBuyDeal = function (S, idx, emit) {
    if (!SN.merchantActive(S)) return { ok: false, error: '旅商猫已经收摊离开啦～' };
    const dl = S.merchant.deals[idx];
    if (!dl || dl.bought) return { ok: false, error: '这件特惠品已经买过啦' };
    if (S.coins < dl.coins) return { ok: false, error: '金币不够啦' };
    S.coins -= dl.coins; dl.bought = true;
    if (dl.kind === 'fert') S.fertStock += dl.qty;
    else if (dl.kind === 'ticket') S.tickets = (S.tickets || 0) + dl.qty;
    else if (dl.kind === 'furn' && SN.FURN[dl.id]) {
      S.furnBag = S.furnBag || {}; S.furnOwned = Array.isArray(S.furnOwned) ? S.furnOwned : [];
      S.furnBag[dl.id] = Math.min(99, (S.furnBag[dl.id] || 0) + 1);
      if (!S.furnOwned.includes(dl.id)) S.furnOwned.push(dl.id);
    }
    const res = { ok: true, type: 'merchant_deal', deal: dl };
    if (emit) emit(res);
    return res;
  };

  SN.merchantPickEvent = function (S, cIdx, emit) {
    if (!SN.merchantActive(S)) return { ok: false, error: '旅商猫已经收摊离开啦～' };
    const m = S.merchant;
    if (!m.event || m.eventDone) return { ok: false, error: '这次来访的漂流奇遇已经体验过啦' };
    const ch = m.event.choices[cIdx];
    if (!ch) return { ok: false, error: '无效选项' };
    if (ch.cost && S.coins < ch.cost) return { ok: false, error: '金币不够啦' };
    if (ch.cost) S.coins -= ch.cost;
    if (ch.coins) { S.coins += ch.coins; S.stats.earned = (S.stats.earned || 0) + ch.coins; }
    if (ch.star) S.stardust += ch.star;
    if (ch.fert) S.fertStock += ch.fert;
    if (ch.dish && SN.DISHES[ch.dish]) { S.dishes = S.dishes || {}; S.dishes[ch.dish] = Math.min(99, (S.dishes[ch.dish] || 0) + 1); }
    if (ch.mood || ch.stam) {
      for (const d of S.dangos) {
        if (ch.mood) d.mood = Math.min(100, (d.mood ?? 85) + ch.mood);
        if (ch.stam) d.stamina = Math.min(100, (d.stamina ?? 100) + ch.stam);
      }
    }
    m.eventDone = true; m.eventReply = ch.reply;
    const res = { ok: true, type: 'merchant_event', choice: ch, reply: ch.reply };
    if (emit) emit(res);
    return res;
  };

  // ------------------------------------------------------------------ 🃏 星屑图鉴翻翻乐（30 秒一局、5 大随机轮换主题）
  SN.newMemoryDeck = function (themeId, pairs) {
    pairs = pairs === 8 ? 8 : 6;
    const th = (SN.MEMORY_THEMES || []).find((x) => x.id === themeId) || SN.MEMORY_THEMES[Math.floor(rnd() * SN.MEMORY_THEMES.length)];
    let pool = [];
    if (th.id === 'fish') pool = SN.FISH_ORDER.map((k) => ({ key: k, name: SN.FISH[k].name, ico: SN.FISH[k].ico }));
    else if (th.id === 'bugs') pool = SN.BUG_ORDER.map((k) => ({ key: k, name: SN.BUGS[k].name, ico: SN.BUGS[k].ico }));
    else if (th.id === 'dishes') pool = SN.DISH_ORDER.map((k) => ({ key: k, name: SN.DISHES[k].name, ico: SN.DISHES[k].ico }));
    else if (th.id === 'figurines') pool = SN.FIGURINE_ORDER.map((k) => ({ key: k, name: SN.FIGURINES[k].name.split(' · ')[0], ico: SN.FIGURINES[k].ico }));
    else pool = SN.CROP_ORDER.map((k) => ({ key: k, name: SN.CROPS[k].name, ico: SN.CROPS[k].ico }));
    const shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const chosen = shuf(pool.slice()).slice(0, pairs);
    const cards = [];
    chosen.forEach((it) => {
      cards.push({ id: cards.length, key: it.key, name: it.name, ico: it.ico, open: false, matched: false });
      cards.push({ id: cards.length, key: it.key, name: it.name, ico: it.ico, open: false, matched: false });
    });
    return { theme: th, pairs, cards: shuf(cards), moves: 0, combo: 0, maxCombo: 0, matched: 0, done: false };
  };

  SN.finishMemoryGame = function (S, pairs, moves, maxCombo, emit, nowDate) {
    const today = SN.todayStr(nowDate);
    S.arcade = Object.assign({ date: '', rewarded: 0, wins: 0, bestMoves: 0 }, S.arcade || {});
    if (S.arcade.date !== today) { S.arcade.date = today; S.arcade.rewarded = 0; }
    S.arcade.wins += 1;
    if (!S.arcade.bestMoves || moves < S.arcade.bestMoves) S.arcade.bestMoves = moves;
    const canReward = S.arcade.rewarded < 5;
    let coins = 0, star = 0, gotBuff = false;
    if (canReward) {
      S.arcade.rewarded += 1;
      coins = (pairs === 8 ? 160 : 100) + Math.min(80, (maxCombo || 1) * 15);
      star = pairs === 8 ? 2 : 1;
      S.coins += coins; S.stats.earned = (S.stats.earned || 0) + coins; S.stardust += star;
      S.cheerBuff = { t: 600, mul: 1.12 };
      gotBuff = true;
    }
    const res = { ok: true, type: 'memory_win', pairs, moves, maxCombo, coins, star, gotBuff, rewardedLeft: Math.max(0, 5 - S.arcade.rewarded) };
    if (emit) emit(res);
    return res;
  };

  // ------------------------------------------------------------------ 小电视围观互动
  SN.tvAnchorX = function (S) {
    const pw = Math.max(400, (S.view ? S.view.w : 1200) - SN.TAB_W);
    const al = (S.settings && S.settings.tv && S.settings.tv.al) || 'center';
    return al === 'left' ? pw * 0.22 : al === 'right' ? pw * 0.78 : pw * 0.5;
  };

  SN.setTvOpen = function (S, open, emit) {
    const prev = S.tv || {};
    S.tv = {
      open: !!open, x: SN.tvAnchorX(S),
      playing: false, paused: false, bvid: '', title: '', up: '', time: 0, duration: 0,
      dmCount: 0, dmLines: [], watchAcc: prev.watchAcc || 0, videoWatchSec: 0,
      nekoSentBvid: prev.nekoSentBvid || '', lastHypeAt: 0,
    };
    if (!open) {
      for (const d of S.dangos) if (d.st === 'watch' || d.st === 'go_watch') { d.st = 'idle'; d.think = 0.2; }
    } else if (emit) emit({ type: 'tv_open' });
  };

  /** 接收小电视 CDP 实时遥测（播放/暂停/切视频/实时飘过弹幕）→ 驱动围观团灵做出真实反应！ */
  SN.onTvTelemetry = function (S, info, emit) {
    if (!S.tv || !S.tv.open || !info || typeof info !== 'object') return;
    if (info.open === false) { SN.setTvOpen(S, false); return; }
    const tv = S.tv;
    const wasPlaying = !!tv.playing, wasPaused = !!tv.paused, prevBvid = tv.bvid || '';
    tv.isVideo = !!info.isVideo;
    tv.playing = !!info.playing;
    tv.paused = !!info.paused;
    tv.bvid = String(info.bvid || '');
    tv.title = String(info.title || '').slice(0, 48);
    tv.up = String(info.up || '').slice(0, 20);
    tv.time = Number.isFinite(+info.time) ? Math.max(0, Math.floor(+info.time)) : 0;
    tv.duration = Number.isFinite(+info.duration) ? Math.max(0, Math.floor(+info.duration)) : 0;
    tv.dmCount = Number.isFinite(+info.dmCount) ? Math.max(0, Math.floor(+info.dmCount)) : 0;
    tv.dmLines = Array.isArray(info.dmLines) ? info.dmLines.map((x) => String(x).slice(0, 22)).filter(Boolean) : [];
    const watchers = S.dangos.filter((d) => !d.inHouse && (d.st === 'watch' || d.st === 'go_watch'));
    const pickW = () => watchers.length ? watchers[Math.floor(rnd() * watchers.length)] : null;
    const quiet = !!(S.settings && S.settings.zen);

    // 1. 切换到新视频
    if (tv.isVideo && tv.bvid && tv.bvid !== prevBvid) {
      tv.videoWatchSec = 0;
      const w = pickW();
      if (w && !quiet) {
        const shortT = tv.title ? tv.title.slice(0, 11) + (tv.title.length > 11 ? '…' : '') : '';
        w.emo = 'excited'; w.emoT = 2.6;
        w.say = { text: shortT ? `哇来看《${shortT}》！` : (tv.up ? `是 ${tv.up} 的视频呀！` : '新视频开播啦！'), t: 2.6 };
      }
      if (emit) emit({ type: 'tv_video', bvid: tv.bvid, title: tv.title, up: tv.up });
      return;
    }
    // 2. 播放 → 暂停
    if (wasPlaying && tv.paused && tv.isVideo) {
      const w = pickW();
      if (w && !quiet) { w.emo = 'surprised'; w.emoT = 2.0; SN.say(w, 'watch_pause'); }
      return;
    }
    // 3. 暂停 → 继续播放
    if (wasPaused && tv.playing && tv.isVideo) {
      const w = pickW();
      if (w && !quiet) { w.emo = 'happy'; w.emoT = 1.8; w.say = { text: '继续播啦，搬好小板凳！', t: 2.0 }; }
    }
    // 4. 弹幕高能时刻（同屏弹幕 ≥ 7 条或命中热词，至少间隔 18 秒）
    const now = Date.now();
    const hotRe = /高能|233|哈哈|awsl|泪目|太强|可爱|好帅|卧槽|离谱|笑死|神作|绝了/i;
    const hotLine = tv.dmLines.find((s) => hotRe.test(s));
    if (tv.playing && (tv.dmCount >= 7 || hotLine) && now - (tv.lastHypeAt || 0) > 18000) {
      tv.lastHypeAt = now;
      const w = pickW();
      if (w && !quiet) {
        w.emo = 'excited'; w.emoT = 2.4;
        if (hotLine && rnd() < 0.55) {
          const clip = hotLine.slice(0, 10);
          w.say = { text: `弹幕都在刷「${clip}」哈哈！`, t: 2.5 };
        } else SN.say(w, 'watch_hype');
      }
      if (emit) emit({ type: 'tv_hype', dmCount: tv.dmCount, line: hotLine || tv.dmLines[0] || '' });
    }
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
    if (t === 'decor' && k === 'pond') { const n = S.items.filter((i) => SN.isPond(i)).length; return Math.round(base * Math.pow(1.6, n) / 10) * 10; }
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
    const it = { id: S.nextId++, t, k, x, y, paid: cost };
    if (t === 'plot') { it.crop = null; it.water = 0; }
    SN.clampItem(S, it);
    if (!SN.canPlace(S, it)) return null;
    S.coins -= cost;
    S.items.push(it);
    if (t === 'decor' || t === 'house') SN.trackDaily(S, 'build', 1);
    return it;
  };

  SN.remove = function (S, id) {
    const i = S.items.findIndex((o) => o.id === id);
    if (i < 0) return false;
    const it = S.items[i];
    if (it.t === 'plot' && SN.plots(S).length <= 1) return false;
    if (it.t === 'house' && SN.houses(S).length <= 1) return false;
    const refundBase = typeof it.paid === 'number' ? it.paid : SN.CATALOG[it.t][it.k].cost;
    S.coins += Math.floor(refundBase * 0.5);
    if (it.t === 'house') {
      // 拆除小屋时：屋里家具安全收回家具背包，屋里团灵回到草地
      const rm = S.rooms && S.rooms[it.id];
      if (rm && Array.isArray(rm.items)) {
        S.furnBag = S.furnBag || {};
        for (const fi of rm.items) S.furnBag[fi.k] = Math.min(99, (S.furnBag[fi.k] || 0) + 1);
        delete S.rooms[it.id];
      }
      for (const d of S.dangos) if (d.inHouse === it.id) { d.inHouse = false; d.rSeat = null; }
    }
    S.items.splice(i, 1);
    if (S._claims) S._claims.delete(id);
    for (const d of S.dangos) if (d.task && d.task.plotId === id) { d.task = null; d.st = 'idle'; }
    return true;
  };

  SN.nextSkin = function (it) {
    if (!it || it.t !== 'plot') return false;
    const keys = Object.keys(SN.CATALOG.plot);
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
        const it = { id: id++, t: r.t, k: r.k, x: +r.x, y: +r.y, paid: 0 };
        if (r.t === 'plot') { it.water = 0; it.crop = null; }
        SN.clampItem(S, it);
        if (!SN.canPlace(S, it)) { skipped++; continue; }
        if (r.t === 'plot') { plots++; const old = keep.shift(); if (old) { it.water = old.water; it.crop = old.crop; if (typeof old.paid === 'number') it.paid = old.paid; } }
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
