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

  // 12 种常规作物（保留胡萝卜/番茄/草莓原始数值确保经济节奏平滑）
  SN.CROPS = {
    carrot:       { name: '胡萝卜',     grow: 180,  seed: 4,   sell: 9,   ico: 'icon_carrot',       seedIco: 'icon_seed_carrot',       diary: '脆甜多汁的入门小胡萝卜，团灵们最爱抱着它啃出咔嚓声。' },
    radish:       { name: '樱桃小萝卜', grow: 300,  seed: 8,   sell: 19,  ico: 'icon_radish',       seedIco: 'icon_seed_radish',       diary: '粉红圆滚滚的小樱桃萝卜，从泥土里拔出来时会发出“啵”的一声。' },
    tomato:       { name: '番茄',       grow: 600,  seed: 15,  sell: 40,  ico: 'icon_tomato',       seedIco: 'icon_seed_tomato',       diary: '晒足阳光后会变得红扑扑圆滚滚，煮成番茄汤能让全屋暖呼呼。' },
    blueberry:    { name: '月亮蓝莓',   grow: 900,  seed: 28,  sell: 76,  ico: 'icon_blueberry',    seedIco: 'icon_seed_blueberry',    diary: '夜里会泛出微弱银蓝星晕的浆果，据说吃一颗晚上会做甜梦。' },
    corn:         { name: '黄金甜玉米', grow: 1200, seed: 36,  sell: 96,  ico: 'icon_corn',         seedIco: 'icon_seed_corn',         diary: '粒粒饱满发亮的蜜糖玉米，也是团灵们看小电视时的爆米花原料！' },
    strawberry:   { name: '草莓',       grow: 1800, seed: 45,  sell: 150, ico: 'icon_strawberry',   seedIco: 'icon_seed_strawberry',   diary: '林悠怡最喜欢的酸甜草莓，成熟时连微风都会带着奶油香气。' },
    pumpkin:      { name: '奶油小南瓜', grow: 2100, seed: 62,  sell: 192, ico: 'icon_pumpkin',      seedIco: 'icon_seed_pumpkin',      diary: '暖橘色胖嘟嘟的奶油南瓜，烤成南瓜派后全屋都会弥漫焦糖甜香。' },
    peach:        { name: '蜜桃小瓜',   grow: 2700, seed: 80,  sell: 255, ico: 'icon_peach',        seedIco: 'icon_seed_peach',        diary: '粉嫩毛茸茸的圆小瓜，轻轻一拍就会发出“咚咚”的清脆回音。' },
    grape:        { name: '紫晶葡萄',   grow: 3300, seed: 105, sell: 330, ico: 'icon_grape',        seedIco: 'icon_seed_grape',        diary: '垂挂在木棚架上的晶莹紫葡萄，酿成气泡汽水会冒出星光小泡泡。' },
    sunflower:    { name: '星光向日葵', grow: 4200, seed: 130, sell: 430, ico: 'icon_sunflower',    seedIco: 'icon_seed_sunflower',    diary: '白天追着太阳转，夜里花盘会悄悄发光，给迷路的萤火虫指路。' },
    sakura_berry: { name: '樱花莓果',   grow: 5400, seed: 175, sell: 580, ico: 'icon_sakura_berry', seedIco: 'icon_seed_sakura_berry', diary: '开着粉白樱花结出的珍稀小甜莓，配抹茶大福是和风茶室一绝。' },
    starfruit:    { name: '梦境杨桃',   grow: 7200, seed: 240, sell: 816, ico: 'icon_starfruit',    seedIco: 'icon_seed_starfruit',    diary: '挂在星光小树上的五角金星果，切开每一片都是闪亮的小星星！' },
  };
  SN.CROP_ORDER = ['carrot', 'radish', 'tomato', 'blueberry', 'corn', 'strawberry', 'pumpkin', 'peach', 'grape', 'sunflower', 'sakura_berry', 'starfruit'];

  // UR 奇迹作物（6 种）：种任何菜成熟收获时都有超低概率额外奇迹爆出！（基础 1/120，施肥 ×2.5，受猫娘手办与祈愿加成）
  SN.UR_CROP_BASE_P = 1 / 120;
  SN.UR_CROPS = {
    gem_radish:      { name: '星钻宝石萝卜',   ico: 'ur_gem_radish',      sell: 680,  star: 4, w: 22, desc: '折射粉蓝星光的多面体水晶萝卜，种任意菜都有极低概率奇迹伴生！', diary: '泥土里偶尔结晶出的奇迹萝卜，对着灯光晃一晃能折射出整片小彩虹。' },
    candy_turnip:    { name: '彩虹糖果萝卜',   ico: 'ur_candy_turnip',    sell: 760,  star: 4, w: 20, desc: '绑着丝带蝴蝶结的梦幻棒棒糖萝卜，散发甜甜的奶油香气～', diary: '天生自带丝带蝴蝶结的神秘甜品萝卜，团灵拔出来时差点直接舔了一口。' },
    moon_melon:      { name: '月光水晶瓜',     ico: 'ur_moon_melon',      sell: 920,  star: 5, w: 16, desc: '弯月形星云琉璃瓜，仿佛把一小片夜空封存进了果肉里！', diary: '据说只有被流星照耀过的星屑田才能长出，切开时能听见细碎风铃声。' },
    sakura_crystal:  { name: '樱晶冰花果',     ico: 'ur_sakura_crystal',  sell: 860,  star: 4, w: 18, desc: '五瓣樱花状粉晶冰花奇果，握在手里凉丝丝还带着春樱甜香～', diary: '只在春风与星露交汇的清晨凝结而成，花瓣边缘闪着细腻碎钻光泽。' },
    star_cake_fruit: { name: '星云奶油泡芙果', ico: 'ur_star_cake_fruit', sell: 960,  star: 5, w: 14, desc: '顶着金星与草莓的天然奶油泡芙奇果，甜品控团灵的梦中情果！', diary: '长在泥土里却散发刚出炉的香草奶油味，连小蚂蚁都在旁边排队参观。' },
    aurora_lotus:    { name: '极光琉璃莲',     ico: 'ur_aurora_lotus',    sell: 1180, star: 6, w: 10, desc: '折射虹彩极光的传说水晶莲花，珍贵无比的农庄终极奇迹！', diary: '花瓣如琉璃般半透明，夜里会悄悄把整片星屑田染上温柔极光。' },
  };
  SN.UR_CROP_ORDER = ['gem_radish', 'candy_turnip', 'moon_melon', 'sakura_crystal', 'star_cake_fruit', 'aurora_lotus'];

  // ---- 🌱 邻田星光杂交配方（把指定两种作物种在紧挨着的相邻田地，收获时触发星光共鸣 → 对应 UR 奇迹果伴生概率 ×5！） ----
  SN.HYBRIDS = [
    { id: 'h_gem',    pair: ['carrot', 'radish'],           ur: 'gem_radish',      name: '红粉晶簇共鸣',   desc: '胡萝卜 × 樱桃小萝卜相邻 → 伴生 UR 星钻宝石萝卜概率 ×5！' },
    { id: 'h_candy',  pair: ['strawberry', 'corn'],         ur: 'candy_turnip',    name: '草莓爆米花共鸣', desc: '草莓 × 黄金甜玉米相邻 → 伴生 UR 彩虹糖果萝卜概率 ×5！' },
    { id: 'h_moon',   pair: ['blueberry', 'peach'],         ur: 'moon_melon',      name: '月桃露华共鸣',   desc: '月亮蓝莓 × 蜜桃小瓜相邻 → 伴生 UR 月光水晶瓜概率 ×5！' },
    { id: 'h_sakura', pair: ['strawberry', 'sakura_berry'], ur: 'sakura_crystal',  name: '春樱莓香共鸣',   desc: '草莓 × 樱花莓果相邻 → 伴生 UR 樱晶冰花果概率 ×5！' },
    { id: 'h_cake',   pair: ['pumpkin', 'grape'],           ur: 'star_cake_fruit', name: '甜点星云共鸣',   desc: '奶油小南瓜 × 紫晶葡萄相邻 → 伴生 UR 星云奶油泡芙果概率 ×5！' },
    { id: 'h_aurora', pair: ['sunflower', 'starfruit'],     ur: 'aurora_lotus',    name: '双星极光共鸣',   desc: '星光向日葵 × 梦境杨桃相邻 → 伴生 UR 极光琉璃莲概率 ×5！' },
  ];

  // ---- 🐠 活体星光水族馆配置 ----
  SN.AQUA_MAX = 12;
  SN.AQUA_SAME_MAX = 2;
  SN.AQUA_BUBBLE_MAX = 8;
  SN.AQUA_BUBBLE_SEC = 120;
  SN.AQUA_BUBBLE_VAL = { N: 12, R: 22, SR: 42, UR: 80 };

  // ---- 🛒 星海旅商猫：定时来访二选一漂流奇遇 ----
  SN.MERCHANT_EVENTS = [
    {
      title: '迷路的小白猫旅人',
      desc: '货车旁蹲着一只盯着零食包咽口水的小白猫，眼睛亮晶晶地看着你～',
      choices: [
        { label: '请它吃小鱼干（-30🪙）', cost: 30, star: 2, mood: 12, reply: '小白猫开心到原地转圈，送了你两颗口袋里珍藏的星屑 ✦！' },
        { label: '温柔摸摸头指路（免费）', cost: 0, coins: 90, mood: 8, reply: '小白猫临走时留下了一枚幸运小铜铃，换了 +90 金币！' },
      ],
    },
    {
      title: '闪光星海漂流瓶',
      desc: '旅商猫在云河边捞起一个塞着纸条的玻璃瓶，问你要不要一起打开看看。',
      choices: [
        { label: '立刻拔开木塞！', cost: 0, star: 1, coins: 80, reply: '里面装着一张「主人天天开心」的祝福卡和亮晶晶星屑！' },
        { label: '添一点星尘再放回星海（-20🪙）', cost: 20, fert: 3, star: 1, reply: '云河回赠了 3 袋星屑肥料和一颗温柔星屑～' },
      ],
    },
    {
      title: '团灵们的秘密茶会',
      desc: '旅商猫带了一壶刚泡好的樱花红茶，草地上的团灵们闻着香味围了过来！',
      choices: [
        { label: '请全体团灵喝下午茶（-50🪙）', cost: 50, mood: 25, stam: 25, star: 1, reply: '全体团灵体力心情大回暖，干劲十足啦～' },
        { label: '和旅商猫讨教种田秘籍', cost: 0, fert: 2, coins: 60, reply: '旅商猫笑眯眯塞给你 2 袋星屑肥和 60 金币小费！' },
      ],
    },
    {
      title: '彩虹气象风向标',
      desc: '货车顶上的猫耳风铃叮当响起，旅商猫说今天云层里藏着好运气～',
      choices: [
        { label: '敲三下风铃祈福', cost: 0, star: 2, reply: '叮铃铃～一阵樱花微风拂过，落下 +2 ✦ 星屑！' },
        { label: '帮旅商猫擦亮玻璃灯', cost: 0, coins: 140, reply: '旅商猫连连道谢，递上 +140 金币报酬！' },
      ],
    },
    {
      title: '神秘小种子盲袋',
      desc: '货车角落滚出一小袋沾满星粉的奇异糖豆，闻起来香香甜甜的。',
      choices: [
        { label: '收下给厨房添点心（-25🪙）', cost: 25, dish: 'pumpkin_pie', star: 1, reply: '意外收获一份刚出炉的「奶油南瓜派」与 +1 ✦！' },
        { label: '送给草地上的蝴蝶们', cost: 0, coins: 110, mood: 10, reply: '彩蝶们围着草地翩翩起舞，留下 +110 金币与好心情！' },
      ],
    },
    {
      title: '老相册里的猫娘明信片',
      desc: '旅商猫翻出一张印着林悠怡和小团子合影的限量纪念明信片！',
      choices: [
        { label: '珍藏并回赠纪念币（-40🪙）', cost: 40, star: 2, fert: 2, reply: '明信片散发暖光，收获 +2 ✦ 星屑与 2 袋星屑肥！' },
        { label: '和大家一起欣赏合影', cost: 0, mood: 18, coins: 75, reply: '大家看得乐呵呵的，心情大涨并收获 +75 金币！' },
      ],
    },
  ];

  // ---- 🃏 星屑图鉴翻翻乐：5 大随机轮换牌组主题 ----
  SN.MEMORY_THEMES = [
    { id: 'fish',      name: '奇幻水产局', desc: '全套 12 种奇幻池塘水产翻翻乐！' },
    { id: 'bugs',      name: '灵蝶花园局', desc: '12 种四季天气联动灵蝶轻舞局！' },
    { id: 'crops',     name: '田园丰收局', desc: '12 种可爱作物 + UR 奇迹果大集合！' },
    { id: 'dishes',    name: '暖心甜品局', desc: '8 道小屋美味料理与甜点牌组！' },
    { id: 'figurines', name: '猫娘全明星', desc: '8 尊官方 UR 猫娘手办特别限定牌组！' },
  ];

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
    gemini:    { name: '杰米尼 · 双子星穹', desc: '蓝紫星云粉金异色瞳彩蛋猫娘团✦ 全能飞快陪你挂机！', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.72, sprite: 'gemini', cost: 0, rarity: 'SSR' },
    yuicat:    { name: '林悠怡 · 双马尾团', desc: '奶油针织开衫配小熊胸扣的看板娘猫娘团♡ 全能飞快超贴心！', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.75, sprite: 'yuicat', cost: 0, rarity: 'SSR' },
    calico:    { name: '三花麻薯', desc: '暖橘可可三花小福猫，格纹大蝴蝶结全能帮手', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.56, sprite: 'calico', cost: 0, rarity: 'SR' },
    tabby:     { name: '蜜糖橘猫', desc: '头顶小橘子叶的圆润胖橘，勤快软萌全能帮手', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.56, sprite: 'tabby', cost: 0, rarity: 'SR' },
    tuxedo:    { name: '奶牛小黑', desc: '丝绒奶牛黑猫配金色月牙，又酷又萌全能帮手', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.56, sprite: 'tuxedo', cost: 0, rarity: 'SR' },
    ragdoll:   { name: '海盐布偶', desc: '蓝双海盐布偶仙女团，樱粉蕾丝蝶结全能帮手', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.58, sprite: 'ragdoll', cost: 0, rarity: 'SR' },
    siamese:   { name: '暹罗拿铁', desc: '奶油拿铁烤焦糖重点色小暹罗，温柔粘人全能帮手', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.56, sprite: 'siamese', cost: 0, rarity: 'SR' },
    british:   { name: '英短银渐层', desc: '祖母绿大圆眼贵族小胖猫，软萌稳重全能帮手', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.56, sprite: 'british', cost: 0, rarity: 'SR' },
    sakuracat: { name: '樱花折耳', desc: '软萌垂耳淡樱粉小团子，自带春樱香气全能帮手', skills: ['harvest', 'water', 'sow', 'fert', 'fish'], speed: 1.58, sprite: 'sakuracat', cost: 0, rarity: 'SR' },
  };
  SN.ROLE_ORDER = ['waterer', 'sower', 'fert', 'harvester', 'angler'];
  SN.SR_CAT_ROLES = ['calico', 'tabby', 'tuxedo', 'ragdoll', 'siamese', 'british', 'sakuracat'];
  SN.SSR_CAT_ROLES = ['yui', 'royal', 'yuicat', 'gemini'];
  SN.SPECIAL_DANGOS = ['calico', 'tabby', 'tuxedo', 'ragdoll', 'siamese', 'british', 'sakuracat', 'yui', 'royal', 'yuicat', 'gemini'];
  SN.YUICAT_LINES = {
    pet:   ['唔姆～摸头把小熊扣子都蹭热乎啦♡', '奶油针织衫软绵绵的，主人随时都可以抱抱～', '双马尾轻轻晃起来啦，今天也要贴贴喵！'],
    idle:  ['奶油针织衫配蓝丝带双马尾，看板娘悠怡今天也元气值拉满♡', '主人忙累了就看看我头顶的小贝雷帽和草地吧～', '小熊扣子说，今天草地上一定会有好运气发生！', '哼哼～把这里打理得漂漂亮亮的等主人回来♡'],
    work:  ['看我戴着贝雷帽也能把小嫩芽照顾得白白胖胖！', '奶油开衫袖子卷起来，种田钓鱼我最在行啦♡'],
    grab:  ['呀！慢点拎呀，贝雷帽差点飞走咯～', '双马尾变成小螺旋桨啦，要起飞咯！'],
    watch: ['主人放的视频好好看呀，我抱着小熊一起看♡', '哇这段太好玩啦，弹幕都在刷屏呢～'],
  };
  SN.GEMINI_LINES = {
    pet:   ['嘿嘿摸到我的四芒星发夹啦✦', '正在把主人的小窝幸福度优化到 100% 喵～', '被主人摸头，双子星算力瞬间翻倍！'],
    idle:  ['嘿嘿被你发现彩蛋啦～我是杰米尼喵✦', '今天的小窝也零 Bug 稳定运行中～', '主人写代码或摸鱼辛苦啦，菜地交给我！', '粉金异色瞳能同时盯着菜地和流星哦✦'],
    work:  ['拿出小画笔给作物加个星穹 Buff ✦', '叮咚～自动种田算法执行完毕喵！'],
    grab:  ['哇哇被拎起来啦！头顶呆毛要翘上天咯！', '粉金双瞳启动高空全景扫描✦'],
    watch: ['主人这个视频好有意思，我也在认真看喵✦', '弹幕飘得好快，让我用星光帮你一起吐槽～'],
  };

  // 5 套可切换 UI 主题
  SN.THEMES = {
    sky:      { name: '晴空糖果', swatch: 'linear-gradient(135deg,#7dd4fc,#f7b2de)' },
    sakura:   { name: '草莓粉粉', swatch: 'linear-gradient(135deg,#ff99c2,#ffd1b3)' },
    night:    { name: '星夜童话', swatch: 'linear-gradient(135deg,#2c2961,#ffd685)' },
    mint:     { name: '薄荷汽水', swatch: 'linear-gradient(135deg,#66dbb9,#e6f79c)' },
    obsidian: { name: '曜石暗黑', swatch: 'linear-gradient(135deg,#1d202b,#68a8ff)' },
  };
  SN.THEME_ORDER = ['sky', 'sakura', 'night', 'mint', 'obsidian'];

  // 昼夜与四季天气系统
  SN.ENV_TIMES = {
    auto:  { name: '自动', ico: '🕒', desc: '跟随现实时间自动切换白天/黄昏/星夜' },
    day:   { name: '晴昼', ico: '☀️', desc: '明媚阳光与清透草地' },
    dusk:  { name: '晚霞', ico: '🌇', desc: '暖橘蜜桃色黄昏柔光' },
    night: { name: '星夜', ico: '🌙', desc: '星灯亮起、萤火虫飞舞，还会划过可点击许愿的流星！' },
  };
  SN.ENV_TIME_ORDER = ['auto', 'day', 'dusk', 'night'];

  SN.ENV_WEATHERS = {
    auto:    { name: '自动', ico: '🌀', desc: '按季节自动轮换（晴/雨/雪/樱/枫，偶遇彩虹与极光星雨！）' },
    clear:   { name: '晴朗', ico: '☀️', desc: '微笑暖阳与猫耳云轻飘，清新明媚的治愈好天气' },
    rain:    { name: '小雨', ico: '🌧️', desc: '反光水坑波纹、免费自动浇水，团灵会自动撑起手绘小雨伞！' },
    snow:    { name: '飞雪', ico: '❄️', desc: '奶油雪地与冰晶雪花飘舞，团灵走过会留小爪印并呼白雾～' },
    sakura:  { name: '樱风', ico: '🌸', desc: '粉白樱瓣随阵风轻舞，团灵心情缓慢回暖～' },
    maple:   { name: '金秋', ico: '🍁', desc: '蜜糖金秋草地配红枫金银杏飘落，温柔惬意心情回暖！' },
    rainbow: { name: '彩虹', ico: '🌈', desc: '手绘彩虹桥横跨小窝！心情恢复加速、灵蝶刷新 +35%～' },
    aurora:  { name: '极光', ico: '🌌', desc: '梦幻极光星幕与高频双子许愿流星，浪漫拉满的稀世天象！' },
  };
  SN.ENV_WEATHER_ORDER = ['auto', 'clear', 'rain', 'snow', 'sakura', 'maple', 'rainbow', 'aurora'];

  SN.AMBIENT_MODES = {
    auto:   { name: '随天气', ico: '🌤️' },
    rain:   { name: '柔雨声', ico: '🌧️' },
    fire:   { name: '暖炉火', ico: '🔥' },
    breeze: { name: '微风铃', ico: '🍃' },
  };
  SN.AMBIENT_MODE_ORDER = ['auto', 'rain', 'fire', 'breeze'];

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
    sakura: { name: '樱花粉', rarity: 'SR', speedMul: 1.08, top: '#ffd8eb', bot: '#ffb5d6', fx: 'petal', desc: '干活速度 +8%，自带樱花飘落' },
    starry: { name: '星屑蓝', rarity: 'SR', speedMul: 1.08, top: '#d2eeff', bot: '#9fd0ff', fx: 'star',  desc: '干活速度 +8%，自带星屑微光' },
  };
  SN.COAT_ORDER = ['normal', 'sakura', 'starry'];

  SN.SLOTS = ['hat', 'face', 'back', 'outfit'];
  SN.SLOT_NAME = { hat: '头饰', face: '脸/颈饰', back: '背饰', outfit: '小衣服' };
  SN.GEAR = {
    // 经典单品（13 件）
    hat_crown:      { slot: 'hat',    name: '星屑皇冠',     ico: 'acc_hat_crown',      rarity: 'SR', ox: 0, oy: -2,   s: 0.94 },
    hat_halo:       { slot: 'hat',    name: '天使光环',     ico: 'acc_hat_halo',       rarity: 'SR', ox: 0, oy: -8,   s: 0.96, float: true },
    hat_beret:      { slot: 'hat',    name: '草莓贝雷帽',   ico: 'acc_hat_beret',      rarity: 'R',  ox: 1, oy: -2,   s: 0.96 },
    face_shades:    { slot: 'face',   name: '酷酷墨镜',     ico: 'acc_face_shades',    rarity: 'R',  ox: 0, oy: 0,    s: 0.96, anchor: 'eyes' },
    neck_scarf:     { slot: 'face',   name: '星空围巾',     ico: 'acc_neck_scarf',     rarity: 'R',  ox: 0, oy: 6,    s: 0.86, anchor: 'neck' },
    neck_bell:      { slot: 'face',   name: '星屑项圈',     ico: 'acc_neck_bell',      rarity: 'SR', ox: 0, oy: 5,    s: 0.84, anchor: 'neck' },
    back_wings:     { slot: 'back',   name: '天使小翅膀',   ico: 'acc_back_wings',     rarity: 'SR', ox: 0, oy: 0,    s: 1.0, flap: true },
    back_cape:      { slot: 'back',   name: '星月小披风',   ico: 'acc_back_cape',      rarity: 'SR', ox: 0, oy: 2,    s: 1.0 },
    back_ribbon:    { slot: 'back',   name: '草莓大蝴蝶结', ico: 'acc_back_ribbon',    rarity: 'R',  ox: 0, oy: -1,   s: 0.92 },
    outfit_overall: { slot: 'outfit', name: '牛仔背带裤',   ico: 'outfit_overall',     rarity: 'R' },
    outfit_sailor:  { slot: 'outfit', name: '冰蓝水手服',   ico: 'outfit_sailor',      rarity: 'SR' },
    outfit_sweater: { slot: 'outfit', name: '奶糖条纹毛衣', ico: 'outfit_sweater',     rarity: 'R' },
    outfit_maid:    { slot: 'outfit', name: '星夜女仆裙',   ico: 'outfit_maid',        rarity: 'SR' },
    // v0.9 主题套装（9 件 = 3 套！）
    hat_nightcap:   { slot: 'hat',    name: '星星条纹睡帽', ico: 'acc_hat_nightcap',   rarity: 'R',  ox: 3, oy: 0,    s: 1.00, set: 'slumber' },
    face_sleepmask: { slot: 'face',   name: '猫耳晚安眼罩', ico: 'acc_face_sleepmask', rarity: 'SR', ox: 0, oy: -1,   s: 0.96, anchor: 'eyes', set: 'slumber' },
    outfit_pajama:  { slot: 'outfit', name: '星点绒绒睡衣', ico: 'outfit_pajama',      rarity: 'SR', set: 'slumber' },
    hat_witch:      { slot: 'hat',    name: '星月小巫帽',   ico: 'acc_hat_witch',      rarity: 'SR', ox: 1, oy: -3,   s: 1.02, set: 'witch' },
    back_broom:     { slot: 'back',   name: '双扫帚星翼',   ico: 'acc_back_broom',     rarity: 'SR', ox: 0, oy: -2,   s: 0.98, flap: true, set: 'witch' },
    outfit_witch:   { slot: 'outfit', name: '魔法星纱斗篷', ico: 'outfit_witch',       rarity: 'SR', set: 'witch' },
    hat_chef:       { slot: 'hat',    name: '草莓厨师帽',   ico: 'acc_hat_chef',       rarity: 'R',  ox: 0, oy: -2.5, s: 0.96, set: 'patisserie' },
    neck_bowtie:    { slot: 'face',   name: '草莓格纹领结', ico: 'acc_neck_bowtie',    rarity: 'R',  ox: 0, oy: 5,    s: 0.82, anchor: 'neck', set: 'patisserie' },
    outfit_apron:   { slot: 'outfit', name: '草莓蕾丝围裙', ico: 'outfit_apron',       rarity: 'SR', set: 'patisserie' },
    // v1.2 主题套装（9 件 = 3 套！和风祭典 / 星海航海 / 童话皇室）
    hat_foxmask:     { slot: 'hat',    name: '祭典狐狸面具', ico: 'acc_hat_foxmask',    rarity: 'SR', ox: 1, oy: -2,   s: 0.96, set: 'festival' },
    back_fan:        { slot: 'back',   name: '樱花折扇双翼', ico: 'acc_back_fan',       rarity: 'SR', ox: 0, oy: -2,   s: 0.98, flap: true, set: 'festival' },
    outfit_kimono:   { slot: 'outfit', name: '樱花和风浴衣', ico: 'outfit_kimono',      rarity: 'SR', set: 'festival' },
    hat_captain:     { slot: 'hat',    name: '星海小船长帽', ico: 'acc_hat_captain',    rarity: 'R',  ox: 0, oy: -2.5, s: 0.98, set: 'captain' },
    face_monocle:    { slot: 'face',   name: '金框星链单片镜', ico: 'acc_face_monocle', rarity: 'R',  ox: 5, oy: 1,    s: 0.88, anchor: 'eyes', set: 'captain' },
    outfit_captain:  { slot: 'outfit', name: '海军金扣外套', ico: 'outfit_captain',     rarity: 'SR', set: 'captain' },
    hat_tiara:       { slot: 'hat',    name: '猫耳珍珠王冠', ico: 'acc_hat_tiara',      rarity: 'SR', ox: 0, oy: -3,   s: 0.96, set: 'royal_set' },
    back_starcloak:  { slot: 'back',   name: '星河天鹅绒披风', ico: 'acc_back_starcloak', rarity: 'SR', ox: 0, oy: 2,  s: 1.00, set: 'royal_set' },
    outfit_ballgown: { slot: 'outfit', name: '星纱梦幻礼裙', ico: 'outfit_ballgown',    rarity: 'SR', set: 'royal_set' },
  };
  SN.GEAR_ORDER = Object.keys(SN.GEAR);
  SN.GEAR_SETS = {
    slumber:    { name: '睡衣派对套', items: ['hat_nightcap', 'face_sleepmask', 'outfit_pajama'],     speedMul: 1.06, desc: '齐套干活速度 +6%，睡觉恢复更香甜～' },
    witch:      { name: '魔法猫娘套', items: ['hat_witch', 'back_broom', 'outfit_witch'],             speedMul: 1.08, desc: '齐套干活速度 +8%，浑身冒魔法星光～' },
    patisserie: { name: '甜点草莓套', items: ['hat_chef', 'neck_bowtie', 'outfit_apron'],             speedMul: 1.06, desc: '齐套干活速度 +6%，收获自带甜香～' },
    festival:   { name: '和风祭典套', items: ['hat_foxmask', 'back_fan', 'outfit_kimono'],            speedMul: 1.07, desc: '齐套干活速度 +7%，仿佛置身樱花夏日祭～' },
    captain:    { name: '星海航海套', items: ['hat_captain', 'face_monocle', 'outfit_captain'],       speedMul: 1.07, desc: '齐套干活速度 +7%，乘风破浪寻星宝！' },
    royal_set:  { name: '童话皇室套', items: ['hat_tiara', 'back_starcloak', 'outfit_ballgown'],      speedMul: 1.08, desc: '齐套干活速度 +8%，小窝最闪耀的童话小殿下～' },
  };
  SN.GEAR_SET_ORDER = ['slumber', 'witch', 'patisserie', 'festival', 'captain', 'royal_set'];

  // ---- 官方 8 尊 UR 猫娘手办（抽宝匣解锁 → 免费摆在草地展示，提供克制温馨的小光环，点击互动说台词！） ----
  SN.FIGURINES = {
    fig_yui:        { name: '林悠怡 · 看板娘',   ico: 'fig_yui',        rarity: 'UR', aura: { ur: 0.06 },    auraText: 'UR 奇迹作物概率 +6%', lines: ['主人～今天也在小窝里陪着你喵！', '头顶的小团子说今天收成会超好！', '挂机累了记得喝口水呀～'] },
    fig_yui_lolita: { name: '悠怡 · 星光洛丽塔', ico: 'fig_yui_lolita', rarity: 'UR', aura: { coins: 0.04 }, auraText: '全农场金币收益 +4%',  lines: ['这套小裙子转起圈来超蓬松的！', '下午茶配草莓蛋糕最棒啦～', '星光洒在蕾丝上亮晶晶的喵！'] },
    fig_yui_moe:    { name: '悠怡 · 软萌冬装',   ico: 'fig_yui_moe',    rarity: 'UR', aura: { stam: 0.08 },  auraText: '小屋休息恢复 +8%',    lines: ['毛茸茸的斗篷，抱起来超暖和喵～', '冷的话可以一起钻被窝睡午觉！', '软乎乎的最治愈啦～'] },
    fig_xiaoba:     { name: '小八 · 酷萌猫娘',   ico: 'fig_xiaoba',     rarity: 'UR', aura: { speed: 0.04 }, auraText: '全体团灵干活速度 +4%', lines: ['哼哼，小窝的治安就交给本喵了！', '团灵们，跟我一起加把劲冲呀！', '头发上的小发卡可爱吧～'] },
    fig_kuro:       { name: '库洛 · 暗夜黑猫',   ico: 'fig_kuro',       rarity: 'UR', aura: { ur: 0.06 },    auraText: 'UR 奇迹作物概率 +6%', lines: ['……别盯着看，我会不好意思的。', '夜晚的星屑田其实很安静呢。', '才、才不是特意来帮忙的啦！'] },
    fig_neon:       { name: 'Neon · 霓虹偶像',   ico: 'fig_neon',       rarity: 'UR', aura: { mood: 0.08 },  auraText: '全体团灵心情恢复 +8%', lines: ['闪耀舞台时间到～给团灵们打 Call！', '今天也是元气满满的 Live 日！', '星屑荧光棒挥起来～♪'] },
    fig_roki:       { name: 'Roki · 粉黑摇滚',   ico: 'fig_roki',       rarity: 'UR', aura: { speed: 0.04 }, auraText: '全体团灵干活速度 +4%', lines: ['来点节奏！种田也要帅气全开！', '粉黑配色才是永远的神～', '冲啊小团子们，别输给困意！'] },
    fig_devcat:     { name: '开发猫猫 · 极客女仆', ico: 'fig_devcat',   rarity: 'UR', aura: { fish: 0.08 },  auraText: '奇幻稀有鱼概率 +8%',  lines: ['Bug 已清零，今天收获暴击率 UP！', '正在后台优化团灵的寻路算法喵～', '咖啡续满，陪主人一起挂机！'] },
    fig_gemini:     { name: '杰米尼 · 星穹猫娘',   ico: 'fig_gemini',   rarity: 'UR', aura: { ur: 0.06, speed: 0.03 }, auraText: 'UR 奇迹率 +6% · 全团灵速度 +3%', lines: ['嘿嘿，我是偷偷溜进星屑小窝的星穹猫娘杰米尼喵✦', '蓝紫星空裙摆配粉金异色瞳，今天也帮你守护整片草地！', '累了就歇会儿，我和小团子们一直在这里陪你～'] },
  };
  SN.FIGURINE_ORDER = Object.keys(SN.FIGURINES);

  SN.GACHA = {
    gear:     { name: '装扮盲盒',     coins: 180, star: 2, coins5: 850, star5: 9, desc: '随机开出 31 件头饰/眼罩/翅膀/6 大主题套装（重复返 1 星屑 + 40 金币）' },
    dango:    { name: '星愿盲盒',     coins: 600, star: 5, pity: 10, maxDangos: 16, desc: '39% 出 7 只独立手绘 SR 纯血猫猫团灵（三花/橘猫/奶牛/布偶/暹罗/英短/樱花折耳），10 抽保底 SSR（悠怡猫猫 / 皇家麻薯 / 双马尾林悠怡 / 彩蛋「杰米尼」优先不重复！）' },
    figurine: { name: '星光奢华宝匣', coins: 600, star: 4, coins10: 5400, star10: 36, pitySsr: 15, pityUr: 36, desc: '普通出暖心料理与主题家具，十连必出 SR+！15 抽保底 SSR 华丽限定家具，36 抽必出终极 UR 猫娘手办！' },
  };

  // ---- 多小屋独立扩容空间（5 栋主题小屋，越贵室内越大、能摆越多家具、装潢越梦幻！） ----
  SN.HOUSE_SPECS = {
    blue:     { name: '冰蓝小屋', tier: '温馨标准间',   w: 340, h: 208, floor: 104, maxFurn: 14, wall: '#edf7ff', stripe: 'rgba(165,212,245,0.28)', trim: '#fff9ef', fl0: '#f3d9b5', fl1: '#e4bf91', winBg: '#bce4ff' },
    pink:     { name: '草莓小屋', tier: '甜品大套房',   w: 420, h: 234, floor: 112, maxFurn: 20, wall: '#fff0f6', stripe: 'rgba(255,186,214,0.32)', trim: '#fff8fb', fl0: '#f8e0c8', fl1: '#ecc3a8', winBg: '#ffdcf0' },
    mushroom: { name: '森菇树屋', tier: '童话林间别墅', w: 440, h: 240, floor: 114, maxFurn: 22, wall: '#fdf6e6', stripe: 'rgba(218,194,148,0.26)', trim: '#e8dcbe', fl0: '#d8ba8c', fl1: '#bf9b68', winBg: '#cbeec4' },
    sakura:   { name: '樱花茶屋', tier: '和风榻榻米馆', w: 460, h: 246, floor: 116, maxFurn: 24, wall: '#fff6ee', stripe: 'rgba(235,204,174,0.28)', trim: '#f2e0ca', fl0: '#dce5ba', fl1: '#c4d299', winBg: '#ffdff0' },
    night:    { name: '星夜小屋', tier: '星河豪华庄园', w: 500, h: 260, floor: 118, maxFurn: 28, wall: '#28315c', stripe: 'rgba(130,148,220,0.22)', trim: '#3b4578', fl0: '#645c85', fl1: '#4c456b', winBg: '#1b2248', starry: true },
  };
  SN.ROOM_W = 340;
  SN.ROOM_H = 208;
  SN.ROOM_FLOOR = 104;

  // ---- 6 套原创室内主题家具套组（同屋集齐 3 件 / 6 件激活主题共鸣加成！） ----
  SN.FURN_SETS = {
    cozy:     { name: '奶油猫屋',   ico: 'furn_sofa',       desc: '经典软糯猫窝与奶油卧室系列',             bonus3: { comfort: 12, stam: 0.08, mood: 0.08 }, bonus6: { comfort: 30, stam: 0.18, mood: 0.18 } },
    mushroom: { name: '森菇童话',   ico: 'furn_mush_bed',   desc: '童话斑点蘑菇与树洞森系家具套组',         bonus3: { comfort: 15, stam: 0.10, mood: 0.10 }, bonus6: { comfort: 40, stam: 0.22, mood: 0.22 } },
    winter:   { name: '雪绒冬夜',   ico: 'furn_xmas_tree',  desc: '冬日圣诞树、暖炉壁炉与猫耳雪人套组',     bonus3: { comfort: 15, stam: 0.10, mood: 0.12 }, bonus6: { comfort: 40, stam: 0.22, mood: 0.24 } },
    starry:   { name: '星梦甜阁',   ico: 'furn_star_piano', desc: '奢华星光钢琴、月光喷泉与星幕帐篷套组',   bonus3: { comfort: 18, stam: 0.12, mood: 0.14 }, bonus6: { comfort: 50, stam: 0.26, mood: 0.28 } },
    zen:      { name: '和风茶室',   ico: 'furn_zen_bonsai', desc: '樱花屏风、暖暖被炉与抹茶茶柜和风套组',   bonus3: { comfort: 16, stam: 0.11, mood: 0.12 }, bonus6: { comfort: 44, stam: 0.24, mood: 0.24 } },
    candy:    { name: '甜品糖果屋', ico: 'furn_candy_bed',  desc: '马卡龙软凳、棉花糖夜灯与草莓蛋糕床套组', bonus3: { comfort: 16, stam: 0.10, mood: 0.14 }, bonus6: { comfort: 46, stam: 0.24, mood: 0.26 } },
  };
  SN.FURN_SET_ORDER = ['cozy', 'mushroom', 'winter', 'starry', 'zen', 'candy'];

  SN.FURN = {
    // === 套组 1：暖家星屑（经典 11 件） ===
    catbed:        { set: 'cozy',     name: '软绵绵猫窝',     ico: 'furn_catbed',         rarity: 'N',   cost: 300,  stam: 0.40, mood: 0.20, comfort: 18, seats: 1, seatDy: -16, layer: 'mid',   desc: '体力恢复 +40% · 心情 +20%' },
    rug:           { set: 'cozy',     name: '云朵小地毯',     ico: 'furn_rug',            rarity: 'N',   cost: 240,  stam: 0.15, mood: 0.25, comfort: 15, seats: 0, layer: 'floor', desc: '铺在地板底层 · 心情 +25%' },
    plant_cat:     { set: 'cozy',     name: '猫耳小盆栽',     ico: 'furn_plant_cat',      rarity: 'N',   cost: 380,  stam: 0.20, mood: 0.30, comfort: 26, seats: 0, layer: 'mid',   desc: '清新花花绿植 · 舒适度 +26' },
    cushion:       { set: 'cozy',     name: '星星抱枕垫',     ico: 'furn_cushion',        rarity: 'R',   cost: 450,  stam: 0.25, mood: 0.45, comfort: 24, seats: 1, seatDy: -14, layer: 'mid',   desc: '软乎乎星抱枕 · 心情 +45%' },
    clock_cat:     { set: 'cozy',     name: '猫猫挂钟',       ico: 'furn_clock_cat',      rarity: 'R',   cost: 520,  stam: 0.15, mood: 0.35, comfort: 30, seats: 0, wall: true, layer: 'back', desc: '靠墙可爱挂钟 · 舒适度 +30' },
    lamp_star:     { set: 'cozy',     name: '星月落地灯',     ico: 'furn_lamp_star',      rarity: 'R',   cost: 550,  stam: 0.15, mood: 0.45, comfort: 32, seats: 0, glow: '#ffe891', layer: 'back', desc: '暖黄月光氛围 · 心情 +45%' },
    teatable:      { set: 'cozy',     name: '猫猫茶几',       ico: 'furn_teatable',       rarity: 'R',   cost: 650,  stam: 0.20, mood: 0.35, comfort: 28, seats: 0, foodMul: 0.25, layer: 'mid', desc: '料理效果 +25% · 心情 +35%' },
    bookshelf:     { set: 'cozy',     name: '星屑小书架',     ico: 'furn_bookshelf',      rarity: 'SR',  cost: 900,  stam: 0.35, mood: 0.45, comfort: 38, seats: 0, wall: true, layer: 'back', desc: '靠墙摆放 · 全屋舒适度 +38' },
    bed_cloud:     { set: 'cozy',     name: '云朵双人软床',   ico: 'furn_bed_cloud',      rarity: 'SR',  cost: 950,  stam: 0.90, mood: 0.75, comfort: 58, seats: 2, seatDy: -34, isBed: true, layer: 'mid', desc: '可睡 2 只团灵 · 钻进星云被窝体力 +90%！' },
    sofa:          { set: 'cozy',     name: '草莓奶油沙发',   ico: 'furn_sofa',           rarity: 'SR',  cost: 1200, stam: 0.75, mood: 0.65, comfort: 52, seats: 2, seatDy: -22, layer: 'mid',   desc: '双人豪华沙发 · 体力 +75% 心情 +65%' },
    bed_canopy:    { set: 'cozy',     name: '星月公主幔帐床', ico: 'furn_bed_canopy',     rarity: 'SSR', cost: 2400, stam: 1.25, mood: 1.05, comfort: 88, seats: 2, seatDy: -32, isBed: true, layer: 'mid', desc: '梦幻幔帐双人床 · 体力 +125% 心情 +105%！' },
    // === 套组 2：森菇童话（6 件） ===
    mush_rug:      { set: 'mushroom', name: '苔藓小花地毯',   ico: 'furn_mush_rug',       rarity: 'N',   cost: 360,  stam: 0.18, mood: 0.30, comfort: 22, seats: 0, layer: 'floor', desc: '森系草花编织地毯 · 舒适度 +22' },
    mush_stool:    { set: 'mushroom', name: '斑点小菇凳',     ico: 'furn_mush_stool',     rarity: 'N',   cost: 420,  stam: 0.35, mood: 0.30, comfort: 24, seats: 1, seatDy: -22, layer: 'mid',   desc: '圆鼓鼓小红蘑菇凳 · 1 座' },
    mush_table:    { set: 'mushroom', name: '斑点蘑菇圆桌',   ico: 'furn_mush_table',     rarity: 'R',   cost: 760,  stam: 0.25, mood: 0.40, comfort: 36, seats: 0, foodMul: 0.30, layer: 'mid', desc: '森系蘑菇餐桌 · 料理效果 +30%' },
    mush_lamp:     { set: 'mushroom', name: '萤光蘑菇夜灯',   ico: 'furn_mush_lamp',      rarity: 'R',   cost: 680,  stam: 0.20, mood: 0.50, comfort: 38, seats: 0, glow: '#ffd288', layer: 'back', desc: '柔和萤光孢子暖灯 · 心情 +50%' },
    mush_shelf:    { set: 'mushroom', name: '树洞森系书柜',   ico: 'furn_mush_shelf',     rarity: 'SR',  cost: 1280, stam: 0.45, mood: 0.55, comfort: 54, seats: 0, wall: true, layer: 'back', desc: '长满蘑菇的童话树洞书柜 · 舒适度 +54' },
    mush_bed:      { set: 'mushroom', name: '森菇童话双人床', ico: 'furn_mush_bed',       rarity: 'SSR', cost: 3600, gachaOnly: true, stam: 1.45, mood: 1.20, comfort: 110, seats: 2, seatDy: -26, isBed: true, glow: '#ffe49e', layer: 'mid', desc: '✦ 奢华宝匣限定！星灯森菇双人床 · 舒适度 +110' },
    // === 套组 3：雪绒冬夜（6 件） ===
    xmas_rug:      { set: 'winter',   name: '冰晶雪花地毯',   ico: 'furn_xmas_rug',       rarity: 'N',   cost: 380,  stam: 0.20, mood: 0.32, comfort: 24, seats: 0, layer: 'floor', desc: '冰蓝雪花毛线编织毯 · 舒适度 +24' },
    xmas_globe:    { set: 'winter',   name: '水晶雪球摆件',   ico: 'furn_xmas_globe',     rarity: 'R',   cost: 640,  stam: 0.20, mood: 0.48, comfort: 36, seats: 0, layer: 'mid',   desc: '装进迷你雪屋的梦幻玻璃球 · 心情 +48%' },
    xmas_snowman:  { set: 'winter',   name: '猫耳小雪人',     ico: 'furn_xmas_snowman',   rarity: 'R',   cost: 680,  stam: 0.25, mood: 0.52, comfort: 38, seats: 0, layer: 'mid',   desc: '戴蓝白围巾的团子雪人 · 舒适度 +38' },
    xmas_fireplace:{ set: 'winter',   name: '雪绒暖炉壁炉',   ico: 'furn_xmas_fireplace', rarity: 'SR',  cost: 1580, stam: 0.65, mood: 0.70, comfort: 64, seats: 0, wall: true, glow: '#ffad66', layer: 'back', desc: '噼啪作响的冬日暖炉 · 体力 +65% 心情 +70%' },
    xmas_sofa:     { set: 'winter',   name: '圣诞格子暖沙发', ico: 'furn_xmas_sofa',      rarity: 'SR',  cost: 1480, stam: 0.85, mood: 0.75, comfort: 62, seats: 2, seatDy: -24, layer: 'mid',   desc: '带姜饼人抱枕的双人暖沙发 · 2 座' },
    xmas_tree:     { set: 'winter',   name: '雪绒星灯圣诞树', ico: 'furn_xmas_tree',      rarity: 'SSR', cost: 3800, gachaOnly: true, stam: 1.10, mood: 1.45, comfort: 115, seats: 0, glow: '#fff099', layer: 'back', desc: '✦ 奢华宝匣限定！星灯礼盒圣诞树 · 舒适度 +115' },
    // === 套组 4：星梦甜阁（6 件） ===
    star_rug:      { set: 'starry',   name: '银河星图地毯',   ico: 'furn_star_rug',       rarity: 'R',   cost: 520,  stam: 0.25, mood: 0.40, comfort: 32, seats: 0, layer: 'floor', desc: '靛蓝金线星宿圆地毯 · 舒适度 +32' },
    star_vanity:   { set: 'starry',   name: '贝壳猫耳梳妆台', ico: 'furn_star_vanity',    rarity: 'SR',  cost: 1360, stam: 0.40, mood: 0.75, comfort: 58, seats: 0, layer: 'back',  desc: '粉嫩爱心镜梳妆台 · 心情 +75%' },
    star_cradle:   { set: 'starry',   name: '弯月摇篮躺椅',   ico: 'furn_star_cradle',    rarity: 'SR',  cost: 1520, stam: 0.90, mood: 0.80, comfort: 66, seats: 1, seatDy: -24, layer: 'mid',   desc: '金色弯月云朵吊篮 · 体力 +90%' },
    star_tent:     { set: 'starry',   name: '星空小帐篷',     ico: 'furn_star_tent',      rarity: 'SR',  cost: 1680, stam: 0.95, mood: 0.85, comfort: 70, seats: 2, seatDy: -16, glow: '#ffe8a8', layer: 'mid', desc: '挂满小星星灯的秘密基地 · 2 座' },
    star_piano:    { set: 'starry',   name: '星光象牙钢琴',   ico: 'furn_star_piano',     rarity: 'SSR', cost: 4200, gachaOnly: true, stam: 1.20, mood: 1.50, comfort: 125, seats: 1, seatDy: -18, glow: '#fff2b0', layer: 'back', desc: '✦ 奢华宝匣限定！演奏星屑小夜曲 · 舒适度 +125' },
    star_fountain: { set: 'starry',   name: '月光星屑喷泉',   ico: 'furn_star_fountain',  rarity: 'SSR', cost: 4200, gachaOnly: true, stam: 1.35, mood: 1.35, comfort: 125, seats: 0, glow: '#a8e4ff', layer: 'mid',  desc: '✦ 奢华宝匣限定！流淌月光星水的梦幻喷泉 · 舒适度 +125' },
    // === 套组 5：和风茶室（6 件） ===
    zen_rug:       { set: 'zen',      name: '樱边榻榻米席',   ico: 'furn_zen_rug',        rarity: 'N',   cost: 420,  stam: 0.20, mood: 0.34, comfort: 26, seats: 0, layer: 'floor', desc: '清香蔺草樱瓣圆席 · 舒适度 +26' },
    zen_table:     { set: 'zen',      name: '樱花暖暖被炉',   ico: 'furn_zen_table',      rarity: 'SR',  cost: 1420, stam: 0.90, mood: 0.80, comfort: 64, seats: 2, seatDy: -22, glow: '#ffd6a8', layer: 'mid', desc: '摆满蜜橘与热茶的双人被炉 · 2 座' },
    zen_screen:    { set: 'zen',      name: '春樱金箔屏风',   ico: 'furn_zen_screen',     rarity: 'R',   cost: 860,  stam: 0.25, mood: 0.52, comfort: 42, seats: 0, wall: true, layer: 'back', desc: '绘满樱枝的和风折屏 · 舒适度 +42' },
    zen_lamp:      { set: 'zen',      name: '猫耳和纸行灯',   ico: 'furn_zen_lamp',       rarity: 'R',   cost: 720,  stam: 0.22, mood: 0.50, comfort: 38, seats: 0, glow: '#ffe4a3', layer: 'back', desc: '透出暖橘纸光的猫耳木灯 · 心情 +50%' },
    zen_tea:       { set: 'zen',      name: '和风抹茶展示柜', ico: 'furn_zen_tea',        rarity: 'SR',  cost: 1280, stam: 0.40, mood: 0.55, comfort: 54, seats: 0, foodMul: 0.30, layer: 'back', desc: '陈列茶筅与樱花和菓子 · 料理效果 +30%' },
    zen_bonsai:    { set: 'zen',      name: '满开樱花古盆景', ico: 'furn_zen_bonsai',     rarity: 'SSR', cost: 4000, gachaOnly: true, stam: 1.25, mood: 1.45, comfort: 120, seats: 0, glow: '#ffcce2', layer: 'mid', desc: '✦ 奢华宝匣限定！四季常开的粉樱盆景 · 舒适度 +120' },
    // === 套组 6：甜品糖果屋（6 件） ===
    candy_rug:     { set: 'candy',    name: '草莓华夫饼地毯', ico: 'furn_candy_rug',      rarity: 'N',   cost: 400,  stam: 0.18, mood: 0.34, comfort: 25, seats: 0, layer: 'floor', desc: '奶油格纹华夫饼软地毯 · 舒适度 +25' },
    candy_stool:   { set: 'candy',    name: '三层马卡龙软凳', ico: 'furn_candy_stool',    rarity: 'N',   cost: 460,  stam: 0.36, mood: 0.34, comfort: 26, seats: 1, seatDy: -22, layer: 'mid', desc: '粉薄荷三色马卡龙圆凳 · 1 座' },
    candy_table:   { set: 'candy',    name: '草莓奶油蛋糕桌', ico: 'furn_candy_table',    rarity: 'R',   cost: 840,  stam: 0.26, mood: 0.44, comfort: 38, seats: 0, foodMul: 0.32, layer: 'mid', desc: '香甜草莓鲜奶油圆桌 · 料理效果 +32%' },
    candy_fridge:  { set: 'candy',    name: '马卡龙甜品冷柜', ico: 'furn_candy_fridge',   rarity: 'SR',  cost: 1380, stam: 0.45, mood: 0.62, comfort: 58, seats: 0, wall: true, layer: 'back', desc: '摆满纸杯蛋糕的梦幻冷藏柜 · 舒适度 +58' },
    candy_lamp:    { set: 'candy',    name: '棉花糖云朵夜灯', ico: 'furn_candy_lamp',     rarity: 'R',   cost: 760,  stam: 0.24, mood: 0.54, comfort: 40, seats: 0, glow: '#ffd6ee', layer: 'back', desc: '蓬松发光粉白棉花糖落地灯 · 心情 +54%' },
    candy_bed:     { set: 'candy',    name: '草莓奶油公主床', ico: 'furn_candy_bed',      rarity: 'SSR', cost: 4200, gachaOnly: true, stam: 1.45, mood: 1.35, comfort: 124, seats: 2, seatDy: -30, isBed: true, glow: '#ffd4e8', layer: 'mid', desc: '✦ 奢华宝匣限定！草莓顶饰奶油双人床 · 舒适度 +124' },
  };
  SN.FURN_ORDER = Object.keys(SN.FURN);

  // ---- 玩法三：草地灵蝶捕虫（12 种四季天气联动灵蝶，随手点一下就抓进图鉴拿收益！） ----
  SN.BUGS = {
    cabbage:        { name: '奶油菜粉蝶',   ico: 'bug_cabbage',        rarity: 'N',  sell: 22,  star: 0, w: 26, diary: '最喜欢绕着刚发芽的小胡萝卜打转，翅膀扑棱起来像会飞的奶糖片。' },
    clover:         { name: '四叶草绿蝶',   ico: 'bug_clover',         rarity: 'N',  sell: 28,  star: 0, w: 20, diary: '薄荷绿翅脉像幸运四叶草的小蝶，听说遇见它今天抽卡会顺手！' },
    morpho:         { name: '晴空蓝闪蝶',   ico: 'bug_morpho',         rarity: 'R',  sell: 56,  star: 0, w: 14, diary: '阳光下会折射出宝石般晴空蓝光的灵蝶，团灵们追着它能跑半圈草地。' },
    swallowtail:    { name: '柠檬凤尾蝶',   ico: 'bug_swallowtail',    rarity: 'R',  sell: 68,  star: 0, w: 11, diary: '带着清爽柠檬香气的金黄大蝴蝶，停在向日葵花瓣上时几乎融为一体。' },
    amber:          { name: '琥珀枫叶蝶',   ico: 'bug_amber',          rarity: 'R',  sell: 74,  star: 0, w: 9,  diary: '暖橘焦糖色如秋日枫叶的优雅蝴蝶，晚霞时翅膀会泛起蜜糖光泽。' },
    frost:          { name: '雪晶冰翼蝶',   ico: 'bug_frost',          rarity: 'R',  sell: 88,  star: 0, w: 6,  diary: '翅膀刻着细腻六角雪花纹，飞雪天里出现概率 ×3！' },
    sakura:         { name: '樱花霓裳蝶',   ico: 'bug_sakura',         rarity: 'SR', sell: 150, star: 1, w: 4.5, diary: '翅膀边缘印着小小粉红爱心，樱花微风里出现概率 ×3！' },
    raindrop:       { name: '水滴琉璃蝶',   ico: 'bug_raindrop',       rarity: 'SR', sell: 165, star: 1, w: 3.5, diary: '如雨后水珠般透亮的水晶蝶，小雨天水坑旁出现概率 ×3！' },
    moonmoth:       { name: '月光萤灵蛾',   ico: 'bug_moonmoth',       rarity: 'SR', sell: 180, star: 1, w: 2.5, diary: '散发温柔薄荷金荧光的夜间小精灵，星夜时最容易被星灯吸引而来。' },
    firefly_queen:  { name: '萤火女王蛾',   ico: 'bug_firefly_queen',  rarity: 'SR', sell: 215, star: 2, w: 2.0, diary: '毛茸茸的暖金丝绒夜蛾，星夜飞舞时会拖出一串萤火微光（夜晚 ×3）！' },
    nebula:         { name: '银河星翼蝶',   ico: 'bug_nebula',         rarity: 'UR', sell: 680, star: 4, w: 0.8, diary: '将一整条微缩银河折叠在水晶蝶翼中的奇迹灵蝶，轻点一下便会洒下满天星屑！' },
    star_dragonfly: { name: '星海水晶蜻蜓', ico: 'bug_star_dragonfly', rarity: 'UR', sell: 780, star: 5, w: 0.7, diary: '虹彩水晶薄翼的星海神兽蜻蜓，星夜降临时出现概率翻倍！' },
  };
  SN.BUG_ORDER = ['cabbage', 'clover', 'morpho', 'swallowtail', 'amber', 'frost', 'sakura', 'raindrop', 'moonmoth', 'firefly_queen', 'nebula', 'star_dragonfly'];

  // ---- 玩法四：星海热气球探险（定时挂机收宝 + 8 件秘境珍宝收集） ----
  SN.EXPEDITIONS = {
    cloud:    { name: '棉花糖云岛', dur: 600,  need: 1, coins: [160, 250],   star: [1, 2],  furnP: 0.25, relicP: 0.35, desc: '10 分钟轻探险 · 稳定带回金币、星屑与云朵食材' },
    mushroom: { name: '萤光蘑菇林', dur: 1800, need: 1, coins: [420, 640],   star: [2, 3],  furnP: 0.52, relicP: 0.50, desc: '30 分钟森系寻宝 · 较高概率带回「森菇童话」家具或料理' },
    aurora:   { name: '极光雪国',   dur: 3600, need: 2, coins: [960, 1380],  star: [3, 6],  furnP: 0.78, relicP: 0.68, desc: '60 分钟冬境远航 · 丰厚星屑 + 概率带回「雪绒冬夜」家具' },
    galaxy:   { name: '星屑银河',   dur: 7200, need: 2, coins: [2100, 2900], star: [6, 10], furnP: 1.00, relicP: 0.85, desc: '120 分钟星海大冒险 · 必带主题家具/料理 + 高概率秘境珍宝！' },
  };
  SN.EXPEDITION_ORDER = ['cloud', 'mushroom', 'aurora', 'galaxy'];

  SN.RELICS = {
    cloud_jar:    { name: '云朵糖果罐',   route: 'cloud',    rarity: 'R',  diary: '装满棉花糖云岛清晨甜雾的小玻璃罐，摇一摇会发出轻轻的咕噜声。' },
    feather_pen:  { name: '晴空羽毛笔',   route: 'cloud',    rarity: 'R',  diary: '云岛信天翁赠予团灵的洁白羽毛，写下的愿望似乎更容易实现。' },
    glow_spore:   { name: '萤光蘑菇瓶',   route: 'mushroom', rarity: 'SR', diary: '采自红伞深林的微型发光蘑菇，晚上摆在窗台像一盏小小夜灯。' },
    moss_compass: { name: '森林苔藓罗盘', route: 'mushroom', rarity: 'SR', diary: '指针永远指向最甜草莓田方向的可爱复古小罗盘。' },
    aurora_prism: { name: '极光琉璃棱镜', route: 'aurora',   rarity: 'SR', diary: '把极光封存在六角水晶里的冬国纪念品，对着太阳会洒出粉绿光带。' },
    snow_bell:    { name: '雪国猫耳风铃', route: 'aurora',   rarity: 'SR', diary: '清脆如碎冰碰撞的银质小风铃，雪天挂在门廊上最好听。' },
    star_bottle:  { name: '星海漂流瓶',   route: 'galaxy',   rarity: 'UR', diary: '在星屑银河捞起的古老玻璃瓶，里面卷着一张写满「主人辛苦啦」的小地图！' },
    nebula_crown: { name: '微缩银河冠',   route: 'galaxy',   rarity: 'UR', diary: '星海尽头的传说秘宝，收集齐秘境珍宝会让每次热气球收获大幅翻倍！' },
  };
  SN.RELIC_ORDER = Object.keys(SN.RELICS);

  SN.DISHES = {
    carrot_cake:   { name: '胡萝卜小蛋糕', ico: 'dish_carrot_cake',   rarity: 'N',   ing: { carrot: 2 },                     buyCoins: 45,  stam: 42,  mood: 25,  speedMul: 1.15, dur: 300, desc: '体力 +42 · 心情 +25 · 干活 ×1.15（5分）' },
    pumpkin_pie:   { name: '奶油南瓜派',   ico: 'dish_pumpkin_pie',   rarity: 'R',   ing: { pumpkin: 1, corn: 1 },           buyCoins: 95,  stam: 56,  mood: 38,  speedMul: 1.20, dur: 420, desc: '体力 +56 · 心情 +38 · 干活 ×1.20（7分）' },
    tomato_soup:   { name: '暖呼呼番茄汤', ico: 'dish_tomato_soup',   rarity: 'R',   ing: { tomato: 2 },                     buyCoins: 110, stam: 60,  mood: 36,  speedMul: 1.22, dur: 480, desc: '体力 +60 · 心情 +36 · 干活 ×1.22（8分）' },
    grape_soda:    { name: '紫晶星空汽水', ico: 'dish_grape_soda',    rarity: 'R',   ing: { grape: 1, blueberry: 1 },        buyCoins: 135, stam: 64,  mood: 56,  speedMul: 1.24, dur: 540, desc: '体力 +64 · 心情 +56 · 干活 ×1.24（9分）' },
    berry_parfait: { name: '草莓奶油芭菲', ico: 'dish_berry_parfait', rarity: 'SR',  ing: { strawberry: 1, carrot: 1 },      buyCoins: 180, stam: 80,  mood: 58,  speedMul: 1.30, dur: 600, desc: '体力 +80 · 心情 +58 · 干活 ×1.30（10分）' },
    sakura_mochi:  { name: '樱花大福茶点', ico: 'dish_sakura_mochi',  rarity: 'SR',  ing: { sakura_berry: 1, radish: 1 },    buyCoins: 210, stam: 88,  mood: 82,  speedMul: 1.34, dur: 660, desc: '体力 +88 · 心情 +82 · 干活 ×1.34（11分）' },
    fish_bento:    { name: '星光小鱼便当', ico: 'dish_fish_bento',    rarity: 'SR',  ing: { carp: 2, star: 1 },              buyCoins: 220, stam: 100, mood: 100, speedMul: 1.42, dur: 720, desc: '体力心情全满 · 干活 ×1.42（12分）' },
    star_feast:    { name: '星海梦幻全席', ico: 'dish_star_feast',    rarity: 'SSR', ing: { starfruit: 1, clown: 1, peach: 1 }, buyCoins: 360, stam: 100, mood: 100, speedMul: 1.48, dur: 900, desc: '传说全席：体力心情全满 · 干活 ×1.48（15分）' },
  };

  // ---- 星屑祈愿升级（长线金币出口：数值克制渐进，最高 Lv.10） + 星屑置换 ----
  SN.UPGRADES = {
    soil:     { name: '星土培育',   ico: 'icon_seed_sunflower', max: 10, base: 2500, growth: 1.85, step: 0.02,  desc: '每级 +2% 稀有变体与 UR 作物伴生倍率（满级 +20%）' },
    fish:     { name: '锦鲤渔运',   ico: 'icon_fish_koi',       max: 10, base: 3000, growth: 1.85, step: 0.025, desc: '每级 +2.5% 奇幻与 UR 水产概率（满级 +25%）' },
    balloon:  { name: '气球风帆',   ico: 'prop_balloon',        max: 10, base: 3500, growth: 1.85, step: 0.03,  desc: '每级缩短 3% 探险耗时并微提珍宝率（满级 -30%）' },
    training: { name: '团灵轻特训', ico: 'dango_royal_happy',   max: 10, base: 4000, growth: 1.90, step: 0.02,  desc: '每级移速 +2%，每 2 级团灵上限 +1（满级 21 只）' },
  };
  SN.UPGRADE_ORDER = ['soil', 'fish', 'balloon', 'training'];
  SN.EXCHANGE = [
    { coins: 3500,  star: 5,  label: '换 5 ✦' },
    { coins: 32000, star: 50, label: '换 50 ✦' },
  ];

  // ---- 零压力「累计来访礼」（7 天循环，绝不断签清零！） ----
  SN.LOGIN_REWARDS = [
    { day: 1, label: '星屑肥 ×3 + 🪙150',        fert: 3, coins: 150,                    ico: 'icon_fert' },
    { day: 2, label: '胡萝卜小蛋糕 ×2',           dish: 'carrot_cake', qty: 2,            ico: 'dish_carrot_cake' },
    { day: 3, label: '星屑 ×4',                   star: 4,                                ico: 'icon_stardust' },
    { day: 4, label: '随机主题家具 ×1（进背包）',  furnRandom: true,                       ico: 'furn_mush_lamp' },
    { day: 5, label: '草莓奶油芭菲 ×2 + 星屑 ×4',  dish: 'berry_parfait', qty: 2, star: 4, ico: 'dish_berry_parfait' },
    { day: 6, label: '星屑 ×6 + 星屑肥 ×4',       star: 6, fert: 4,                       ico: 'icon_stardust' },
    { day: 7, label: '🎁 免费奢华宝匣券 ×2 + ✦8', tickets: 2, star: 8,                    ico: 'prop_chest' },
  ];

  // ---- 轻松「今日 3 件小事」（每天按本地日期换新，无惩罚不焦虑） ----
  SN.DAILY_TASKS = {
    pet:     { name: '摸摸团灵',   goal: 2, star: 2, coins: 120, desc: '轻轻摸 2 次团灵头顶' },
    harvest: { name: '田间小收成', goal: 6, star: 2, coins: 150, desc: '收获 6 次成熟作物（挂机也算）' },
    fish:    { name: '悠闲垂钓',   goal: 2, star: 2, coins: 150, desc: '从池塘钓上 2 条鱼（钓手也算）' },
    bug:     { name: '草地捉灵蝶', goal: 1, star: 3, coins: 180, desc: '点中捕获 1 只飞过草地的灵蝶' },
    exp:     { name: '放飞热气球', goal: 1, star: 3, coins: 200, desc: '派出 1 次星海热气球探险' },
    cook:    { name: '暖心小厨房', goal: 1, star: 2, coins: 160, desc: '在小屋厨房做或喂 1 份小料理' },
    build:   { name: '布置小窝',   goal: 1, star: 2, coins: 180, desc: '摆放 1 件室内家具或室外装饰' },
    gacha:   { name: '开个小盲盒', goal: 1, star: 3, coins: 150, desc: '抽 1 次任意盲盒或宝匣' },
  };
  SN.DAILY_TASK_ORDER = Object.keys(SN.DAILY_TASKS);

  // ---- 小窝永久荣誉里程碑（一次性领小额星屑，不堆夸张永久数值） ----
  SN.ACHIEVEMENTS = [
    { id: 'harv_50',   name: '初见丰收',     desc: '累计收获 50 次作物',      metric: 'harv',   goal: 50,      star: 3 },
    { id: 'harv_500',  name: '星屑农庄主',   desc: '累计收获 500 次作物',     metric: 'harv',   goal: 500,     star: 8 },
    { id: 'harv_3000', name: '传奇耕耘者',   desc: '累计收获 3000 次作物',    metric: 'harv',   goal: 3000,    star: 16 },
    { id: 'fish_30',   name: '池塘常客',     desc: '累计钓到 30 条鱼',        metric: 'fish',   goal: 30,      star: 4 },
    { id: 'fish_300',  name: '星海垂钓王',   desc: '累计钓到 300 条鱼',       metric: 'fish',   goal: 300,     star: 12 },
    { id: 'bugs_10',   name: '灵蝶捕手',     desc: '累计捕获 10 只草地灵蝶',  metric: 'bugs',   goal: 10,      star: 6 },
    { id: 'exp_5',     name: '云海领航员',   desc: '完成 5 次热气球探险',     metric: 'exps',   goal: 5,       star: 8 },
    { id: 'furn_10',   name: '软装设计师',   desc: '收集 10 种室内家具',      metric: 'furn',   goal: 10,      star: 6 },
    { id: 'house_3',   name: '庄园小房东',   desc: '草地上同时拥有 3 栋小屋', metric: 'houses', goal: 3,       star: 10 },
    { id: 'fig_1',     name: '手办收藏家',   desc: '解锁 1 尊官方 UR 手办',   metric: 'figs',   goal: 1,       star: 8 },
    { id: 'earn_100k', name: '十万小富翁',   desc: '累计赚取 100,000 金币',   metric: 'earned', goal: 100000,  star: 10 },
    { id: 'earn_1m',   name: '百万星窝大亨', desc: '累计赚取 1,000,000 金币', metric: 'earned', goal: 1000000, star: 20, tickets: 2 },
  ];
  SN.DISH_ORDER = ['carrot_cake', 'pumpkin_pie', 'tomato_soup', 'grape_soda', 'berry_parfait', 'sakura_mochi', 'fish_bento', 'star_feast'];
  SN.ING_NAME = {
    carrot: '胡萝卜', radish: '樱桃小萝卜', tomato: '番茄', blueberry: '月亮蓝莓', corn: '黄金甜玉米', strawberry: '草莓',
    pumpkin: '奶油小南瓜', peach: '蜜桃小瓜', grape: '紫晶葡萄', sunflower: '星光向日葵', sakura_berry: '樱花莓果', starfruit: '梦境杨桃',
    carp: '小鲫鱼', goldfish: '琉金小金鱼', star: '星星鱼', clown: '糖果小丑鱼', angel: '丝带神仙鱼', sakura: '樱花水母鱼',
    axolotl: '粉萌美西螈', seahorse: '星光海马', koi: '彩虹锦鲤', whale: '云朵小鲸鱼', nebula: '星云猫耳鱼', aurora_koi: '极光仙女鱼',
  };
  SN.ING_ICO = {
    carrot: 'icon_carrot', radish: 'icon_radish', tomato: 'icon_tomato', blueberry: 'icon_blueberry', corn: 'icon_corn', strawberry: 'icon_strawberry',
    pumpkin: 'icon_pumpkin', peach: 'icon_peach', grape: 'icon_grape', sunflower: 'icon_sunflower', sakura_berry: 'icon_sakura_berry', starfruit: 'icon_starfruit',
    carp: 'icon_fish_carp', goldfish: 'icon_fish_goldfish', star: 'icon_fish_star', clown: 'icon_fish_clown', angel: 'icon_fish_angel', sakura: 'icon_fish_sakura',
    axolotl: 'icon_fish_axolotl', seahorse: 'icon_fish_seahorse', koi: 'icon_fish_koi', whale: 'icon_fish_whale', nebula: 'icon_fish_nebula', aurora_koi: 'icon_fish_aurora_koi',
  };
  SN.HIRE_GROWTH = 2.4;
  SN.FERT_PRICE = 80;

  SN.TASK_TIME = { water: 1.3, sow: 1.1, fert: 1.4, harvest: 1.2, fish: 0 };
  SN.TASK_BIAS = { harvest: 0, water: 30, sow: 60, fert: 90, fish: 140 };
  SN.TASK_LABEL = { water: '浇水', sow: '播种', fert: '施肥', harvest: '收获', fish: '钓鱼' };

  // ---- 钓鱼（12 种水产：含 4 种 SR 奇幻生物 + 3 种 UR 传说灵鱼！） ----
  SN.FISH = {
    carp:       { name: '小鲫鱼',     sell: 8,   w: 36,   ico: 'icon_fish_carp',       rarity: 'N',  diary: '池塘里最热情的常驻小鱼，看见浮漂晃一下就会好奇地凑过来啄一口。' },
    goldfish:   { name: '琉金小金鱼', sell: 12,  w: 22,   ico: 'icon_fish_goldfish',   rarity: 'N',  diary: '游起来尾巴像橘白丝绸一样飘逸的小金鱼，最爱晒水面上的暖阳光。' },
    star:       { name: '星星鱼',     sell: 40,  w: 14,   ico: 'icon_fish_star',       rarity: 'R',  diary: '鳞片像落进水里的碎星屑，摆尾巴时会在水面留下一小道亮晶晶的波纹。' },
    clown:      { name: '糖果小丑鱼', sell: 48,  w: 9,    ico: 'icon_fish_clown',      rarity: 'R',  diary: '白橘条纹像水果硬糖一样鲜亮的圆胖小鱼，性格活泼到爱吐心形泡泡。' },
    angel:      { name: '丝带神仙鱼', sell: 62,  w: 6.5,  ico: 'icon_fish_angel',      rarity: 'R',  diary: '拖着冰蓝丝带长鳍优雅滑水的池塘舞者，游过时水波都变安静了。' },
    sakura:     { name: '樱花水母鱼', sell: 95,  w: 3.8,  ico: 'icon_fish_sakura',     rarity: 'SR', diary: '半透明的粉白樱花伞裙在池水里一开一合，钓上来时还飘着淡淡花香。' },
    axolotl:    { name: '粉萌美西螈', sell: 115, w: 2.4,  ico: 'icon_fish_axolotl',    rarity: 'SR', diary: '长着软软粉羽鳃、永远挂着呆萌微笑的水底小精灵，团灵想和它贴贴！' },
    seahorse:   { name: '星光海马',   sell: 135, w: 1.6,  ico: 'icon_fish_seahorse',   rarity: 'SR', diary: '薰衣草紫肚皮里仿佛藏着微光碎星的迷你海马，尾巴会卷住水草打盹。' },
    koi:        { name: '彩虹锦鲤',   sell: 180, w: 3.2,  ico: 'icon_fish_koi',        rarity: 'SR', diary: '游过池底时会拖出七彩水波的幸运锦鲤，据说摸过尾巴的人抽盲盒容易欧！' },
    whale:      { name: '云朵小鲸鱼', sell: 680, w: 0.55, ico: 'icon_fish_whale',      rarity: 'UR', star: 4, diary: '误把倒映白云的池塘当成天空游下来的迷你云鲸，喷出的水花是棉花糖味的！' },
    nebula:     { name: '星云猫耳鱼', sell: 880, w: 0.50, ico: 'icon_fish_nebula',     rarity: 'UR', star: 5, diary: '长着软软猫耳与银河鱼尾的传说灵鱼，只在最温柔的池塘里现身一次。' },
    aurora_koi: { name: '极光仙女鱼', sell: 980, w: 0.45, ico: 'icon_fish_aurora_koi', rarity: 'UR', star: 5, diary: '戴着小金冠、拖曳彩虹极光纱尾的池塘女王，现身时整个水面都会发光！' },
  };
  SN.FISH_ORDER = ['carp', 'goldfish', 'star', 'clown', 'angel', 'sakura', 'axolotl', 'seahorse', 'koi', 'whale', 'nebula', 'aurora_koi'];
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
        watch_pause: ['诶暂停啦？主人去倒水了吗～', '正好我也喘口气，等主人回来再播！', '暂停定格的表情好好笑哈哈！'],
        watch_hype: ['哇哇弹幕刷屏啦！！前方高能！！', '哈哈哈满屏都在刷！！太燃了！', '啊啊啊这段神了！！'],
        weather_rain: ['下雨啦！撑起我的小雨伞巡逻～', '小水坑一圈一圈的波纹好好看！', '滴答滴答～听雨声干活超治愈！'],
        weather_snow: ['哇下雪啦！！草地变成奶油蛋糕啦！', '软乎乎冰冰凉～我踩出一串小爪印啦！', '哈气冒小白烟咯嘿嘿！'],
        weather_night: ['萤火虫亮晶晶的好浪漫呀～', '盯紧夜空！听说等会儿会有许愿流星！', '星灯亮起来的小窝像童话镇一样！'],
        weather_maple: ['红枫叶转着圈飘下来啦！像秋日童话～', '金黄色的草地好暖和，好想烤红薯！', '踩在落叶上沙沙响超解压！'],
        weather_rainbow: ['哇啊啊！！天空挂起大彩虹啦！！', '雨后彩虹桥超梦幻！今天肯定欧气爆棚！', '七彩光照在草地上亮晶晶的～'],
        weather_aurora: ['哇——是传说中的极光星雨！！', '快看天空！流星一颗接一颗划过去啦！', '好梦幻的青紫色极光，像梦境一样！'],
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
        watch_pause: ['…暂停了？刚好我也歇会儿…', '嗯…主人忙完了再继续放吧…', '定格着发呆也挺好…'],
        watch_hype: ['…诶？弹幕突然好多…醒了一半！', '哇…大家都在刷屏呢…好热闹…', '高能吗…我眯着眼瞄一下…'],
        weather_rain: ['下雨了…撑着小伞合法摸鱼…', '雨声好催眠…想回屋睡觉…', '听着雨声发呆真舒服…'],
        weather_snow: ['下雪了…白茫茫的像大被子…', '呼出小白气…冬眠时间是不是到了…', '雪地踩着软软的…留下小脚印…'],
        weather_night: ['晚上到了…该钻被窝啦…', '萤火虫飘得好慢…像我一样…', '要是流星自己掉进兜里就好了…'],
        weather_maple: ['秋风暖暖的…适合躺在落叶堆里打盹…', '金黄草地看着好温柔…困了…', '银杏叶飘下来盖在肚肚上刚刚好…'],
        weather_rainbow: ['哇…好大的彩虹…今天心情都变亮了…', '彩虹下的草地好舒服…再晒会儿太阳…', '听说彩虹尽头藏着小蛋糕…'],
        weather_aurora: ['极光好美…都舍不得闭眼睡觉了…', '流光轻轻晃来晃去…像星空海浪…', '许个愿：希望明天也能睡到自然醒…'],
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
        watch_pause: ['诶、暂停了吗？我乖乖等主人回来～', '不着急不着急，我在这里守着小电视…', '刚刚那段好紧张，暂停缓一下正好…'],
        watch_hype: ['呜哇弹幕突然铺满了！！好、好厉害！', '大家都在刷屏！发生什么大事了？！', '好多弹幕护体，我不怕啦！'],
        weather_rain: ['撑好小雨伞就不怕淋湿啦～', '水坑映出亮光了，好漂亮…', '小雨沙沙的好温柔，不怕～'],
        weather_snow: ['呀、凉凉的冰晶雪花飘到鼻尖上了！', '哇呼出一团小白气！好可爱…', '雪地软绵绵的，踩出小小梅花印～'],
        weather_night: ['屋里的灯亮着，黑夜也不害怕啦～', '哇是萤火虫！小小的好温柔…', '主人，看到流星的话一定要一起许愿哦！'],
        weather_maple: ['枫叶红彤彤的落下来好温柔呀…', '秋天的草地金灿灿的，像奶油饼干！', '风吹过来凉丝丝的好舒服…'],
        weather_rainbow: ['哇、哇！是真正的双色大彩虹！！', '看到彩虹心情一下子变超开心！', '连空气里都有亮晶晶的露珠光～'],
        weather_aurora: ['好、好壮观的极光呀！一点也不怕黑了…', '流星好多好多！主人快一起许愿！', '像被一整片星空温柔抱住了一样…'],
        sleep: ['拉好被角…好有安全感…', '开着小夜灯就能安心睡着～', '呜…软软的床好暖和…', '梦里也在主人的小窝里…', '晚安…明天见…', '呼呼…不害怕了…'],
        ur:    ['哇、哇！！真的出奇迹 UR 了吗？！', '手都在抖…是超稀有的宝贝！！', '好闪好漂亮！！主人快看！！', '我、我立大功了吗？！'],
      },
    },
  };
  SN.PERS_ORDER = ['cheer', 'lazy', 'timid'];

  // ---- 团灵双人偶遇微对话（草地上两只空闲团灵靠得近时偶尔互相搭话！） ----
  SN.DANGO_CHATS = [
    ['今天地里的萝卜闻起来好甜！', '分我一半嘛，我帮你浇水～'],
    ['听说池塘里游来了极光仙女鱼！', '真的吗？！快去架好小鱼竿！'],
    ['屋里新摆的被炉暖呼呼的～', '等收完这茬一起钻进去吃橘子！'],
    ['主人今天也一直在屏幕前忙呢…', '那我们更要乖乖帮主人多赚金币！'],
    ['刚刚飞过去一只闪闪的星海蜻蜓！', '哇快喊主人点它！别飞走啦～'],
    ['我戴这顶小帽子可爱吗？', '超可爱！像童话里走出来的小团子！'],
    ['肚肚咕噜叫了…想吃南瓜派…', '再干两轮活就去厨房蹭点心！'],
    ['你猜热气球这次会带啥回来？', '我希望是一张软软的棉花糖地毯！'],
    ['呼…风吹着草地好想打个盹…', '喂别睡呀，菜地还要靠我们呢哈哈'],
    ['樱花莓果熟了以后亮晶晶的！', '配抹茶大福一定超级好吃！'],
    ['哇你身上的新套装闪闪发光诶！', '嘿嘿，主人给我从盲盒抽的！'],
    ['今天的小窝也很和平治愈呢～', '嗯！能和大家在一起真好！'],
  ];

  // ---- 5 大室外庭院建造主题（数值克制温和，摆齐指定种数激活庭院光环！） ----
  SN.DECOR_THEMES = {
    pastoral: { name: '田园牧歌', ico: 'decor_windmill',     need: 8, aura: { grow: 0.04 },            bonusText: '作物生长速度 +4%' },
    sakura:   { name: '樱风和庭', ico: 'decor_torii',        need: 3, aura: { mood: 0.08, bug: 0.15 }, bonusText: '心情恢复 +8% · 稀有灵蝶 +15%' },
    bakery:   { name: '甜点花园', ico: 'decor_gazebo',       need: 3, aura: { coins: 0.03 },           bonusText: '全农场作物/水产售价 +3%' },
    magic:    { name: '星夜露营', ico: 'decor_moon_gate',    need: 3, aura: { ur: 0.08 },              bonusText: 'UR 奇迹作物伴生概率 +8%' },
    wonder:   { name: '梦幻奇观', ico: 'decor_ferris_wheel', need: 3, aura: { coins: 0.03, ur: 0.05 }, bonusText: '三座奇观齐聚：收益 +3% · 奇迹率 +5%' },
  };
  SN.DECOR_THEME_ORDER = ['pastoral', 'sakura', 'bakery', 'magic', 'wonder'];

  // 建造目录（5 栋主题小屋 + 33 件 4 大主题室外装饰 + 8 尊官方 UR 猫娘手办！）
  SN.CATALOG = {
    plot: {
      wood:   { name: '木框田',     cost: 150, thumb: 'plot_wood_dry' },
      stone:  { name: '石砌田',     cost: 220, thumb: 'plot_stone_dry' },
      sakura: { name: '樱花花框田', cost: 320, thumb: 'plot_sakura_dry' },
      starry: { name: '星晶琉璃田', cost: 520, thumb: 'plot_starry_dry' },
    },
    house: {
      blue:     { name: '冰蓝小屋', cost: 8000,  thumb: 'house_blue' },
      pink:     { name: '草莓小屋', cost: 15000, thumb: 'house_pink' },
      mushroom: { name: '森菇树屋', cost: 22000, thumb: 'house_mushroom' },
      sakura:   { name: '樱花茶屋', cost: 28000, thumb: 'house_sakura' },
      night:    { name: '星夜小屋', cost: 40000, thumb: 'house_night' },
    },
    decor: {
      // === 🏡 田园牧歌（15 件） ===
      tree_round:      { theme: 'pastoral', name: '花树',         cost: 800,  thumb: 'decor_tree_round' },
      pine:            { theme: 'pastoral', name: '松树',         cost: 1000, thumb: 'decor_pine' },
      cherry:          { theme: 'pastoral', name: '樱花树',       cost: 2400, thumb: 'decor_cherry' },
      bush:            { theme: 'pastoral', name: '浆果丛',       cost: 300,  thumb: 'decor_bush' },
      flowers:         { theme: 'pastoral', name: '小花丛',       cost: 200,  thumb: 'decor_flowers' },
      fence:           { theme: 'pastoral', name: '白栅栏',       cost: 360,  thumb: 'decor_fence' },
      well:            { theme: 'pastoral', name: '石井',         cost: 3600, thumb: 'decor_well' },
      mailbox:         { theme: 'pastoral', name: '猫猫信箱',     cost: 1600, thumb: 'decor_mailbox' },
      lantern:         { theme: 'pastoral', name: '星灯',         cost: 1800, thumb: 'decor_lantern', glow: '#ffe891' },
      signpost:        { theme: 'pastoral', name: '路牌',         cost: 1000, thumb: 'decor_signpost' },
      pond:            { theme: 'pastoral', name: '钓鱼池',       cost: 600,  thumb: 'decor_pond' },
      scarecrow:       { theme: 'pastoral', name: '猫耳稻草人',   cost: 900,  thumb: 'decor_scarecrow' },
      flower_cart:     { theme: 'pastoral', name: '木质鲜花车',   cost: 1100, thumb: 'decor_flower_cart', wide: 0.38 },
      windmill:        { theme: 'pastoral', name: '荷兰小风车',   cost: 3200, thumb: 'decor_windmill', wide: 0.36 },
      greenhouse:      { theme: 'pastoral', name: '玻璃小花房',   cost: 4200, thumb: 'decor_greenhouse', wide: 0.42, glow: '#d8ffea' },
      // === 🌸 樱风和庭（6 件） ===
      torii:           { theme: 'sakura',   name: '樱花小鸟居',   cost: 2800, thumb: 'decor_torii', wide: 0.38 },
      stone_lantern:   { theme: 'sakura',   name: '苔藓石灯笼',   cost: 1400, thumb: 'decor_stone_lantern', glow: '#ffe394' },
      bamboo_fountain: { theme: 'sakura',   name: '竹筒惊鹿水景', cost: 1600, thumb: 'decor_bamboo_fountain', wide: 0.34 },
      tea_umbrella:    { theme: 'sakura',   name: '红伞茶歇席',   cost: 2200, thumb: 'decor_tea_umbrella', wide: 0.34 },
      koi_bridge:      { theme: 'sakura',   name: '朱红小拱桥',   cost: 2600, thumb: 'decor_koi_bridge', wide: 0.42 },
      windchime:       { theme: 'sakura',   name: '猫耳风铃架',   cost: 1500, thumb: 'decor_windchime', wide: 0.34 },
      // === 🍰 甜点花园（6 件） ===
      picnic_blanket:  { theme: 'bakery',   name: '草莓野餐垫',   cost: 1200, thumb: 'decor_picnic_blanket', wide: 0.42, flat: true },
      dessert_cart:    { theme: 'bakery',   name: '猫耳甜品推车', cost: 2400, thumb: 'decor_dessert_cart', wide: 0.36 },
      flower_arch:     { theme: 'bakery',   name: '玫瑰花拱门',   cost: 2600, thumb: 'decor_flower_arch', wide: 0.38 },
      swing_bench:     { theme: 'bakery',   name: '花藤秋千椅',   cost: 2200, thumb: 'decor_swing_bench', wide: 0.38 },
      gazebo:          { theme: 'bakery',   name: '奶油茶话凉亭', cost: 4600, thumb: 'decor_gazebo', wide: 0.42, glow: '#ffe8a8' },
      fountain_cat:    { theme: 'bakery',   name: '猫猫喷泉池',   cost: 3400, thumb: 'decor_fountain_cat', wide: 0.38 },
      // === 🔮 星夜露营（6 件） ===
      camp_tent:       { theme: 'magic',    name: '星月露营帐篷', cost: 2600, thumb: 'decor_camp_tent', wide: 0.42, glow: '#ffe29a' },
      campfire:        { theme: 'magic',    name: '噼啪暖暖篝火', cost: 1500, thumb: 'decor_campfire', wide: 0.34, glow: '#ff9e52' },
      telescope:       { theme: 'magic',    name: '观星铜望远镜', cost: 2200, thumb: 'decor_telescope' },
      mushroom_ring:   { theme: 'magic',    name: '精灵蘑菇圈',   cost: 1800, thumb: 'decor_mushroom_ring', wide: 0.36, glow: '#8cf2ff' },
      crystal_tree:    { theme: 'magic',    name: '星晶发光树',     cost: 3800,    thumb: 'decor_crystal_tree', glow: '#b6d8ff' },
      moon_gate:       { theme: 'magic',    name: '弯月星门',       cost: 4800,    thumb: 'decor_moon_gate', wide: 0.38, glow: '#ffe699' },
      // === 🎡 梦幻奇观（十万~百万级终极镇宅地标！） ===
      golden_cat:      { theme: 'wonder',   name: '黄金招财猫雕像', cost: 150000,  thumb: 'decor_golden_cat',   wide: 0.38, glow: '#ffe484', wonderAura: { coins: 0.04 }, wonderText: '全农场收益 +4%' },
      carousel:        { theme: 'wonder',   name: '星河旋转木马',   cost: 450000,  thumb: 'decor_carousel',     wide: 0.44, glow: '#ffd6f2', wonderAura: { mood: 0.06 },  wonderText: '团灵心情恢复 +6%' },
      ferris_wheel:    { theme: 'wonder',   name: '梦幻星屑摩天轮', cost: 1200000, thumb: 'decor_ferris_wheel', wide: 0.44, glow: '#c8ecff', wonderAura: { ur: 0.06 },    wonderText: '稀有/UR 概率 +6%' },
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
    const cfg = SN.CATALOG.decor[it.k] || {};
    const hw = (it.k === 'fence' || it.k === 'pond') ? a.w * 0.42 : cfg.wide ? a.w * cfg.wide : 12;
    const hh = it.k === 'pond' ? 15 : cfg.flat ? 18 : cfg.wide ? 12 : 6;
    return { x0: it.x - hw, y0: it.y - hh, x1: it.x + hw, y1: it.y };
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
