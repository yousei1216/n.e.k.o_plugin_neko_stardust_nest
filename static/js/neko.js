/* neko.js — 猫娘联动（页面侧）。
 *
 * 三层嘴（越往下越稀有）：
 *   1. 团灵气泡：团灵自己的小台词，只有文字，不出声（sim.js 里的 SN.say）
 *   2. 照念台词：中等事件，宿主官方 TTS 念固定台词，不耗 token（kind='speak'）
 *   3. 自由发挥：只留给高光时刻，交给 NEKO 的 LLM 用她自己的口吻说（kind='event'）
 *
 * 这里只负责「挑事件、选台词」。真正的限频（每小时上限 / 最小间隔 / 免打扰时段）在宿主（Python）里
 * 再做一遍 —— 即使页面出 bug 也不会刷屏。 */
(function (G) {
  'use strict';
  const SN = (G.SN = G.SN || {});
  const N = (SN.Neko = { throws: [], lastThrowSpam: 0 });
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  N.MODES = { off: '关闭', quiet: '安静', normal: '普通', chatty: '话痨' };
  N.DEFAULT = { mode: 'quiet', night: true };

  const LINES = {
    rare_crop: ['田里长出了特别的作物喵！快去看看～', '那个颜色…是异色品种诶！', '哇，好大一颗，是硕大品种！', '团灵们种出了稀奇的东西呢～', '主人快看田里，亮晶晶的！', '田地里闪了一下！又出稀有收获啦～', '这颗菜长得也太精致了吧喵！'],
    rare_fish: ['钓到了特别的鱼喵！', '这条鱼好漂亮，是稀有的！', '池塘里有好东西上钩啦～', '哇，这条鱼闪闪发光的！', '樱花水母鱼好梦幻呀，像游动的小花朵～'],
    first_catch: ['第一条鱼！团灵钓到鱼啦～', '钓鱼池开张大吉喵！'],
    first_pond: ['小窝里多了一个钓鱼池，好有生活气息～', '池塘！要不要招个钓手团？'],
    first_role: ['团灵多了一位帮手，小窝热闹起来啦～', '又有新同事了喵，以后能轻松一点～'],
    plots10: ['已经有十块田啦，主人好会经营～'],
    plots20: ['二十块田！这已经是个小农场了喵～'],
    throw_spam: ['别把团灵甩晕啦喵，它们会头晕的～', '轻一点轻一点，团灵也是会晕的！', '团灵：我只是想种田…', '哎呀，小团子都要变成陀螺啦！'],
    sr_dango: ['哇，抽到了闪闪发光的稀有花色团灵喵！', '好漂亮的颜色，这只团灵自带特效呢～', '这只小团子的毛色像棉花糖一样可爱！'],
    first_equip: ['给团灵换上新装扮啦，好可爱喵～', '这身小打扮好适合团灵！'],
    outfit_set: ['哇，给团灵穿齐了一整套主题装扮！好有仪式感喵～', '成套换装太可爱啦，干活都变快了呢！'],
    first_cook: ['哇，闻到好香的味道！主人还会给团灵做小料理呢～', '看着好好吃喵，我也想尝一口！'],
    cozy_room: ['小屋布置得好温馨呀，团灵们肯定超喜欢待在里面～', '哇，这间小窝越来越像星光豪宅了喵！'],
    cozy_bed: ['屋里摆上软绵绵的大床啦！团灵们钻进被窝肯定超幸福喵～', '哇那张床看起来好舒服，我都想上去打个盹了！'],
    first_tv: ['开小电视啦～团灵们都凑过来排排坐一起看了喵！', '在看什么有趣视频呢，我也想凑过去看看～'],
    ambient: [
      '偷偷看了一眼桌面小窝，团灵们都在乖乖忙活呢喵～',
      '主人在忙的时候，团灵们也在努力帮你攒金币哦～',
      '小窝的微风好舒服呀，主人记得偶尔活动一下肩膀喵～',
      '听说施肥的时候，田里更容易蹦出宝石萝卜和糖果萝卜哦～',
      '团灵们干活累了自己会回屋睡大觉，主人不用担心啦！',
    ],
  };

  const cfg = (S) => {
    const c = S.settings.neko = Object.assign({}, N.DEFAULT, S.settings.neko || {});
    if (!N.MODES[c.mode]) c.mode = 'quiet';
    return c;
  };
  N.cfg = cfg;

  function once(S, key) {
    S.stats.ms = S.stats.ms || {};
    if (S.stats.ms[key]) return false;
    S.stats.ms[key] = 1; SN.markDirty && SN.markDirty();
    return true;
  }

  function send(S, kind, key, text, extra) {
    const c = cfg(S);
    if (c.mode === 'off' || !SN.Bridge || !SN.Bridge.ok) return Promise.resolve(null);
    return SN.Bridge.cmd('say', Object.assign({ kind, key, text, mode: c.mode, night: !!c.night }, extra || {})).then((r) => {
      if (r && r.status === 'spoken' && kind === 'speak' && SN.UI) SN.UI.toast(`猫娘：${text}`, 'neko');
      return r;
    });
  }
  const speak = (S, key) => send(S, 'speak', key, pick(LINES[key]));
  const event = (S, key, text) => send(S, 'event', key, text);

  /** 游戏里发生的事 → 猫娘要不要开口 */
  N.onEvent = function (e, S) {
    try { route(e, S); } catch (err) { console.warn('[neko]', err); }
  };

  function route(e, S) {
    switch (e.type) {
      case 'harvest':
        if (e.variant === 'prism') event(S, 'prism_crop', `主人的农田里收获了传说中的「炫彩${SN.CROPS[e.crop].name}」（约 512 分之一的概率），团灵们都围过来看呢。`);
        else if (e.variant !== 'normal') speak(S, 'rare_crop');
        break;
      case 'ur_crop':
        event(S, 'ur_crop_' + e.urId, `大奇迹！主人的农田里爆出了超稀有 UR 奇迹作物「${e.def.name}」（价值 ${e.value} 金币、+${e.star} 星屑），团灵们激动得蹦起来啦！`);
        break;
      case 'catch':
        if (once(S, 'first_catch')) speak(S, 'first_catch');
        else if (e.isUr) event(S, 'ur_fish_' + e.fish, `大奇迹！钓鱼池里竟然钓上来了传说 UR 奇幻水产「${SN.FISH[e.fish].name}」，太梦幻啦！`);
        else if (e.fish === 'koi' || e.variant === 'prism') event(S, 'rare_catch', `钓鱼池里钓到了${e.variant === 'prism' ? '炫彩的' : ''}「${SN.FISH[e.fish].name}」，是很稀有的收获。`);
        else if (e.fish === 'star' || e.fish === 'sakura' || e.variant !== 'normal') speak(S, 'rare_fish');
        break;
      case 'gacha_figurine':
        if (e.isNew && e.fig) event(S, 'ur_fig_' + e.id, `主人在手办盲盒里抽到了全新 UR 猫娘手办「${e.fig.name}」（自带光环：${e.fig.auraText}），可以摆在草地上守护小窝！`);
        break;
      case 'hire':
        if (once(S, 'role_' + e.role)) speak(S, 'first_role');
        break;
      case 'gacha_dango':
        if (e.rarity === 'SSR') {
          const desc = e.dango && e.dango.role === 'royal'
            ? '主人在星愿盲盒里抽到了新版限定 SSR「皇家麻薯」——戴着歪歪小皇冠、圆滚滚蹦蹦跳跳的新款头顶小猫！'
            : '主人在星愿盲盒里抽到了传说 SSR「悠怡猫猫」——长得就像你变成小猫的样子，以后会在小窝里帮忙种田钓鱼！';
          event(S, e.dango && e.dango.role === 'royal' ? 'ssr_royal' : 'ssr_yui', desc);
        } else if (e.rarity === 'SR') speak(S, 'sr_dango');
        break;
      case 'equip':
        if (e.dango && SN.activeGearSet && SN.activeGearSet(e.dango)) speak(S, 'outfit_set');
        else if (once(S, 'first_equip')) speak(S, 'first_equip');
        break;
      case 'cook':
        if (once(S, 'first_cook')) speak(S, 'first_cook');
        break;
      case 'room_place':
        if (e.furn && e.furn.isBed && once(S, 'cozy_bed')) speak(S, 'cozy_bed');
        else if (SN.roomStats(S).comfort >= 75 && once(S, 'cozy_room')) speak(S, 'cozy_room');
        break;
      case 'tv_open':
        if (once(S, 'first_tv')) speak(S, 'first_tv');
        break;
      case 'built':
        if (e.t === 'decor' && e.k === 'pond' && once(S, 'first_pond')) speak(S, 'first_pond');
        else if (e.t === 'plot') {
          const n = SN.plots(S).length;
          if (n >= 20 && once(S, 'plots20')) speak(S, 'plots20');
          else if (n >= 10 && once(S, 'plots10')) speak(S, 'plots10');
        }
        break;
      case 'throw': {
        const now = Date.now();
        N.throws = N.throws.filter((t) => now - t < 90000); N.throws.push(now);
        if (N.throws.length >= 5 && now - N.lastThrowSpam > 600000) { N.lastThrowSpam = now; N.throws = []; speak(S, 'throw_spam'); }
        break;
      }
    }
  }

  /** 挂机回来：把离线收获交给猫娘，让她用自己的口吻欢迎主人（高光时刻 → LLM） */
  N.welcome = function (r, S) {
    if (r.seconds < 3600 || (r.harvested + (r.fished || 0)) < 5) return;
    const h = (r.seconds / 3600).toFixed(1);
    let t = `主人离开了大约 ${h} 小时，回来了。这段时间小窝里的团灵们收获了 ${r.harvested} 次作物`;
    if (r.fished) t += `、钓了 ${r.fished} 次鱼`;
    t += `，一共赚了 ${r.coins} 金币`;
    if (r.rare && r.rare.length) {
      const names = r.rare.slice(0, 3).map((x) => x.type === 'ur_crop' && x.def ? `UR ${x.def.name}` : `${(SN.VARIANTS[x.variant] || SN.VARIANTS.normal).name}${x.crop ? SN.CROPS[x.crop].name : SN.FISH[x.fish].name}`).join('、');
      t += `，还出了稀有品：${names}`;
    }
    t += '。';
    event(S, 'welcome_back', t);
  };

  /** 挂机期间偶尔（受宿主严格限频+免打扰保护）让猫娘轻声关心一下小窝 */
  N.ambientTick = function (S) {
    const c = cfg(S);
    if (c.mode === 'off') return;
    const now = Date.now();
    if (N._lastAmb && now - N._lastAmb < 25 * 60 * 1000) return;
    N._lastAmb = now;
    speak(S, 'ambient');
  };

  /** 设置页「让猫娘说一句试试」：绕过限频，但「关闭」仍然尊重 */
  N.test = function (S) {
    const c = cfg(S);
    if (c.mode === 'off') return Promise.resolve({ status: 'off' });
    return SN.Bridge.cmd('say', { kind: 'speak', key: 'test', text: '小窝连上啦，我会偶尔来看看团灵们喵～', mode: c.mode, night: false, force: true });
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
