/* data.js — 静态数据表。所有可扩展内容（作物 / UR奇迹 / 奇幻鱼 / 团灵 / 套装 / 卧室家具 / 官方UR手办 / 建造目录）都在这里登记。 */
(function (G) {
  'use strict';
  const SN = (G.SN = G.SN || {});

  SN.VER = 1;
  SN.K = 0.7;               // 全局缩放：场景里所有素材都按 70% 绘制
  SN.GROUND_FRAC = 0.34;    // 草地上沿占窗口高度的比例
  SN.GROUND_TOP = 102;      // 草地上沿（窗口坐标，CSS px）—— 由 SN.setView 随窗口高度更新
  SN.TAB_W = 64;            // 右侧标签栏宽度
  SN.GRID = 8;              // 建造对齐网格
  SN.WATER_MAX = 180;       // 一次浇水能撑多少秒
  SN.FERT_TIME = 300;       // 一次施肥持续秒数
  SN.OFFLINE_CAP = 12 * 3600; // 离线结算上限（秒）
  SN.DEFAULT_H = 300;       // 默认小窗高度（CSS px，玩家可在设置里调）

  SN.setView = function (w, h) { SN.GROUND_TOP = Math.round(h * SN.GROUND_FRAC); };

  // 6 种常规作物（保留胡萝卜/番茄/草莓原始数值确保经济节奏平滑）
  SN.CROPS = {
    carrot:     { name: '胡萝卜',     grow: 180,  seed: 4,   sell: 9,   ico: 'icon_carrot',     seedIco: 'icon_seed_carrot' },
    tomato:     { name: '番茄',       grow: 600,  seed: 15,  sell: 40,  ico: 'icon_tomato',     seedIco: 'icon_seed_tomato' },
    blueberry:  { name: '月亮蓝莓',   grow: 900,  seed: 28,  sell: 76,  ico: 'icon_blueberry',  seedIco: 'icon_seed_blueberry' },
    strawberry: { name: '草莓',       grow: 1800, seed: 45,  sell: 110, ico: 'icon_strawberry', seedIco: 'icon_seed_strawberry' },
    peach:      { name: '蜜桃小瓜',   grow: 2700, seed: 80,  sell: 210, ico: 'icon_peach',      seedIco: 'icon_seed_peach' },
    sunflower:  { name: '星光向日葵', grow: 4200, seed: 130, sell: 360, ico: 'icon_sunflower',  seedIco: 'icon_seed_sunflower' },
  };
  SN.CROP_ORDER = ['carrot', 'tomato', 'blueberry', 'strawberry', 'peach', 'sunflower'];

  // UR 奇迹作物：种任何菜成熟收获时都有超低概率额外奇迹爆出！（基础 1/120，施肥 ×2.5，受猫娘手办光环加成）
  SN.UR_CROP_BASE_P = 1 / 120;
  SN.UR_CROPS = {
    gem_radish:   { name: '星钻宝石萝卜', ico: 'ur_gem_radish',   sell: 680, star: 4, w: 40, desc: '折射粉蓝星光的多面体水晶萝卜，种任意菜都有极低概率奇迹伴生！' },
    candy_turnip: { name: '彩虹糖果萝卜', ico: 'ur_candy_turnip', sell: 760, star: 4, w: 35, desc: '绑着丝带蝴蝶结的梦幻棒棒糖萝卜，散发甜甜的奶油香气～' },
    moon_melon:   { name: '月光水晶瓜',   ico: 'ur_moon_melon',   sell: 920, star: 5, w: 25, desc: '弯月形星云琉璃瓜，仿佛把一小片夜空封存进了果肉里！' },
  };
  SN.UR_CROP_ORDER = ['gem_radish', 'candy_turnip', 'moon_melon'];

  // p = 基础出现概率（收获成熟那一刻判定；施肥 ×3）
  SN.VARIANTS = {
    normal: { name: '普通', mult: 1,  p: 0,       star: 0 },
    shiny:  { name: '异色', mult: 3,  p: 1 / 16,  star: 1 },
    giant:  { name: '硕大', mult: 4,  p: 1 / 24,  star: 0 },
    prism:  { name: '炫彩', mult: 30, p: 1 / 512, star: 3 },
  };
  SN.VARIANT_ORDER = ['normal', 'shiny', 'giant', 'prism'];

  // 团灵职业：skills 决定它会做什么；speed 同时影响走路和干活
  SN.ROLES = {
    all:       { name: '新手团灵', desc: '什么都会一点，手脚慢',      skills: ['water', 'sow', 'fert', 'harvest', 'fish'], speed: 0.8,  sprite: 'plain',     cost: 0 },
    waterer:   { name: '浇水团',   desc: '专门负责浇水',              skills: ['water'],   speed: 1.5, sprite: 'waterer',   cost: 500 },
    sower:     { name: '播种团',   desc: '专门负责播种',              skills: ['sow'],     speed: 1.5, sprite: 'sower',     cost: 700 },
    fert:      { name: '施肥团',   desc: '专门负责施星屑肥料',        skills: ['fert'],    speed: 1.5, sprite: 'fert',      cost: 1000 },
    harvester: { name: '收获团',   desc: '专门负责收菜',              skills: ['harvest'], speed: 1.5, sprite: 'harvester', cost: 1400 },
    angler:    { name: '钓手团',   desc: '蹲在池塘边钓鱼',            skills: ['fish'],    speed: 1.5, sprite: 'angler',    cost: 800 },
    yui:       { name: '悠怡猫猫', desc: '传说全能小猫，种田钓鱼飞快', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.75, sprite: 'yui', cost: 0, rarity: 'SSR' },
    royal:     { name: '皇家麻薯', desc: '官方新版皇冠团子，蹦蹦跳跳全能小帮手', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.65, sprite: 'royal', cost: 0, rarity: 'SSR' },
  };
  SN.ROLE_ORDER = ['waterer', 'sower', 'fert', 'harvester', 'angler'];

  // 5 套可切换 UI 主题
  SN.THEMES = {
    sky:      { name: '晴空糖果', swatch: 'linear-gradient(135deg,#7dd4fc,#f7b2de)' },
    sakura:   { name: '草莓粉粉', swatch: 'linear-gradient(135deg,#ff99c2,#ffd1b3)' },
    night:    { name: '星夜童话', swatch: 'linear-gradient(135deg,#2c2961,#ffd685)' },
    mint:     { name: '薄荷汽水', swatch: 'linear-gradient(135deg,#66dbb9,#e6f79c)' },
    obsidian: { name: '曜石暗黑', swatch: 'linear-gradient(135deg,#1d202b,#68a8ff)' },
  };
  SN.THEME_ORDER = ['sky', 'sakura', 'night', 'mint', 'obsidian'];

  // ---- 稀有度 / 稀有花色 / 可穿戴衣橱 & 主题套装 / 星屑盲盒 ----
  SN.RARITY = {
    N:   { name: '普通',   color: '#6b7e9f', bg: '#eef3f9' },
    R:   { name: '稀有',   color: '#2f6fb5', bg: '#dff1ff' },
    SR:  { name: '超稀有', color: '#8f44c7', bg: '#f2e4ff' },
    SSR: { name: '传说',   color: '#c46b00', bg: 'linear-gradient(90deg,#fff2b8,#ffe0f0,#d8ecff)' },
    UR:  { name: '奇迹UR', color: '#b52b8c', bg: 'linear-gradient(90deg,#ffd6f6,#fff4b8,#c8f4ff,#e2d6ff)' },
  };
  SN.COATS = {
    normal: { name: '纯白',   rarity: 'N',  speedMul: 1.0,  top: null,      bot: null,      desc: '经典软糯白团子' },
    sakura: { name: '樱花粉', rarity: 'SR', speedMul: 1.15, top: '#ffd8eb', bot: '#ffb5d6', fx: 'petal', desc: '干活速度 +15%，自带樱花飘落' },
    starry: { name: '星屑蓝', rarity: 'SR', speedMul: 1.15, top: '#d2eeff', bot: '#9fd0ff', fx: 'star',  desc: '干活速度 +15%，自带星屑微光' },
  };
  SN.COAT_ORDER = ['normal', 'sakura', 'starry'];

  SN.SLOTS = ['hat', 'face', 'back', 'outfit'];
  SN.SLOT_NAME = { hat: '头饰', face: '脸/颈饰', back: '背饰', outfit: '小衣服' };
  SN.GEAR = {
    // 经典单品（13 件）
    hat_crown:      { slot: 'hat',    name: '星屑皇冠',     ico: 'acc_hat_crown',      rarity: 'SR', ox: 0, oy: -2, s: 0.96 },
    hat_halo:       { slot: 'hat',    name: '天使光环',     ico: 'acc_hat_halo',       rarity: 'SR', ox: 0, oy: -8, s: 0.98, float: true },
    hat_beret:      { slot: 'hat',    name: '草莓贝雷帽',   ico: 'acc_hat_beret',      rarity: 'R',  ox: 1, oy: -3, s: 0.94 },
    face_shades:    { slot: 'face',   name: '酷酷墨镜',     ico: 'acc_face_shades',    rarity: 'R',  ox: 0, oy: 0,  s: 0.96, anchor: 'eyes' },
    neck_scarf:     { slot: 'face',   name: '星空围巾',     ico: 'acc_neck_scarf',     rarity: 'R',  ox: 0, oy: 7,  s: 0.78, anchor: 'neck' },
    neck_bell:      { slot: 'face',   name: '星屑项圈',     ico: 'acc_neck_bell',      rarity: 'SR', ox: 0, oy: 5,  s: 0.82, anchor: 'neck' },
    back_wings:     { slot: 'back',   name: '天使小翅膀',   ico: 'acc_back_wings',     rarity: 'SR', ox: 0, oy: 0,  s: 1.0, flap: true },
    back_cape:      { slot: 'back',   name: '星月小披风',   ico: 'acc_back_cape',      rarity: 'SR', ox: 0, oy: 4,  s: 1.0 },
    back_ribbon:    { slot: 'back',   name: '草莓大蝴蝶结', ico: 'acc_back_ribbon',    rarity: 'R',  ox: 0, oy: -2, s: 0.92 },
    outfit_overall: { slot: 'outfit', name: '牛仔背带裤',   ico: 'outfit_overall',     rarity: 'R' },
    outfit_sailor:  { slot: 'outfit', name: '冰蓝水手服',   ico: 'outfit_sailor',      rarity: 'SR' },
    outfit_sweater: { slot: 'outfit', name: '奶糖条纹毛衣', ico: 'outfit_sweater',     rarity: 'R' },
    outfit_maid:    { slot: 'outfit', name: '星夜女仆裙',   ico: 'outfit_maid',        rarity: 'SR' },
    // v0.9 主题套装（9 件 = 3 套！）
    hat_nightcap:   { slot: 'hat',    name: '星星条纹睡帽', ico: 'acc_hat_nightcap',   rarity: 'R',  ox: 2, oy: -3, s: 0.98, set: 'slumber' },
    face_sleepmask: { slot: 'face',   name: '猫耳晚安眼罩', ico: 'acc_face_sleepmask', rarity: 'SR', ox: 0, oy: -1, s: 0.96, anchor: 'eyes', set: 'slumber' },
    outfit_pajama:  { slot: 'outfit', name: '星点绒绒睡衣', ico: 'outfit_pajama',      rarity: 'SR', set: 'slumber' },
    hat_witch:      { slot: 'hat',    name: '星月小巫帽',   ico: 'acc_hat_witch',      rarity: 'SR', ox: 1, oy: -4, s: 1.02, set: 'witch' },
    back_broom:     { slot: 'back',   name: '双扫帚星翼',   ico: 'acc_back_broom',     rarity: 'SR', ox: 0, oy: -2, s: 0.98, flap: true, set: 'witch' },
    outfit_witch:   { slot: 'outfit', name: '魔法星纱斗篷', ico: 'outfit_witch',       rarity: 'SR', set: 'witch' },
    hat_chef:       { slot: 'hat',    name: '草莓厨师帽',   ico: 'acc_hat_chef',       rarity: 'R',  ox: 0, oy: -4, s: 0.96, set: 'patisserie' },
    neck_bowtie:    { slot: 'face',   name: '草莓格纹领结', ico: 'acc_neck_bowtie',    rarity: 'R',  ox: 0, oy: 7,  s: 0.80, anchor: 'neck', set: 'patisserie' },
    outfit_apron:   { slot: 'outfit', name: '草莓蕾丝围裙', ico: 'outfit_apron',       rarity: 'SR', set: 'patisserie' },
  };
  SN.GEAR_ORDER = Object.keys(SN.GEAR);
  SN.GEAR_SETS = {
    slumber:    { name: '睡衣派对套', items: ['hat_nightcap', 'face_sleepmask', 'outfit_pajama'], speedMul: 1.12, desc: '齐套干活速度 +12%，睡觉恢复更香甜～' },
    witch:      { name: '魔法猫娘套', items: ['hat_witch', 'back_broom', 'outfit_witch'],         speedMul: 1.15, desc: '齐套干活速度 +15%，浑身冒魔法星光～' },
    patisserie: { name: '甜点草莓套', items: ['hat_chef', 'neck_bowtie', 'outfit_apron'],         speedMul: 1.12, desc: '齐套干活速度 +12%，收获自带甜香～' },
  };
  SN.GEAR_SET_ORDER = ['slumber', 'witch', 'patisserie'];

  // ---- 官方 8 尊 UR 猫娘手办（抽盲盒解锁 → 可免费摆在草地或小屋展示，永久提供全农场光环，点击互动说台词！） ----
  SN.FIGURINES = {
    fig_yui:        { name: '林悠怡 · 看板娘',   ico: 'fig_yui',        rarity: 'UR', aura: { ur: 0.12 },    auraText: 'UR 奇迹作物概率 +12%', lines: ['主人～今天也在小窝里陪着你喵！', '头顶的小团子说今天收成会超好！', '挂机累了记得喝口水呀～'] },
    fig_yui_lolita: { name: '悠怡 · 星光洛丽塔', ico: 'fig_yui_lolita', rarity: 'UR', aura: { coins: 0.08 }, auraText: '全农场金币收益 +8%',   lines: ['这套小裙子转起圈来超蓬松的！', '下午茶配草莓蛋糕最棒啦～', '星光洒在蕾丝上亮晶晶的喵！'] },
    fig_yui_moe:    { name: '悠怡 · 软萌冬装',   ico: 'fig_yui_moe',    rarity: 'UR', aura: { stam: 0.15 },  auraText: '小屋休息恢复 +15%',    lines: ['毛茸茸的斗篷，抱起来超暖和喵～', '冷的话可以一起钻被窝睡午觉！', '软乎乎的最治愈啦～'] },
    fig_xiaoba:     { name: '小八 · 酷萌猫娘',   ico: 'fig_xiaoba',     rarity: 'UR', aura: { speed: 0.08 }, auraText: '全体团灵干活速度 +8%', lines: ['哼哼，小窝的治安就交给本喵了！', '团灵们，跟我一起加把劲冲呀！', '头发上的小发卡可爱吧～'] },
    fig_kuro:       { name: '库洛 · 暗夜黑猫',   ico: 'fig_kuro',       rarity: 'UR', aura: { ur: 0.12 },    auraText: 'UR 奇迹作物概率 +12%', lines: ['……别盯着看，我会不好意思的。', '夜晚的星屑田其实很安静呢。', '才、才不是特意来帮忙的啦！'] },
    fig_neon:       { name: 'Neon · 霓虹偶像',   ico: 'fig_neon',       rarity: 'UR', aura: { mood: 0.15 },  auraText: '全体团灵心情恢复 +15%', lines: ['闪耀舞台时间到～给团灵们打 Call！', '今天也是元气满满的 Live 日！', '星屑荧光棒挥起来～♪'] },
    fig_roki:       { name: 'Roki · 粉黑摇滚',   ico: 'fig_roki',       rarity: 'UR', aura: { speed: 0.08 }, auraText: '全体团灵干活速度 +8%', lines: ['来点节奏！种田也要帅气全开！', '粉黑配色才是永远的神～', '冲啊小团子们，别输给困意！'] },
    fig_devcat:     { name: '开发猫猫 · 极客女仆', ico: 'fig_devcat',   rarity: 'UR', aura: { fish: 0.15 },  auraText: '奇幻稀有鱼概率 +15%',  lines: ['Bug 已清零，今天收获暴击率 UP！', '正在后台优化团灵的寻路算法喵～', '咖啡续满，陪主人一起挂机！'] },
  };
  SN.FIGURINE_ORDER = Object.keys(SN.FIGURINES);

  SN.GACHA = {
    gear:     { name: '装扮盲盒',     coins: 180, star: 2, desc: '随机开出 22 件头饰/眼罩/翅膀/主题套装（重复返 1 星屑 + 40 金币）' },
    dango:    { name: '星愿盲盒',     coins: 600, star: 5, pity: 10, maxDangos: 16, desc: '概率出 SR 樱花/星屑团灵，10 抽保底 SSR「悠怡猫猫」或「皇家麻薯」' },
    figurine: { name: 'UR 猫娘手办盒', coins: 1200, star: 8, desc: '必定开出 1 尊官方 Q 版 UR 猫娘手办（共 8 尊，每尊永久全农场光环，可摆草地/小屋！重复返 4 星屑 + 300 金币）' },
  };

  // ---- 小屋室内 DIY 家具（含 2 张真正能盖被子睡大觉的双人床！） & 温馨小料理 ----
  SN.ROOM_W = 340;
  SN.ROOM_H = 208;
  SN.ROOM_FLOOR = 104;
  SN.FURN = {
    catbed:     { name: '软绵绵猫窝',     ico: 'furn_catbed',     rarity: 'N',   cost: 300,  stam: 0.40, mood: 0.20, comfort: 18, seats: 1, seatDy: -16, layer: 'mid',   desc: '体力恢复 +40% · 心情 +20%' },
    rug:        { name: '云朵小地毯',     ico: 'furn_rug',        rarity: 'N',   cost: 240,  stam: 0.15, mood: 0.25, comfort: 15, seats: 0, layer: 'floor', desc: '铺在地板底层 · 心情 +25%' },
    plant_cat:  { name: '猫耳小盆栽',     ico: 'furn_plant_cat',  rarity: 'N',   cost: 380,  stam: 0.20, mood: 0.30, comfort: 26, seats: 0, layer: 'mid',   desc: '清新花花绿植 · 舒适度 +26' },
    cushion:    { name: '星星抱枕垫',     ico: 'furn_cushion',    rarity: 'R',   cost: 450,  stam: 0.25, mood: 0.45, comfort: 24, seats: 1, seatDy: -14, layer: 'mid',   desc: '软乎乎星抱枕 · 心情 +45%' },
    clock_cat:  { name: '猫猫挂钟',       ico: 'furn_clock_cat',  rarity: 'R',   cost: 520,  stam: 0.15, mood: 0.35, comfort: 30, seats: 0, wall: true, layer: 'back', desc: '靠墙可爱挂钟 · 舒适度 +30' },
    lamp_star:  { name: '星月落地灯',     ico: 'furn_lamp_star',  rarity: 'R',   cost: 550,  stam: 0.15, mood: 0.45, comfort: 32, seats: 0, layer: 'back',  desc: '暖黄月光氛围 · 心情 +45%' },
    teatable:   { name: '猫猫茶几',       ico: 'furn_teatable',   rarity: 'R',   cost: 650,  stam: 0.20, mood: 0.35, comfort: 28, seats: 0, foodMul: 0.25, layer: 'mid', desc: '料理效果 +25% · 心情 +35%' },
    bookshelf:  { name: '星屑小书架',     ico: 'furn_bookshelf',  rarity: 'SR',  cost: 900,  stam: 0.35, mood: 0.45, comfort: 38, seats: 0, wall: true, layer: 'back', desc: '靠墙摆放 · 全屋舒适度 +38' },
    bed_cloud:  { name: '云朵双人软床',   ico: 'furn_bed_cloud',  rarity: 'SR',  cost: 950,  stam: 0.90, mood: 0.75, comfort: 58, seats: 2, seatDy: -34, isBed: true, layer: 'mid', desc: '可睡 2 只团灵 · 钻进星云被窝体力 +90%！' },
    sofa:       { name: '草莓奶油沙发',   ico: 'furn_sofa',       rarity: 'SR',  cost: 1200, stam: 0.75, mood: 0.65, comfort: 52, seats: 2, seatDy: -22, layer: 'mid',   desc: '双人豪华沙发 · 体力 +75% 心情 +65%' },
    bed_canopy: { name: '星月公主幔帐床', ico: 'furn_bed_canopy', rarity: 'SSR', cost: 2400, stam: 1.25, mood: 1.05, comfort: 88, seats: 2, seatDy: -32, isBed: true, layer: 'mid', desc: '梦幻幔帐双人床 · 体力 +125% 心情 +105%！' },
  };
  SN.FURN_ORDER = ['catbed', 'rug', 'plant_cat', 'cushion', 'clock_cat', 'lamp_star', 'teatable', 'bookshelf', 'bed_cloud', 'sofa', 'bed_canopy'];

  SN.DISHES = {
    carrot_cake:   { name: '胡萝卜小蛋糕', ico: 'dish_carrot_cake',   rarity: 'N',  ing: { carrot: 2 },                buyCoins: 45,  stam: 45,  mood: 28, speedMul: 1.28, dur: 300, desc: '体力 +45 · 心情 +28 · 干活 ×1.28（5分）' },
    tomato_soup:   { name: '暖呼呼番茄汤', ico: 'dish_tomato_soup',   rarity: 'R',  ing: { tomato: 2 },                buyCoins: 110, stam: 65,  mood: 40, speedMul: 1.40, dur: 480, desc: '体力 +65 · 心情 +40 · 干活 ×1.40（8分）' },
    berry_parfait: { name: '草莓奶油芭菲', ico: 'dish_berry_parfait', rarity: 'SR', ing: { strawberry: 1, carrot: 1 }, buyCoins: 180, stam: 85,  mood: 65, speedMul: 1.55, dur: 600, desc: '体力 +85 · 心情 +65 · 干活 ×1.55（10分）' },
    fish_bento:    { name: '星光小鱼便当', ico: 'dish_fish_bento',    rarity: 'SR', ing: { carp: 2, star: 1 },         buyCoins: 220, stam: 100, mood: 100, speedMul: 1.75, dur: 720, desc: '体力心情全满 · 干活 ×1.75（12分）' },
  };
  SN.DISH_ORDER = ['carrot_cake', 'tomato_soup', 'berry_parfait', 'fish_bento'];
  SN.ING_NAME = {
    carrot: '胡萝卜', tomato: '番茄', blueberry: '月亮蓝莓', strawberry: '草莓', peach: '蜜桃小瓜', sunflower: '星光向日葵',
    carp: '小鲫鱼', star: '星星鱼', sakura: '樱花水母鱼', koi: '彩虹锦鲤', whale: '云朵小鲸鱼', nebula: '星云猫耳鱼',
  };
  SN.ING_ICO = {
    carrot: 'icon_carrot', tomato: 'icon_tomato', blueberry: 'icon_blueberry', strawberry: 'icon_strawberry', peach: 'icon_peach', sunflower: 'icon_sunflower',
    carp: 'icon_fish_carp', star: 'icon_fish_star', sakura: 'icon_fish_sakura', koi: 'icon_fish_koi', whale: 'icon_fish_whale', nebula: 'icon_fish_nebula',
  };
  SN.HIRE_GROWTH = 2.4;
  SN.FERT_PRICE = 80;

  SN.TASK_TIME = { water: 1.3, sow: 1.1, fert: 1.4, harvest: 1.2, fish: 0 };
  SN.TASK_BIAS = { harvest: 0, water: 30, sow: 60, fert: 90, fish: 140 };
  SN.TASK_LABEL = { water: '浇水', sow: '播种', fert: '施肥', harvest: '收获', fish: '钓鱼' };

  // ---- 钓鱼（含 3 种奇幻创意鱼：SR 樱花水母鱼、UR 云朵小鲸鱼、UR 星云猫耳鱼！） ----
  SN.FISH = {
    carp:   { name: '小鲫鱼',     sell: 8,   w: 65,  ico: 'icon_fish_carp',   rarity: 'N' },
    star:   { name: '星星鱼',     sell: 40,  w: 22,  ico: 'icon_fish_star',   rarity: 'R' },
    sakura: { name: '樱花水母鱼', sell: 95,  w: 8,   ico: 'icon_fish_sakura', rarity: 'SR' },
    koi:    { name: '彩虹锦鲤',   sell: 180, w: 3.8, ico: 'icon_fish_koi',    rarity: 'SR' },
    whale:  { name: '云朵小鲸鱼', sell: 680, w: 0.7, ico: 'icon_fish_whale',  rarity: 'UR', star: 4 },
    nebula: { name: '星云猫耳鱼', sell: 880, w: 0.5, ico: 'icon_fish_nebula', rarity: 'UR', star: 5 },
  };
  SN.FISH_ORDER = ['carp', 'star', 'sakura', 'koi', 'whale', 'nebula'];
  SN.FISH_WAIT = [150, 300];
  SN.isPond = (it) => !!it && it.t === 'decor' && it.k === 'pond';

  // ---- 团灵性格与超丰富预设台词（240+ 句，带防重复记忆，覆盖抓/甩/撞/摸/发呆/干活/看电视/睡觉/出UR！） ----
  SN.PERS = {
    cheer: {
      name: '元气', held: 'held_happy', fly: 'fly_joy', sleepAfter: 45, speedMul: 1.0, daze: 0.8,
      lines: {
        grab:  ['耶～飞起来啦！', '再高一点再高一点！', '嘿嘿举高高～', '视野突然变超好！', '主人手暖呼呼的！', '起飞准备，3、2、1！', '哇哇我变成气球啦！', '从上面看农场好小哦～'],
        throw: ['呜哇——超爽！', 'wheee——！', '再来一次再来一次！', '我是一颗流星团！', '嗖——起飞咯！', '空中转体三周半！', '哈哈风吹得耳朵痒痒的！', '降落伞？不需要！'],
        bonk:  ['哎哟！弹回来啦！', '咚！好有弹性！', '没事没事，我超软！', 'Duang～麻薯防撞！', '哇弹得像皮球！', '嘿咻，软着陆准备！'],
        land:  ['再来一次！', '好玩好玩～', '嘿嘿完美落地！', '满分 10 分！', '有点转圈圈但超开心！', '弹性测试通过！', '拍拍灰继续冲！'],
        pet:   ['最喜欢主人啦～', '嘿嘿嘿好舒服！', '再多摸两下嘛～', '充电 100%！', '呼噜呼噜开心～', '贴贴！贴贴主人！', '感觉浑身充满干劲！', '今天的我也是最乖团子！', '耳朵被摸软啦～'],
        idle:  ['今天也要元气满满！', '种田好开心呀～', '主人辛苦啦，休息下嘛～', '风吹得草地沙沙响～', '猜猜下一颗会不会出宝石萝卜？', '阳光暖融融的真舒服！', '听说水池里有云朵小鲸鱼诶！', '肚肚有点馋小蛋糕了…', '今天的小窝也闪闪发光！', '主人正在看什么有趣的东西呀？'],
        work:  ['嘿咻嘿咻，马上就好！', '浇水浇水，快快长大～', '撒点星屑，变大变甜！', '大丰收预感！！', '今天也是勤劳的小团子！', '这块地就包在我身上！', '感觉要出稀有大宝贝啦！', '干完这票去吃爆米花～'],
        watch: ['哇这段超好看！！', '哈哈哈 23333！', '前方高能预警！！', '咔嚓咔嚓～爆米花真香！', '弹幕把屏幕糊满啦哈哈！', '主人品味真好～', '我也想发一条弹幕！', '排排坐看小电视最开心啦！'],
        sleep: ['盖好小被子充电～', '梦里全是彩虹糖果萝卜…', '呼呼…明天继续大丰收…', '大床软绵绵的像云朵！', '晚安世界，晚安主人～', 'zzzz…小鲸鱼在天上飞…'],
        ur:    ['哇啊啊！！是奇迹 UR！！', '发财啦发财啦！！闪瞎眼啦！', '传说中的超级大宝贝出现了！！', '主人快截屏！！欧皇降临！！'],
      },
    },
    lazy: {
      name: '慵懒', held: 'held_lazy', fly: 'fly_dizzy', sleepAfter: 10, speedMul: 0.85, daze: 0.5,
      lines: {
        grab:  ['…嗯？要搬家吗…', '放我下来啦…', '随便吧…挂着也挺省力…', '唔…打扰我发呆了…', '软趴趴…拉长了…', '能把我直接放床上吗…', '啊…好麻烦…', '重力什么的…算了吧…'],
        throw: ['…啊——好远…', '好晕…不想动…', '懒得挣扎了…', '飞就飞吧…别吵醒我…', '…风好大…', '顺便把我甩回屋里吧…', '…旋转中…勿扰…'],
        bonk:  ['…痛。', '咚…好吵…', '唔…墙好硬…', '软着陆失败…', '…弹一下就够了…', '啊…头顶冒星星了…'],
        land:  ['…原地睡觉。', '再睡五分钟…', 'zzz…不起来了…', '草地还挺软的…', '累了…今日份运动达标…', '…扶我一下…算了躺着吧…'],
        pet:   ['…呼噜。', '嗯…手劲刚刚好…', '舒服…别停…', '再摸三下我就去干活…大概…', '暖呼呼的…想睡了…', '…主人手法很专业…', '咕噜咕噜…融化了…', '被顺毛了…开心…'],
        idle:  ['好困…', '再躺五分钟…', '呼……太阳好暖…', '种田什么的，待会儿再说吧…', '云朵飘得好慢…像我一样…', '要是作物自己跳进篮子就好了…', '听说屋里新买了软软的大床…', '打个哈欠…啊呜…', '主人也在摸鱼吗…真好…', '发呆也是一种修行…'],
        work:  ['好吧…动一动…', '慢慢来嘛，不着急…', '浇完这瓢就歇会儿…', '呼…干活真费力气…', '希望别长得太快…', '钓条鱼就当午休了…', '这把收完应该能下班了吧…'],
        watch: ['…边躺边看真舒服…', '爆米花递我一颗…', '这个视频好下饭…', '看困了…但还想再看一集…', '弹幕飞得好快…眼花了…', '不用自己动就能看真好…', '…嗯，有点意思…'],
        sleep: ['终于钻进被窝了…幸福…', '别叫我…明天再说…', 'zzz…枕头好软…', '这就是天堂吧…呼呼…', '梦里没有浇水壶…真好…', '再赖床十分钟…'],
        ur:    ['…诶？亮晶晶的…好厉害！', '居然出 UR 了…醒了一半！', '哇…卖掉是不是就能躺平了…', '好炫彩…眼睛睁大了…'],
      },
    },
    timid: {
      name: '胆小', held: 'held_scared', fly: 'fly_dizzy', sleepAfter: 30, speedMul: 1.0, daze: 1.4,
      lines: {
        grab:  ['好、好高呀！！', '不要不要…会掉下去的…', '呜呜放我下来啦！', '脚、脚离地了！！', '主、主人轻一点抓…', '我有恐高症的呜呜…', '头顶耳朵要竖直了！', '救、救命呀～'],
        throw: ['呀啊啊啊——！', '救命——要飞走啦！', '不要丢我呜呜呜！', '好快好快停不下来！', '眼泪飞出来啦——！', '这高度不合法呀！', '妈妈我变成流星了——！'],
        bonk:  ['呜哇！撞到了！', '好痛痛…', '咿！墙怎么跑过来了！', '呜呜头顶起包了吗…', '吓、吓死我了！', '晕乎乎的…'],
        land:  ['吓死我了…', '呜呜…腿都软了…', '还是平地最有安全感…', '差点以为回不来了…', '心、心脏怦怦跳…', '主人下次轻点好不好…'],
        pet:   ['诶、诶？(脸红)', '被、被主人摸头了…', '呜…其实不讨厌…', '好温暖…有点安心…', '再、再摸一下也可以哦…', '谢谢主人安慰我～', '紧张感一下子消失了！', '呜哇脸烫烫的…', '最、最信任主人了…'],
        idle:  ['主人在吗…在就好…', '今天没有大风吧…', '草丛刚才动了一下！…哦是蝴蝶', '安静呆着也很幸福呢…', '希望今天的菜都能平平安安长大…', '偷偷看主人一眼…嘿嘿', '如果有猫娘手办守护就不怕啦！', '屋里的星星灯亮着好安心…', '呜…我也会努力帮上忙的！', '小声加油…加油！'],
        work:  ['我、我小心翼翼地浇水…', '轻轻播下种子，别吓到它…', '别跑呀小鱼，我不会吓你的…', '呼…顺利完成了一件！', '努力不给主人添麻烦！', '慢一点、稳一点，不会出错的！', '哇长得好大，没被我弄坏太好了…'],
        watch: ['哇、画面好大！', '刚才那个吓我一跳！', '大家一起看就不怕啦～', '小声吃爆米花…咔嚓…', '弹幕大家都在笑，好热闹！', '能挨着主人看真安心～', '这个视频好温馨呀…'],
        sleep: ['拉好被角…好有安全感…', '开着小夜灯就能安心睡着～', '呜…软软的床好暖和…', '梦里也在主人的小窝里…', '晚安…明天见…', '呼呼…不害怕了…'],
        ur:    ['哇、哇！！真的出奇迹 UR 了吗？！', '手都在抖…是超稀有的宝贝！！', '好闪好漂亮！！主人快看！！', '我、我立大功了吗？！'],
      },
    },
  };
  SN.PERS_ORDER = ['cheer', 'lazy', 'timid'];

  // 建造目录（含 8 尊官方 UR 猫娘手办：抽到解锁后可在「手办」分类里免费摆放到草地上！）
  SN.CATALOG = {
    plot: {
      wood:  { name: '木框田', cost: 150, thumb: 'plot_wood_dry' },
      stone: { name: '石砌田', cost: 220, thumb: 'plot_stone_dry' },
    },
    house: {
      blue:  { name: '冰蓝小屋', cost: 0,     thumb: 'house_blue' },
      pink:  { name: '草莓小屋', cost: 15000, thumb: 'house_pink' },
      night: { name: '星夜小屋', cost: 40000, thumb: 'house_night' },
    },
    decor: {
      tree_round: { name: '花树',     cost: 800,  thumb: 'decor_tree_round' },
      pine:       { name: '松树',     cost: 1000, thumb: 'decor_pine' },
      cherry:     { name: '樱花树',   cost: 2400, thumb: 'decor_cherry' },
      bush:       { name: '浆果丛',   cost: 300,  thumb: 'decor_bush' },
      flowers:    { name: '小花丛',   cost: 200,  thumb: 'decor_flowers' },
      fence:      { name: '白栅栏',   cost: 360,  thumb: 'decor_fence' },
      well:       { name: '石井',     cost: 3600, thumb: 'decor_well' },
      mailbox:    { name: '猫猫信箱', cost: 1600, thumb: 'decor_mailbox' },
      lantern:    { name: '星灯',     cost: 1800, thumb: 'decor_lantern' },
      signpost:   { name: '路牌',     cost: 1000, thumb: 'decor_signpost' },
      pond:       { name: '钓鱼池',   cost: 600,  thumb: 'decor_pond' },
    },
    figurine: Object.fromEntries(SN.FIGURINE_ORDER.map((k) => [k, { name: SN.FIGURINES[k].name, cost: 0, thumb: k, unlockOnly: true }])),
  };
  SN.CATEGORY_NAME = { plot: '田地', house: '房屋', decor: '装饰', figurine: 'UR手办' };

  SN.spriteKey = function (it) {
    if (it.t === 'plot') {
      const c = it.crop;
      const st = c && c.fert > 0 ? 'fert' : (it.water > 0 ? 'wet' : 'dry');
      return `plot_${it.k}_${st}`;
    }
    if (it.t === 'house') return `house_${it.k}`;
    if (it.t === 'figurine') return it.k;
    return `decor_${it.k}`;
  };

  // 占地矩形（建造时防重叠 / 团灵找位置用）
  SN.footprint = function (it) {
    const A = G.ATLAS || {};
    if (it.t === 'plot') {
      const a = A[`plot_${it.k}_dry`] || { w: 93, h: 64 };
      return { x0: it.x - a.w / 2 + 4, y0: it.y - a.h + 6, x1: it.x + a.w / 2 - 4, y1: it.y };
    }
    if (it.t === 'house') {
      const a = A[`house_${it.k}`] || { w: 112, h: 122 };
      return { x0: it.x - a.w * 0.38, y0: it.y - 24, x1: it.x + a.w * 0.38, y1: it.y };
    }
    if (it.t === 'figurine') {
      return { x0: it.x - 18, y0: it.y - 12, x1: it.x + 18, y1: it.y };
    }
    const a = A[`decor_${it.k}`] || { w: 40, h: 40 };
    const hw = it.k === 'fence' || it.k === 'pond' ? a.w * 0.42 : 10;
    return { x0: it.x - hw, y0: it.y - (it.k === 'pond' ? 15 : 6), x1: it.x + hw, y1: it.y };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
