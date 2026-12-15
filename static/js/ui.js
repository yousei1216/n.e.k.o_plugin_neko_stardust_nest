/* ui.js — 右侧面板（种植 / 团灵 / 建造 / 图鉴 / 设置）、鼠标交互、建造模式。 */
(function (G) {
  'use strict';
  const SN = (G.SN = G.SN || {});
  const R = SN.R;
  const UI = (SN.UI = {
    building: false, placing: null, ghost: null, sel: null, drag: null, dragBad: null,
    hoverPlot: null, cat: 'plot', dirty: true, mouse: { x: 0, y: 0 }, confirmReset: false,
    dangoSub: 'list', dressId: null, gearSlot: 'all', lastPull: null, confirmRetire: null,
    roomOpen: false, roomTab: 'inside', roomEdit: false, roomSel: null, roomDrag: null, roomDirty: true, feedTarget: 'tired',
  });
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(Math.floor(n)));
  const ico = (k, cls) => `<img class="${cls || 'ico'}" src="assets/img/${k}.png" draggable="false" alt="">`;
  let S;

  const TAB_ICONS = {
    farm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V10"/><path d="M12 12c-3.5 0-6-2.2-6-6 3.8 0 6 2.2 6 6Z"/><path d="M12 10c3.5 0 6-2 6-5.5-3.6 0-6 2-6 5.5Z"/><path d="M7 20h10"/></svg>',
    dango: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="9" r="1.7"/><circle cx="16" cy="9" r="1.7"/><circle cx="12" cy="7" r="1.7"/><path d="M7.5 16.5c0-2.7 2-4.5 4.5-4.5s4.5 1.8 4.5 4.5c0 1.7-1.4 2.8-3 2.5-.9-.2-2.1-.2-3 0-1.6.3-3-.8-3-2.5Z"/></svg>',
    build: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-5h5v5"/></svg>',
    codex: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/><path d="M18.5 16l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1Z"/></svg>',
  };

  // ------------------------------------------------------------ 初始化
  UI.init = function (state) {
    S = state;
    UI.S = S;
    UI.applyTheme(S.settings.theme || 'sky');
    const tabs = [['farm', '种植'], ['dango', '团灵'], ['build', '建造'], ['codex', '图鉴'], ['settings', '设置']];
    $('#tabs').innerHTML = tabs.map(([id, n]) => `<button class="tab solid" data-tab="${id}" title="${n}">${TAB_ICONS[id]}<span>${n}</span></button>`).join('');
    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]'); if (!b) return;
      if (S.settings.tab === b.dataset.tab && S.settings.open) S.settings.open = false;
      else { S.settings.open = true; UI.setTab(b.dataset.tab); }
      UI.layout(); UI.dirty = true;
      if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
    });
    const hr = $('#hud-room');
    if (hr) hr.addEventListener('click', () => (UI.roomOpen ? UI.closeRoom() : UI.openRoom()));
    initTvEvents();
    $('#panel').addEventListener('click', onPanelClick);
    // 滑块：窗口尺寸拖动时只更新数字，松手才调 Win32 窗口；场景缩放实时预览！
    $('#panel').addEventListener('input', (e) => {
      const el = e.target.closest('[data-win]'); if (!el) return;
      const v = document.getElementById('v-' + el.dataset.win); if (v) v.textContent = el.value + el.dataset.u;
      if (el.dataset.win === 'zoom') {
        S.settings.win = SN.sanitizeWin(Object.assign({}, S.settings.win, { zoom: +el.value }));
        R.resize();
      }
    });
    $('#panel').addEventListener('change', (e) => {
      const el = e.target.closest('[data-win]'); if (!el) return;
      S.settings.win = SN.sanitizeWin(Object.assign({}, S.settings.win, { [el.dataset.win]: +el.value }));
      if (el.dataset.win === 'zoom') { R.resize(); SN.markDirty && SN.markDirty(); return; }
      if (el.dataset.win === 'ui') { UI.applyScale(); SN.markDirty && SN.markDirty(); return; }
      UI.applyAppearance(); SN.markDirty && SN.markDirty();
    });
    $('#panel').addEventListener('pointerdown', () => { UI.holding = true; UI.hold = Date.now(); });
    addEventListener('pointerup', () => { UI.holding = false; UI.hold = Date.now(); });
    $('#toolbar').addEventListener('click', onToolbarClick);
    $('#welcome').addEventListener('click', () => { $('#welcome').hidden = true; });
    initRoomEvents();
    const cv = R.canvas;
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerdown', onDown);
    addEventListener('pointerup', onUp);
    cv.addEventListener('contextmenu', onContext);
    addEventListener('blur', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('pointerleave', () => { UI.hoverPlot = null; });
    UI.setTab(S.settings.tab || 'farm', true);
    UI.layout();
    UI.applyScale();
  };

  UI.setTab = function (tab, quiet) {
    const changed = S.settings.tab !== tab;
    S.settings.tab = tab;
    UI.building = tab === 'build' && S.settings.open;
    if (!UI.building) { UI.placing = null; UI.ghost = null; UI.sel = null; UI.drag = null; UI.dragBad = null; }
    if (changed && $('#panel')) $('#panel').scrollTop = 0;
    UI.dirty = true;
  };

  UI.layout = function () {
    const open = S.settings.open;
    $('#panel').hidden = !open;
    UI.building = S.settings.tab === 'build' && open;
    if (!UI.building) { UI.placing = null; UI.ghost = null; UI.sel = null; }
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', open && b.dataset.tab === S.settings.tab));
  };

  // ------------------------------------------------------------ 提示
  UI.toast = function (text, kind) {
    const el = document.createElement('div');
    el.className = 'toast solid' + (kind ? ' ' + kind : '');
    el.textContent = text;
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3700);
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  };

  UI.welcome = function (r) {
    const h = r.seconds >= 3600 ? (r.seconds / 3600).toFixed(1) + ' 小时' : Math.round(r.seconds / 60) + ' 分钟';
    let rare = '';
    if (r.rare.length) {
      const nm = r.rare.slice(0, 3).map((e) => e.type === 'ur_crop' && e.def ? `UR ${e.def.name}` : `${(SN.VARIANTS[e.variant] || SN.VARIANTS.normal).name}${e.crop ? SN.CROPS[e.crop].name : SN.FISH[e.fish].name}`).join('、');
      rare = `<div class="rare">✦ 发现了稀有品：${nm}${r.rare.length > 3 ? ' 等 ' + r.rare.length + ' 个' : ''}</div>`;
    }
    $('#welcome').innerHTML = `<b>欢迎回来～</b> 你离开了 ${h}<br>团灵们收获了 <b>${r.harvested}</b> 次` +
      (r.fished ? `、钓了 <b>${r.fished}</b> 条鱼` : '') +
      `，赚了 ${ico('icon_coin', 'ico s')} <b>${fmt(r.coins)}</b>` +
      (r.stardust ? `，${ico('icon_stardust', 'ico s')} <b>${r.stardust}</b>` : '') + rare + '<div class="x">点击关闭</div>';
    $('#welcome').hidden = false;
    setTimeout(() => { $('#welcome').hidden = true; }, 20000);
  };

  UI.applyTheme = function (theme) {
    const t = SN.THEMES && SN.THEMES[theme] ? theme : 'sky';
    if (S && S.settings) S.settings.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    if (SN.Bridge && SN.Bridge.ok) SN.Bridge.cmd('tv_theme', { theme: t });
  };

  // ------------------------------------------------------------ HUD
  UI.updateHud = function () {
    const h = $('#hud');
    const html = `<span>${ico('icon_coin', 'ico s')}<b>${fmt(S.coins)}</b></span>` +
      `<span>${ico('icon_stardust', 'ico s')}<b>${fmt(S.stardust)}</b></span>` +
      `<span>${ico('icon_fert', 'ico s')}<b>${S.fertStock}</b></span>`;
    if (h._last !== html) { h.innerHTML = html; h._last = html; }
    const rb = $('#hud-room-n');
    if (rb) {
      const inN = S.dangos.filter((d) => d.inHouse).length;
      rb.hidden = inN === 0;
      if (inN > 0 && rb._n !== inN) { rb.textContent = String(inN); rb._n = inN; }
    }
  };

  // ------------------------------------------------------------ 面板内容
  const card = (cls, inner, attrs) => `<div class="card ${cls || ''}" ${attrs || ''}>${inner}</div>`;
  const seg = (items, cur, act) => '<div class="seg">' + items.map(([v, n]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-v="${v}">${n}</button>`).join('') + '</div>';

  function tabFarm() {
    const st = S.settings;
    let h = '<h3>手动种植</h3><div class="hint">点空田播种 · 点缺水的田浇水 · 点成熟的收菜 · 右键施肥</div><div class="cards">';
    for (const id of SN.CROP_ORDER) {
      const c = SN.CROPS[id];
      h += card(st.brush === id ? 'on' : '', `${ico(c.ico, 'ico l')}<div class="nm">${c.name}</div><div class="sub">${ico('icon_coin', 'ico xs')}${c.seed} → ${c.sell}</div><div class="sub">${c.grow}s</div>`, `data-act="brush" data-id="${id}"`);
    }
    h += '</div><h3>团灵自动化</h3>';
    h += `<div class="row"><span>自动播种</span>${seg([['', '关'], ...SN.CROP_ORDER.map((i) => [i, SN.CROPS[i].name])], st.autoSow || '', 'autosow')}</div>`;
    h += `<div class="row"><span>自动施肥</span>${seg([[0, '关'], [1, '开']], st.autoFert ? 1 : 0, 'autofert')}</div>`;
    h += `<div class="row"><span>${ico('icon_fert', 'ico s')} 肥料库存 <b>${S.fertStock}</b></span><button class="btn" data-act="buyfert">买 5 袋 ${ico('icon_coin', 'ico xs')}${SN.FERT_PRICE}</button></div>`;
    h += '<div class="hint">施肥：生长 ×1.6，稀有变体概率 ×3。一株作物只能施一次。</div>';
    return h;
  }

  function dangoStatus(d) {
    if (d.inHouse) return d.rSt === 'nap' ? '🏠 屋里打盹中' : '🏠 屋里歇息';
    if (d.st === 'watch' || d.st === 'go_watch') return '📺 一起看电视';
    if (d.st === 'go_home') return '回屋路上…';
    if (d.st === 'work' || (d.st === 'walk' && d.task)) return `${SN.TASK_LABEL[d.task.type]}${d.st === 'walk' ? '（路上）' : '中'}`;
    if (d.st === 'held') return '被拎起来了！';
    if (d.st === 'fly') return '飞～';
    if (d.st === 'dazed') return '晕乎乎…';
    if (d.st === 'cheer') return '开心～';
    if (d.idleFor > 25) return '打盹中';
    return '闲逛';
  }
  function miniBars(d) {
    const st = Math.round(d.stamina == null ? 100 : d.stamina), md = Math.round(d.mood == null ? 85 : d.mood);
    const bf = d.buff && d.buff.t > 0 ? `<span class="bufftag">🍽×${d.buff.mul} ${Math.ceil(d.buff.t / 60)}m</span>` : '';
    return `<div class="bars"><span>⚡<span class="mbar"><i style="width:${st}%"></i></span>${st}</span><span>♥<span class="mbar mood"><i style="width:${md}%"></i></span>${md}</span>${bf}</div>`;
  }
  function dangoThumb(d) {
    const r = SN.ROLES[d.role];
    return r.sprite === 'plain' ? 'dango_plain_neutral' : `dango_${r.sprite}_idle`;
  }
  function rarTag(r) {
    return `<span class="rar r-${r}">${r}</span>`;
  }
  function tabDango() {
    const sub = UI.dangoSub || 'list';
    let h = `<div class="seg wide">${[['list', '我的团灵'], ['dress', '装扮换装'], ['gacha', '星屑盲盒']].map(([v, n]) => `<button class="${sub === v ? 'on' : ''}" data-act="dsub" data-v="${v}">${n}</button>`).join('')}</div>`;
    if (sub === 'dress') return h + tabDress();
    if (sub === 'gacha') return h + tabGacha();
    h += `<div class="row"><h3>我的团灵（${S.dangos.length}）</h3><button class="btn sm" data-act="open-room">🏠 进小屋 / 厨房</button></div><div class="list">`;
    for (const d of S.dangos) {
      const r = SN.ROLES[d.role], rar = SN.dangoRarity(d), coat = SN.COATS[d.coat];
      const wIcons = SN.SLOTS.map((sl) => d.wear && d.wear[sl] ? ico(SN.GEAR[d.wear[sl]].ico, 'ico xs') : '').join('');
      const retConfirm = UI.confirmRetire === d.id;
      h += `<div class="drow">${ico(dangoThumb(d), 'ico dg')}<div class="dinfo"><div>${rarTag(rar)} <b>${d.name}</b> · ${r.name}${coat && coat.rarity !== 'N' ? ` · <span class="coat c-${d.coat}">${coat.name}</span>` : ''} <span class="pers p-${d.pers}">${(SN.PERS[d.pers] || SN.PERS.cheer).name}</span></div>` +
        `<small data-st="${d.id}">${dangoStatus(d)} · 完成 ${d.done}</small>${miniBars(d)}${wIcons ? `<div class="wbar">${wIcons}</div>` : ''}</div>` +
        `<div class="dacts"><button class="btn sm" data-act="dress-pick" data-id="${d.id}">换装</button>` +
        (S.dangos.length > 1 ? `<button class="btn sm ${retConfirm ? 'warn' : ''}" data-act="retire" data-id="${d.id}">${retConfirm ? '确认' : '休息'}</button>` : '') + `</div></div>`;
    }
    h += '</div><div class="hint">🖱 点团灵＝摸摸；按住拎起可甩飞；点击草地上的小屋可进屋 DIY 家具、做料理喂团灵！</div><h3>招募</h3><div class="hint">专职团灵手脚快一倍，但只做一件事。想要稀有花色或 SSR 悠怡猫猫，去「星屑盲盒」抽！</div><div class="cards">';
    for (const id of SN.ROLE_ORDER) {
      const r = SN.ROLES[id], cost = SN.hireCost(S, id);
      h += card(S.coins >= cost ? '' : 'dim', `${ico(`dango_${r.sprite}_idle`, 'ico dg')}<div class="nm">${r.name}</div><div class="sub">${r.desc}</div><div class="sub">${ico('icon_coin', 'ico xs')}${cost}</div>`, `data-act="hire" data-id="${id}"`);
    }
    return h + '</div>';
  }

  function tabDress() {
    let target = S.dangos.find((x) => x.id === UI.dressId) || S.dangos[0];
    if (target) UI.dressId = target.id;
    const owned = Array.isArray(S.wardrobe) ? S.wardrobe : [];
    let h = '<h3>选择团灵</h3><div class="dpick">';
    for (const d of S.dangos) {
      h += `<button class="dchip ${target && d.id === target.id ? 'on' : ''}" data-act="dress-pick" data-id="${d.id}">${ico(dangoThumb(d), 'ico s')}<span>${d.name}</span></button>`;
    }
    h += '</div>';
    if (target) {
      const w = SN.sanitizeWear(target.wear);
      const actSet = SN.activeGearSet && SN.activeGearSet(target);
      h += '<div class="row"><span>当前穿戴</span><button class="btn sm" data-act="unequip-all">全部卸下</button></div>';
      if (actSet) h += `<div class="hint" style="color:var(--accent-txt);font-weight:700">✨ 已集齐套装【${actSet.set.name}】：${actSet.set.desc}</div>`;
      h += '<div class="slots">';
      for (const sl of SN.SLOTS) {
        const gid = w[sl], g = gid && SN.GEAR[gid];
        h += `<button class="slot ${g ? 'on' : ''}" data-act="unequip" data-v="${sl}" title="点击卸下">${g ? ico(g.ico, 'ico s') : '<span class="emp">—</span>'}<small>${SN.SLOT_NAME[sl]}</small></button>`;
      }
      h += '</div>';
    }
    const curSlot = UI.gearSlot || 'all';
    h += `<div class="seg wide">${[['all', '全部'], ...SN.SLOTS.map((s) => [s, SN.SLOT_NAME[s]])].map(([v, n]) => `<button class="${curSlot === v ? 'on' : ''}" data-act="gslot" data-v="${v}">${n}</button>`).join('')}</div>`;
    h += `<div class="hint">衣橱已收集 ${owned.length} / ${SN.GEAR_ORDER.length} 件（含 3 套主题套装，穿齐 3 件触发套装加速）。点已穿的再点一次可脱下。</div><div class="cards">`;
    for (const id of SN.GEAR_ORDER) {
      const g = SN.GEAR[id];
      if (curSlot !== 'all' && g.slot !== curSlot) continue;
      const has = owned.includes(id);
      const wearing = target && target.wear && target.wear[g.slot] === id;
      const setLb = g.set && SN.GEAR_SETS[g.set] ? ` · ${SN.GEAR_SETS[g.set].name.replace('套', '')}` : '';
      h += card((wearing ? 'on ' : '') + (has ? '' : 'dim'), `${rarTag(g.rarity)}${ico(g.ico, 'ico l')}<div class="nm">${g.name}</div><div class="sub">${wearing ? '穿戴中' : has ? SN.SLOT_NAME[g.slot] + setLb : '盲盒解锁'}</div>`, has ? `data-act="equip" data-id="${id}"` : 'data-act="go-gacha"');
    }
    return h + '</div>';
  }

  function tabGacha() {
    const owned = Array.isArray(S.wardrobe) ? S.wardrobe : [];
    const figs = Array.isArray(S.figurines) ? S.figurines : [];
    const gc = S.gacha || { pulls: 0, pity: 0, gotYui: false };
    const cfgG = SN.GACHA.gear, cfgD = SN.GACHA.dango, cfgF = SN.GACHA.figurine;
    let h = '';
    if (UI.lastPull) {
      const lp = UI.lastPull;
      h += `<div class="pullbox r-${lp.rarity}">${ico(lp.ico, 'ico l')}<div><div>${rarTag(lp.rarity)} <b>${lp.title}</b></div><div class="sub">${lp.sub}</div></div>` +
        (lp.jump === 'build_fig' ? `<button class="btn sm" data-act="go-figbuild">去摆放</button>` : lp.jump ? `<button class="btn sm" data-act="dsub" data-v="dress">去换装</button>` : '') + '</div>';
    }
    h += `<div class="gbox"><h3>${cfgG.name} <small>已收集 ${owned.length}/${SN.GEAR_ORDER.length}</small></h3><div class="hint">${cfgG.desc}</div>` +
      `<div class="btns"><button class="btn ${S.coins < cfgG.coins ? 'dim' : ''}" data-act="pull-gear" data-v="coins">${ico('icon_coin', 'ico xs')} ${cfgG.coins} 抽 1 次</button>` +
      `<button class="btn ${S.stardust < cfgG.star ? 'dim' : ''}" data-act="pull-gear" data-v="star">${ico('icon_stardust', 'ico xs')} ${cfgG.star} 抽 1 次</button></div></div>`;
    h += `<div class="gbox ssr"><h3>${cfgD.name} <small>保底 ${gc.pity}/${cfgD.pity}</small></h3><div class="hint">${cfgD.desc}<br>当前团灵 ${S.dangos.length}/${cfgD.maxDangos} 只；SSR「悠怡猫猫」与新版「皇家麻薯」都是全能小帮手！</div>` +
      `<div class="btns"><button class="btn ${S.coins < cfgD.coins ? 'dim' : ''}" data-act="pull-dango" data-v="coins">${ico('icon_coin', 'ico xs')} ${cfgD.coins} 抽 1 次</button>` +
      `<button class="btn ${S.stardust < cfgD.star ? 'dim' : ''}" data-act="pull-dango" data-v="star">${ico('icon_stardust', 'ico xs')} ${cfgD.star} 抽 1 次</button></div></div>`;
    h += `<div class="gbox ssr"><h3>${rarTag('UR')} ${cfgF.name} <small>已收集 ${figs.length}/${SN.FIGURINE_ORDER.length}</small></h3><div class="hint">${cfgF.desc}</div>` +
      `<div class="btns"><button class="btn ${S.coins < cfgF.coins ? 'dim' : ''}" data-act="pull-fig" data-v="coins">${ico('icon_coin', 'ico xs')} ${cfgF.coins} 抽 1 次</button>` +
      `<button class="btn ${S.stardust < cfgF.star ? 'dim' : ''}" data-act="pull-fig" data-v="star">${ico('icon_stardust', 'ico xs')} ${cfgF.star} 抽 1 次</button></div></div>`;
    return h;
  }

  function tabBuild() {
    let h = `<div class="seg wide">${Object.keys(SN.CATALOG).map((t) => `<button class="${UI.cat === t ? 'on' : ''}" data-act="cat" data-v="${t}">${SN.CATEGORY_NAME[t]}</button>`).join('')}</div>`;
    h += '<div class="cards">';
    for (const [k, c] of Object.entries(SN.CATALOG[UI.cat])) {
      if (UI.cat === 'figurine') {
        const owned = Array.isArray(S.figurines) && S.figurines.includes(k);
        const placed = S.items.some((o) => o.t === 'figurine' && o.k === k);
        const on = UI.placing && UI.placing.t === 'figurine' && UI.placing.k === k;
        const fd = SN.FIGURINES[k];
        h += card((on ? 'on ' : '') + (owned && !placed ? '' : 'dim'), `${rarTag('UR')}${ico(c.thumb, 'ico th')}<div class="nm">${c.name}</div><div class="sub">${placed ? '已摆放草地' : owned ? '免费摆放' : '手办盒解锁'}</div><div class="sub">${fd.auraText}</div>`, owned && !placed ? `data-act="pick" data-t="figurine" data-k="${k}"` : 'data-act="go-gacha"');
        continue;
      }
      const cost = SN.itemCost(S, UI.cat, k);
      const on = UI.placing && UI.placing.t === UI.cat && UI.placing.k === k;
      h += card((on ? 'on ' : '') + (S.coins >= cost ? '' : 'dim'), `${ico(c.thumb, 'ico th')}<div class="nm">${c.name}</div><div class="sub">${ico('icon_coin', 'ico xs')}${cost}</div>`, `data-act="pick" data-t="${UI.cat}" data-k="${k}"`);
    }
    h += '</div>';
    h += `<div class="row"><span>对齐网格</span>${seg([[1, '开'], [0, '关']], S.settings.snap ? 1 : 0, 'snap')}</div>`;
    h += UI.placing ? '<div class="row"><button class="btn" data-act="cancelplace">取消放置（右键也行）</button></div>' : '';
    h += '<div class="hint">① 点卡片 → 在草地上点击放置（可连续放）<br>② 点已有的物件 → 拖动移动 / 换皮肤 / 拆除（返还一半）<br>✨ UR 猫娘手办在「团灵 → 星屑盲盒」解锁后免费摆在草地上，点击手办还会互动说话并提供永久全农场光环！</div>';
    return h;
  }

  function tabCodex() {
    let h = '<h3>✨ UR 奇迹作物珍藏</h3><div class="hint">种任何菜成熟收获时都有超低概率伴生 UR 奇迹作物（施肥 ×2.5，猫娘手办光环可叠加提高概率）！</div><div class="cards">';
    const urRec = (S.stats && S.stats.urCrops) || {};
    let urGot = 0;
    for (const id of SN.UR_CROP_ORDER) {
      const u = SN.UR_CROPS[id], n = urRec[id] || 0;
      if (n) urGot++;
      h += card(n ? 'on' : 'dim', `${rarTag('UR')}${ico(u.ico, 'ico l')}<div class="nm">${n ? u.name : '？？？'}</div><div class="sub">${n ? `已收获 ×${n} · 🪙${u.sell}` : '超低概率奇迹伴生'}</div>`, '');
    }
    h += '</div>';
    h += '<h3>作物图鉴</h3><div class="hint">共 6 种作物；变体在成熟的瞬间判定，施肥让稀有概率 ×3。</div>';
    let total = 0, got = 0;
    for (const id of SN.CROP_ORDER) {
      const c = SN.CROPS[id], rec = S.stats.harv[id] || {};
      h += `<div class="crow">${ico(c.ico, 'ico m')}<b>${c.name}</b><div class="vars">`;
      for (const v of SN.VARIANT_ORDER) {
        const n = rec[v] || 0; total++; if (n) got++;
        h += `<div class="var ${n ? '' : 'lock'} v-${v}" title="${SN.VARIANTS[v].name} ×${SN.VARIANTS[v].mult}">${ico(c.ico, 'ico s')}<span>${n ? SN.VARIANTS[v].name + ' ×' + n : '？'}</span></div>`;
      }
      h += '</div></div>';
    }
    h += '<h3>鱼类与奇幻水产图鉴</h3><div class="hint">池塘里还能钓出樱花水母鱼、UR 云朵小鲸鱼、UR 星云猫耳鱼！</div>';
    for (const id of SN.FISH_ORDER) {
      const c = SN.FISH[id], rec = (S.stats.fish && S.stats.fish[id]) || {};
      const tag = c.rarity === 'UR' ? rarTag('UR') + ' ' : '';
      h += `<div class="crow">${ico(c.ico, 'ico m')}<b>${tag}${c.name}</b><div class="vars">`;
      for (const v of SN.VARIANT_ORDER) {
        const n = rec[v] || 0; total++; if (n) got++;
        h += `<div class="var ${n ? '' : 'lock'} v-${v}" title="${SN.VARIANTS[v].name} ×${SN.VARIANTS[v].mult}">${ico(c.ico, 'ico s')}<span>${n ? SN.VARIANTS[v].name + ' ×' + n : '？'}</span></div>`;
      }
      h += '</div></div>';
    }
    const figs = Array.isArray(S.figurines) ? S.figurines : [];
    h += `<h3>✨ UR 官方猫娘手办（${figs.length}/${SN.FIGURINE_ORDER.length}）</h3><div class="cards">`;
    for (const id of SN.FIGURINE_ORDER) {
      const f = SN.FIGURINES[id], has = figs.includes(id);
      h += card(has ? 'on' : 'dim', `${rarTag('UR')}${ico(f.ico, 'ico l')}<div class="nm">${has ? f.name : '神秘猫娘手办'}</div><div class="sub">${has ? f.auraText : '手办盲盒解锁'}</div>`, '');
    }
    h += '</div>';
    const ownedG = Array.isArray(S.wardrobe) ? S.wardrobe.length : 0;
    const hasYui = S.dangos.some((d) => d.role === 'yui') || (S.gacha && S.gacha.gotYui);
    const hasRoyal = S.dangos.some((d) => d.role === 'royal') || (S.gacha && S.gacha.gotRoyal);
    return h + `<h3>衣橱与稀有团灵</h3><div class="hint">装扮收集 ${ownedG} / ${SN.GEAR_ORDER.length} · UR 奇迹作物 ${urGot}/${SN.UR_CROP_ORDER.length} · SSR 悠怡猫猫：${hasYui ? '已相遇 ✦' : '尚未相遇'} · SSR 皇家麻薯：${hasRoyal ? '已相遇 ✦' : '尚未相遇'}</div>` +
      `<div class="hint">图鉴进度 ${got} / ${total} · 累计赚取 ${fmt(S.stats.earned)} 金币 · 团灵完成 ${S.stats.tasks || 0} 次工作</div>`;
  }

  function tabSettings() {
    const w = SN.sanitizeWin(S.settings.win);
    S.settings.win = w;
    const curTh = S.settings.theme || 'sky';
    const thHtml = '<div class="themes">' + SN.THEME_ORDER.map((id) => {
      const th = SN.THEMES[id];
      return `<button class="tchip ${curTh === id ? 'on' : ''}" data-act="theme" data-v="${id}"><span class="tsw" style="background:${th.swatch}"></span>${th.name}</button>`;
    }).join('') + '</div>';
    return `<h3>界面主题</h3>${thHtml}<h3>小窗外观</h3>
      <div class="row"><span>高度</span><b id="v-h">${w.h}</b></div>
      <input class="rng" type="range" min="200" max="520" step="10" value="${w.h}" data-win="h" data-u="">
      <div class="row"><span>宽度（占屏幕）</span><b id="v-wp">${w.wp}%</b></div>
      <input class="rng" type="range" min="35" max="100" step="5" value="${w.wp}" data-win="wp" data-u="%">
      <div class="row"><span>靠哪边</span>${seg([['left', '靠左'], ['center', '居中'], ['right', '靠右']], w.al, 'winal')}</div>
      <div class="row"><span>透明度</span><b id="v-op">${w.op}%</b></div>
      <input class="rng" type="range" min="30" max="100" step="5" value="${w.op}" data-win="op" data-u="%">
      <div class="row"><span>场景缩放</span><b id="v-zoom">${w.zoom}%</b></div>
      <input class="rng" type="range" min="55" max="120" step="5" value="${w.zoom}" data-win="zoom" data-u="%">
      ${R.zoom && R.zoom < w.zoom / 100 - 0.02 ? `<div class="hint">✦ 当前镜头自动缩小至 <b>${Math.round(R.zoom * 100)}%</b> 以完整保留高处布局；拉高窗口会原样还原。</div>` : ''}
      <div class="row"><span>界面大小</span><b id="v-ui">${w.ui}%</b></div>
      <input class="rng" type="range" min="60" max="130" step="5" value="${w.ui}" data-win="ui" data-u="%">
      <div class="hint">调高小窗或调低「场景缩放」可以多摆几排田；临时缩矮小窗时画面会自动等比缩小，不会挤乱你的布局，拉高后原样复原。窗口尺寸松手生效。</div>
      <h3>猫娘联动</h3>
      <div class="row"><span>说话频率</span>${seg(Object.entries(SN.Neko.MODES), SN.Neko.cfg(S).mode, 'neko-mode')}</div>
      <div class="row"><span>0~7 点免打扰</span>${seg([[1, '开'], [0, '关']], SN.Neko.cfg(S).night ? 1 : 0, 'neko-night')}</div>
      <div class="btns"><button class="btn" data-act="neko-test">让猫娘说一句试试</button></div>
      <div class="hint">默认「安静」：每小时最多 2 句，遇到炫彩作物、彩虹锦鲤、挂机回来这类高光时刻才会让她自由发挥。「话痨」每小时最多 10 句。你也可以直接问她「小窝怎么样了」。</div>
      <h3>布局 DIY</h3>
      <div class="hint">布局可以复制成一段文本，分享给别人，或存起来当「预设」。导入时会逐项检查，坐标错、重叠、未知物件都会被跳过。</div>
      <div class="btns">
        <button class="btn" data-act="lay-copy">复制当前布局</button>
        <button class="btn" data-act="lay-paste">从剪贴板导入</button>
        ${S._layoutBackup ? '<button class="btn" data-act="lay-undo">撤销上次导入</button>' : ''}
        <button class="btn ${UI.confirmReset ? 'warn' : ''}" data-act="lay-reset">${UI.confirmReset ? '再点一次确认' : '恢复默认布局'}</button>
      </div>
      <h3>小窗</h3>
      <div class="btns">
        <button class="btn" data-act="hide">收起小窗</button>
        <button class="btn" data-act="save">立即存档</button>
        <button class="btn warn" data-act="quit">退出小窗</button>
      </div>
      <div class="hint">全局热键 <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>H</kbd> 收起 / 展开。<br>关闭小窗不会丢进度，下次打开会按离线时间结算。NEKO 退出时小窗会跟着关。</div>
      <div class="hint">星屑小窝 v0.9 · 离线上限 ${SN.OFFLINE_CAP / 3600} 小时</div>`;
  }

  /** 把外观设置发给宿主（调窗口大小、位置、透明度） */
  UI.applyAppearance = function () {
    const w = S.settings.win = SN.sanitizeWin(S.settings.win);
    UI.applyScale();
    return SN.Bridge.cmd('appearance', w);
  };

  /** 界面缩放：窗口越矮，右侧面板 / 标签 / HUD 越小，保证功能不会被挤出窗口。 */
  UI.applyScale = function () {
    const h = G.innerHeight || 300, w = G.innerWidth || 1200;
    const user = ((S && S.settings && S.settings.win && S.settings.win.ui) || 100) / 100;
    const s = Math.max(0.5, Math.min(1.3, Math.max(0.58, Math.min(1, h / 330)) * user));
    const rs = Math.max(0.55, Math.min(1.05, Math.min((h - 12) / 264, (w - 84) / 620)));
    const changed = Math.abs((UI.scale || 0) - s) > 0.005;
    UI.scale = s;
    document.documentElement.style.setProperty('--s', s.toFixed(3));
    document.documentElement.style.setProperty('--rs', rs.toFixed(3));
    SN.TAB_W = Math.round(64 * s);
    if (changed && S) {
      const cam = SN.resizeViewport(S, w, h);
      R.zoom = cam.zoom; R.oy = cam.oy;
      UI.dirty = true;
    }
    if (changed && SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 60);
  };

  UI.renderPanel = function () {
    if ($('#panel').hidden) return;
    const t = S.settings.tab;
    const html = t === 'farm' ? tabFarm() : t === 'dango' ? tabDango() : t === 'build' ? tabBuild() : t === 'codex' ? tabCodex() : tabSettings();
    const p = $('#panel');
    const top = p.scrollTop;
    p.innerHTML = html;
    p.scrollTop = top;
    UI.dirty = false;
  };

  function onPanelClick(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, v = b.dataset.v;
    const emit = UI.emit || (() => {});
    switch (a) {
      case 'brush': S.settings.brush = b.dataset.id; break;
      case 'autosow': S.settings.autoSow = v || null; break;
      case 'autofert': S.settings.autoFert = v === '1'; break;
      case 'buyfert': if (!SN.buyFert(S, 5)) UI.toast('金币不够啦'); break;
      case 'hire': {
        const d = SN.hire(S, b.dataset.id);
        if (d) { UI.toast(`招募了 ${d.name}（${SN.ROLES[d.role].name} · ${SN.PERS[d.pers].name}）`); emit({ type: 'hire', role: d.role, dango: d }); } else UI.toast('金币不够啦');
        break;
      }
      case 'dsub': UI.dangoSub = v; UI.confirmRetire = null; break;
      case 'open-room': UI.openRoom(); break;
      case 'dress-pick': UI.dressId = +b.dataset.id; UI.dangoSub = 'dress'; break;
      case 'gslot': UI.gearSlot = v; break;
      case 'go-gacha': S.settings.tab = 'dango'; UI.dangoSub = 'gacha'; UI.building = false; UI.toast('在「星屑盲盒」可以抽到它哦～'); break;
      case 'go-figbuild': S.settings.tab = 'build'; UI.cat = 'figurine'; UI.building = true; $('#panel').hidden = false; break;
      case 'equip': {
        const res = SN.equip(S, UI.dressId || (S.dangos[0] && S.dangos[0].id), b.dataset.id, emit);
        if (res) UI.toast(res.equipped ? `穿上了 ${SN.GEAR[b.dataset.id].name}～` : `脱下了 ${SN.GEAR[b.dataset.id].name}`);
        break;
      }
      case 'unequip': {
        const tid = UI.dressId || (S.dangos[0] && S.dangos[0].id);
        if (SN.unequip(S, tid, v)) UI.toast(`已卸下${SN.SLOT_NAME[v]}`);
        break;
      }
      case 'unequip-all': {
        const tid = UI.dressId || (S.dangos[0] && S.dangos[0].id);
        for (const sl of SN.SLOTS) SN.unequip(S, tid, sl);
        UI.toast('已全部卸下');
        break;
      }
      case 'pull-gear': {
        const r = SN.rollGear(S, v, emit);
        if (!r.ok) { UI.toast(r.error); break; }
        UI.lastPull = { rarity: r.item.rarity, ico: r.item.ico, title: r.item.name, sub: r.isNew ? `新解锁 ${SN.SLOT_NAME[r.item.slot]}！快去给团灵试穿～` : `重复转化：+${r.refundStar} 星屑、+${r.refundCoins} 金币`, jump: true };
        break;
      }
      case 'pull-dango': {
        const r = SN.rollDango(S, v, emit);
        if (!r.ok) { UI.toast(r.error); break; }
        const d = r.dango, role = SN.ROLES[d.role], coat = SN.COATS[d.coat];
        const sub = r.rarity === 'SSR' ? '传说全能小猫驾到！种田钓鱼全精通' : `${role.name}${coat.rarity !== 'N' ? ' · ' + coat.name : ''} · ${SN.PERS[d.pers].name}${r.bonusGear ? '（附赠 ' + SN.GEAR[r.bonusGear].name + '）' : ''}`;
        UI.lastPull = { rarity: r.rarity, ico: dangoThumb(d), title: d.name, sub, jump: true };
        UI.dressId = d.id;
        break;
      }
      case 'pull-fig': {
        const r = SN.rollFigurine(S, v, emit);
        if (!r.ok) { UI.toast(r.error); break; }
        UI.lastPull = {
          rarity: 'UR', ico: r.fig.ico, title: r.fig.name,
          sub: r.isNew ? `新解锁 UR 手办！光环：${r.fig.auraText}` : `重复转化：+${r.refundStar} 星屑、+${r.refundCoins} 金币`,
          jump: r.isNew ? 'build_fig' : false,
        };
        break;
      }
      case 'retire': {
        const id = +b.dataset.id;
        if (UI.confirmRetire !== id) { UI.confirmRetire = id; setTimeout(() => { if (UI.confirmRetire === id) { UI.confirmRetire = null; UI.dirty = true; } }, 4000); }
        else {
          UI.confirmRetire = null;
          const r = SN.retireDango(S, id);
          UI.toast(r.ok ? `${r.name} 去星海休息了，留下 +${r.star} 星屑` : r.error);
        }
        break;
      }
      case 'cat': UI.cat = v; UI.placing = null; UI.ghost = null; break;
      case 'pick': UI.placing = { t: b.dataset.t, k: b.dataset.k }; UI.sel = null; break;
      case 'cancelplace': UI.placing = null; UI.ghost = null; break;
      case 'snap': S.settings.snap = v === '1'; break;
      case 'lay-copy':
        SN.Bridge.cmd('clip_set', { text: SN.layoutExport(S) }).then((r) => UI.toast(r ? '布局已复制到剪贴板' : '复制失败（需要在 NEKO 里运行）'));
        break;
      case 'lay-paste':
        SN.Bridge.cmd('clip_get').then((r) => {
          if (!r || typeof r.text !== 'string') return UI.toast('读不到剪贴板');
          let res;
          try { res = SN.layoutImport(S, r.text); } catch (e) { res = { ok: false, error: '导入出错，已取消（原布局未改动）' }; }
          UI.toast(res.ok ? `已导入布局（${res.count} 个物件${res.skipped ? '，跳过 ' + res.skipped + ' 个放不下的' : ''}）` : res.error);
          if (res.ok) R.resize();
          UI.dirty = true; SN.markDirty && SN.markDirty();
        });
        break;
      case 'lay-undo': if (SN.layoutUndo(S)) { R.resize(); UI.toast('已撤销导入'); } else UI.toast('没有可撤销的导入'); break;
      case 'neko-mode': S.settings.neko = Object.assign({}, SN.Neko.cfg(S), { mode: v }); UI.toast(`猫娘联动：${SN.Neko.MODES[v]}`); break;
      case 'neko-night': S.settings.neko = Object.assign({}, SN.Neko.cfg(S), { night: v === '1' }); break;
      case 'neko-test':
        SN.Neko.test(S).then((r) => UI.toast(!r ? '没连上 NEKO（只有在 NEKO 里运行才能说话）' : r.status === 'spoken' ? '猫娘说话了～' : r.status === 'off' ? '联动现在是关闭状态' : `没说成：${r.status}${r.reason ? '（' + r.reason + '）' : ''}`));
        break;
      case 'theme': UI.applyTheme(v); UI.toast(`界面主题：${SN.THEMES[v].name}`); break;
      case 'winal': S.settings.win = SN.sanitizeWin(Object.assign({}, S.settings.win, { al: v })); UI.applyAppearance(); break;
      case 'lay-reset':
        if (!UI.confirmReset) { UI.confirmReset = true; setTimeout(() => { UI.confirmReset = false; UI.dirty = true; }, 4000); }
        else { SN.resetLayout(S); R.resize(); UI.confirmReset = false; UI.toast('已恢复默认布局'); }
        break;
      case 'hide': SN.Bridge.cmd('hide'); break;
      case 'save': SN.saveNow && SN.saveNow(); UI.toast('已存档'); break;
      case 'quit': SN.saveNow && SN.saveNow(); SN.Bridge.cmd('quit'); break;
    }
    UI.dirty = true;
    SN.markDirty && SN.markDirty();
  }

  // ------------------------------------------------------------ 选中物件的工具条
  function onToolbarClick(e) {
    const b = e.target.closest('[data-tb]'); if (!b) return;
    const it = UI.sel != null ? SN.item(S, UI.sel) : null;
    if (!it) return;
    if (b.dataset.tb === 'skin') { SN.nextSkin(it); if (!SN.canPlace(S, it)) { SN.nextSkin(it); } UI.toast(`换成 ${SN.CATALOG[it.t][it.k].name}`); }
    else if (b.dataset.tb === 'del') {
      const name = SN.CATALOG[it.t][it.k].name;
      SN.remove(S, it.id); UI.sel = null; UI.toast(`拆除了 ${name}（返还一半）`);
      R.resize();
    } else if (b.dataset.tb === 'ok') UI.sel = null;
    UI.dirty = true; SN.markDirty && SN.markDirty();
  }

  UI.updateToolbar = function () {
    const tb = $('#toolbar');
    const it = UI.building && !UI.drag && UI.sel != null ? SN.item(S, UI.sel) : null;
    if (!it) { tb.hidden = true; return; }
    const multi = it.t !== 'figurine' && Object.keys(SN.CATALOG[it.t]).length > 1;
    const html = (multi ? '<button data-tb="skin">换皮肤</button>' : '') + `<button data-tb="del">${it.t === 'figurine' ? '收起' : '拆除'}</button><button data-tb="ok">完成</button>`;
    if (tb._h !== html) { tb.innerHTML = html; tb._h = html; }
    tb.hidden = false;
    const r = R.itemRect(it);
    const p0 = R.toScreen((r.x0 + r.x1) / 2, r.y0);
    const w = tb.getBoundingClientRect().width || 150;
    const x = Math.max(4, Math.min(R.VW - SN.TAB_W - w - 4, p0.x - w / 2));
    const y = Math.max(4, p0.y - 40 * (UI.scale || 1));
    tb.style.left = x + 'px'; tb.style.top = y + 'px';
  };

  // ------------------------------------------------------------ 鼠标交互
  const snap = (v) => (S.settings.snap ? Math.round(v / SN.GRID) * SN.GRID : v);

  function hitDango(x, y) {
    const ds = S.dangos.filter((d) => !d.inHouse).sort((a, b) => b.y - a.y);
    for (const d of ds) { const r = R.dangoRect(d); if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return d; }
    return null;
  }
  function hitHouse(x, y) {
    const hs = S.items.filter((i) => i.t === 'house').sort((a, b) => b.y - a.y);
    for (const it of hs) { const r = R.itemRect(it); if (x >= r.x0 + 10 && x <= r.x1 - 10 && y >= r.y0 + 12 && y <= r.y1) return it; }
    return null;
  }
  function hitPlot(x, y) {
    const ps = SN.plots(S).sort((a, b) => b.y - a.y);
    for (const it of ps) {
      const r = R.itemRect(it);
      if (x >= r.x0 + 8 && x <= r.x1 - 8 && y >= r.y0 - (it.crop ? 32 : 0) && y <= r.y1) return it;
    }
    return null;
  }
  function hitFigurine(x, y) {
    const fs = S.items.filter((i) => i.t === 'figurine').sort((a, b) => b.y - a.y);
    for (const it of fs) { const r = R.itemRect(it); if (x >= r.x0 + 4 && x <= r.x1 - 4 && y >= r.y0 + 4 && y <= r.y1) return it; }
    return null;
  }
  function hitPond(x, y) {
    const ps = S.items.filter(SN.isPond).sort((a, b) => b.y - a.y);
    for (const it of ps) { const r = R.itemRect(it); if (x >= r.x0 + 4 && x <= r.x1 - 4 && y >= r.y0 + 8 && y <= r.y1) return it; }
    return null;
  }
  function hitItem(x, y) {
    const all = S.items.slice().sort((a, b) => b.y - a.y);   // 脚底越靠下越在前面
    for (const it of all) {
      const r = R.itemRect(it);
      const inset = it.t === 'plot' ? 6 : 0;
      if (x >= r.x0 + inset && x <= r.x1 - inset && y >= r.y0 + inset && y <= r.y1) return it;
    }
    return null;
  }
  function anchorFromPointer(t, k, px, py) {
    const a = G.ATLAS[t === 'plot' ? `plot_${k}_dry` : t === 'house' ? `house_${k}` : t === 'figurine' ? k : `decor_${k}`] || { h: 40 };
    return { x: px, y: py + (t === 'plot' ? a.h * 0.45 : t === 'house' ? 30 : 8) };
  }

  function onMove(e) {
    const wp = R.toWorld(e.clientX, e.clientY);
    const x = wp.x, y = wp.y;
    UI.mouse = { x, y };
    if (UI.building) {
      if (UI.drag) {
        const it = SN.item(S, UI.drag.id);
        if (!it) return;
        if (!UI.drag.moved && Math.hypot(x - UI.drag.sx, y - UI.drag.sy) > 4) UI.drag.moved = true;
        if (UI.drag.moved) {
          it.x = snap(x - UI.drag.ox); it.y = snap(y - UI.drag.oy);
          SN.clampItem(S, it);
          UI.dragBad = SN.canPlace(S, it) ? null : { id: it.id };
        }
      } else if (UI.placing) {
        const p = anchorFromPointer(UI.placing.t, UI.placing.k, x, y);
        const g = { id: -1, t: UI.placing.t, k: UI.placing.k, x: snap(p.x), y: snap(p.y), crop: null, water: 0 };
        SN.clampItem(S, g);
        g.ok = SN.canPlace(S, g) && S.coins >= SN.itemCost(S, g.t, g.k);
        UI.ghost = g;
      }
      R.canvas.style.cursor = UI.placing ? 'copy' : (hitItem(x, y) ? 'grab' : 'default');
      return;
    }
    const pr = UI.press;
    if (pr) {
      const emit = UI.emit || (() => {});
      if (!pr.started && Math.hypot(x - pr.x0, y - pr.y0) > 5) { pr.started = true; SN.grab(S, pr.d, x, y, performance.now(), emit); }
      else if (pr.started) SN.dragTo(S, pr.d, x, y, performance.now());
      R.canvas.style.cursor = 'grabbing';
      return;
    }
    const d = hitDango(x, y);
    const p = d ? null : (hitFigurine(x, y) || hitPond(x, y) || hitPlot(x, y) || hitHouse(x, y));
    UI.hoverPlot = p && p.t === 'plot' ? p.id : null;
    R.canvas.style.cursor = d ? 'grab' : p ? 'pointer' : 'default';
  }

  function onDown(e) {
    if (e.button !== 0) return;
    const wp = R.toWorld(e.clientX, e.clientY);
    const x = wp.x, y = wp.y;
    const emit = UI.emit || (() => {});
    if (UI.building) {
      if (UI.placing && UI.ghost) {
        const g = UI.ghost;
        const it = SN.place(S, g.t, g.k, g.x, g.y);
        if (it) { UI.toast(`放置了 ${SN.CATALOG[g.t][g.k].name}`); SN.markDirty && SN.markDirty(); UI.dirty = true; emit({ type: 'built', t: g.t, k: g.k, item: it }); }
        else UI.toast(S.coins < SN.itemCost(S, g.t, g.k) ? '金币不够啦' : '这里放不下哦');
        return;
      }
      const it = hitItem(x, y);
      if (it) {
        UI.sel = it.id;
        UI.drag = { id: it.id, ox: x - it.x, oy: y - it.y, sx: x, sy: y, moved: false, from: { x: it.x, y: it.y } };
        R.canvas.setPointerCapture && R.canvas.setPointerCapture(e.pointerId);
      } else UI.sel = null;
      return;
    }
    const d = hitDango(x, y);
    if (d) {            // 先记下「按下」；松手没动 = 摸摸；拖动超过几像素 = 拎起来
      UI.press = { d, x0: x, y0: y, started: false };
      R.canvas.setPointerCapture && R.canvas.setPointerCapture(e.pointerId);
      return;
    }
    const fg = hitFigurine(x, y);
    if (fg) {
      SN.pokeFigurine(S, fg, emit);
      return;
    }
    const pd = hitPond(x, y);
    if (pd) {
      if (!SN.act.pondClick(S, pd, emit)) UI.toast('钓手正在钓鱼，不要打扰它～');
      return;
    }
    const p = hitPlot(x, y);
    if (p) {
      const ok = SN.act.click(S, p, emit);
      if (!ok && !p.crop) UI.toast('金币不够买种子啦');
      return;
    }
    const h = hitHouse(x, y);
    if (h) UI.openRoom();
  }

  function onUp() {
    const pr = UI.press;
    if (pr) {
      const emit = UI.emit || (() => {});
      UI.press = null;
      if (pr.started) SN.letGo(S, pr.d, emit); else SN.pet(S, pr.d, emit);
      R.canvas.style.cursor = 'default';
      SN.markDirty && SN.markDirty();
      return;
    }
    const dr = UI.drag;
    if (!dr) return;
    const it = SN.item(S, dr.id);
    if (it && dr.moved) {
      if (!SN.canPlace(S, it)) { it.x = dr.from.x; it.y = dr.from.y; UI.toast('这里放不下，已放回原位'); }
      else SN.markDirty && SN.markDirty();
    }
    UI.drag = null; UI.dragBad = null;
  }

  function onContext(e) {
    e.preventDefault();
    const emit = UI.emit || (() => {});
    if (UI.building) { UI.placing = null; UI.ghost = null; UI.sel = null; UI.dirty = true; return; }
    const wp = R.toWorld(e.clientX, e.clientY);
    const p = hitPlot(wp.x, wp.y);
    if (p) {
      if (!SN.act.fert(S, p, emit)) UI.toast(S.fertStock <= 0 ? '没有肥料了（种植页可以买）' : '这块田现在不需要施肥');
    }
  }

  // ------------------------------------------------------------ 小屋室内弹窗 & 厨房 / 家具 DIY
  UI.openRoom = function (tab) {
    UI.roomOpen = true;
    if (tab) UI.roomTab = tab;
    UI.roomDirty = true;
    $('#room-modal').hidden = false;
    UI.renderRoomPanel();
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
    if (UI.emit) UI.emit({ type: 'open_room' });
  };
  UI.closeRoom = function () {
    UI.roomOpen = false; UI.roomEdit = false; UI.roomDrag = null; UI.roomSel = null;
    $('#room-modal').hidden = true;
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };

  function roomCoords(e) {
    const cv = $('#room-cv'), r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / (r.width || 1)) * SN.ROOM_W, y: ((e.clientY - r.top) / (r.height || 1)) * SN.ROOM_H };
  }
  function hitRoomFurn(x, y) {
    const items = (S.room && S.room.items) ? S.room.items.slice().sort((a, b) => b.y - a.y) : [];
    for (const it of items) { const r = R.furnRect(it); if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return it; }
    return null;
  }
  function hitRoomDango(x, y) {
    const ds = S.dangos.filter((d) => d.inHouse).sort((a, b) => b.ry - a.ry);
    for (const d of ds) { if (Math.abs(x - d.rx) <= 24 && y >= d.ry - 48 && y <= d.ry + 6) return d; }
    return null;
  }

  function initRoomEvents() {
    $('#room-close-btn').addEventListener('click', UI.closeRoom);
    $('#room-edit-btn').addEventListener('click', () => {
      UI.roomEdit = !UI.roomEdit; UI.roomSel = null; UI.roomDrag = null; UI.roomDirty = true;
      UI.renderRoomPanel();
    });
    $('#room-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-rtab]'); if (!b) return;
      UI.roomTab = b.dataset.rtab; UI.roomDirty = true; UI.renderRoomPanel();
    });
    $('#room-pane').addEventListener('click', onRoomPaneClick);
    $('#room-modal').addEventListener('pointerdown', () => { UI.roomHolding = true; });
    addEventListener('pointerup', () => { UI.roomHolding = false; });
    const rcv = $('#room-cv');
    rcv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const pt = roomCoords(e), emit = UI.emit || (() => {});
      if (UI.roomEdit) {
        const f = hitRoomFurn(pt.x, pt.y);
        if (f) { UI.roomSel = f.id; UI.roomDrag = { id: f.id, ox: pt.x - f.x, oy: pt.y - f.y }; rcv.setPointerCapture && rcv.setPointerCapture(e.pointerId); }
        else UI.roomSel = null;
        UI.roomDirty = true; return;
      }
      const d = hitRoomDango(pt.x, pt.y);
      if (d) { SN.pet(S, d, emit); UI.roomDirty = true; SN.markDirty && SN.markDirty(); }
    });
    rcv.addEventListener('pointermove', (e) => {
      const pt = roomCoords(e);
      if (UI.roomEdit && UI.roomDrag) {
        SN.roomMove(S, UI.roomDrag.id, Math.round((pt.x - UI.roomDrag.ox) / 4) * 4, Math.round((pt.y - UI.roomDrag.oy) / 4) * 4);
        SN.markDirty && SN.markDirty(); rcv.style.cursor = 'grabbing'; return;
      }
      rcv.style.cursor = UI.roomEdit ? (hitRoomFurn(pt.x, pt.y) ? 'grab' : 'default') : (hitRoomDango(pt.x, pt.y) ? 'pointer' : 'default');
    });
    const endRoomDrag = () => { UI.roomDrag = null; };
    rcv.addEventListener('pointerup', endRoomDrag);
    rcv.addEventListener('pointercancel', endRoomDrag);
    rcv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!UI.roomEdit) return;
      const pt = roomCoords(e), f = hitRoomFurn(pt.x, pt.y);
      if (f) {
        const res = SN.roomRemove(S, f.id);
        if (res.ok) { UI.toast(`收起了 ${res.name}（返还 ${res.refund} 金币）`); UI.roomSel = null; UI.roomDirty = true; UI.dirty = true; SN.markDirty && SN.markDirty(); }
      }
    });
  }

  function pickFeedTarget() {
    if (UI.feedTarget && UI.feedTarget !== 'tired') {
      const d = S.dangos.find((x) => x.id === +UI.feedTarget);
      if (d) return d;
    }
    return S.dangos.slice().sort((a, b) => (a.stamina ?? 100) - (b.stamina ?? 100))[0];
  }

  function onRoomPaneClick(e) {
    const b = e.target.closest('[data-ract]'); if (!b) return;
    const a = b.dataset.ract, v = b.dataset.v, emit = UI.emit || (() => {});
    switch (a) {
      case 'home-all': for (const d of S.dangos) SN.sendHome(S, d, emit, true); UI.toast('把团灵们都叫回屋歇会儿啦～'); break;
      case 'out-all': for (const d of S.dangos) if (d.inHouse) SN.leaveHouse(S, d, emit); UI.toast('大家精神满满出门干活啦！'); break;
      case 'go-home': { const d = S.dangos.find((x) => x.id === +v); if (d) SN.sendHome(S, d, emit, true); break; }
      case 'go-out': { const d = S.dangos.find((x) => x.id === +v); if (d) SN.leaveHouse(S, d, emit); break; }
      case 'rpet': { const d = S.dangos.find((x) => x.id === +v); if (d) SN.pet(S, d, emit); break; }
      case 'qfeed': {
        const dishId = SN.DISH_ORDER.find((k) => (S.dishes && S.dishes[k]) > 0);
        if (!dishId) { UI.roomTab = 'kitchen'; UI.toast('还没有现成的料理，来厨房做一份吧～'); break; }
        const r = SN.feed(S, +v, dishId, emit);
        if (r.ok) UI.toast(`给 ${r.dango.name} 喂了 ${r.dish.name}！`);
        break;
      }
      case 'ftgt': UI.feedTarget = v; break;
      case 'cook': {
        const r = SN.cook(S, b.dataset.id, v === 'coins', emit);
        UI.toast(r.ok ? `做好了一份「${r.dish.name}」！` : r.error);
        break;
      }
      case 'feed': {
        const tgt = pickFeedTarget();
        if (!tgt) break;
        const r = SN.feed(S, tgt.id, b.dataset.id, emit);
        UI.toast(r.ok ? `${tgt.name} 吃掉了「${r.dish.name}」！活力满满～` : r.error);
        break;
      }
      case 'buy-furn': {
        const r = SN.roomPlace(S, b.dataset.id, null, null, emit);
        if (r.ok) { UI.roomEdit = true; UI.roomSel = r.item.id; UI.toast(`放入了「${SN.FURN[b.dataset.id].name}」，可以拖动摆放位置～`); }
        else UI.toast(r.error);
        break;
      }
      case 'rm-furn': {
        const r = SN.roomRemove(S, +v);
        if (r.ok) { UI.roomSel = null; UI.toast(`收起了 ${r.name}（返还 ${r.refund} 金币）`); }
        break;
      }
    }
    UI.roomDirty = true; UI.dirty = true; SN.markDirty && SN.markDirty();
  }

  UI.renderRoomPanel = function () {
    if (!UI.roomOpen) return;
    const hItem = SN.house(S);
    const rs = SN.roomStats(S);
    $('#room-title').textContent = `🏠 ${hItem ? SN.CATALOG.house[hItem.k].name : '星屑小屋'}`;
    $('#room-stat').textContent = `${rs.grade} · 舒适 ${rs.comfort} · 体力×${rs.stamMul} · 心情×${rs.moodMul}`;
    const eb = $('#room-edit-btn');
    eb.textContent = UI.roomEdit ? '✓ 完成摆放' : '✎ 摆家具';
    eb.classList.toggle('on', UI.roomEdit);
    const rt = UI.roomTab || 'inside';
    $('#room-tabs').innerHTML = `<div class="seg wide">${[['inside', '屋里'], ['kitchen', '厨房'], ['furn', '家具']].map(([k, n]) => `<button class="${rt === k ? 'on' : ''}" data-rtab="${k}">${n}</button>`).join('')}</div>`;
    let h = '';
    if (rt === 'inside') {
      const inN = S.dangos.filter((d) => d.inHouse).length;
      h += `<div class="btns"><button class="btn sm" data-ract="home-all">🛏️ 全体回屋睡</button><button class="btn sm" data-ract="out-all">☀️ 叫醒出门</button></div>`;
      h += `<div class="hint">屋内 ${inN}/${S.dangos.length} 只 · 料理效果 ×${rs.foodMul}。点左侧屋里团灵可摸摸！</div>`;
      for (const d of S.dangos) {
        h += `<div class="rcard">${ico(dangoThumb(d), 'ico m')}<div class="ri"><div class="nm">${d.name} <small>${d.inHouse ? '屋里' : '草地'}</small></div>${miniBars(d)}` +
          `<div class="rbtns">${d.inHouse ? `<button class="btn sm" data-ract="go-out" data-v="${d.id}">出门</button>` : `<button class="btn sm" data-ract="go-home" data-v="${d.id}">回家</button>`}` +
          `<button class="btn sm" data-ract="rpet" data-v="${d.id}">摸摸</button><button class="btn sm" data-ract="qfeed" data-v="${d.id}">喂食</button></div></div></div>`;
      }
    } else if (rt === 'kitchen') {
      const p = S.pantry || {};
      h += '<div class="pantry">' + Object.keys(SN.ING_NAME).map((k) => `<span class="pchip">${ico(SN.ING_ICO[k], 'ico xs')}${p[k] || 0}</span>`).join('') + '</div>';
      const curT = UI.feedTarget || 'tired';
      h += `<div class="dpick"><button class="dchip ${curT === 'tired' ? 'on' : ''}" data-ract="ftgt" data-v="tired">最累的</button>` +
        S.dangos.slice(0, 6).map((d) => `<button class="dchip ${String(curT) === String(d.id) ? 'on' : ''}" data-ract="ftgt" data-v="${d.id}">${d.name}</button>`).join('') + '</div>';
      for (const id of SN.DISH_ORDER) {
        const def = SN.DISHES[id], stock = (S.dishes && S.dishes[id]) || 0;
        const canIng = SN.canCook(S, id, false), canCoin = SN.canCook(S, id, true);
        const ingStr = Object.entries(def.ing).map(([k, n]) => `${SN.ING_NAME[k]}×${n}`).join(' + ');
        h += `<div class="rcard">${ico(def.ico, 'ico l')}<div class="ri"><div class="nm">${rarTag(def.rarity)} ${def.name} <small>存 ${stock}</small></div>` +
          `<div class="sub">${def.desc}</div><div class="sub">材料：${ingStr}</div>` +
          `<div class="rbtns"><button class="btn sm ${canIng ? '' : 'dim'}" data-ract="cook" data-id="${id}" data-v="ing">制作</button>` +
          `<button class="btn sm ${canCoin ? '' : 'dim'}" data-ract="cook" data-id="${id}" data-v="coins">🪙${def.buyCoins}</button>` +
          `<button class="btn sm ${stock > 0 ? '' : 'dim'}" data-ract="feed" data-id="${id}">喂一份</button></div></div></div>`;
      }
    } else {
      h += '<div class="hint">点「放入」直接买进屋里；开启左上「摆家具」可拖动位置，右键家具收起（返一半金币）。</div>';
      if (UI.roomSel != null) {
        const selIt = S.room && S.room.items.find((o) => o.id === UI.roomSel);
        if (selIt) h += `<div class="row"><span>已选中：<b>${SN.FURN[selIt.k].name}</b></span><button class="btn sm warn" data-ract="rm-furn" data-v="${selIt.id}">收起家具</button></div>`;
      }
      for (const k of SN.FURN_ORDER) {
        const f = SN.FURN[k], ownN = (S.room && S.room.items.filter((o) => o.k === k).length) || 0;
        h += `<div class="rcard">${ico(f.ico, 'ico l')}<div class="ri"><div class="nm">${rarTag(f.rarity)} ${f.name} ${ownN ? `<small>×${ownN}</small>` : ''}</div>` +
          `<div class="sub">${f.desc}</div><div class="rbtns"><button class="btn sm ${S.coins >= f.cost ? '' : 'dim'}" data-ract="buy-furn" data-id="${k}">🪙${f.cost} 放入</button></div></div></div>`;
      }
    }
    const pane = $('#room-pane'), top = pane.scrollTop;
    pane.innerHTML = h; pane.scrollTop = top;
    UI.roomDirty = false;
  };

  // ------------------------------------------------------------ 猫耳小电视遥控栏
  function syncTvBar() {
    const cfg = (S && S.settings && S.settings.tv) || { size: 'm', al: 'center', lift: 212 };
    document.querySelectorAll('#tv-sz [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === cfg.size));
    document.querySelectorAll('#tv-al [data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === cfg.al));
    const btn = $('#hud-tv');
    if (btn) btn.classList.toggle('on', !!(S && S.tv && S.tv.open));
  }

  function tvPayload() {
    const cfg = (S.settings.tv = Object.assign({ size: 'm', al: 'center', lift: 212 }, S.settings.tv || {}));
    return Object.assign({}, cfg, { theme: S.settings.theme || 'sky' });
  }

  function openTv(url) {
    const bar = $('#tv-bar');
    bar.hidden = false;
    SN.setTvOpen(S, true, UI.emit);
    syncTvBar();
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
    if (!SN.Bridge || !SN.Bridge.ok) { UI.toast('已打开小电视遥控条（在 NEKO 里会自动弹出 B 站小窗）'); return; }
    SN.Bridge.cmd('tv_open', { url: url || null, cfg: tvPayload() }).then((r) => {
      if (r && r.ok === false && r.error) UI.toast(r.error);
      else UI.toast('猫耳小电视开启啦～扫码登录即可看高清和账号推荐！');
    });
  }

  function initTvEvents() {
    const hb = $('#hud-tv'), bar = $('#tv-bar'), inp = $('#tv-url');
    if (!hb || !bar) return;
    hb.addEventListener('click', () => {
      if (S.tv && S.tv.open) {
        bar.hidden = !bar.hidden;
        if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
      } else openTv();
    });
    if (inp) inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') bar.querySelector('[data-tv="go"]').click();
    });
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tv]'); if (!b) return;
      const a = b.dataset.tv, v = b.dataset.v;
      if (a === 'hidebar') { bar.hidden = true; if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40); return; }
      if (a === 'close') {
        bar.hidden = true; SN.setTvOpen(S, false); syncTvBar();
        if (SN.Bridge && SN.Bridge.ok) SN.Bridge.cmd('tv_close');
        if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
        UI.toast('小电视已关闭'); return;
      }
      if (a === 'gather') {
        const n = SN.gatherWatch(S);
        UI.toast(n ? `叫来了 ${n} 只团灵排排坐看电视！` : '草地上暂时没有空闲团灵（屋里的可以叫出来哦）');
        return;
      }
      if (a === 'paste') {
        if (!SN.Bridge || !SN.Bridge.ok) { UI.toast('请在 NEKO 里使用剪贴板粘贴'); return; }
        SN.Bridge.cmd('clip_get').then((r) => {
          const txt = (r && r.text || '').trim();
          if (!txt) return UI.toast('剪贴板是空的，先复制一个 B 站链接或 BV 号吧');
          if (inp) inp.value = txt;
          SN.Bridge.cmd('tv_nav', { url: txt }).then((res) => {
            if (res && res.ok === false) UI.toast(res.error || '跳转失败');
            else { SN.setTvOpen(S, true); syncTvBar(); UI.toast('小电视正在跳转～'); }
          });
        });
        return;
      }
      if (a === 'go') {
        const txt = (inp && inp.value || '').trim();
        if (!txt) return openTv('home');
        if (!SN.Bridge || !SN.Bridge.ok) return UI.toast('已输入链接（需在 NEKO 里播放）');
        SN.Bridge.cmd('tv_nav', { url: txt }).then((res) => {
          if (res && res.ok === false) UI.toast(res.error || '请输入 B 站链接或 BV 号');
          else { SN.setTvOpen(S, true); syncTvBar(); UI.toast('小电视正在跳转～'); }
        });
        return;
      }
      if (a === 'home') { if (SN.Bridge && SN.Bridge.ok) SN.Bridge.cmd('tv_nav', { url: 'home' }); return; }
      if (a === 'login') { if (SN.Bridge && SN.Bridge.ok) SN.Bridge.cmd('tv_nav', { url: 'login' }); UI.toast('已打开 B 站登录页，扫码即可登录～'); return; }
      if (a === 'mode') {
        if (SN.Bridge && SN.Bridge.ok) SN.Bridge.cmd('tv_mode', {}).then((r) => {
          const mb = $('#tv-mode-btn');
          if (mb && r) { mb.classList.toggle('on', !!r.player_mode); mb.textContent = r.player_mode ? '🎬 纯净播放' : '📋 选推荐中'; }
        });
        return;
      }
      if (a === 'back') { if (SN.Bridge && SN.Bridge.ok) SN.Bridge.cmd('tv_back'); return; }
      if (a === 'size' || a === 'al' || a === 'up' || a === 'dn') {
        const cfg = (S.settings.tv = Object.assign({ size: 'm', al: 'center', lift: 212 }, S.settings.tv || {}));
        if (a === 'size') cfg.size = v;
        if (a === 'al') cfg.al = v;
        if (a === 'up') cfg.lift = Math.min(420, (cfg.lift || 185) + 40);
        if (a === 'dn') cfg.lift = Math.max(40, (cfg.lift || 185) - 40);
        if (S.tv && S.tv.open) S.tv.x = SN.tvAnchorX(S);
        syncTvBar(); SN.markDirty && SN.markDirty();
        if (SN.Bridge && SN.Bridge.ok) SN.Bridge.cmd('tv_cfg', { cfg: tvPayload() });
      }
    });
  }

  // ------------------------------------------------------------ 每帧
  UI.frame = function (t) {
    UI.updateHud();
    UI.updateToolbar();
    if (UI.dirty) UI.renderPanel();
    if (UI.roomOpen) {
      R.drawRoom($('#room-cv'), S, UI);
      if (UI.roomDirty || (!UI.roomHolding && ((t * 1.2) | 0) !== UI._rlt)) { UI._rlt = (t * 1.2) | 0; UI.renderRoomPanel(); }
    }
    // 团灵状态文字轻量刷新
    if (S.settings.tab === 'dango' && !$('#panel').hidden && ((t * 2) | 0) !== UI._lt) {
      UI._lt = (t * 2) | 0;
      for (const d of S.dangos) { const el = document.querySelector(`[data-st="${d.id}"]`); if (el) el.textContent = `${dangoStatus(d)} · 完成 ${d.done}`; }
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
