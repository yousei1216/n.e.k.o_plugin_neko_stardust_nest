/* main.js — 启动、主循环、存档、离线结算。 */
(function (G) {
  'use strict';
  const SN = G.SN, R = SN.R, UI = SN.UI, B = SN.Bridge;
  let S, dirty = false, lastSave = 0, lastTick = performance.now();

  SN.markDirty = () => { dirty = true; };

  function emit(e) {
    R.spawn(e, S);
    dirty = true;
    if (e.type === 'ripe' && e.variant !== 'normal') {
      const v = SN.VARIANTS[e.variant];
      UI.toast(`✦ ${SN.CROPS[e.crop].name}长出了「${v.name}」品种！`, 'rare');
      const d = nearest(e.plot);
      if (d) { d.emo = 'excited'; d.emoT = 4; }
    } else if (e.type === 'harvest' && e.variant !== 'normal') {
      UI.toast(`收获了 ${SN.VARIANTS[e.variant].name}${SN.CROPS[e.crop].name}！+${e.value}`, 'rare');
    } else if (e.type === 'catch' && e.variant !== 'normal') {
      UI.toast(`钓到了 ${SN.VARIANTS[e.variant].name}${SN.FISH[e.fish].name}！+${e.value}`, 'rare');
    } else if (e.type === 'catch' && e.fish === 'koi') {
      UI.toast(`钓到了 ${SN.FISH.koi.name}！+${e.value}`, 'rare');
    } else if (e.type === 'gacha_dango') {
      const d = e.dango, r = e.rarity;
      const srLabel = (SN.ROLES[d.role] && SN.ROLES[d.role].rarity === 'SR')
        ? `✦ 抽到了 SR 猫猫团灵「${d.name}」（${SN.ROLES[d.role].name}）！`
        : `✦ 抽到了 SR ${SN.COATS[d.coat].name}${SN.ROLES[d.role].name}「${d.name}」！`;
      UI.toast(r === 'SSR' ? `✦ 传说降临！抽到了 SSR「${d.name}」！` : r === 'SR' ? srLabel : `抽到了 ${SN.ROLES[d.role].name}「${d.name}」`, r === 'R' ? '' : 'rare');
    } else if (e.type === 'gacha_gear') {
      UI.toast(e.isNew ? `✦ 解锁装扮「${e.item.name}」！` : `重复「${e.item.name}」，返还 +${e.refundStar} 星屑`, e.item.rarity === 'SR' && e.isNew ? 'rare' : '');
    } else if (e.type === 'gacha_luxury' && e.kind === 'furn' && e.rarity === 'SSR') {
      UI.toast(`✦ 奢华闪光！抽到 SSR 华丽限定家具「${e.furn.name}」！`, 'rare');
    } else if (e.type === 'gacha_figurine' && e.fig) {
      UI.toast(e.isNew ? `✨ 终极奇迹！解锁 UR 猫娘手办「${e.fig.name}」！` : `✨ 抽到 UR「${e.fig.name}」，转化 +${e.refundStar} 星屑`, 'rare');
    } else if (e.type === 'tv_reward') {
      UI.toast(`🍿 和团灵一起看片奖励：+${e.stardust} 星屑、+${e.coins} 金币！`, 'rare');
    } else if (e.type === 'hybrid_unlock' && e.hybrid) {
      UI.toast(`🌱 发现新星光杂交配方【${e.hybrid.name}】！对应 UR 奇迹概率 ×5！`, 'rare');
    } else if (e.type === 'merchant_arrive') {
      UI.toast('🛒 星海旅商猫开着小货车来串门啦！点货车或左上角 🛒 逛逛～', 'rare');
    } else if (e.type === 'broke') {
      const d = nearest(e.plot);
      if (d) { d.emo = 'sad'; d.emoT = 3; }
    }
    if (e.type === 'harvest' || e.type === 'catch' || e.type === 'catch_bug' || e.type === 'exp_claim' || e.type === 'hybrid_unlock') {
      UI.dirty = UI.dirty || S.settings.tab === 'codex';
    }
    if (SN.SFX) {
      if (e.type === 'pet') SN.SFX.play(S, 'pet');
      else if (e.type === 'harvest') SN.SFX.play(S, e.variant !== 'normal' ? 'rare' : 'harvest');
      else if (e.type === 'catch') SN.SFX.play(S, e.isUr ? 'ur' : e.variant !== 'normal' ? 'rare' : 'harvest');
      else if (e.type === 'catch_bug') SN.SFX.play(S, e.def && e.def.rarity === 'UR' ? 'ur' : 'bug');
      else if (e.type === 'ur_crop' || e.type === 'gacha_figurine' || e.type === 'hybrid_unlock') SN.SFX.play(S, 'ur');
      else if (e.type === 'gacha_luxury' && (e.rarity === 'SSR' || e.rarity === 'UR')) SN.SFX.play(S, 'ur');
      else if (e.type === 'gacha_dango' && e.rarity === 'SSR') SN.SFX.play(S, 'ur');
      else if (e.type === 'aqua_bubble') SN.SFX.play(S, 'splash');
      else if (e.type === 'aqua_feed' || e.type === 'merchant_deal') SN.SFX.play(S, 'soft');
      else if (e.type === 'merchant_order' || e.type === 'memory_win') SN.SFX.play(S, 'rare');
      else if (e.type === 'merchant_arrive' || e.type === 'merchant_event') SN.SFX.play(S, 'chime');
      else if (e.type === 'poke_decor') SN.SFX.play(S, e.sfx || 'chime');
      else if (e.type === 'poke_room_furn') SN.SFX.play(S, e.sfx || 'soft');
      else if (e.type === 'wish' || e.type === 'exp_claim' || e.type === 'poke_figurine') SN.SFX.play(S, 'chime');
    }
    if (SN.Neko) SN.Neko.onEvent(e, S);          // 猫娘联动钩子
  }
  UI.emit = emit;

  function nearest(plot) {
    let best = null, bd = 1e9;
    for (const d of S.dangos) { const dd = Math.hypot(d.x - plot.x, d.y - plot.y); if (dd < bd) { bd = dd; best = d; } }
    return best;
  }

  SN.saveNow = function () {
    S.savedAt = Date.now();
    dirty = false; lastSave = performance.now();
    return B.save(SN.serialize(S));
  };

  async function boot() {
    await R.load();
    await B.init();
    const raw = await B.load();
    const view = { w: innerWidth, h: innerHeight };
    let restoreErr = null;
    try { S = SN.restore(raw, view); }
    catch (e) { restoreErr = e; console.error('restore failed', e); S = SN.restore(null, view); }
    SN.S = S;

    const canvas = document.getElementById('c');
    R.init(canvas, S);
    UI.init(S);
    if (restoreErr) {
      B.cmd('backup_save');      // 把坏掉的存档单独留一份，再用默认存档开局
      UI.toast('存档读取出错，已用默认存档开局（原存档已备份）');
    }
    UI.applyAppearance();         // 把保存的小窗大小 / 位置 / 透明度再确认一遍

    // 离线结算
    if (raw) {
      const away = (Date.now() - S.savedAt) / 1000;
      if (away > 90) {
        const r = SN.catchUp(S, away);
        if (r.harvested > 0 || (r.fished || 0) > 0 || r.coins > 0) { UI.welcome(r); SN.Neko && SN.Neko.welcome(r, S); }
      }
    }
    // 让团灵一开始就待在田地附近
    for (const d of S.dangos) { d.x = Math.min(d.x, S.view.w - SN.TAB_W - 40); }

    // 画第一帧后才把轮廓发给宿主 → 小窗直接以正确形状现身
    R.update(0); R.draw(S, UI);
    SN.Shape.start(canvas);
    requestAnimationFrame(() => requestAnimationFrame(() => SN.Shape.now && SN.Shape.now()));

    // 窗口隐藏 / 最小化时自动暂停高频渲染循环，零 GPU 浪费；恢复可见时丝滑接续！
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { lastFrame = performance.now(); }
    });
    // 浏览器音频策略：首次任意点击时按保存偏好自动激活治愈环境白噪音
    addEventListener('pointerdown', () => {
      if (S && S.settings && S.settings.ambient && SN.SFX && SN.SFX.syncAmbient) {
        SN.SFX.syncAmbient(S, SN.resolveEnv ? SN.resolveEnv(S) : null);
      }
    }, { once: true });
    setInterval(simStep, 100);
    requestAnimationFrame(frame);
    setInterval(() => { if (dirty || performance.now() - lastSave > 20000) SN.saveNow(); }, 4000);
    setInterval(() => { if (Date.now() - (UI.hold || 0) > 700 && !UI.holding) UI.dirty = true; }, 2500);
    // B 站小电视实时状态/弹幕遥测（仅在小电视开启且连上宿主时每 2.5 秒轮询一次）
    setInterval(async () => {
      if (!B.ok || !S || !S.tv || !S.tv.open) return;
      try {
        const info = await B.cmd('tv_state');
        if (info) {
          SN.onTvTelemetry(S, info, emit);
          if (UI.syncTvBar) UI.syncTvBar();
        }
      } catch (e) { /* ignore */ }
    }, 2500);
    // 挂机期间每隔 30 分钟轻声试探一次官方猫娘 API（严格受宿主安静/普通/话痨限频与夜间免打扰控制）
    setInterval(() => { if (SN.Neko && SN.Neko.ambientTick) SN.Neko.ambientTick(S); }, 30 * 60 * 1000);
    document.getElementById('panel').addEventListener('pointerdown', () => { UI.hold = Date.now(); });
    addEventListener('pagehide', () => B.beacon(SN.serialize(S)));
    addEventListener('beforeunload', () => B.beacon(SN.serialize(S)));

    // 心跳：NEKO 的插件服务消失（NEKO 退出）→ 自己关窗。Job Object 之外的第二道保险。
    // 两路都检查：插件服务（NEKO 主体）+ 本地通信桥（插件进程），任何一路连续 3 次（15 秒）连不上就存档并关闭。
    let fails = 0;
    setInterval(async () => {
      if (!B.ok) return;
      let alive = true;
      try { const r = await fetch('/plugin/neko_stardust_nest/ui-info', { cache: 'no-store' }); if (!r.ok) alive = false; } catch (e) { alive = false; }
      if (alive) { try { await B.ping(); } catch (e) { alive = false; } }
      fails = alive ? 0 : fails + 1;
      if (fails >= 3) { SN.saveNow(); window.close(); }
    }, 5000);
  }

  function simStep() {
    const now = performance.now();
    let dt = (now - lastTick) / 1000;
    lastTick = now;
    if (dt > 3) {                           // 电脑睡眠 / 窗口被挂起很久：当离线处理
      const r = SN.catchUp(S, dt);
      if (r.harvested > 0 || (r.fished || 0) > 0) { UI.welcome(r); SN.Neko && SN.Neko.welcome(r, S); }
      return;
    }
    SN.tick(S, dt, { emit });
  }

  let lastFrame = performance.now();
  function frame(now) {
    if (document.hidden) { requestAnimationFrame(frame); return; }
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    R.update(dt);
    R.draw(S, UI);
    UI.frame(now / 1000);
    if (SN.Shape) {
      SN.Shape.fast = !!UI.drag || S.dangos.some((d) => d.st === 'held' || d.st === 'fly');
      if (SN.Shape.onFrame) {
        const skyH = Math.ceil((R.oy || 0) + (SN.GROUND_TOP + 28) * (R.zoom || 1));
        SN.Shape.onFrame(skyH);
      }
    }
    requestAnimationFrame(frame);
  }

  boot().catch((e) => { console.error(e); document.title = '星屑小窝'; });
})(typeof globalThis !== 'undefined' ? globalThis : window);
