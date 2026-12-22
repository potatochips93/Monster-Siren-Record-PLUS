// 6-Category Taxonomy & Multi-Signal Auto-Classification Engine for MSRP
// Layer 1: User manual right-click overrides
// Layer 2: Audited exact CID map covering all existing 306 official albums
// Layer 3: Multi-signal auto-classifier for future official releases
//          (analyzes album title + track titles + song/instrumental structure + album intro text)

const CATEGORIES = [
  { id: 'all', label: 'ALL' },
  { id: 'ep', label: '幹員EP' },
  { id: 'ost', label: '曲譜' },
  { id: 'cc', label: '危機合約' },
  { id: 'mode', label: '創意模式' },
  { id: 'special', label: 'SP' },
];

const DEFAULT_ACCENT_COLOR = '#0099db';

const DEFAULT_CATEGORY_COLORS = {
  ep: '#ff5a9e',      // 幹員EP 粉紅
  ost: '#ffffff',     // 曲譜 純白
  cc: '#630606',      // 危機合約 暗紅
  mode: '#966ec3',    // 創意模式 深紫
  special: '#abff57', // SP 螢光綠
};

// Unified clean display names for Contingency Contract albums (preserves raw album.name for disk scanner)
const CC_DISPLAY_NAMES = {
  '2467': '危机合约#0 荒芜行动OST',
  '4524': '危机合约#1~#3 黄铁·利刃·燃灰OST',
  '4522': '危机合约#4~#6 铅封·光谱·蛮鳞OST',
  '2464': '危机合约#7 松烟行动OST',
  '6674': '危机合约#8 寻昼行动OST',
  '2462': '危机合约#9 渊默行动OST',
  '9397': '危机合约#10 尘环行动OST',
  '1027': '危机合约#11 赝波行动OST',
  '5103': '危机合约#12 起源行动OST',
  '5109': '新危机合约#1 浊燃作战OST',
  '4515': '新危机合约#2 潮曦作战OST',
  '9379': '新危机合约#3 净罪作战OST',
  '6650': '新危机合约#4 弧光作战OST',
  '1015': '新危机合约#5 涤墨作战OST',
};

// 危機合約 (Old #0~#12 + New #1~#5)
const CC_CIDS = new Set(Object.keys(CC_DISPLAY_NAMES));

// 創意模式 (集成戰略 / 生息演算 / 衛戍協議 / 矢量突破 / 促融共競 / 次生預案 / 趣味小遊戲玩法)
const MODE_CIDS = new Set([
  // 集成战略 (IS #1 - #6)
  '0243', // 刻俄柏的灰蕈迷境OST
  '1034', // 傀影与猩红孤钻OST
  '1025', // 水月与深蓝之树OST
  '9385', // 探索者的银凇止境OST
  '1011', // 萨卡兹的无终奇语OST
  '4508', // 岁的界园志异OST
  // 生息演算 (RA)
  '7779', // 沙中之火OST
  '0233', // 重启锚点OST (生息演算主题玩法)
  // 卫戍协议
  '7769', // 卫戍协议OST
  '7764', // 卫戍协议盟约OST
  '5182', // 卫戍协议：规程OST
  // 矢量突破
  '1013', // 矢量突破OST
  '0238', // 矢量突破无机物OST
  '1016', // 矢量突破巫术之夜OST
  '4596', // 矢量突破拟生态OST
  // 促融共竞 / 次生预案 / 趣味创意玩法
  '4503', // 促融共竞#1 OST
  '5191', // 促融共竞#2 OST
  '6652', // 争锋频道：青草城OST
  '0236', // 次生预案OST
  '6648', // 视相博物馆：演化
  '7761', // 阵地足球锦标OST
  '0232', // 逐影集趣ost
  '9371', // 奇象巡展OST
]);

// SP (音律聯覺 / TV動畫 & 衍生番 / 愚人節四月輯錄 / 週年 & 節日 & 高考應援 & 聯名印象企劃)
const SPECIAL_CIDS = new Set([
  // 音律联觉
  '5119', // 音律联觉原声EP
  '0248', // 2022明日方舟音律联觉-灯下定影原声EP
  '1023', // 音律联觉-愚夜密函原声EP
  '0249', // 音律联觉-不觅浪尘原声EP
  '0237', // 音律联觉-熠曲丰碑原声EP
  '3884', // 音律联觉-昔时我见原声EP
  // TV 动画 & 衍生动画
  '5105', // 明日方舟：黎明前奏OST
  '4516', // 冬隐归路OST
  '5192', // 焰烬曙明OST
  '6663', // ACHE in PULSE
  '4517', // ACHE in PULSE (Monster Siren Records)
  '7774', // Fleeting Wish
  '0242', // Fleeting Wish (Monster Siren Records)
  '7765', // Truth
  '4512', // 鲤氏侦探事务所OST
  '6662', // 小刻的画图写话OST
  // 愚人节 / 四月辑录
  '6676', // Loyal to the beat (2021 愚人节 - 大帝)
  '7778', // 8-bit弹雨与断罪之拳 (2023)
  '4511', // 冉冉升起，直播新星 (2023)
  '6661', // 好得不能再好了！泰拉投资大师课 (2024)
  '9378', // ARKnoNIGHTS (2025)
  '2441', // Rhodes Island Epic 黑色博士坠落 (2026)
  // 周年纪念 / 高考应援 / 节日 / 节气 / 冬季特别曲 / 概念音乐系列企划
  '2466', // Everything's Alright (1周年)
  '0252', // Reversed Time (2020儿童节专属曲)
  '7788', // Feels (2周年庆典主题曲 - Low Roar)
  '3801', // Voices (2周年庆典/深海印象曲)
  '0256', // Your Star (高考应援曲)
  '7771', // Chase the Light (2024高考应援曲)
  '3804', // 示岁 (春节)
  '3805', // 更阑影 (春节)
  '9390', // 随意随意呀 (2022春节曲)
  '3895', // 兔兔在哪里？ (新春特别曲)
  '5195', // 此时圆 (2025春节主题曲)
  '9374', // 花街迎春 (2026春节主题曲)
  '1014', // 月明人间 (中秋节日曲)
  '3886', // Secret Escape (11月下旬冬季/感恩节特别EP)
  '6653', // Tranquil Snow (圣诞/冬日印象曲)
  '6678', // 春弦 (四季印象曲)
  '3802', // 夏浪 (四季印象曲)
  '1038', // 秋绪 (四季印象曲)
  '7782', // 冬涤 (四季印象曲)
  // 时代系列专辑 (MSR × Rhodes Islands)
  '6673', // A Grand Adventure (时代系列第一弹)
  '5115', // A Long Vacation (时代系列第二弹)
  '6671', // A Sweet Rendez-vous (时代系列第三弹)
  '9382', // A Cold Call (时代系列第四弹)
  // 《未竟之旅》音乐系列
  '8936', // Before & After (《未竟之旅》第一期)
  '5100', // Beautiful & Lovely (《未竟之旅》第二期)
  '9386', // Best Moments of... (《未竟之旅》第三期)
  '0241', // (Believed Believes) Believing (《未竟之旅》第四期)
  // 《人物》音乐系列
  '9383', // I Will Touch the Sky (《人物》首期)
  '2447', // WE (《人物》二期)
  '3880', // From Ash to Fire (《人物》三期)
  // 其他特别概念曲
  '9394', // 从那高地上远眺 (乌萨斯的孩子们概念曲)
  '3870', // [classified]entity.dominion.turmoil (收容档案特别单曲)
]);

// 曲譜 (主線 OST + Side Story + 故事集 BGM — 非典型命名或易誤判名稱額外鎖定)
const OST_CIDS = new Set([
  '9369', // 时间啊，向前！(SideStory 大型OST)
  '8926', // A Toda Vela (出苍白海 SideStory OST)
  '7760', // 月行水上 (联动 SideStory)
  '1019', // in your blue eyes (无忧梦呓 联动 SideStory)
  '0259', // Under Tides (覆潮之下 SideStory)
  '3800', // Rewinding Breeze (踏寻往昔之风 故事集)
  '8929', // 丛林症结OST (故事集)
  '9373', // 十字路口OST (故事集)
  '8948', // 源石尘行动OST (彩虹六号联动 SideStory，避免误判为危机合约)
  '3898', // 水晶箭行动OST (彩虹六号联动 SideStory，避免误判为危机合约)
]);

function getAlbumDisplayName(album) {
  if (!album) return '';
  const cid = String(album.cid);
  return CC_DISPLAY_NAMES[cid] || (album.name || '').trim();
}

/**
 * Multi-signal automatic album classifier:
 *  - Layer 1: User's manual right-click override
 *  - Layer 2: Audited exact CID map (306 known albums)
 *  - Layer 3: Automated rule engine for future official releases using:
 *      (a) Album title keywords
 *      (b) Track title signatures (e.g. "Battleplan ...", "Operation ...")
 *      (c) Album official intro text (when available from /detail cache)
 *      (d) Structural heuristics (track count & instrumental pair ratio)
 */
function classifyAlbum(album, songCount = 0, overrides = {}, extra = {}) {
  const cid = String(album.cid);
  if (overrides && overrides[cid]) {
    return overrides[cid];
  }

  // Layer 2: Exact audited CID lookup
  if (CC_CIDS.has(cid)) return 'cc';
  if (MODE_CIDS.has(cid)) return 'mode';
  if (SPECIAL_CIDS.has(cid)) return 'special';
  if (OST_CIDS.has(cid)) return 'ost';

// Extract official release date (YYYY, MM, DD) from Monster Siren coverUrl e.g. /siren/pic/20251121/...
function extractReleaseDate(coverUrl) {
  const m = String(coverUrl || '').match(/\/(\d{4})(\d{2})(\d{2})\//);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

  // Layer 3: Automated multi-signal classifier for future new releases
  const name = (album.name || '').trim();
  const songNames = Array.isArray(extra.songNames) ? extra.songNames : [];
  const joinedSongs = songNames.join(' ');
  const intro = (extra.intro || '').trim();
  const totalTracks = songCount || album.songCount || songNames.length || 0;
  const instCount = extra.instrumentalCount ?? album.instrumentalCount ?? 0;
  const relDate = extractReleaseDate(album.coverUrl);

  // 3A. Contingency Contract (危機合約)
  // Note: Do NOT match generic "行动OST" (which collides with R6S collab "源石尘行动OST"/"水晶箭行动OST")!
  // Only match "危机合约", "作战OST" (new CC seasons), "Battleplan", or known CC "Operation ..." signatures.
  if (
    /危机合约|作战\s*ost/i.test(name) ||
    /\bbattleplan\b|operation\s+(barrenland|pyrite|blade|cinder|lead|spectrum|wild|pine|dawnseeker|deepness|ashring|fake|basepoint)/i.test(
      `${name} ${joinedSongs}`
    ) ||
    /危机合约|常驻行动|合约赛季/.test(intro)
  ) {
    return 'cc';
  }

  // 3B. SP (音律聯覺 / 動畫 / 愚人節 / 週年 & 節日 / 特別聯名概念系列 / 感恩冬季特供)
  const isLateNovWinterEp =
    relDate &&
    relDate.month === 11 &&
    relDate.day >= 18 &&
    !/ost|原声/i.test(name) &&
    /冬日|炉火|烛光|感恩|暖色|雪夜|团聚/.test(intro);

  const isAprilFoolsDate =
    relDate && relDate.month === 4 && relDate.day <= 2 && !/ost/i.test(name);

  if (
    isLateNovWinterEp ||
    isAprilFoolsDate ||
    /音律联觉|愚人节|四月辑录|周年|纪念|圣诞|儿童节|新春|迎春|贺岁|拜年|中秋|端午|高考|应援|黎明前奏|冬隐归路|焰烬曙明|鲤氏|画图写话|rhodes\s+island\s+epic|arknonights/i.test(
      name
    ) ||
    /音律联觉|全新音乐系列|音乐系列《|时代系列专辑|未竟之旅|联名打造|新春快乐|新年快乐|儿童节|贺岁|春节|愚人节|片头曲|片尾曲|主题动画|周年纪念/.test(
      intro
    )
  ) {
    return 'special';
  }

  // 3C. Creative / Gameplay Modes (創意模式: 集成戰略 / 生息演算 / 衛戍協議 / 矢量突破 / 促融共競 / 引航 / 試驗玩法)
  if (
    /集成战略|生息演算|卫戍协议|矢量突破|促融共竞|争锋频道|次生预案|视相博物馆|引航者试炼|保全派驻|联锁竞赛|多维合作|全息作战|奇象巡展|阵地足球|逐影集趣|界园|迷境|孤钻|深蓝之树|银凇止境|无终奇语/i.test(
      name
    ) ||
    /在模拟中|集成战略|生息演算|卫戍协议|矢量突破|促融共竞|视相博物馆|趣味玩法|小游戏/.test(
      intro
    )
  ) {
    return 'mode';
  }

  // 3D. OST / Story BGM (曲譜: 主線 / SideStory / 故事集)
  if (
    /明日方舟\s*ost|\bost\b|ost\s*\d*|原声带|原声集|bgm/i.test(name) ||
    totalTracks >= 4
  ) {
    return 'ost';
  }

  // 3E. Operator EP (幹員EP: typically 1 vocal + 1 Instrumental, or 1 standalone vocal single)
  if (totalTracks <= 3 && (instCount >= 1 || totalTracks <= 2)) {
    return 'ep';
  }

  return 'ep';
}

function isInstrumental(songName) {
  if (!songName) return false;
  return /\(\s*instrumental\s*\)|\binst\.?\b|instrumental|伴奏版?|纯音乐版/i.test(songName);
}

module.exports = {
  CATEGORIES,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_CATEGORY_COLORS,
  CC_DISPLAY_NAMES,
  getAlbumDisplayName,
  classifyAlbum,
  isInstrumental,
};
