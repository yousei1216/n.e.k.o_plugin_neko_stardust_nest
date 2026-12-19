/* ui.js — 右侧面板（种植 / 团灵 / 建造 / 图鉴 / 设置）、鼠标交互、建造模式。 */
(function (G) {
  'use strict';
  const SN = (G.SN = G.SN || {});
  const R = SN.R;
  const UI = (SN.UI = {
    building: false, placing: null, ghost: null, sel: null, drag: null, dragBad: null,
    hoverPlot: null, cat: 'plot', dirty: true, mouse: { x: 0, y: 0 }, confirmReset: false,
    dangoSub: 'list', farmSub: 'crop', dressId: null, gearSlot: 'all', lastPull: null, confirmRetire: null,
    roomOpen: false, roomTab: 'inside', roomEdit: false, roomSel: null, roomDrag: null, roomDirty: true, feedTarget: 'tired',
    roomHouseId: null, roomFurnSet: 'all', decorTheme: 'all',
    aquaOpen: false, merchOpen: false, memOpen: false, memDeck: null, memLock: false,
    weatherPopOpen: false, photoOpen: false, photoSky: 'day', photoData: null,
  });
  const $ = (s) => document.querySelector(s);
  const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(Math.floor(n)));
  const ico = (k, cls) => `<img class="${cls || 'ico'}" src="assets/img/${k}.png?v=182" draggable="false" alt="">`;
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
    const hx = $('#hud-exp');
    if (hx) hx.addEventListener('click', () => {
      if (S.settings.open && S.settings.tab === 'farm' && UI.farmSub === 'exp') { S.settings.open = false; }
      else { S.settings.open = true; UI.farmSub = 'exp'; UI.setTab('farm'); }
      UI.layout(); UI.dirty = true;
      if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
    });
    const hd = $('#hud-daily');
    if (hd) hd.addEventListener('click', () => {
      if (S.settings.open && S.settings.tab === 'farm' && UI.farmSub === 'daily') { S.settings.open = false; }
      else { S.settings.open = true; UI.farmSub = 'daily'; UI.setTab('farm'); }
      UI.layout(); UI.dirty = true;
      if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
    });
    const ha = $('#hud-aqua');
    if (ha) ha.addEventListener('click', () => (UI.aquaOpen ? UI.closeAqua() : UI.openAqua()));
    const hm = $('#hud-merch');
    if (hm) hm.addEventListener('click', () => {
      if (UI.merchOpen) UI.closeMerch();
      else if (SN.merchantActive && SN.merchantActive(S)) UI.openMerch();
      else { S.settings.open = true; UI.farmSub = 'arcade'; UI.setTab('farm'); UI.layout(); UI.dirty = true; }
    });
    const he = $('#hud-env');
    if (he) he.addEventListener('click', () => (UI.weatherPopOpen ? UI.closeWeatherPop() : UI.openWeatherPop()));
    const hp = $('#hud-photo');
    if (hp) hp.addEventListener('click', () => (UI.photoOpen ? UI.closePhoto() : UI.openPhoto()));
    const hz = $('#hud-zen'), ze = $('#zen-exit');
    if (hz) hz.addEventListener('click', () => UI.setZen(!S.settings.zen));
    if (ze) ze.addEventListener('click', () => UI.setZen(false));
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (S && S.settings && S.settings.zen) UI.setZen(false);
        else if (UI.weatherPopOpen) UI.closeWeatherPop();
        else if (UI.photoOpen) UI.closePhoto();
      }
    });
    initTvEvents();
    $('#panel').addEventListener('click', onPanelClick);
    // 滑块：窗口尺寸拖动时只更新数字，松手才调 Win32 窗口；场景缩放实时预览！
    $('#panel').addEventListener('input', (e) => {
      const ambVol = e.target.closest('[data-ambvol]');
      if (ambVol) {
        S.settings.ambientVol = Math.max(0, Math.min(100, +ambVol.value));
        const lbl = document.getElementById('v-ambvol'); if (lbl) lbl.textContent = S.settings.ambientVol + '%';
        if (SN.SFX && SN.SFX.syncAmbient) SN.SFX.syncAmbient(S, SN.resolveEnv(S));
        SN.markDirty && SN.markDirty();
        return;
      }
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
    initExtraModals();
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
    UI.applyZen();
    UI.applyScale();
  };

  UI.setZen = function (on) {
    S.settings.zen = !!on;
    if (on) {
      UI.closeRoom && UI.closeRoom(); UI.closeAqua && UI.closeAqua(); UI.closeMerch && UI.closeMerch();
      UI.closeMemory && UI.closeMemory(); UI.closeWeatherPop && UI.closeWeatherPop(); UI.closePhoto && UI.closePhoto();
      UI.building = false;
    }
    UI.applyZen();
    SN.markDirty && SN.markDirty();
    if (!on) UI.toast('已退出专注模式～');
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 50);
  };

  UI.applyZen = function () {
    const zen = !!(S && S.settings && S.settings.zen);
    const hw = $('#hud-wrap'), tabs = $('#tabs'), panel = $('#panel'), tvb = $('#tv-bar'), tst = $('#toasts'), ze = $('#zen-exit'), hz = $('#hud-zen');
    if (hw) hw.hidden = zen;
    if (tabs) tabs.hidden = zen;
    if (panel) panel.hidden = zen || !S.settings.open;
    if (tvb && zen) tvb.hidden = true;
    if (tst) tst.hidden = zen;
    if (ze) ze.hidden = !zen;
    if (hz) hz.classList.toggle('on', zen);
    if (!zen) UI.layout();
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
    const lead = S.dangos[0];
    const leadIco = lead ? ico(dangoThumb(lead), 'ico dg') : '';
    const leadName = lead ? lead.name : '团团';
    let rare = '';
    if (r.rare.length) {
      const nm = r.rare.slice(0, 3).map((e) => e.type === 'ur_crop' && e.def ? `UR ${e.def.name}` : `${(SN.VARIANTS[e.variant] || SN.VARIANTS.normal).name}${e.crop ? SN.CROPS[e.crop].name : SN.FISH[e.fish].name}`).join('、');
      rare = `<div class="rare">✦ 惊喜稀有收获：${nm}${r.rare.length > 3 ? ' 等 ' + r.rare.length + ' 个' : ''}</div>`;
    }
    let chips = `<span class="wchip">${ico('icon_carrot', 'ico xs')}收获 ×${r.harvested}</span>`;
    if (r.fished) chips += `<span class="wchip">${ico('icon_fish_star', 'ico xs')}钓鱼 ×${r.fished}</span>`;
    chips += `<span class="wchip">${ico('icon_coin', 'ico xs')}+${fmt(r.coins)}</span>`;
    if (r.stardust) chips += `<span class="wchip">${ico('icon_stardust', 'ico xs')}+${r.stardust}</span>`;
    $('#welcome').innerHTML =
      `<div class="whead">${leadIco}<div><div class="wtitle">${leadName}的值班小报告 ✦</div>` +
      `<div class="wsub">欢迎回来主人～你离开了 ${h}，我们都很乖哦！</div></div></div>` +
      `<div class="wchips">${chips}</div>${rare}` +
      `<div class="wfoot"><span>离线上限 ${SN.OFFLINE_CAP / 3600} 小时</span><span class="wbtn">收下啦 ✓</span></div>`;
    $('#welcome').hidden = false;
    setTimeout(() => { $('#welcome').hidden = true; }, 22000);
  };

  UI.applyTheme = function (theme) {
    const t = SN.THEMES && SN.THEMES[theme] ? theme : 'sky';
    if (S && S.settings) S.settings.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    if (SN.Bridge && SN.Bridge.ok) SN.Bridge.cmd('tv_theme', { theme: t });
  };

  // ------------------------------------------------------------ HUD
  UI.spawnHudDelta = function (text, isStar) {
    const box = $('#hud-deltas');
    if (!box) return;
    const el = document.createElement('span');
    el.className = 'hdelta' + (isStar ? ' star' : '');
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.remove(), 1280);
    while (box.children.length > 4) box.firstChild.remove();
    const h = $('#hud');
    if (h) { h.classList.remove('bump'); void h.offsetWidth; h.classList.add('bump'); }
  };

  UI.updateHud = function () {
    const h = $('#hud');
    const cNow = Math.floor(S.coins || 0), sNow = Math.floor(S.stardust || 0);
    if (UI._hudInit) {
      const dc = cNow - (UI._lastCoins || 0), ds = sNow - (UI._lastStar || 0);
      if (dc > 0 && Date.now() - (UI._lastDeltaAt || 0) > 220) { UI.spawnHudDelta(`+${fmt(dc)} 🪙`, false); UI._lastDeltaAt = Date.now(); }
      if (ds > 0) UI.spawnHudDelta(`+${fmt(ds)} ✦`, true);
    } else UI._hudInit = true;
    UI._lastCoins = cNow; UI._lastStar = sNow;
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
    const he = $('#hud-env');
    if (he && SN.resolveEnv) {
      const ev = SN.resolveEnv(S);
      const ic = ev.weather === 'snow' ? '❄️' : ev.weather === 'rain' ? '🌧️' : ev.weather === 'sakura' ? '🌸' : ev.time === 'night' ? '🌙' : ev.time === 'dusk' ? '🌇' : '☀️';
      if (he._ic !== ic) { he.textContent = ic; he._ic = ic; }
    }
    const hx = $('#hud-exp'), hxn = $('#hud-exp-n');
    if (hx) hx.classList.toggle('on', !!S.expedition);
    if (hxn) hxn.hidden = !SN.expeditionReady(S);
    const hdn = $('#hud-daily-n');
    if (hdn && SN.dailyBadgeCount) {
      const dc = SN.dailyBadgeCount(S);
      hdn.hidden = dc === 0;
      if (dc > 0 && hdn._n !== dc) { hdn.textContent = String(dc); hdn._n = dc; }
    }
    const haq = $('#hud-aqua'), haqn = $('#hud-aqua-n');
    if (haqn && S.aquarium) {
      const bn = S.aquarium.bubbles || 0;
      haqn.hidden = bn === 0;
      if (bn > 0 && haqn._n !== bn) { haqn.textContent = String(bn); haqn._n = bn; }
    }
    if (haq) haq.classList.toggle('on', !!UI.aquaOpen);
    const hmc = $('#hud-merch'), hmcn = $('#hud-merch-n');
    const mAct = !!(SN.merchantActive && SN.merchantActive(S));
    if (hmc) hmc.classList.toggle('on', mAct || !!UI.merchOpen);
    if (hmcn) hmcn.hidden = !mAct;
  };

  // ------------------------------------------------------------ 面板内容
  const card = (cls, inner, attrs) => `<div class="card ${cls || ''}" ${attrs || ''}>${inner}</div>`;
  const seg = (items, cur, act) => '<div class="seg">' + items.map(([v, n]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-v="${v}">${n}</button>`).join('') + '</div>';

  function tabFarm() {
    const sub = UI.farmSub || 'crop';
    const dCnt = SN.dailyBadgeCount ? SN.dailyBadgeCount(S) : 0;
    const fTabs = [['crop', '种田'], ['exp', '探险' + (SN.expeditionReady(S) ? '🎁' : '')], ['wish', '祈愿'], ['daily', '日常' + (dCnt ? `(${dCnt})` : '')], ['arcade', '奇遇']];
    let h = `<div class="seg wide">${fTabs.map(([v, n]) => `<button class="${sub === v ? 'on' : ''}" data-act="fsub" data-v="${v}">${n}</button>`).join('')}</div>`;
    if (sub === 'exp') return h + tabExpedition();
    if (sub === 'wish') return h + tabWish();
    if (sub === 'daily') return h + tabDaily();
    if (sub === 'arcade') return h + tabArcade();
    const st = S.settings;
    h += '<h3>手动种植</h3><div class="hint">点空田播种 · 点缺水的田浇水 · 点成熟的收菜 · 右键施肥 · 看到草地飞过灵蝶可随手点抓！</div><div class="cards">';
    for (const id of SN.CROP_ORDER) {
      const c = SN.CROPS[id];
      h += card(st.brush === id ? 'on' : '', `${ico(c.ico, 'ico l')}<div class="nm">${c.name}</div><div class="sub">${ico('icon_coin', 'ico xs')}${c.seed} → ${c.sell}</div><div class="sub">${c.grow}s</div>`, `data-act="brush" data-id="${id}"`);
    }
    h += '</div><h3>团灵自动化</h3>';
    h += `<div class="row" style="margin-bottom:4px"><span>自动播种</span><small>${st.autoSow && SN.CROPS[st.autoSow] ? SN.CROPS[st.autoSow].name : '已关闭'}</small></div>`;
    h += `<div class="dpick"><button class="dchip ${!st.autoSow ? 'on' : ''}" data-act="autosow" data-v="">关</button>` +
      SN.CROP_ORDER.map((i) => `<button class="dchip ${st.autoSow === i ? 'on' : ''}" data-act="autosow" data-v="${i}">${ico(SN.CROPS[i].ico, 'ico xs')}${SN.CROPS[i].name}</button>`).join('') + '</div>';
    h += `<div class="row"><span>自动施肥</span>${seg([[0, '关'], [1, '开']], st.autoFert ? 1 : 0, 'autofert')}</div>`;
    h += `<div class="row"><span>${ico('icon_fert', 'ico s')} 肥料库存 <b>${S.fertStock}</b></span><button class="btn" data-act="buyfert">买 5 袋 ${ico('icon_coin', 'ico xs')}${SN.FERT_PRICE}</button></div>`;
    h += '<div class="hint">施肥：生长 ×1.6，稀有变体概率 ×3。一株作物只能施一次。</div>';
    return h;
  }

  function tabExpedition() {
    const exp = S.expedition;
    const relics = Array.isArray(S.relics) ? S.relics : [];
    const bugsGot = Object.keys((S.stats && S.stats.bugs) || {}).length;
    let h = '';
    if (exp) {
      const rt = SN.EXPEDITIONS[exp.route];
      const now = Date.now(), ready = SN.expeditionReady(S, now);
      const total = Math.max(1, (exp.endAt - exp.startAt) / 1000);
      const left = Math.max(0, Math.ceil((exp.endAt - now) / 1000));
      const pct = ready ? 100 : Math.min(100, Math.max(2, Math.round(((total - left) / total) * 100)));
      const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
      h += `<div class="expbox"><div class="row" style="margin:0 0 4px">${ico('prop_balloon', 'ico m')}<div style="flex:1"><b>🎈 ${rt ? rt.name : '星海探险'}</b><div class="sub">小队：${(exp.names || []).join('、') || '团团'}</div></div>` +
        `<b id="exp-cd">${ready ? '已返航！' : `${mm}:${ss}`}</b></div>` +
        `<div class="expbar"><i id="exp-bar" style="width:${pct}%"></i></div>` +
        (ready ? `<button class="btn on" style="width:100%" data-act="exp-claim">🎁 领取探险宝藏！</button>` : `<div class="hint" style="margin:2px 0 0">离线也会照常计时返航，点天空里的猫耳热气球也能随时查看或收宝～</div>`) + `</div>`;
    }
    h += '<h3>星海热气球航线</h3><div class="hint">派出猫耳热气球挂机探险，带回金币、星屑、主题家具与秘境珍宝！</div>';
    for (const id of SN.EXPEDITION_ORDER) {
      const rt = SN.EXPEDITIONS[id];
      const mins = Math.round(rt.dur / 60);
      const can = !exp && S.dangos.length >= rt.need;
      h += `<div class="rcard">${ico(id === 'galaxy' ? 'prop_bottle' : id === 'aurora' ? 'furn_xmas_globe' : id === 'mushroom' ? 'furn_mush_lamp' : 'prop_balloon', 'ico m')}<div class="ri">` +
        `<div class="nm">${rt.name} <small>${mins} 分钟 · 需 ${rt.need} 只团灵</small></div>` +
        `<div class="sub">${rt.desc}</div>` +
        `<div class="sub">收益：🪙${rt.coins[0]}~${rt.coins[1]} · ✦${rt.star[0]}~${rt.star[1]}</div>` +
        `<div class="rbtns"><button class="btn sm ${can ? 'on' : 'dim'}" data-act="exp-start" data-id="${id}">${exp ? '探险中…' : '🎈 出发探险'}</button></div></div></div>`;
    }
    h += `<h3>秘境珍宝（${relics.length}/${SN.RELIC_ORDER.length} · 探险金币 +${relics.length * 4}%）</h3><div class="cards">`;
    for (const id of SN.RELIC_ORDER) {
      const rl = SN.RELICS[id], has = relics.includes(id);
      h += card(has ? 'on' : 'dim', `${rarTag(rl.rarity)}${ico(rl.route === 'galaxy' ? 'prop_bottle' : 'prop_chest', 'ico m')}<div class="nm">${has ? rl.name : '？？？'}</div><div class="sub">${SN.EXPEDITIONS[rl.route].name}</div>`, '');
    }
    h += `</div><h3>🦋 草地灵蝶捕虫（已发现 ${bugsGot}/${SN.BUG_ORDER.length} 种）</h3><div class="hint">草地偶尔会飞过 12 种四季天气联动灵蝶（飞雪易出雪晶蝶、小雨易出水滴蝶、樱风易出樱花蝶、星夜易出萤火女王与 UR 银河/星海灵虫），随手轻点即可捕获！</div>`;
    return h;
  }

  function tabWish() {
    let h = '<h3>✨ 星屑祈愿升级</h3><div class="hint">给溢出的金币一个温柔的长线去处～数值克制渐进，满级 Lv.10！</div>';
    for (const id of SN.UPGRADE_ORDER) {
      const u = SN.UPGRADES[id], lv = (S.upgrades && S.upgrades[id]) || 0;
      const maxd = lv >= u.max, cost = SN.upgradeCost(S, id);
      const curPct = Math.round(lv * u.step * 1000) / 10;
      const sign = id === 'balloon' ? '-' : '+';
      const extra = id === 'training' ? ` · 上限 ${SN.maxDangos(S)} 只` : '';
      h += `<div class="rcard">${ico(u.ico, 'ico m')}<div class="ri">` +
        `<div class="nm">${u.name} <small>Lv.${lv}/${u.max}（当前 ${sign}${curPct}%${extra}）</small></div>` +
        `<div class="sub">${u.desc}</div>` +
        `<div class="rbtns">${maxd ? '<button class="btn sm dim">已满级 ✓</button>' : `<button class="btn sm ${S.coins >= cost ? 'on' : 'dim'}" data-act="buy-up" data-id="${id}">🪙${fmt(cost)} 升级</button>`}</div></div></div>`;
    }
    h += '<h3>💫 星屑置换</h3><div class="hint">直接把富余金币换成星屑 ✦，去「星光奢华宝匣」十连抽手办和限定家具！</div><div class="btns">';
    SN.EXCHANGE.forEach((ex, idx) => {
      h += `<button class="btn ${S.coins >= ex.coins ? '' : 'dim'}" data-act="ex-star" data-v="${idx}">🪙${fmt(ex.coins)} → ${ex.label}</button>`;
    });
    h += '</div><div class="hint">🎡 攒到 15万 / 45万 / 120万金币，还可以在「建造 → 装饰 → 梦幻奇观」里建造黄金招财猫、星河旋转木马与梦幻星屑摩天轮！</div>';
    return h;
  }

  function tabDaily() {
    const dl = SN.ensureDaily(S);
    const canLog = SN.canClaimLogin(S);
    const cycleIdx = dl.loginDays % SN.LOGIN_REWARDS.length;
    let h = `<h3>📅 累计来访礼（已累计 ${dl.loginDays} 天 · 绝不断签）</h3>`;
    h += '<div class="hint">按累计来访天数领小礼物，隔多久再打开进度都在，满 7 天自动新一轮～</div><div class="loggrid">';
    SN.LOGIN_REWARDS.forEach((rw, i) => {
      const done = i < cycleIdx;
      const cur = i === cycleIdx && canLog;
      h += `<div class="logday ${done ? 'done' : ''} ${cur ? 'cur' : ''} ${i === 6 ? 'd7' : ''}">` +
        `<div><b>第${rw.day}天</b>${done ? ' ✓' : ''}</div>${ico(rw.ico, 'ico s')}<div>${rw.label}</div></div>`;
    });
    h += '</div>';
    h += canLog
      ? `<button class="btn on" style="width:100%;margin-bottom:8px" data-act="claim-login">🎁 领取第 ${cycleIdx + 1} 天来访礼！</button>`
      : `<div class="hint" style="text-align:center">今日来访礼已收下 ✓ 明天再来领下一份～</div>`;

    h += '<h3>📝 今日 3 件小事</h3><div class="hint">随手点点就能顺带完成，不做也没任何惩罚，每天零点安静换新～</div>';
    dl.tasks.forEach((t, idx) => {
      const def = SN.DAILY_TASKS[t.k];
      if (!def) return;
      const done = t.prog >= def.goal;
      h += `<div class="rcard"><div class="ri"><div class="nm">${def.name} <small>${t.prog}/${def.goal}</small></div>` +
        `<div class="sub">${def.desc} · 奖励 ✦${def.star} 🪙${def.coins}</div></div>` +
        `<button class="btn sm ${t.claimed ? 'dim' : done ? 'on' : 'dim'}" data-act="claim-task" data-v="${idx}">${t.claimed ? '已领' : done ? '领取' : '进行中'}</button></div>`;
    });

    const claimed = Array.isArray(S.achClaimed) ? S.achClaimed : [];
    const sortedAch = SN.ACHIEVEMENTS.slice().sort((a, b) => {
      const ca = claimed.includes(a.id) ? 2 : (SN.achProgress(S, a) >= a.goal ? 0 : 1);
      const cb = claimed.includes(b.id) ? 2 : (SN.achProgress(S, b) >= b.goal ? 0 : 1);
      return ca - cb;
    });
    h += `<h3>🏆 小窝荣誉里程碑（${claimed.length}/${SN.ACHIEVEMENTS.length}）</h3>`;
    for (const a of sortedAch) {
      const got = claimed.includes(a.id), cur = Math.min(a.goal, SN.achProgress(S, a)), ready = !got && cur >= a.goal;
      h += `<div class="rcard"><div class="ri"><div class="nm">${a.name} <small>${fmt(cur)}/${fmt(a.goal)}</small></div>` +
        `<div class="sub">${a.desc} · ✦${a.star}${a.tickets ? ` + 券×${a.tickets}` : ''}</div></div>` +
        `<button class="btn sm ${got ? 'dim' : ready ? 'on' : 'dim'}" data-act="claim-ach" data-id="${a.id}">${got ? '已达成' : ready ? '领取' : '未达成'}</button></div>`;
    }
    return h;
  }

  function tabArcade() {
    const mAct = SN.merchantActive && SN.merchantActive(S);
    const aq = S.aquarium || { fish: [], bubbles: 0 };
    const ar = S.arcade || { date: '', rewarded: 0, wins: 0 };
    const today = SN.todayStr();
    const rwLeft = ar.date === today ? Math.max(0, 5 - (ar.rewarded || 0)) : 5;
    const cheerMin = S.cheerBuff && S.cheerBuff.t > 0 ? Math.ceil(S.cheerBuff.t / 60) : 0;
    const links = SN.allHybridLinks ? SN.allHybridLinks(S) : [];
    const hybN = Array.isArray(S.hybridsFound) ? S.hybridsFound.length : 0;
    let h = '<h3>🛒 星海旅商猫（定时来访）</h3>';
    h += `<div class="gbox ${mAct ? 'ssr' : ''}"><div class="hint">${mAct ? '✨ 旅商猫的小货车正停在草地上！带来 2.5 倍高价订单、7 折特惠与漂流奇遇～' : '每 20 分钟自动路过一次，也可摇响旅商铃立刻呼唤（冷却 5 分钟）。'}</div>` +
      `<div class="btns">${mAct ? `<button class="btn sm on" data-act="open-merch">🛒 打开旅商摊位</button>` : `<button class="btn sm on" data-act="summon-merch">🔔 摇铃呼唤旅商猫</button>`}</div></div>`;
    h += '<h3>🐠 活体星光水族馆</h3>';
    h += `<div class="gbox"><div class="hint">已放养 <b>${aq.fish.length}/${SN.AQUA_MAX || 12}</b> 条奇幻水产 · 待点星光泡泡 <b>${aq.bubbles || 0}</b> 个（离线也会吐泡泡！）</div>` +
      `<div class="btns"><button class="btn sm on" data-act="open-aqua">🐠 打开生态水族馆</button></div></div>`;
    h += '<h3>🃏 星屑图鉴翻翻乐（30 秒解压局）</h3>';
    h += `<div class="gbox"><div class="hint">每局随机抽 5 大图鉴主题牌面（水产/灵蝶/甜品/农庄/猫娘手办），通关赢星屑 + 10 分钟全农场 ×1.12 鼓舞加速！<br>今日剩余奖励局：<b>${rwLeft}/5</b> · 累计胜场 ${ar.wins || 0}${cheerMin ? ` · 🎉 鼓舞中 (${cheerMin}m)` : ''}</div>` +
      `<div class="btns"><button class="btn sm on" data-act="open-mem" data-v="6">🃏 轻松 3×4 (6对)</button><button class="btn sm" data-act="open-mem" data-v="8">✨ 挑战 4×4 (8对)</button></div></div>`;
    h += `<h3>🌱 邻田星光杂交（已发现 ${hybN}/${SN.HYBRIDS.length}）</h3>`;
    h += `<div class="hint">把特定两种作物种在紧挨着的相邻两块田里，草地会亮起粉金星光连线，收获时对应 UR 奇迹果伴生概率 <b>×5</b>！${links.length ? `<br>✨ 当前草地已激活 <b>${links.length}</b> 条星光杂交连线！` : ''}</div>`;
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
    h += `<div class="hint">衣橱已收集 ${owned.length} / ${SN.GEAR_ORDER.length} 件（含 ${SN.GEAR_SET_ORDER.length} 套主题套装，穿齐 3 件触发套装加速）。点已穿的再点一次可脱下。</div><div class="cards">`;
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
    const furnOwned = Array.isArray(S.furnOwned) ? S.furnOwned : [];
    const ssrFurnKeys = SN.FURN_ORDER.filter((k) => SN.FURN[k].gachaOnly);
    const ssrFurnGot = ssrFurnKeys.filter((k) => furnOwned.includes(k)).length;
    const gc = S.gacha || { pulls: 0, pity: 0, gotYui: false, luxPitySsr: 0, luxPityUr: 0 };
    const cfgG = SN.GACHA.gear, cfgD = SN.GACHA.dango, cfgF = SN.GACHA.figurine;
    let h = '';
    if (UI.lastPull) {
      const lp = UI.lastPull;
      if (lp.multi) {
        const itemsHtml = lp.multi.map((m) => `<div class="tenitem r-${m.rarity}">${ico(m.ico, 'ico s')}<div class="tn">${m.name}</div><div>${rarTag(m.rarity)}</div></div>`).join('');
        h += `<div class="gbox ssr"><div class="row" style="margin:0"><b>✨ ${lp.title}</b>` +
          (lp.jump === 'room_furn' ? `<button class="btn sm" data-act="go-roomfurn">去小屋摆</button>` : `<button class="btn sm" data-act="dsub" data-v="dress">去换装</button>`) +
          `</div><div class="sub">${lp.sub}</div><div class="tengrid">${itemsHtml}</div></div>`;
      } else {
        const jBtn = lp.jump === 'build_fig' ? `<button class="btn sm" data-act="go-figbuild">去摆放</button>`
          : lp.jump === 'room_furn' ? `<button class="btn sm" data-act="go-roomfurn">去小屋摆</button>`
          : lp.jump === 'room_kitchen' ? `<button class="btn sm" data-act="go-roomkitchen">去厨房喂</button>`
          : lp.jump ? `<button class="btn sm" data-act="dsub" data-v="dress">去换装</button>` : '';
        h += `<div class="pullbox r-${lp.rarity}">${ico(lp.ico, 'ico l')}<div><div>${rarTag(lp.rarity)} <b>${lp.title}</b></div><div class="sub">${lp.sub}</div></div>${jBtn}</div>`;
      }
    }
    h += `<div class="gbox"><h3>${cfgG.name} <small>已收集 ${owned.length}/${SN.GEAR_ORDER.length}</small></h3><div class="hint">${cfgG.desc}</div>` +
      `<div class="btns"><button class="btn sm ${S.coins < cfgG.coins ? 'dim' : ''}" data-act="pull-gear" data-v="coins">🪙${cfgG.coins} 单抽</button>` +
      `<button class="btn sm ${S.stardust < cfgG.star ? 'dim' : ''}" data-act="pull-gear" data-v="star">✦${cfgG.star} 单抽</button>` +
      `<button class="btn sm on ${S.coins < cfgG.coins5 ? 'dim' : ''}" data-act="pull-gear5" data-v="coins">🪙${cfgG.coins5} 五连</button></div></div>`;
    const catPreview = (SN.SR_CAT_ROLES || []).concat(['yuicat', 'gemini']).map((k) => {
      const r = SN.ROLES[k];
      return `<span title="${r.name}：${r.desc}" style="display:inline-flex;align-items:center;gap:2px;padding:2px 6px;border-radius:999px;background:var(--chip-bg);border:1px solid var(--bd-soft);font-size:10.5px">${ico(`dango_${r.sprite}_idle`, 'ico xs')}${r.name.split(' · ')[0]}</span>`;
    }).join('');
    h += `<div class="gbox ssr"><h3>${cfgD.name} <small>保底 ${gc.pity}/${cfgD.pity}</small></h3><div class="hint">${cfgD.desc}<br>当前团灵 ${S.dangos.length}/${SN.maxDangos(S)} 只；SSR「悠怡猫猫」「双马尾林悠怡」「皇家麻薯」与彩蛋「杰米尼」都是全能小帮手！</div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 6px">${catPreview}</div>` +
      `<div class="btns"><button class="btn sm ${S.coins < cfgD.coins ? 'dim' : ''}" data-act="pull-dango" data-v="coins">🪙${cfgD.coins} 单抽</button>` +
      `<button class="btn sm ${S.stardust < cfgD.star ? 'dim' : ''}" data-act="pull-dango" data-v="star">✦${cfgD.star} 单抽</button></div></div>`;
    const tk = S.tickets || 0;
    h += `<div class="gbox ssr"><h3>${rarTag('UR')} ${cfgF.name} <small>手办 ${figs.length}/${SN.FIGURINE_ORDER.length} · 家具 ${ssrFurnGot}/${ssrFurnKeys.length}</small></h3>` +
      `<div class="hint">${cfgF.desc}<br>SSR 保底：<b>${gc.luxPitySsr || 0}/${cfgF.pitySsr || 15}</b> · UR 终极手办保底：<b>${gc.luxPityUr || 0}/${cfgF.pityUr || 36}</b>${tk ? ` · 🎟️ 免费券 <b>×${tk}</b>` : ''}</div>` +
      `<div class="btns">` +
      (tk > 0 ? `<button class="btn sm on" data-act="pull-luxury" data-v="ticket">🎟️ 免费抽 1 次</button>` : '') +
      `<button class="btn sm ${S.coins < cfgF.coins ? 'dim' : ''}" data-act="pull-luxury" data-v="coins">🪙${cfgF.coins} 单抽</button>` +
      `<button class="btn sm ${S.stardust < cfgF.star ? 'dim' : ''}" data-act="pull-luxury" data-v="star">✦${cfgF.star} 单抽</button>` +
      `<button class="btn sm on ${S.coins < cfgF.coins10 ? 'dim' : ''}" data-act="pull-luxury10" data-v="coins">✨ 🪙${fmt(cfgF.coins10)} 十连</button>` +
      `<button class="btn sm on ${S.stardust < cfgF.star10 ? 'dim' : ''}" data-act="pull-luxury10" data-v="star">✨ ✦${cfgF.star10} 十连</button></div></div>`;
    return h;
  }

  function tabBuild() {
    let h = `<div class="seg wide">${Object.keys(SN.CATALOG).map((t) => `<button class="${UI.cat === t ? 'on' : ''}" data-act="cat" data-v="${t}">${SN.CATEGORY_NAME[t]}</button>`).join('')}</div>`;
    const ga = SN.gardenAura ? SN.gardenAura(S) : { counts: {}, active: [] };
    if (UI.cat === 'decor' && SN.DECOR_THEME_ORDER) {
      const curTh = UI.decorTheme || 'all';
      if (ga.active.length) {
        h += `<div class="resbar">🌿 庭院主题光环：${ga.active.map((x) => `【${x.name}】${x.bonusText}`).join(' · ')}</div>`;
      }
      h += `<div class="dpick"><button class="dchip ${curTh === 'all' ? 'on' : ''}" data-act="dtheme" data-v="all">全部 (${Object.keys(SN.CATALOG.decor).length})</button>` +
        SN.DECOR_THEME_ORDER.map((tid) => {
          const th = SN.DECOR_THEMES[tid], cnt = ga.counts[tid] || 0;
          return `<button class="dchip ${curTh === tid ? 'on' : ''}" data-act="dtheme" data-v="${tid}">${th.name} ${cnt}/${th.need}</button>`;
        }).join('') + '</div>';
      if (curTh !== 'all' && SN.DECOR_THEMES[curTh]) {
        const th = SN.DECOR_THEMES[curTh], cnt = ga.counts[curTh] || 0;
        h += `<div class="hint">${cnt >= th.need ? '✨ 已激活' : `摆齐 ${th.need} 种不同装饰激活`}【${th.name}】：${th.bonusText}</div>`;
      }
    }
    h += '<div class="cards">';
    for (const [k, c] of Object.entries(SN.CATALOG[UI.cat])) {
      if (UI.cat === 'decor' && UI.decorTheme && UI.decorTheme !== 'all' && c.theme !== UI.decorTheme) continue;
      if (UI.cat === 'figurine') {
        const owned = Array.isArray(S.figurines) && S.figurines.includes(k);
        const placed = S.items.some((o) => o.t === 'figurine' && o.k === k);
        const on = UI.placing && UI.placing.t === 'figurine' && UI.placing.k === k;
        const fd = SN.FIGURINES[k];
        h += card((on ? 'on ' : '') + (owned && !placed ? '' : 'dim'), `${rarTag('UR')}${ico(c.thumb, 'ico th')}<div class="nm">${c.name}</div><div class="sub">${placed ? '已摆放草地' : owned ? '免费摆放' : '奢华宝匣解锁'}</div><div class="sub">${fd.auraText}</div>`, owned && !placed ? `data-act="pick" data-t="figurine" data-k="${k}"` : 'data-act="go-gacha"');
        continue;
      }
      const cost = SN.itemCost(S, UI.cat, k);
      const on = UI.placing && UI.placing.t === UI.cat && UI.placing.k === k;
      const hSub = UI.cat === 'house' && SN.HOUSE_SPECS[k] ? `<div class="sub">${SN.HOUSE_SPECS[k].tier} · 容${SN.HOUSE_SPECS[k].maxFurn}件</div>`
        : c.wonderText ? `<div class="sub">✨ ${c.wonderText}</div>` : (c.glow ? '<div class="sub">✨ 夜晚发光</div>' : '');
      h += card((on ? 'on ' : '') + (S.coins >= cost ? '' : 'dim'), `${ico(c.thumb, 'ico th')}<div class="nm">${c.name}</div>${hSub}<div class="sub">${ico('icon_coin', 'ico xs')}${fmt(cost)}</div>`, `data-act="pick" data-t="${UI.cat}" data-k="${k}"`);
    }
    h += '</div>';
    h += `<div class="row"><span>对齐网格</span>${seg([[1, '开'], [0, '关']], S.settings.snap ? 1 : 0, 'snap')}</div>`;
    h += UI.placing ? '<div class="row"><button class="btn" data-act="cancelplace">取消放置（右键也行）</button></div>' : '';
    h += '<div class="hint">① 装饰含 4 大庭院主题（田园牧歌/樱风和庭/甜点花园/星夜露营），摆齐指定种数激活永久庭院光环！<br>② 房屋共 5 栋独立主题小屋，越贵空间越大且装潢不同。<br>③ 点已有的物件可拖动移动 / 换皮肤 / 拆除（返还一半）。</div>';
    return h;
  }

  function tabCodex() {
    const furnOwned = Array.isArray(S.furnOwned) ? S.furnOwned : [];
    let h = `<h3>🏠 主题家具套组图鉴（${furnOwned.length}/${SN.FURN_ORDER.length}）</h3><div class="hint">同屋摆齐同套组 3 件 / 6 件触发主题共鸣加成！SSR 华丽主件在「星光奢华宝匣」开出。</div><div class="setgrid">`;
    for (const sid of SN.FURN_SET_ORDER) {
      const sd = SN.FURN_SETS[sid];
      const ks = SN.FURN_ORDER.filter((k) => SN.FURN[k].set === sid);
      const gotN = ks.filter((k) => furnOwned.includes(k)).length;
      const icons = ks.map((k) => `<img class="ico s ${furnOwned.includes(k) ? '' : 'lock'}" src="assets/img/${SN.FURN[k].ico}.png?v=182" title="${SN.FURN[k].name}" alt="">`).join('');
      h += `<div class="setcard ${gotN === ks.length ? 'full' : ''}">${ico(sd.ico, 'ico l')}<div><span class="sprog">${gotN}/${ks.length}</span></div><div class="nm">${sd.name}</div><div class="srow">${icons}</div></div>`;
    }
    h += '</div>';
    const bugRec = (S.stats && S.stats.bugs) || {};
    const bugGot = SN.BUG_ORDER.filter((k) => bugRec[k] > 0).length;
    h += `<h3>🦋 草地灵蝶图鉴（${bugGot}/${SN.BUG_ORDER.length}）</h3><div class="cards">`;
    for (const id of SN.BUG_ORDER) {
      const b = SN.BUGS[id], n = bugRec[id] || 0;
      h += card(n ? 'on' : 'dim', `${rarTag(b.rarity)}${ico(b.ico, 'ico l')}<div class="nm">${n ? b.name : '？？？'}</div><div class="sub">${n ? `捕获 ×${n} · 🪙${b.sell}` : '草地偶遇点击捕获'}</div>` +
        (n && b.diary ? `<div class="sub" style="margin-top:2px;line-height:1.3">${b.diary}</div>` : ''), '');
    }
    h += '</div>';
    const relics = Array.isArray(S.relics) ? S.relics : [];
    h += `<h3>🎈 秘境珍宝图鉴（${relics.length}/${SN.RELIC_ORDER.length}）</h3><div class="cards">`;
    for (const id of SN.RELIC_ORDER) {
      const rl = SN.RELICS[id], has = relics.includes(id);
      h += card(has ? 'on' : 'dim', `${rarTag(rl.rarity)}${ico(rl.route === 'galaxy' ? 'prop_bottle' : 'prop_chest', 'ico m')}<div class="nm">${has ? rl.name : '？？？'}</div><div class="sub">${SN.EXPEDITIONS[rl.route].name}</div>` +
        (has && rl.diary ? `<div class="sub" style="margin-top:2px;line-height:1.3">${rl.diary}</div>` : ''), '');
    }
    h += '</div>';
    h += '<h3>✨ UR 奇迹作物珍藏</h3><div class="hint">种任何菜成熟收获时都有超低概率伴生 UR 奇迹作物（施肥 ×2.5，猫娘手办光环可叠加提高概率）！</div><div class="cards">';
    const urRec = (S.stats && S.stats.urCrops) || {};
    let urGot = 0;
    for (const id of SN.UR_CROP_ORDER) {
      const u = SN.UR_CROPS[id], n = urRec[id] || 0;
      if (n) urGot++;
      h += card(n ? 'on' : 'dim', `${rarTag('UR')}${ico(u.ico, 'ico l')}<div class="nm">${n ? u.name : '？？？'}</div><div class="sub">${n ? `已收获 ×${n} · 🪙${u.sell}` : '超低概率奇迹伴生'}</div>` +
        (n && u.diary ? `<div class="sub" style="margin-top:3px;line-height:1.35">${u.diary}</div>` : ''), '');
    }
    h += '</div>';
    const hybFound = Array.isArray(S.hybridsFound) ? S.hybridsFound : [];
    h += `<h3>🌱 邻田星光杂交配方（${hybFound.length}/${SN.HYBRIDS.length}）</h3><div class="hint">将配方中的两种作物种在相邻两块田（距离 ≤ 140px），收获时触发星光共鸣 → 对应 UR 奇迹果伴生概率 ×5！</div><div class="cards">`;
    for (const hb of SN.HYBRIDS) {
      const has = hybFound.includes(hb.id), u = SN.UR_CROPS[hb.ur];
      const pNames = `${SN.CROPS[hb.pair[0]].name} + ${SN.CROPS[hb.pair[1]].name}`;
      h += card(has ? 'on' : 'dim', `${ico(u.ico, 'ico m')}<div class="nm">${has ? hb.name : '未知星光配方'}</div><div class="sub">${has ? pNames : `提示：${SN.CROPS[hb.pair[0]].name} + ？？？`}</div>`, '');
    }
    h += '</div>';
    h += `<h3>作物图鉴 & 观察日记</h3><div class="hint">共 ${SN.CROP_ORDER.length} 种作物 + ${SN.UR_CROP_ORDER.length} 种奇迹果；变体在成熟的瞬间判定，施肥让稀有概率 ×3。</div>`;
    let total = 0, got = 0;
    for (const id of SN.CROP_ORDER) {
      const c = SN.CROPS[id], rec = S.stats.harv[id] || {};
      const seen = SN.VARIANT_ORDER.some((v) => (rec[v] || 0) > 0);
      h += `<div class="crow">${ico(c.ico, 'ico m')}<b>${c.name}</b><div class="vars">`;
      for (const v of SN.VARIANT_ORDER) {
        const n = rec[v] || 0; total++; if (n) got++;
        h += `<div class="var ${n ? '' : 'lock'} v-${v}" title="${SN.VARIANTS[v].name} ×${SN.VARIANTS[v].mult}">${ico(c.ico, 'ico s')}<span>${n ? SN.VARIANTS[v].name + ' ×' + n : '？'}</span></div>`;
      }
      h += '</div>';
      if (c.diary) h += `<div class="diary ${seen ? '' : 'lock'}">📖 ${seen ? c.diary : '种下并收获一次即可解锁观察日记…'}</div>`;
      h += '</div>';
    }
    h += `<h3>鱼类与奇幻水产图鉴（${SN.FISH_ORDER.length} 种）</h3><div class="hint">池塘里还能钓出粉萌美西螈、星光海马、UR 云朵小鲸鱼、UR 星云猫耳鱼与极光仙女鱼！</div>`;
    for (const id of SN.FISH_ORDER) {
      const c = SN.FISH[id], rec = (S.stats.fish && S.stats.fish[id]) || {};
      const seen = SN.VARIANT_ORDER.some((v) => (rec[v] || 0) > 0);
      const tag = c.rarity === 'UR' ? rarTag('UR') + ' ' : '';
      h += `<div class="crow">${ico(c.ico, 'ico m')}<b>${tag}${c.name}</b><div class="vars">`;
      for (const v of SN.VARIANT_ORDER) {
        const n = rec[v] || 0; total++; if (n) got++;
        h += `<div class="var ${n ? '' : 'lock'} v-${v}" title="${SN.VARIANTS[v].name} ×${SN.VARIANTS[v].mult}">${ico(c.ico, 'ico s')}<span>${n ? SN.VARIANTS[v].name + ' ×' + n : '？'}</span></div>`;
      }
      h += '</div>';
      if (c.diary) h += `<div class="diary ${seen ? '' : 'lock'}">📖 ${seen ? c.diary : (c.rarity === 'UR' ? '传说在最温柔的星光池塘里才能遇见它…' : '钓上一次即可解锁捕获日记…')}</div>`;
      h += '</div>';
    }
    const figs = Array.isArray(S.figurines) ? S.figurines : [];
    h += `<h3>✨ UR 官方猫娘手办（${figs.length}/${SN.FIGURINE_ORDER.length}）</h3><div class="cards">`;
    for (const id of SN.FIGURINE_ORDER) {
      const f = SN.FIGURINES[id], has = figs.includes(id);
      h += card(has ? 'on' : 'dim', `${rarTag('UR')}${ico(f.ico, 'ico l')}<div class="nm">${has ? f.name : '神秘猫娘手办'}</div><div class="sub">${has ? f.auraText : '手办盲盒解锁'}</div>`, '');
    }
    h += '</div>';
    const ownedG = Array.isArray(S.wardrobe) ? S.wardrobe.length : 0;
    const catsFound = new Set([...(S.gacha && Array.isArray(S.gacha.catsFound) ? S.gacha.catsFound : []), ...S.dangos.map((d) => d.role)]);
    const hasYui = catsFound.has('yui') || (S.gacha && S.gacha.gotYui);
    const hasRoyal = catsFound.has('royal') || (S.gacha && S.gacha.gotRoyal);
    const hasYuicat = catsFound.has('yuicat') || (S.gacha && S.gacha.gotYuicat);
    const hasGemini = catsFound.has('gemini') || (S.gacha && S.gacha.gotGemini);
    const spList = SN.SPECIAL_DANGOS || ['calico', 'tabby', 'tuxedo', 'ragdoll', 'siamese', 'british', 'sakuracat', 'yui', 'royal', 'yuicat', 'gemini'];
    const spGot = spList.filter((k) => k === 'yui' ? hasYui : k === 'royal' ? hasRoyal : k === 'yuicat' ? hasYuicat : k === 'gemini' ? hasGemini : catsFound.has(k)).length;
    h += `<h3>🐱 稀有猫猫团灵图鉴（${spGot}/${spList.length}）</h3><div class="cards">`;
    for (const k of spList) {
      const r = SN.ROLES[k];
      const has = k === 'yui' ? hasYui : k === 'royal' ? hasRoyal : k === 'yuicat' ? hasYuicat : k === 'gemini' ? hasGemini : catsFound.has(k);
      h += card(has ? 'on' : 'dim', `${rarTag(r.rarity || 'SR')}${ico(`dango_${r.sprite}_idle`, 'ico dg')}<div class="nm">${r.name.split(' · ')[0]}</div><div class="sub">${has ? '已相遇 ✦' : '星愿盲盒解锁'}</div>`, '');
    }
    h += '</div>';
    const wMin = Math.floor(((S.stats && S.stats.watchSec) || 0) / 60);
    return h + `<h3>衣橱与小窝记录</h3><div class="hint">装扮收集 ${ownedG} / ${SN.GEAR_ORDER.length} · UR 奇迹作物 ${urGot}/${SN.UR_CROP_ORDER.length} · 稀有猫猫团灵 ${spGot}/${spList.length}</div>` +
      `<div class="hint">图鉴进度 ${got} / ${total} · 累计赚取 ${fmt(S.stats.earned)} 金币 · 团灵完成 ${S.stats.tasks || 0} 次工作 · 陪看电视 ${wMin} 分钟 · 流星许愿 ${(S.stats && S.stats.wishes) || 0} 次</div>`;
  }

  function tabSettings() {
    const w = SN.sanitizeWin(S.settings.win);
    S.settings.win = w;
    const curTh = S.settings.theme || 'sky';
    const envCfg = (S.settings.env = Object.assign({ time: 'auto', weather: 'auto' }, S.settings.env || {}));
    const curEnv = SN.resolveEnv ? SN.resolveEnv(S) : { time: 'day', weather: 'clear' };
    const thHtml = '<div class="themes">' + SN.THEME_ORDER.map((id) => {
      const th = SN.THEMES[id];
      return `<button class="tchip ${curTh === id ? 'on' : ''}" data-act="theme" data-v="${id}"><span class="tsw" style="background:${th.swatch}"></span>${th.name}</button>`;
    }).join('') + '</div>';
    return `<h3>界面主题</h3>${thHtml}
      <h3>昼夜与四季天气（7 种绘本气象）</h3>
      <div class="row"><span>时间</span>${seg(SN.ENV_TIME_ORDER.map((k) => [k, SN.ENV_TIMES[k].name]), envCfg.time, 'env-time')}</div>
      <div class="wpgrid">${SN.ENV_WEATHER_ORDER.map((k) => `<button class="wpchip ${envCfg.weather === k ? 'on' : ''}" data-act="env-weather" data-v="${k}">${SN.ENV_WEATHERS[k].ico} ${SN.ENV_WEATHERS[k].name}</button>`).join('')}</div>
      <div class="hint">${SN.ENV_TIMES[curEnv.time].ico} 当前：<b>${SN.ENV_TIMES[curEnv.time].name} · ${SN.ENV_WEATHERS[curEnv.weather].ico}${SN.ENV_WEATHERS[curEnv.weather].name}</b> — ${SN.ENV_WEATHERS[curEnv.weather].desc}</div>
      <div class="row"><span>专注极简模式</span><button class="btn sm ${S.settings.zen ? 'on' : ''}" data-act="zen-toggle">${S.settings.zen ? '已开启' : '🌙 一键进入专注'}</button></div>
      <div class="row"><span>小窝纪念拍照</span><button class="btn sm" data-act="open-photo">📷 拍一张明信片</button></div>
      <div class="row"><span>治愈风铃音效</span><button class="btn sm ${S.settings.sfx ? 'on' : ''}" data-act="sfx-toggle">${S.settings.sfx ? '🔔 已开启' : '🔇 已关闭（点此试听）'}</button></div>
      <div class="row"><span>环境白噪音</span><button class="btn sm ${S.settings.ambient ? 'on' : ''}" data-act="amb-toggle">${S.settings.ambient ? '🎧 播放中' : '🔇 已关闭（柔雨/炉火/微风）'}</button></div>
      <div class="row"><span>白噪音场景</span>${seg(SN.AMBIENT_MODE_ORDER.map((k) => [k, SN.AMBIENT_MODES[k].name]), S.settings.ambientMode || 'auto', 'amb-mode')}</div>
      <div class="row"><span>白噪音音量</span><b id="v-ambvol">${S.settings.ambientVol ?? 35}%</b></div>
      <input class="rng" type="range" min="5" max="100" step="5" value="${S.settings.ambientVol ?? 35}" data-ambvol="1">
      <h3>小窗外观</h3>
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
      <div class="hint">星屑小窝 v1.8.2 · 离线上限 ${SN.OFFLINE_CAP / 3600} 小时</div>`;
  }

  /** 把外观设置发给宿主（调窗口大小、位置、透明度） */
  UI.applyAppearance = function () {
    const w = S.settings.win = SN.sanitizeWin(S.settings.win);
    UI.applyScale();
    return SN.Bridge.cmd('appearance', w);
  };

  UI.syncRoomSize = function () {
    const { spec } = SN.getRoom(S, UI.roomHouseId);
    const multi = SN.houses(S).length > 1;
    const modalW = spec.w + 268, modalH = spec.h + 50 + (multi ? 30 : 0);
    UI._roomDim = { w: modalW, h: modalH };
    const rm = $('#room-modal'), st = $('#room-stage'), cv = $('#room-cv');
    if (rm) { rm.style.width = modalW + 'px'; rm.style.height = modalH + 'px'; }
    if (st) { st.style.width = (spec.w + 8) + 'px'; }
    if (cv) { cv.style.width = spec.w + 'px'; cv.style.height = spec.h + 'px'; }
    UI.applyScale();
  };

  /** 界面缩放：窗口越矮，右侧面板 / 标签 / HUD 越小，保证功能不会被挤出窗口。 */
  UI.applyScale = function () {
    const h = G.innerHeight || 300, w = G.innerWidth || 1200;
    const user = ((S && S.settings && S.settings.win && S.settings.win.ui) || 100) / 100;
    const s = Math.max(0.5, Math.min(1.3, Math.max(0.58, Math.min(1, h / 330)) * user));
    const dim = UI._roomDim || { w: 608, h: 258 };
    const rs = Math.max(0.45, Math.min(1.05, Math.min((h - 12) / (dim.h + 8), (w - 84) / (dim.w + 16))));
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
      case 'fsub': UI.farmSub = v || 'crop'; break;
      case 'buy-up': {
        const r = SN.buyUpgrade(S, b.dataset.id, emit);
        UI.toast(r.ok ? `✨「${r.name}」升至 Lv.${r.lv}！` : r.error, r.ok ? 'rare' : '');
        break;
      }
      case 'ex-star': {
        const r = SN.exchangeStardust(S, +v, emit);
        UI.toast(r.ok ? `💫 置换成功！获得 +${r.star} 星屑` : r.error);
        break;
      }
      case 'claim-login': {
        const r = SN.claimLogin(S, emit);
        if (!r.ok) { UI.toast(r.error); break; }
        UI.toast(`🎁 收下第 ${r.day} 天来访礼：${r.furnGot ? `家具「${r.furnGot.name}」` : r.reward.label}！`, 'rare');
        break;
      }
      case 'claim-task': {
        const r = SN.claimDailyTask(S, +v, emit);
        UI.toast(r.ok ? `📝 完成今日小事「${r.def.name}」！+${r.star}✦ +${r.coins}🪙` : r.error, r.ok ? 'rare' : '');
        break;
      }
      case 'claim-ach': {
        const r = SN.claimAch(S, b.dataset.id, emit);
        UI.toast(r.ok ? `🏆 达成里程碑「${r.ach.name}」！+${r.ach.star}✦${r.ach.tickets ? ` +免费券×${r.ach.tickets}` : ''}` : r.error, r.ok ? 'rare' : '');
        break;
      }
      case 'open-aqua': UI.openAqua(); break;
      case 'open-merch': UI.openMerch(); break;
      case 'summon-merch': {
        const r = SN.summonMerchant(S, Date.now(), emit);
        if (!r.ok) UI.toast(r.error);
        else { UI.toast('🔔 叮铃铃～星海旅商猫开着小货车来串门啦！', 'rare'); UI.openMerch(); }
        break;
      }
      case 'open-mem': UI.openMemory(+v || 6); break;
      case 'exp-start': {
        const r = SN.startExpedition(S, b.dataset.id, emit);
        UI.toast(r.ok ? `🎈 猫耳热气球起飞！前往「${SN.EXPEDITIONS[b.dataset.id].name}」探险啦～` : r.error);
        break;
      }
      case 'exp-claim': {
        const r = SN.claimExpedition(S, emit);
        if (!r.ok) { UI.toast(r.error); break; }
        let msg = `🎁 探险归来！获得 +${r.coins} 金币、+${r.star} 星屑`;
        if (r.bonusFurn) msg += `、家具「${r.bonusFurn.furn.name}」`;
        else if (r.bonusDish) msg += `、料理「${r.bonusDish.dish.name}」`;
        if (r.newRelic) msg += `、✨新珍宝「${r.newRelic.relic.name}」`;
        UI.toast(msg, 'rare');
        break;
      }
      case 'autosow': S.settings.autoSow = v || null; break;
      case 'autofert': S.settings.autoFert = v === '1'; break;
      case 'buyfert': if (!SN.buyFert(S, 5)) UI.toast('金币不够啦'); break;
      case 'hire': {
        if (S.dangos.length >= SN.maxDangos(S)) { UI.toast(`草地上最多 ${SN.maxDangos(S)} 只团灵（可升级「团灵轻特训」扩容）`); break; }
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
      case 'go-roomfurn': UI.openRoom('furn'); break;
      case 'go-roomkitchen': UI.openRoom('kitchen'); break;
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
      case 'pull-gear5': {
        const r = SN.rollGear5(S, v, emit);
        if (!r.ok) { UI.toast(r.error); break; }
        const newN = r.results.filter((x) => x.isNew).length;
        UI.lastPull = {
          title: `装扮盲盒五连开箱！（新解锁 ${newN} 件）`,
          sub: '重复装扮已自动返还星屑与金币～',
          multi: r.results.map((x) => ({ rarity: x.rarity, ico: x.item.ico, name: x.item.name })),
          jump: true,
        };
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
      case 'pull-luxury10': {
        const r = SN.rollLuxury10(S, v, emit);
        if (!r.ok) { UI.toast(r.error); break; }
        const hi = r.results.filter((x) => x.rarity === 'UR' || x.rarity === 'SSR').length;
        const furnN = r.results.filter((x) => x.kind === 'furn').length;
        UI.lastPull = {
          title: `星光奢华宝匣 · 十连结果！${hi ? `（出 ${hi} 件 SSR/UR！）` : ''}`,
          sub: `家具 ×${furnN} 已免费存入背包，料理已入厨房～`,
          multi: r.results.map((x) => ({
            rarity: x.rarity,
            ico: x.kind === 'figurine' ? x.fig.ico : x.kind === 'furn' ? x.furn.ico : x.dish.ico,
            name: x.kind === 'figurine' ? x.fig.name.split(' · ')[0] : x.kind === 'furn' ? x.furn.name : x.dish.name,
          })),
          jump: 'room_furn',
        };
        break;
      }
      case 'pull-luxury':
      case 'pull-fig': {
        const r = SN.rollLuxury(S, v, emit);
        if (!r.ok) { UI.toast(r.error); break; }
        if (r.kind === 'figurine') {
          UI.lastPull = {
            rarity: 'UR', ico: r.fig.ico, title: r.fig.name,
            sub: r.isNew ? `终极 UR 手办解锁！光环：${r.fig.auraText}` : `重复转化：+${r.refundStar} 星屑、+${r.refundCoins} 金币`,
            jump: r.isNew ? 'build_fig' : false,
          };
        } else if (r.kind === 'furn') {
          const setNm = r.furn.set && SN.FURN_SETS[r.furn.set] ? `【${SN.FURN_SETS[r.furn.set].name}】` : '';
          UI.lastPull = {
            rarity: r.rarity, ico: r.furn.ico, title: r.furn.name,
            sub: `${r.isNew ? '✦ 新收集' : '已存入家具背包'} ${setNm}免费进屋摆放！`,
            jump: 'room_furn',
          };
        } else {
          UI.lastPull = {
            rarity: r.rarity, ico: r.dish.ico, title: `${r.dish.name} ×${r.qty}`,
            sub: '已存入小屋厨房，喂团灵立刻活力满满！',
            jump: 'room_kitchen',
          };
        }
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
      case 'dtheme': UI.decorTheme = v || 'all'; break;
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
      case 'env-time':
        S.settings.env = Object.assign({ time: 'auto', weather: 'auto' }, S.settings.env || {}, { time: v });
        if (R.rebuildGround) R.rebuildGround();
        if (SN.SFX && SN.SFX.syncAmbient) SN.SFX.syncAmbient(S, SN.resolveEnv(S));
        UI.toast(`${SN.ENV_TIMES[v].ico} 时间切换：${SN.ENV_TIMES[v].name}`);
        break;
      case 'env-weather':
        S.settings.env = Object.assign({ time: 'auto', weather: 'auto' }, S.settings.env || {}, { weather: v });
        if (R.rebuildGround) R.rebuildGround();
        if (SN.SFX && SN.SFX.syncAmbient) SN.SFX.syncAmbient(S, SN.resolveEnv(S));
        UI.toast(`${SN.ENV_WEATHERS[v].ico} 天气切换：${SN.ENV_WEATHERS[v].name}（${SN.ENV_WEATHERS[v].desc}）`);
        break;
      case 'amb-toggle':
        S.settings.ambient = !S.settings.ambient;
        if (SN.SFX && SN.SFX.syncAmbient) SN.SFX.syncAmbient(S, SN.resolveEnv(S));
        UI.toast(S.settings.ambient ? '🎧 已开启治愈天气白噪音（可在浮层或设置调音量）～' : '🔇 已关闭环境白噪音');
        break;
      case 'amb-mode':
        S.settings.ambientMode = v;
        if (S.settings.ambient && SN.SFX && SN.SFX.syncAmbient) SN.SFX.syncAmbient(S, SN.resolveEnv(S));
        UI.toast(`🎧 白噪音切换：${SN.AMBIENT_MODES[v].ico} ${SN.AMBIENT_MODES[v].name}`);
        break;
      case 'open-photo': UI.openPhoto(); break;
      case 'zen-toggle': UI.setZen(!S.settings.zen); break;
      case 'sfx-toggle':
        S.settings.sfx = !S.settings.sfx;
        if (S.settings.sfx && SN.SFX) SN.SFX.play(S, 'chime', true);
        UI.toast(S.settings.sfx ? '🔔 已开启治愈风铃音效～（点击风铃/奇观也有惊喜哦）' : '🔇 已静音风铃音效');
        break;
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
    if (b.dataset.tb === 'skin') {
      if (SN.nextSkin(it)) { if (!SN.canPlace(S, it)) SN.nextSkin(it); UI.toast(`换成 ${SN.CATALOG[it.t][it.k].name}`); }
    } else if (b.dataset.tb === 'del') {
      const name = SN.CATALOG[it.t][it.k].name;
      if (SN.remove(S, it.id)) { UI.sel = null; UI.toast(`拆除了 ${name}（返还一半）`); R.resize(); }
      else UI.toast(it.t === 'house' ? '最后一栋小屋要留着给团灵休息哦～' : '最后一块田地不能拆光哦～');
    } else if (b.dataset.tb === 'ok') UI.sel = null;
    UI.dirty = true; SN.markDirty && SN.markDirty();
  }

  UI.updateToolbar = function () {
    const tb = $('#toolbar');
    const it = UI.building && !UI.drag && UI.sel != null ? SN.item(S, UI.sel) : null;
    if (!it) { tb.hidden = true; return; }
    const multi = it.t === 'plot';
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
  function hitInteractiveDecor(x, y) {
    const ds = S.items.filter((i) => SN.isInteractiveDecor && SN.isInteractiveDecor(i)).sort((a, b) => b.y - a.y);
    for (const it of ds) { const r = R.itemRect(it); if (x >= r.x0 + 6 && x <= r.x1 - 6 && y >= r.y0 + 6 && y <= r.y1) return it; }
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
    const starHit = R.hitStar && R.hitStar(x, y);
    const balHit = !starHit && R.hitBalloon && R.hitBalloon(S, x, y);
    const merHit = !starHit && !balHit && R.hitMerchant && R.hitMerchant(S, x, y);
    const bugHit = (!starHit && !balHit && !merHit) ? (R.hitBug && R.hitBug(S, x, y)) : null;
    const d = (starHit || balHit || merHit || bugHit) ? null : hitDango(x, y);
    const p = (starHit || balHit || merHit || bugHit || d) ? null : (hitFigurine(x, y) || hitPond(x, y) || hitPlot(x, y) || hitHouse(x, y) || hitInteractiveDecor(x, y));
    UI.hoverPlot = p && p.t === 'plot' ? p.id : null;
    R.canvas.style.cursor = (starHit || balHit || merHit || bugHit) ? 'pointer' : d ? 'grab' : p ? 'pointer' : 'default';
    // 鼠标轻轻划过草地：冒出花瓣 / 星光 / 雨天水波纹 / 雪天雪花尘
    const nowMs = performance.now();
    if (!pr && R.spawnGrassTouch && nowMs - (UI._gtAt || 0) > 85 && Math.hypot(x - (UI._gtX || 0), y - (UI._gtY || 0)) > 22) {
      UI._gtAt = nowMs; UI._gtX = x; UI._gtY = y;
      R.spawnGrassTouch(x, y);
    }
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
    if (R.hitStar && R.hitStar(x, y)) {
      const sx = R.star.x, sy = R.star.y;
      R.star.wished = true;
      const w = SN.wishStar(S, (ev) => emit(Object.assign({ x: sx, y: sy }, ev)));
      UI.toast(`🌠 流星许愿成功！获得 +${w.stardust} 星屑、+${w.coins} 金币！`, 'rare');
      SN.markDirty && SN.markDirty();
      return;
    }
    if (R.hitBalloon && R.hitBalloon(S, x, y)) {
      if (SN.expeditionReady(S)) {
        const r = SN.claimExpedition(S, emit);
        if (r.ok) {
          let msg = `🎁 探险归来！+${r.coins} 金币、+${r.star} 星屑`;
          if (r.bonusFurn) msg += `、家具「${r.bonusFurn.furn.name}」`;
          if (r.newRelic) msg += `、✨珍宝「${r.newRelic.relic.name}」`;
          UI.toast(msg, 'rare');
          UI.dirty = true; SN.markDirty && SN.markDirty();
        }
      } else {
        S.settings.open = true; UI.farmSub = 'exp'; UI.setTab('farm'); UI.layout(); UI.dirty = true;
      }
      return;
    }
    if (R.hitMerchant && R.hitMerchant(S, x, y)) {
      UI.openMerch();
      return;
    }
    const bug = R.hitBug && R.hitBug(S, x, y);
    if (bug) {
      const r = SN.catchBug(S, bug.id, emit);
      if (r) {
        UI.toast(`🦋 捕获了${r.def.rarity === 'UR' ? '奇迹 UR ' : ''}${r.def.name}！+${r.value} 金币${r.star ? '、+' + r.star + ' 星屑' : ''}${r.first ? '（新图鉴！）' : ''}`, r.def.rarity === 'UR' || r.def.rarity === 'SR' ? 'rare' : '');
        UI.dirty = UI.dirty || S.settings.tab === 'codex' || UI.farmSub === 'exp';
        SN.markDirty && SN.markDirty();
      }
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
    if (h) { UI.openRoom(null, h.id); return; }
    const dec = hitInteractiveDecor(x, y);
    if (dec) SN.pokeDecor(S, dec, emit);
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

  // ------------------------------------------------------------ 多小屋独立室内弹窗 & 厨房 / 家具 DIY
  UI.openRoom = function (tab, houseId) {
    UI.roomOpen = true;
    if (tab) UI.roomTab = tab;
    if (houseId != null) UI.roomHouseId = houseId;
    const { hid } = SN.getRoom(S, UI.roomHouseId);
    UI.roomHouseId = hid;
    UI.roomSel = null; UI.roomDrag = null;
    UI.roomDirty = true;
    UI.syncRoomSize();
    $('#room-modal').hidden = false;
    UI.renderRoomPanel();
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
    if (UI.emit) UI.emit({ type: 'open_room', houseId: hid });
  };
  UI.closeRoom = function () {
    UI.roomOpen = false; UI.roomEdit = false; UI.roomDrag = null; UI.roomSel = null;
    $('#room-modal').hidden = true;
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };

  function roomCoords(e) {
    const cv = $('#room-cv'), r = cv.getBoundingClientRect();
    const { spec } = SN.getRoom(S, UI.roomHouseId);
    return { x: ((e.clientX - r.left) / (r.width || 1)) * spec.w, y: ((e.clientY - r.top) / (r.height || 1)) * spec.h };
  }
  function hitRoomFurn(x, y) {
    const { room } = SN.getRoom(S, UI.roomHouseId);
    const isFl = (it) => (SN.FURN[it.k] && SN.FURN[it.k].layer === 'floor') ? 1 : 0;
    const items = (room && room.items) ? room.items.slice().sort((a, b) => (isFl(a) - isFl(b)) || (b.y - a.y)) : [];
    for (const it of items) { const r = R.furnRect(it); if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return it; }
    return null;
  }
  function hitRoomDango(x, y) {
    const { hid } = SN.getRoom(S, UI.roomHouseId);
    const ds = SN.inHouseDangos(S, hid).sort((a, b) => b.ry - a.ry);
    for (const d of ds) { if (Math.abs(x - d.rx) <= 24 && y >= d.ry - 48 && y <= d.ry + 6) return d; }
    return null;
  }

  function initRoomEvents() {
    $('#room-close-btn').addEventListener('click', UI.closeRoom);
    $('#room-edit-btn').addEventListener('click', () => {
      UI.roomEdit = !UI.roomEdit; UI.roomSel = null; UI.roomDrag = null; UI.roomDirty = true;
      UI.renderRoomPanel();
    });
    const rh = $('#room-houses');
    if (rh) rh.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hid]'); if (!b) return;
      UI.roomHouseId = +b.dataset.hid; UI.roomSel = null; UI.roomDrag = null; UI.roomDirty = true;
      UI.syncRoomSize(); UI.renderRoomPanel();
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
      if (d) { SN.pet(S, d, emit); UI.roomDirty = true; SN.markDirty && SN.markDirty(); return; }
      const f = hitRoomFurn(pt.x, pt.y);
      if (f && SN.pokeRoomFurn) {
        SN.pokeRoomFurn(S, f, UI.roomHouseId, emit);
        UI.roomDirty = true; SN.markDirty && SN.markDirty();
      }
    });
    rcv.addEventListener('pointermove', (e) => {
      const pt = roomCoords(e);
      if (UI.roomEdit && UI.roomDrag) {
        SN.roomMove(S, UI.roomDrag.id, Math.round((pt.x - UI.roomDrag.ox) / 4) * 4, Math.round((pt.y - UI.roomDrag.oy) / 4) * 4, UI.roomHouseId);
        SN.markDirty && SN.markDirty(); rcv.style.cursor = 'grabbing'; return;
      }
      rcv.style.cursor = UI.roomEdit ? (hitRoomFurn(pt.x, pt.y) ? 'grab' : 'default') : ((hitRoomDango(pt.x, pt.y) || hitRoomFurn(pt.x, pt.y)) ? 'pointer' : 'default');
    });
    const endRoomDrag = () => { UI.roomDrag = null; };
    rcv.addEventListener('pointerup', endRoomDrag);
    rcv.addEventListener('pointercancel', endRoomDrag);
    rcv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!UI.roomEdit) return;
      const pt = roomCoords(e), f = hitRoomFurn(pt.x, pt.y);
      if (f) {
        const res = SN.roomRemove(S, f.id, UI.roomHouseId, true);
        if (res.ok) { UI.toast(`已将「${res.name}」收回家具背包（可免费摆进任意小屋）`); UI.roomSel = null; UI.roomDirty = true; UI.dirty = true; SN.markDirty && SN.markDirty(); }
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
      case 'home-all': for (const d of S.dangos) if (!d.inHouse) SN.sendHome(S, d, emit, true, UI.roomHouseId); UI.toast('把草地上的团灵都叫进这间屋子啦～'); break;
      case 'out-all': for (const d of S.dangos) if (d.inHouse) SN.leaveHouse(S, d, emit); UI.toast('大家精神满满出门干活啦！'); break;
      case 'go-home': {
        const d = S.dangos.find((x) => x.id === +v);
        if (d) { if (d.inHouse && d.inHouse !== UI.roomHouseId) SN.leaveHouse(S, d, emit); SN.sendHome(S, d, emit, true, UI.roomHouseId); }
        break;
      }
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
      case 'fset': UI.roomFurnSet = v || 'all'; break;
      case 'go-luxury': UI.closeRoom(); S.settings.open = true; S.settings.tab = 'dango'; UI.dangoSub = 'gacha'; UI.layout(); UI.dirty = true; break;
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
        const r = SN.roomPlace(S, b.dataset.id, null, null, emit, UI.roomHouseId);
        if (r.ok) { UI.roomEdit = true; UI.roomSel = r.item.id; UI.toast(r.fromBag ? `从背包免费摆入了「${SN.FURN[b.dataset.id].name}」！` : `放入了「${SN.FURN[b.dataset.id].name}」，可以拖动摆放位置～`); }
        else UI.toast(r.error);
        break;
      }
      case 'bag-furn': {
        const r = SN.roomRemove(S, +v, UI.roomHouseId, true);
        if (r.ok) { UI.roomSel = null; UI.toast(`已将「${r.name}」收回家具背包～`); }
        break;
      }
      case 'rm-furn': {
        const r = SN.roomRemove(S, +v, UI.roomHouseId, false);
        if (r.ok) { UI.roomSel = null; UI.toast(r.bagged ? `限定家具「${r.name}」已安全收回背包！` : `卖掉了 ${r.name}（返还 ${r.refund} 金币）`); }
        break;
      }
    }
    UI.roomDirty = true; UI.dirty = true; SN.markDirty && SN.markDirty();
  }

  UI.renderRoomPanel = function () {
    if (!UI.roomOpen) return;
    const { house, hid, room, spec } = SN.getRoom(S, UI.roomHouseId);
    UI.roomHouseId = hid;
    const allHouses = SN.houses(S);
    const rs = SN.roomStats(S, hid);
    $('#room-title').textContent = `🏠 ${spec.name} · ${spec.tier}`;
    $('#room-stat').textContent = `${rs.grade} · 舒适 ${rs.comfort} · 家具 ${rs.count}/${rs.maxFurn} · 体力×${rs.stamMul}`;
    const rh = $('#room-houses');
    if (rh) {
      if (allHouses.length > 1) {
        rh.hidden = false;
        rh.innerHTML = allHouses.map((hi, idx) => {
          const sp = SN.houseSpec(hi), inC = SN.inHouseDangos(S, hi.id).length;
          return `<button class="dchip ${hi.id === hid ? 'on' : ''}" data-hid="${hi.id}">🏠 ${sp.name}${allHouses.filter((o) => o.k === hi.k).length > 1 ? ' #' + (idx + 1) : ''}${inC ? ` (${inC}只)` : ''}</button>`;
        }).join('');
      } else rh.hidden = true;
    }
    const eb = $('#room-edit-btn');
    eb.textContent = UI.roomEdit ? '✓ 完成摆放' : '✎ 摆家具';
    eb.classList.toggle('on', UI.roomEdit);
    const rtip = $('#room-tip');
    if (rtip) rtip.textContent = UI.roomEdit ? '✎ 拖动摆位 · 右键收回背包' : '👆 点家具 / 团灵可互动';
    const rt = UI.roomTab || 'inside';
    $('#room-tabs').innerHTML = `<div class="seg wide">${[['inside', '屋里'], ['kitchen', '厨房'], ['furn', '家具']].map(([k, n]) => `<button class="${rt === k ? 'on' : ''}" data-rtab="${k}">${n}</button>`).join('')}</div>`;
    let h = '';
    if (rt === 'inside') {
      const inHere = SN.inHouseDangos(S, hid).length;
      h += `<div class="btns"><button class="btn sm" data-ract="home-all">🛏️ 叫进这间屋</button><button class="btn sm" data-ract="out-all">☀️ 全体出门</button></div>`;
      h += `<div class="hint">本屋 ${inHere} 只 · 空间 ${spec.w}×${spec.h}（容 ${spec.maxFurn} 件家具）· 料理效果 ×${rs.foodMul}</div>`;
      for (const d of S.dangos) {
        const where = !d.inHouse ? '草地' : (d.inHouse === hid || (d.inHouse === true && SN.house(S) && SN.house(S).id === hid)) ? '在本屋' : `在${SN.houseSpec(SN.house(S, d.inHouse)).name}`;
        h += `<div class="rcard">${ico(dangoThumb(d), 'ico m')}<div class="ri"><div class="nm">${d.name} <small>${where}</small></div>${miniBars(d)}` +
          `<div class="rbtns">${where === '在本屋' ? `<button class="btn sm" data-ract="go-out" data-v="${d.id}">出门</button>` : `<button class="btn sm" data-ract="go-home" data-v="${d.id}">进本屋</button>`}` +
          `<button class="btn sm" data-ract="rpet" data-v="${d.id}">摸摸</button><button class="btn sm" data-ract="qfeed" data-v="${d.id}">喂食</button></div></div></div>`;
      }
    } else if (rt === 'kitchen') {
      const p = S.pantry || {};
      const baseIng = ['carrot', 'tomato', 'strawberry', 'pumpkin', 'grape', 'sakura_berry', 'starfruit', 'carp', 'star', 'clown'];
      const pKeys = Object.keys(SN.ING_NAME).filter((k) => (p[k] || 0) > 0 || baseIng.includes(k));
      h += '<div class="pantry">' + pKeys.map((k) => `<span class="pchip" title="${SN.ING_NAME[k]}">${ico(SN.ING_ICO[k], 'ico xs')}${p[k] || 0}</span>`).join('') + '</div>';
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
      if (rs.sets && rs.sets.length) {
        h += `<div class="resbar">✨ 套装共鸣：${rs.sets.map((x) => `【${x.name}】${x.tier}件套`).join(' · ')}</div>`;
      }
      const curSet = UI.roomFurnSet || 'all';
      const furnOwned = Array.isArray(S.furnOwned) ? S.furnOwned : [];
      h += `<div class="dpick"><button class="dchip ${curSet === 'all' ? 'on' : ''}" data-ract="fset" data-v="all">全部 (${furnOwned.length}/${SN.FURN_ORDER.length})</button>` +
        SN.FURN_SET_ORDER.map((sid) => {
          const ks = SN.FURN_ORDER.filter((k) => SN.FURN[k].set === sid);
          const gotN = ks.filter((k) => furnOwned.includes(k)).length;
          return `<button class="dchip ${curSet === sid ? 'on' : ''}" data-ract="fset" data-v="${sid}">${SN.FURN_SETS[sid].name} ${gotN}/${ks.length}</button>`;
        }).join('') + '</div>';
      h += `<div class="hint">容量 ${rs.count}/${rs.maxFurn}；右键家具可免费收回背包，换到其他更大的小屋里摆！</div>`;
      if (UI.roomSel != null) {
        const selIt = room && room.items.find((o) => o.id === UI.roomSel);
        if (selIt) {
          const sf = SN.FURN[selIt.k];
          h += `<div class="row"><span>已选：<b>${sf.name}</b></span><div style="display:flex;gap:4px"><button class="btn sm" data-ract="bag-furn" data-v="${selIt.id}">收进背包</button>` +
            (sf.gachaOnly ? '' : `<button class="btn sm warn" data-ract="rm-furn" data-v="${selIt.id}">卖半价</button>`) + `</div></div>`;
        }
      }
      const bag = S.furnBag || {};
      for (const k of SN.FURN_ORDER) {
        const f = SN.FURN[k];
        if (curSet !== 'all' && f.set !== curSet) continue;
        const ownN = (room && room.items.filter((o) => o.k === k).length) || 0;
        const bagN = bag[k] || 0;
        const actBtn = bagN > 0
          ? `<button class="btn sm on" data-ract="buy-furn" data-id="${k}">🎒 背包免费摆 (×${bagN})</button>`
          : f.gachaOnly
            ? `<button class="btn sm" data-ract="go-luxury">✨ 奢华宝匣限定</button>`
            : `<button class="btn sm ${S.coins >= f.cost ? '' : 'dim'}" data-ract="buy-furn" data-id="${k}">🪙${f.cost} 放入</button>`;
        h += `<div class="rcard">${ico(f.ico, 'ico l')}<div class="ri"><div class="nm">${rarTag(f.rarity)} ${f.name} ${ownN ? `<small>屋里×${ownN}</small>` : ''} ${bagN ? `<span class="bagtag">背包×${bagN}</span>` : ''}</div>` +
          `<div class="sub">${f.desc}</div><div class="rbtns">${actBtn}</div></div></div>`;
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
    const stEl = $('#tv-status');
    if (stEl && S && S.tv) {
      if (S.tv.open && S.tv.title) {
        const left = Math.max(0, 180 - Math.floor(S.tv.watchAcc || 0));
        const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
        const stTxt = S.tv.playing ? `▶ 播放中 · 距🍿奖励 ${mm}:${ss}` : (S.tv.paused ? '⏸ 已暂停' : '📺 浏览中');
        const shortT = S.tv.title.length > 16 ? S.tv.title.slice(0, 16) + '…' : S.tv.title;
        stEl.textContent = `${stTxt} · 《${shortT}》`;
      } else {
        stEl.textContent = '可扫码登录 B 站 · 陪看满 3 分钟送🍿爆米花星屑';
      }
    }
  }
  UI.syncTvBar = syncTvBar;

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

  // ------------------------------------------------------------ 🐠 水族馆 / 🛒 旅商猫 / 🃏 翻翻乐弹窗
  UI.openAqua = function () {
    UI.closeRoom(); UI.closeMerch(); UI.closeMemory();
    UI.aquaOpen = true;
    UI._roomDim = { w: 640, h: 266 }; UI.applyScale();
    $('#aqua-modal').hidden = false;
    UI.renderAquaSide();
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.closeAqua = function () {
    UI.aquaOpen = false;
    const el = $('#aqua-modal'); if (el) el.hidden = true;
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.renderAquaSide = function () {
    if (!UI.aquaOpen) return;
    const aq = S.aquarium || { fish: [], bubbles: 0 };
    const st = $('#aqua-stat');
    if (st) st.textContent = `放养 ${aq.fish.length}/${SN.AQUA_MAX || 12} 条 · 待点泡泡 ${aq.bubbles || 0}/${SN.AQUA_BUBBLE_MAX || 8}`;
    let h = '';
    if (aq.fish.length) {
      h += '<div class="hint" style="margin-top:0">缸内游动中（点名字收回）：</div><div class="dpick">';
      for (const f of aq.fish) {
        const def = SN.FISH[f.k];
        if (!def) continue;
        const vt = f.variant !== 'normal' ? `[${SN.VARIANTS[f.variant].name}]` : '';
        h += `<button class="dchip on" data-aact="rm" data-id="${f.id}">${ico(def.ico, 'ico xs')}${vt}${def.name} ✕</button>`;
      }
      h += '</div>';
    }
    h += '<div class="hint">已钓获水产（点即可免费放进缸里游动！）：</div>';
    let any = false;
    for (const fk of SN.FISH_ORDER) {
      const rec = S.stats && S.stats.fish && S.stats.fish[fk];
      if (!rec) continue;
      const def = SN.FISH[fk];
      for (const v of SN.VARIANT_ORDER) {
        if (!(rec[v] > 0)) continue;
        any = true;
        const vt = v !== 'normal' ? `${SN.VARIANTS[v].name}·` : '';
        h += `<div class="rcard">${ico(def.ico, 'ico m')}<div class="ri"><div class="nm">${rarTag(def.rarity)} ${vt}${def.name}</div><div class="sub">图鉴累计 ×${rec[v]}</div></div>` +
          `<button class="btn sm" data-aact="add" data-k="${fk}" data-v="${v}">放养</button></div>`;
      }
    }
    if (!any) h += '<div class="hint">先去草地上的钓鱼池钓上第一条鱼吧～</div>';
    $('#aqua-side').innerHTML = h;
  };

  UI.openMerch = function () {
    if (!SN.merchantActive || !SN.merchantActive(S)) { UI.toast('旅商猫暂时不在草地上，去「种植 → 奇遇」可以摇铃呼唤哦～'); return; }
    UI.closeRoom(); UI.closeAqua(); UI.closeMemory();
    UI.merchOpen = true;
    UI._roomDim = { w: 560, h: 268 }; UI.applyScale();
    $('#merch-modal').hidden = false;
    UI.renderMerch();
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.closeMerch = function () {
    UI.merchOpen = false;
    const el = $('#merch-modal'); if (el) el.hidden = true;
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.renderMerch = function () {
    if (!UI.merchOpen) return;
    if (!SN.merchantActive(S)) { UI.closeMerch(); return; }
    const m = S.merchant, left = Math.max(0, Math.ceil((m.until - Date.now()) / 1000));
    const st = $('#merch-stat');
    if (st) st.textContent = `停留剩余 ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    let h = '<div class="mbox"><h3 style="margin:0 0 5px">📦 高价特需订单（2.5×）</h3>';
    m.orders.forEach((od, idx) => {
      const nm = od.kind === 'crop' ? SN.CROPS[od.id].name : SN.DISHES[od.id].name;
      const ic = od.kind === 'crop' ? SN.CROPS[od.id].ico : SN.DISHES[od.id].ico;
      const have = od.kind === 'crop' ? ((S.pantry && S.pantry[od.id]) || 0) : ((S.dishes && S.dishes[od.id]) || 0);
      const can = !od.done && have >= od.qty;
      h += `<div class="rcard">${ico(ic, 'ico s')}<div class="ri"><div class="nm">${nm} ×${od.qty} <small>(有${have})</small></div>` +
        `<div class="sub">付 🪙${od.coins} + ✦${od.star}</div></div>` +
        `<button class="btn sm ${od.done ? 'dim' : can ? 'on' : 'dim'}" data-mact="order" data-v="${idx}">${od.done ? '已交' : '交货'}</button></div>`;
    });
    h += '</div><div class="mbox"><h3 style="margin:0 0 5px">🏷️ 今日 7 折特惠摊</h3>';
    m.deals.forEach((dl, idx) => {
      const can = !dl.bought && S.coins >= dl.coins;
      h += `<div class="rcard">${ico(dl.ico, 'ico s')}<div class="ri"><div class="nm">${dl.label}</div><div class="sub">特价 🪙${dl.coins}</div></div>` +
        `<button class="btn sm ${dl.bought ? 'dim' : can ? 'on' : 'dim'}" data-mact="deal" data-v="${idx}">${dl.bought ? '已购' : '抢购'}</button></div>`;
    });
    h += '</div>';
    if (m.event) {
      h += `<div class="mbox full"><h3 style="margin:0 0 4px">🍾 漂流奇遇：${m.event.title}</h3><div class="hint" style="margin:0 0 6px">${m.eventDone ? '✨ ' + m.eventReply : m.event.desc}</div>`;
      if (!m.eventDone) {
        h += '<div class="btns" style="margin:0">' + m.event.choices.map((c, ci) => `<button class="btn sm ${ci === 0 ? 'on' : ''}" data-mact="event" data-v="${ci}">${c.label}</button>`).join('') + '</div>';
      }
      h += '</div>';
    }
    $('#merch-body').innerHTML = h;
  };

  UI.openMemory = function (pairs) {
    UI.closeRoom(); UI.closeAqua(); UI.closeMerch();
    UI.memOpen = true; UI.memLock = false;
    UI.memDeck = SN.newMemoryDeck(null, pairs || 6);
    UI._roomDim = { w: 420, h: 268 }; UI.applyScale();
    $('#mem-modal').hidden = false;
    UI.renderMemory();
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.closeMemory = function () {
    UI.memOpen = false; UI.memLock = false;
    const el = $('#mem-modal'); if (el) el.hidden = true;
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.renderMemory = function () {
    if (!UI.memOpen || !UI.memDeck) return;
    const dk = UI.memDeck;
    $('#mem-title').textContent = `🃏 ${dk.theme.name}`;
    $('#mem-stat').textContent = dk.done ? `🎉 通关！${dk.moves} 步 · 最大连击 ×${dk.maxCombo}` : `步数 ${dk.moves} · 连击 ×${dk.combo} · ${dk.matched}/${dk.pairs} 对`;
    const grid = $('#mem-grid');
    grid.style.gridTemplateColumns = `repeat(4, 1fr)`;
    grid.innerHTML = dk.cards.map((c, idx) => {
      const show = c.open || c.matched;
      return `<button class="mcard ${c.matched ? 'hit' : c.open ? 'open' : ''}" data-midx="${idx}">${show ? ico(c.ico, 'ico') : '✦'}</button>`;
    }).join('');
  };

  // ------------------------------------------------------------ 🌦 快捷天气 & 白噪音浮层 + 📷 明信片相机
  UI.openWeatherPop = function () {
    UI.weatherPopOpen = true;
    const pop = $('#weather-pop'), btn = $('#hud-env');
    if (btn) btn.classList.add('on');
    if (pop) pop.hidden = false;
    UI.renderWeatherPop();
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.closeWeatherPop = function () {
    UI.weatherPopOpen = false;
    const pop = $('#weather-pop'), btn = $('#hud-env');
    if (btn) btn.classList.remove('on');
    if (pop) pop.hidden = true;
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.renderWeatherPop = function () {
    const pop = $('#weather-pop');
    if (!pop || !UI.weatherPopOpen) return;
    const envCfg = (S.settings.env = Object.assign({ time: 'auto', weather: 'auto' }, S.settings.env || {}));
    const curEnv = SN.resolveEnv(S);
    const wGrid = SN.ENV_WEATHER_ORDER.map((k) => `<button class="wpchip ${envCfg.weather === k ? 'on' : ''}" data-wpact="w" data-v="${k}">${SN.ENV_WEATHERS[k].ico} ${SN.ENV_WEATHERS[k].name}</button>`).join('');
    const tSeg = SN.ENV_TIME_ORDER.map((k) => `<button class="${envCfg.time === k ? 'on' : ''}" data-wpact="t" data-v="${k}">${SN.ENV_TIMES[k].ico}${SN.ENV_TIMES[k].name}</button>`).join('');
    const aSeg = SN.AMBIENT_MODE_ORDER.map((k) => `<button class="${(S.settings.ambientMode || 'auto') === k ? 'on' : ''}" data-wpact="am" data-v="${k}">${SN.AMBIENT_MODES[k].name}</button>`).join('');
    pop.innerHTML = `<div class="wphd"><b>🌦 四季气象台 · ${SN.ENV_WEATHERS[curEnv.weather].ico}${SN.ENV_WEATHERS[curEnv.weather].name}</b><button class="cm-x" data-wpact="close">✕</button></div>` +
      `<div class="wpgrid">${wGrid}</div>` +
      `<div class="row" style="margin:4px 0"><span>昼夜</span><div class="seg">${tSeg}</div></div>` +
      `<div class="row" style="margin:4px 0"><span>🎧 白噪音</span><button class="btn sm ${S.settings.ambient ? 'on' : ''}" data-wpact="atog">${S.settings.ambient ? '开启中' : '已关闭'}</button><div class="seg">${aSeg}</div></div>` +
      `<div class="row" style="margin:3px 0"><span style="font-size:11px">音量</span><input class="rng" style="flex:1;margin:0 6px" type="range" min="5" max="100" step="5" value="${S.settings.ambientVol ?? 35}" data-wpvol="1"><b id="wp-vol" style="font-size:11px">${S.settings.ambientVol ?? 35}%</b></div>` +
      `<div class="hint" style="margin:3px 0 0">${SN.ENV_WEATHERS[curEnv.weather].desc}</div>`;
  };

  const PHOTO_SKIES = [
    ['day', '☀️ 晴空蓝'], ['dusk', '🌇 晚霞橘'], ['sakura', '🌸 樱花粉'],
    ['night', '🌙 星夜紫'], ['aurora', '🌌 极光夜'], ['transparent', '✨ 透明底'],
  ];
  UI.openPhoto = function () {
    UI.closeRoom(); UI.closeAqua(); UI.closeMerch(); UI.closeMemory(); UI.closeWeatherPop();
    const curEnv = SN.resolveEnv ? SN.resolveEnv(S) : { time: 'day', weather: 'clear' };
    UI.photoSky = curEnv.weather === 'aurora' ? 'aurora' : curEnv.weather === 'sakura' ? 'sakura' : curEnv.time === 'night' ? 'night' : curEnv.time === 'dusk' ? 'dusk' : 'day';
    UI.photoOpen = true;
    UI._roomDim = { w: 520, h: 264 }; UI.applyScale();
    const btn = $('#hud-photo'); if (btn) btn.classList.add('on');
    $('#photo-modal').hidden = false;
    UI.renderPhoto();
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.closePhoto = function () {
    UI.photoOpen = false;
    const btn = $('#hud-photo'); if (btn) btn.classList.remove('on');
    const el = $('#photo-modal'); if (el) el.hidden = true;
    if (SN.Shape && SN.Shape.now) setTimeout(SN.Shape.now, 40);
  };
  UI.renderPhoto = function () {
    if (!UI.photoOpen) return;
    const sk = $('#photo-skies'), pv = $('#photo-preview');
    if (sk) sk.innerHTML = PHOTO_SKIES.map(([id, nm]) => `<button class="btn sm ${UI.photoSky === id ? 'on' : ''}" data-psky="${id}">${nm}</button>`).join('');
    R.draw(S, UI);
    UI.photoData = R.exportPostcard ? R.exportPostcard(S, UI, UI.photoSky) : null;
    if (pv && UI.photoData) pv.innerHTML = `<img src="${UI.photoData.dataUrl}" alt="星屑小窝明信片">`;
  };

  function initExtraModals() {
    const wp = $('#weather-pop');
    if (wp) {
      wp.addEventListener('click', (e) => {
        const b = e.target.closest('[data-wpact]'); if (!b) return;
        const a = b.dataset.wpact, v = b.dataset.v;
        if (a === 'close') { UI.closeWeatherPop(); return; }
        S.settings.env = Object.assign({ time: 'auto', weather: 'auto' }, S.settings.env || {});
        if (a === 'w') { S.settings.env.weather = v; if (R.rebuildGround) R.rebuildGround(); UI.toast(`${SN.ENV_WEATHERS[v].ico} 天气切换：${SN.ENV_WEATHERS[v].name}`); }
        else if (a === 't') { S.settings.env.time = v; if (R.rebuildGround) R.rebuildGround(); UI.toast(`${SN.ENV_TIMES[v].ico} 时间切换：${SN.ENV_TIMES[v].name}`); }
        else if (a === 'atog') { S.settings.ambient = !S.settings.ambient; UI.toast(S.settings.ambient ? '🎧 已开启治愈天气白噪音～' : '🔇 已关闭环境白噪音'); }
        else if (a === 'am') { S.settings.ambientMode = v; }
        if (SN.SFX && SN.SFX.syncAmbient) SN.SFX.syncAmbient(S, SN.resolveEnv(S));
        UI.renderWeatherPop(); UI.dirty = true; SN.markDirty && SN.markDirty();
      });
      wp.addEventListener('input', (e) => {
        const rg = e.target.closest('[data-wpvol]'); if (!rg) return;
        S.settings.ambientVol = Math.max(5, Math.min(100, +rg.value));
        const vl = $('#wp-vol'); if (vl) vl.textContent = S.settings.ambientVol + '%';
        if (SN.SFX && SN.SFX.syncAmbient) SN.SFX.syncAmbient(S, SN.resolveEnv(S));
        SN.markDirty && SN.markDirty();
      });
    }
    const pc = $('#photo-close-btn'), ps = $('#photo-save-btn'), psk = $('#photo-skies');
    if (pc) pc.addEventListener('click', UI.closePhoto);
    if (psk) psk.addEventListener('click', (e) => {
      const b = e.target.closest('[data-psky]'); if (!b) return;
      UI.photoSky = b.dataset.psky; UI.renderPhoto();
    });
    if (ps) ps.addEventListener('click', () => {
      if (!UI.photoData) UI.renderPhoto();
      if (!UI.photoData) return;
      const a = document.createElement('a');
      a.href = UI.photoData.dataUrl; a.download = UI.photoData.filename;
      document.body.appendChild(a); a.click(); a.remove();
      if (SN.SFX) SN.SFX.play(S, 'chime');
      UI.toast(`📷 已保存高清纪念明信片：${UI.photoData.filename}！`, 'rare');
    });

    const ac = $('#aqua-close-btn'), af = $('#aqua-feed-btn'), acv = $('#aqua-cv'), aside = $('#aqua-side');
    if (ac) ac.addEventListener('click', UI.closeAqua);
    if (af) af.addEventListener('click', () => {
      const r = SN.aquaFeed(S, UI.emit);
      if (r.ok) { R.dropAquaFood(192, 48); UI.toast('✨ 撒了一把星光鱼粮，小鱼游过来啦～'); UI.renderAquaSide(); }
      else UI.toast(r.error);
    });
    if (acv) acv.addEventListener('pointerdown', (e) => {
      const r = acv.getBoundingClientRect();
      const x = ((e.clientX - r.left) / (r.width || 1)) * 384, y = ((e.clientY - r.top) / (r.height || 1)) * 214;
      const bub = R.hitAquaBubble(x, y);
      if (bub) {
        const res = SN.aquaPopBubble(S, UI.emit);
        if (res.ok) {
          R.spawnAquaPop(x, y, `+${res.coins}🪙${res.star ? ' +' + res.star + '✦' : ''}`);
          UI.renderAquaSide(); SN.markDirty && SN.markDirty();
        }
        return;
      }
      const fr = SN.aquaFeed(S, UI.emit);
      if (fr.ok) { R.dropAquaFood(x, y); UI.renderAquaSide(); }
    });
    if (aside) aside.addEventListener('click', (e) => {
      const b = e.target.closest('[data-aact]'); if (!b) return;
      if (b.dataset.aact === 'add') {
        const r = SN.aquaAddFish(S, b.dataset.k, b.dataset.v, UI.emit);
        UI.toast(r.ok ? `🐠 已将「${SN.FISH[b.dataset.k].name}」放进星光水族馆！` : r.error);
      } else if (b.dataset.aact === 'rm') {
        SN.aquaRemoveFish(S, +b.dataset.id);
      }
      UI.renderAquaSide(); SN.markDirty && SN.markDirty();
    });

    const mc = $('#merch-close-btn'), mb = $('#merch-body');
    if (mc) mc.addEventListener('click', UI.closeMerch);
    if (mb) mb.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mact]'); if (!b) return;
      const a = b.dataset.mact, v = +b.dataset.v;
      if (a === 'order') {
        const r = SN.merchantFillOrder(S, v, UI.emit);
        UI.toast(r.ok ? `📦 交货成功！+${r.coins} 金币 +${r.star} 星屑` : r.error, r.ok ? 'rare' : '');
      } else if (a === 'deal') {
        const r = SN.merchantBuyDeal(S, v, UI.emit);
        UI.toast(r.ok ? `🏷️ 7 折抢购成功：${r.deal.label}！` : r.error, r.ok ? 'rare' : '');
      } else if (a === 'event') {
        const r = SN.merchantPickEvent(S, v, UI.emit);
        UI.toast(r.ok ? `🍾 ${r.reply}` : r.error, r.ok ? 'rare' : '');
      }
      UI.renderMerch(); UI.dirty = true; SN.markDirty && SN.markDirty();
    });

    const ec = $('#mem-close-btn'), en = $('#mem-new-btn'), eg = $('#mem-grid');
    if (ec) ec.addEventListener('click', UI.closeMemory);
    if (en) en.addEventListener('click', () => UI.openMemory(UI.memDeck ? UI.memDeck.pairs : 6));
    if (eg) eg.addEventListener('click', (e) => {
      const b = e.target.closest('[data-midx]'); if (!b || UI.memLock || !UI.memDeck || UI.memDeck.done) return;
      const dk = UI.memDeck, card = dk.cards[+b.dataset.midx];
      if (!card || card.open || card.matched) return;
      card.open = true;
      const opened = dk.cards.filter((c) => c.open && !c.matched);
      if (opened.length === 2) {
        dk.moves++;
        const [a, c2] = opened;
        if (a.key === c2.key) {
          a.matched = c2.matched = true;
          dk.matched++; dk.combo++; if (dk.combo > dk.maxCombo) dk.maxCombo = dk.combo;
          if (SN.SFX && SN.SFX.playCombo) SN.SFX.playCombo(S, dk.combo);
          if (dk.matched >= dk.pairs) {
            dk.done = true;
            const wr = SN.finishMemoryGame(S, dk.pairs, dk.moves, dk.maxCombo, UI.emit);
            UI.toast(wr.gotBuff ? `🎉 翻翻乐通关！+${wr.coins}🪙 +${wr.star}✦，全农场鼓舞 ×1.12（10分）！` : `🎉 通关啦（${dk.moves} 步）！今日奖励已领完，明天再刷新～`, 'rare');
            UI.dirty = true; SN.markDirty && SN.markDirty();
          }
        } else {
          dk.combo = 0; UI.memLock = true;
          setTimeout(() => { a.open = false; c2.open = false; UI.memLock = false; UI.renderMemory(); }, 620);
        }
      }
      UI.renderMemory();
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
    if (UI.aquaOpen) R.drawAquarium($('#aqua-cv'), S);
    if (UI.merchOpen && (t | 0) !== UI._mlt) { UI._mlt = t | 0; UI.renderMerch(); }
    // 团灵状态文字 & 探险倒计时轻量刷新
    if (S.settings.tab === 'dango' && !$('#panel').hidden && ((t * 2) | 0) !== UI._lt) {
      UI._lt = (t * 2) | 0;
      for (const d of S.dangos) { const el = document.querySelector(`[data-st="${d.id}"]`); if (el) el.textContent = `${dangoStatus(d)} · 完成 ${d.done}`; }
    }
    if (S.settings.tab === 'farm' && UI.farmSub === 'exp' && S.expedition && !$('#panel').hidden && (t | 0) !== UI._elt) {
      UI._elt = t | 0;
      const cd = $('#exp-cd'), bar = $('#exp-bar');
      if (SN.expeditionReady(S)) { UI.dirty = true; }
      else if (cd) {
        const left = Math.max(0, Math.ceil((S.expedition.endAt - Date.now()) / 1000));
        const total = Math.max(1, (S.expedition.endAt - S.expedition.startAt) / 1000);
        cd.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        if (bar) bar.style.width = `${Math.min(100, Math.max(2, Math.round(((total - left) / total) * 100)))}%`;
      }
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
