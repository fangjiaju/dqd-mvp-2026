/**
 * 2026赛季懂球帝足坛MVP评选 - 10大候选人真实比赛数据集 (StarRocks 数仓实跑)
 * 统计周期：2026-01-01 至 2026-12-15（北京时间，涵盖俱乐部+国家队全部 588 场已完赛比赛）
 * 数据源：
 * 1. 官方评分与技术统计：ods.ods_mysql_dqd_soccer_data_dqd_soccer_data_match_person_statistic 关联 matches & competitions
 * 2. 懂球帝站内球迷评分：ods.ods_mysql_dqd_vote_vote_player_score（累计 3,809,342 打分人次，保留全量真实单场评分序列供 10% 截尾均值计算）
 */

const __MVP_DEPLOY__ = window.MVP_DEPLOY_CONFIG || {};
const __MVP_CDN_BASE__ = String(__MVP_DEPLOY__.cdnBase || '').replace(/\/+$/, '');
const __MVP_API_BASE__ = String(__MVP_DEPLOY__.apiBase || '').replace(/\/+$/, '');
const __cdnUrl = (relPath) =>
  __MVP_CDN_BASE__ ? `${__MVP_CDN_BASE__}/${String(relPath).replace(/^\.?\//, '')}` : relPath;

window.MVP_DATA = {
  // 📸 移动端首屏极速视网膜轻量卡面（360×450 @2x，单张仅 ~48KB，首屏10张秒开）
  playerPhotos: {
    yamal: __cdnUrl('./assets/players_sm/yamal.jpg?v=5.6'),
    kane: __cdnUrl('./assets/players_sm/kane.jpg?v=5.6'),
    rodri: __cdnUrl('./assets/players_sm/rodri.jpg?v=5.6'),
    messi: __cdnUrl('./assets/players_sm/messi.jpg?v=5.6'),
    haaland: __cdnUrl('./assets/players_sm/haaland.jpg?v=5.6'),
    bellingham: __cdnUrl('./assets/players_sm/bellingham.jpg?v=5.6'),
    dembele: __cdnUrl('./assets/players_sm/dembele.jpg?v=5.6'),
    olise: __cdnUrl('./assets/players_sm/olise.jpg?v=5.6'),
    rice: __cdnUrl('./assets/players_sm/rice.jpg?v=5.6'),
    upamecano: __cdnUrl('./assets/players_sm/upamecano.jpg?v=5.6')
  },

  // 🖼️ 点击球星卡弹窗查看与长按保存专用的 819×1024 超清大图（直走 Cloudflare CDN + 闲时静默预热，点开 0ms 秒出）
  playerHdPhotos: {
    yamal: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/yamal.jpg',
    kane: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/kane.jpg',
    rodri: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/rodri.jpg',
    messi: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/messi.jpg',
    haaland: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/haaland.jpg',
    bellingham: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/bellingham.jpg',
    dembele: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/dembele.jpg',
    olise: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/olise.jpg',
    rice: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/rice.jpg',
    upamecano: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/hd/upamecano.jpg'
  },

  playerHdFallbackPhotos: {
    yamal: __cdnUrl('./assets/players_hd/yamal.jpg?v=6.1'),
    kane: __cdnUrl('./assets/players_hd/kane.jpg?v=6.1'),
    rodri: __cdnUrl('./assets/players_hd/rodri.jpg?v=6.1'),
    messi: __cdnUrl('./assets/players_hd/messi.jpg?v=6.1'),
    haaland: __cdnUrl('./assets/players_hd/haaland.jpg?v=6.1'),
    bellingham: __cdnUrl('./assets/players_hd/bellingham.jpg?v=6.1'),
    dembele: __cdnUrl('./assets/players_hd/dembele.jpg?v=6.1'),
    olise: __cdnUrl('./assets/players_hd/olise.jpg?v=6.1'),
    rice: __cdnUrl('./assets/players_hd/rice.jpg?v=6.1'),
    upamecano: __cdnUrl('./assets/players_hd/upamecano.jpg?v=6.1')
  },

  // 圆形小头像无Logo轻量图（220×275 @3x，单张仅 ~22KB，专供排行榜圆形面部特写裁切）
  playerCleanPhotos: {
    yamal: __cdnUrl('./assets/players_orig_sm/yamal.jpg?v=5.6'),
    kane: __cdnUrl('./assets/players_orig_sm/kane.jpg?v=5.6'),
    rodri: __cdnUrl('./assets/players_orig_sm/rodri.jpg?v=5.6'),
    messi: __cdnUrl('./assets/players_orig_sm/messi.jpg?v=5.6'),
    haaland: __cdnUrl('./assets/players_orig_sm/haaland.jpg?v=5.6'),
    bellingham: __cdnUrl('./assets/players_orig_sm/bellingham.jpg?v=5.6'),
    dembele: __cdnUrl('./assets/players_orig_sm/dembele.jpg?v=5.6'),
    olise: __cdnUrl('./assets/players_orig_sm/olise.jpg?v=5.6'),
    rice: __cdnUrl('./assets/players_orig_sm/rice.jpg?v=5.6'),
    upamecano: __cdnUrl('./assets/players_orig_sm/upamecano.jpg?v=5.6')
  },

  // 🛡️ 懂球帝官方接口提取的俱乐部与国家队高清队徽映射（随首屏单流图包并发下发，0 额外请求直出）
  teamLogos: {
      "巴塞罗那": {
          "name": "巴塞罗那",
          "slug": "barcelona",
          "dqdTeamId": "50001756",
          "kind": "club",
          "fastKey": "team:barcelona",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/barcelona.png",
          "localUrl": "./assets/teams/barcelona.png?v=6.1"
      },
      "巴萨": {
          "aliasOf": "巴塞罗那"
      },
      "FC Barcelona": {
          "aliasOf": "巴塞罗那"
      },
      "Barcelona": {
          "aliasOf": "巴塞罗那"
      },
      "拜仁慕尼黑": {
          "name": "拜仁慕尼黑",
          "slug": "bayern",
          "dqdTeamId": "50000804",
          "kind": "club",
          "fastKey": "team:bayern",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/bayern.png",
          "localUrl": "./assets/teams/bayern.png?v=6.1"
      },
      "拜仁": {
          "aliasOf": "拜仁慕尼黑"
      },
      "FC Bayern Munich": {
          "aliasOf": "拜仁慕尼黑"
      },
      "曼城": {
          "name": "曼城",
          "slug": "mancity",
          "dqdTeamId": "50000529",
          "kind": "club",
          "fastKey": "team:mancity",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/mancity.png",
          "localUrl": "./assets/teams/mancity.png?v=6.1"
      },
      "曼彻斯特城": {
          "aliasOf": "曼城"
      },
      "Manchester City": {
          "aliasOf": "曼城"
      },
      "迈阿密国际": {
          "name": "迈阿密国际",
          "slug": "intermiami",
          "dqdTeamId": "50079983",
          "kind": "club",
          "fastKey": "team:intermiami",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/intermiami.png",
          "localUrl": "./assets/teams/intermiami.png?v=6.1"
      },
      "迈阿密": {
          "aliasOf": "迈阿密国际"
      },
      "Inter Miami CF": {
          "aliasOf": "迈阿密国际"
      },
      "皇家马德里": {
          "name": "皇家马德里",
          "slug": "realmadrid",
          "dqdTeamId": "50001755",
          "kind": "club",
          "fastKey": "team:realmadrid",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/realmadrid.png",
          "localUrl": "./assets/teams/realmadrid.png?v=6.1"
      },
      "皇马": {
          "aliasOf": "皇家马德里"
      },
      "Real Madrid": {
          "aliasOf": "皇家马德里"
      },
      "巴黎圣日耳曼": {
          "name": "巴黎圣日耳曼",
          "slug": "psg",
          "dqdTeamId": "50000731",
          "kind": "club",
          "fastKey": "team:psg",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/psg.png",
          "localUrl": "./assets/teams/psg.png?v=6.1"
      },
      "大巴黎": {
          "aliasOf": "巴黎圣日耳曼"
      },
      "巴黎": {
          "aliasOf": "巴黎圣日耳曼"
      },
      "Paris Saint Germain": {
          "aliasOf": "巴黎圣日耳曼"
      },
      "阿森纳": {
          "name": "阿森纳",
          "slug": "arsenal",
          "dqdTeamId": "50000513",
          "kind": "club",
          "fastKey": "team:arsenal",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/arsenal.png",
          "localUrl": "./assets/teams/arsenal.png?v=6.1"
      },
      "Arsenal": {
          "aliasOf": "阿森纳"
      },
      "西班牙": {
          "name": "西班牙",
          "slug": "spain",
          "dqdTeamId": "50001869",
          "kind": "nation",
          "fastKey": "team:spain",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/spain.png",
          "localUrl": "./assets/teams/spain.png?v=6.1"
      },
      "西班牙队": {
          "aliasOf": "西班牙"
      },
      "西班牙国家队": {
          "aliasOf": "西班牙"
      },
      "Spain": {
          "aliasOf": "西班牙"
      },
      "英格兰": {
          "name": "英格兰",
          "slug": "england",
          "dqdTeamId": "50000627",
          "kind": "nation",
          "fastKey": "team:england",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/england.png",
          "localUrl": "./assets/teams/england.png?v=6.1"
      },
      "英格兰队": {
          "aliasOf": "英格兰"
      },
      "英格兰国家队": {
          "aliasOf": "英格兰"
      },
      "England": {
          "aliasOf": "英格兰"
      },
      "阿根廷": {
          "name": "阿根廷",
          "slug": "argentina",
          "dqdTeamId": "50000067",
          "kind": "nation",
          "fastKey": "team:argentina",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/argentina.png",
          "localUrl": "./assets/teams/argentina.png?v=6.1"
      },
      "阿根廷队": {
          "aliasOf": "阿根廷"
      },
      "阿根廷国家队": {
          "aliasOf": "阿根廷"
      },
      "Argentina": {
          "aliasOf": "阿根廷"
      },
      "挪威": {
          "name": "挪威",
          "slug": "norway",
          "dqdTeamId": "50001389",
          "kind": "nation",
          "fastKey": "team:norway",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/norway.png",
          "localUrl": "./assets/teams/norway.png?v=6.1"
      },
      "挪威队": {
          "aliasOf": "挪威"
      },
      "挪威国家队": {
          "aliasOf": "挪威"
      },
      "Norway": {
          "aliasOf": "挪威"
      },
      "法国": {
          "name": "法国",
          "slug": "france",
          "dqdTeamId": "50000789",
          "kind": "nation",
          "fastKey": "team:france",
          "cdnUrl": "https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/teams/france.png",
          "localUrl": "./assets/teams/france.png?v=6.1"
      },
      "法国队": {
          "aliasOf": "法国"
      },
      "法国国家队": {
          "aliasOf": "法国"
      },
      "France": {
          "aliasOf": "法国"
      }
  },

  // 🏆 荣誉奖杯透明轻量高清图映射表（96×96 @3.5x，单张仅 ~6KB，点开弹窗秒出）
  trophyIcons: {
    '世界杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/world_cup.png',
    '德甲冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/bundesliga.png',
    '德国杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/dfb_pokal.png',
    '德国超级杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/dfl_supercup.png',
    '英超冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/epl.png',
    '社区盾杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/community_shield.png',
    '英格兰足总杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/fa_cup.png',
    '英联杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/efl_cup.png',
    '西甲冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/laliga.png',
    '国王杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/copa_del_rey.png',
    '西班牙超级杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/esp_supercup.png',
    '法甲冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/ligue1.png',
    '法国超级杯冠军（1月）': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/fra_supercup.png',
    '法国超级杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/fra_supercup.png',
    '意甲冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/serie_a.png',
    '意大利杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/coppa_italia.png',
    '意大利超级杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/ita_supercup.png',
    '欧冠冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/ucl.png',
    '欧联冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/uel.png',
    '欧协联冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/uecl.png',
    '欧洲超级杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/uefa_supercup.png',
    '欧国联冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/nations_league.png',
    '世俱杯冠军': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/club_world_cup.png',
    '2026年金球奖': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/ballon_dor.png',
    '金球奖': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/ballon_dor.png',
    '盖德-穆勒奖（年度最佳前锋）': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/gerd_muller.png',
    '盖德-穆勒奖': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/gerd_muller.png',
    '欧足联年度最佳球员': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/uefa_best_player.png',
    '非洲足球先生': 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/trophies/african_poty.png'
  },

  // 海报图在圆形小头像中的面部精准聚焦参数
  playerAvatarFocus: {
    yamal: { pos: '61% 25%', scale: 2.1 },
    kane: { pos: '49% 27%', scale: 2.15 },
    rodri: { pos: '65% 33%', scale: 2.15 },
    messi: { pos: '61% 28%', scale: 2.15 },
    haaland: { pos: '52% 26%', scale: 2.2 },
    bellingham: { pos: '50% 46%', scale: 2.15 },
    dembele: { pos: '62% 27%', scale: 2.15 },
    olise: { pos: '61% 28%', scale: 2.15 },
    rice: { pos: '58% 28%', scale: 2.15 },
    upamecano: { pos: '54% 27%', scale: 2.15 }
  },

  // 🎵 背景音乐列表（32kbps HE-AAC v2 广播级高压缩音频，单首仅 0.88~1.1MB，配合内存 Blob 全量预缓冲实现弱网 0 卡顿播放）
  bgmPlaylist: [
    {
      id: 'bgm-1',
      title: 'Never Be Alone',
      src: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/bgm-1-fast.m4a',
      fallbackSrc: __cdnUrl('./assets/audio/bgm-1-fast.m4a?v=6.0')
    },
    {
      id: 'bgm-2',
      title: 'Hero',
      src: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/bgm-2-fast.m4a',
      fallbackSrc: __cdnUrl('./assets/audio/bgm-2-fast.m4a?v=6.0')
    },
    {
      id: 'bgm-3',
      title: 'When We Were Young',
      src: 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6/bgm-3-fast.m4a',
      fallbackSrc: __cdnUrl('./assets/audio/bgm-3-fast.m4a?v=6.0')
    }
  ],

  // 💬 跳转文章评论区实时飘屏配置：
  // 在后台发布“跳转文章”拿到文章 ID 后，填入 articleId（或直接在跳转链接末尾加 ?article_id=文章ID）
  articleCommentConfig: {
    articleId: '',
    apiEndpoint: `${__MVP_API_BASE__}/api/article-comments`,
    pollIntervalMs: 30000
  },

  meta: {
    title: '2026赛季懂球帝足坛MVP评选',
    subtitle: 'DONGQIUDI ANNUAL FOOTBALL MVP · 2026',
    statPeriod: '2026-01-01 至 2026-12-15',
    maxVotesPerAccount: 3,
    baseParticipantCount: 542819,
    ratingBaseline: 6.50,
    ratingExponent: 1.5,
    competitionWeights: {
      wc_ucl: { label: '世界杯 / 欧冠重点赛事', alpha: 1.15 },
      top5: { label: '欧洲五大联赛 / 欧国联及国内杯赛', alpha: 1.00 },
      non_top5: { label: '非五大联赛 / 美洲赛事及国际热身赛', alpha: 0.90 }
    }
  },

  candidates: [
    {
      id: 'yamal',
      personId: 766368,
      name: '拉明-亚马尔',
      enName: 'Lamine Yamal',
      club: '巴塞罗那',
      nation: '西班牙',
      flag: '🇪🇸',
      position: 'FW',
      positionLabel: '右边锋',
      number: 10,
      tag: '60场36球25助 · 236次过人破界封神',
      honors: ['俱乐部46场+国家队14场', '32场官方评分8.0+', 'D站54.3万人次参评'],
      annualHonors: {
        teamLabel: '巴塞罗那 / 西班牙',
        teamTitle: '集体荣誉（3冠）',
        team: ['世界杯冠军', '西甲冠军', '西班牙超级杯冠军'],
        personal: ['西甲赛季最佳球员', 'FIFPRO年度世界最佳阵容']
      },
      summary: '2026统计周期内代表巴萨与西班牙出战60场（4704分钟），交出36球25助攻、236次成功过人与58次创造绝佳机会的统治级表现，五大联赛与世界杯/欧冠双线官方均分超8.07。',
      seasonStats: {
        apps: 60,
        clubApps: 46,
        ntApps: 14,
        minutes: 4704,
        goals: 36,
        assists: 25,
        motm: 32,
        dqdRaters: 542801,
        extraLabel: '成功过人',
        extraValue: '236次'
      },
      annualSplit: {
        club: { apps: 46, starts: 43, goals: 31, assists: 23, keyPasses: 135, xg: 22.41, dribblesWon: 204 },
        nt: { apps: 14, starts: 13, goals: 5, assists: 2, keyPasses: 20, xg: 3.48, dribblesWon: 32 }
      },
      initialVotes: 246800,
      officialTiers: [
        { tier: 'wc_ucl', matches: 16, minutes: 1335, avgRating: 8.0732 },
        { tier: 'top5', matches: 40, minutes: 3172, avgRating: 8.2454 },
        { tier: 'non_top5', matches: 4, minutes: 197, avgRating: 6.8860 }
      ],
      dqdRatingSamples: [
        3.5, 3.8, 4.5, 5.2, 5.3, 6.0, 6.5, 6.7, 7.1, 7.1, 7.1, 7.2, 7.2, 7.3, 7.8,
        7.9, 8.1, 8.2, 8.3, 8.3, 8.4, 8.4, 8.5, 8.5, 8.5, 8.5, 8.6, 8.6, 8.7, 8.9,
        8.9, 8.9, 8.9, 8.9, 8.9, 9.0, 9.0, 9.0, 9.0, 9.0, 9.1, 9.2, 9.2, 9.2, 9.2,
        9.2, 9.2, 9.2, 9.2, 9.2, 9.3, 9.3, 9.3, 9.3, 9.4, 9.4, 9.4, 9.5, 9.5, 9.6
      ],
      kit: {
        primary: '#A50044',
        secondary: '#004D98',
        accent: '#EDBB00',
        pattern: 'stripes',
        numColor: '#F5C451'
      }
    },
    {
      id: 'kane',
      personId: 103468,
      name: '哈里-凯恩',
      enName: 'Harry Kane',
      club: '拜仁慕尼黑',
      nation: '英格兰',
      flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
      position: 'FW',
      positionLabel: '中锋',
      number: 9,
      tag: '59场狂轰56球17助 · D站口碑断层第1',
      honors: ['俱乐部44场+国家队15场', 'D站截尾均分9.23第1', '年度56球射手王'],
      annualHonors: {
        teamLabel: '拜仁慕尼黑 / 英格兰',
        teamTitle: '集体荣誉（3冠）',
        team: ['德甲冠军', '德国杯冠军', '德国超级杯冠军', '世界杯季军'],
        personal: [
          '2026年金球奖',
          '盖德-穆勒奖（年度最佳前锋）',
          '欧洲金靴奖',
          '德国足球先生',
          '德甲金靴（36球）',
          '德国杯最佳射手（10球）',
          '欧冠赛季最佳阵容',
          '德甲赛季最佳阵容'
        ]
      },
      summary: '2026统计周期内代表拜仁与英格兰出战59场（4606分钟），狂轰56球并送出17次助攻，在懂球帝站内收获37.5万人次打分，以9.23的截尾均分高居10大候选人口碑榜首。',
      seasonStats: {
        apps: 59,
        clubApps: 44,
        ntApps: 15,
        minutes: 4606,
        goals: 56,
        assists: 17,
        motm: 20,
        dqdRaters: 374984,
        extraLabel: '关键传球',
        extraValue: '83次'
      },
      annualSplit: {
        club: { apps: 44, starts: 37, goals: 41, assists: 15, keyPasses: 71, xg: 30.40, dribblesWon: 41 },
        nt: { apps: 15, starts: 15, goals: 15, assists: 2, keyPasses: 12, xg: 8.92, dribblesWon: 3 }
      },
      initialVotes: 192400,
      officialTiers: [
        { tier: 'wc_ucl', matches: 18, minutes: 1563, avgRating: 7.6861 },
        { tier: 'top5', matches: 37, minutes: 2861, avgRating: 7.6884 },
        { tier: 'non_top5', matches: 4, minutes: 182, avgRating: 6.9401 }
      ],
      dqdRatingSamples: [
        5.3, 6.7, 7.5, 7.7, 7.9, 8.3, 8.6, 8.6, 8.6, 8.7, 8.8, 8.8, 8.8, 9.0, 9.1,
        9.2, 9.2, 9.2, 9.3, 9.3, 9.3, 9.3, 9.3, 9.3, 9.3, 9.3, 9.4, 9.4, 9.4, 9.4,
        9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.6,
        9.6, 9.6, 9.6, 9.6, 9.6, 9.7, 9.7, 9.7, 9.7, 9.7, 9.7, 9.7, 9.8, 9.8
      ],
      kit: {
        primary: '#DC052D',
        secondary: '#8B0018',
        accent: '#FFFFFF',
        pattern: 'solid',
        numColor: '#FFFFFF'
      }
    },
    {
      id: 'rodri',
      personId: 233443,
      name: '罗德里',
      enName: 'Rodri',
      club: '巴塞罗那',
      nation: '西班牙',
      flag: '🇪🇸',
      position: 'MF',
      positionLabel: '后腰',
      number: 16,
      tag: '58场传球成功率92.8% · 攻防定海神针',
      honors: ['俱乐部44场+国家队14场', '282次夺回球权', '传球成功率92.8%第1'],
      annualHonors: {
        teamLabel: '曼城、巴塞罗那 / 西班牙',
        teamTitle: '集体荣誉（3冠）',
        team: ['世界杯冠军', '英格兰足总杯冠军', '英联杯冠军', '英超亚军'],
        personal: ['世界杯金球奖', 'FIFPRO年度世界最佳阵容']
      },
      summary: '2026统计周期内代表俱乐部与西班牙国家队出战58场（4109分钟），保持92.8%的顶级传球成功率并贡献282次球权夺回与253次成功对抗，是双线体系不可或缺的中场轴心。',
      seasonStats: {
        apps: 58,
        clubApps: 44,
        ntApps: 14,
        minutes: 4109,
        goals: 4,
        assists: 1,
        motm: 12,
        dqdRaters: 255643,
        extraLabel: '传球成功率',
        extraValue: '92.8%'
      },
      annualSplit: {
        club: { apps: 44, starts: 35, goals: 3, assists: 1, keyPasses: 46, passAccuracy: 92.6, tacklesPerGame: 1.70 },
        nt: { apps: 14, starts: 12, goals: 1, assists: 0, keyPasses: 13, passAccuracy: 93.3, tacklesPerGame: 2.36 }
      },
      initialVotes: 139200,
      officialTiers: [
        { tier: 'wc_ucl', matches: 15, minutes: 1200, avgRating: 7.4476 },
        { tier: 'top5', matches: 40, minutes: 2726, avgRating: 7.6014 },
        { tier: 'non_top5', matches: 3, minutes: 183, avgRating: 7.2437 }
      ],
      dqdRatingSamples: [
        3.7, 3.8, 4.7, 4.8, 4.9, 5.2, 5.3, 5.5, 6.2, 6.7, 7.0, 7.2, 7.2, 7.7, 7.8,
        7.8, 8.0, 8.4, 8.5, 8.5, 8.6, 8.6, 8.7, 8.7, 8.7, 8.8, 8.9, 8.9, 8.9, 8.9,
        9.0, 9.0, 9.0, 9.0, 9.0, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1, 9.2, 9.2, 9.2,
        9.3, 9.3, 9.4, 9.4, 9.4, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.6
      ],
      kit: {
        primary: '#A50044',
        secondary: '#004D98',
        accent: '#EDBB00',
        pattern: 'stripes',
        numColor: '#F5C451'
      }
    },
    {
      id: 'messi',
      personId: 116,
      name: '梅西',
      enName: 'Lionel Messi',
      club: '迈阿密国际',
      nation: '阿根廷',
      flag: '🇦🇷',
      position: 'FW',
      positionLabel: '前腰/影锋',
      number: 10,
      tag: '53场43球23助 · 官方评分8.39全场第1',
      honors: ['俱乐部41场+国家队12场', '世界杯场均官方8.81分', 'D站87.0万人次参评'],
      annualHonors: {
        teamLabel: '迈阿密国际 / 阿根廷',
        teamTitle: '集体荣誉（1冠）',
        team: ['美墨冠军杯冠军', '世界杯亚军'],
        personal: [
          '世界杯银球奖',
          '世界杯银靴奖（8球）',
          '美职联最有价值球员（MVP）',
          '美职联金靴（26球）',
          '美职联赛季最佳阵容',
          'FIFPRO年度世界最佳阵容'
        ]
      },
      summary: '2026统计周期内代表迈阿密国际与阿根廷出战53场（4431分钟），轰入43球23助攻并送出133次关键传球，其中8场重点国际大赛场均官方分高达8.81，加权官方评分位列10人榜首。',
      seasonStats: {
        apps: 53,
        clubApps: 41,
        ntApps: 12,
        minutes: 4431,
        goals: 43,
        assists: 23,
        motm: 34,
        dqdRaters: 870375,
        extraLabel: '关键传球',
        extraValue: '133次'
      },
      annualSplit: {
        club: { apps: 41, starts: 38, goals: 32, assists: 17, keyPasses: 99, xg: 21.53, dribblesWon: 76 },
        nt: { apps: 12, starts: 9, goals: 11, assists: 6, keyPasses: 34, xg: 7.18, dribblesWon: 37 }
      },
      initialVotes: 276500,
      officialTiers: [
        { tier: 'wc_ucl', matches: 8, minutes: 740, avgRating: 8.8081 },
        { tier: 'non_top5', matches: 45, minutes: 3691, avgRating: 8.2962 }
      ],
      dqdRatingSamples: [
        4.0, 4.2, 5.1, 5.5, 5.9, 5.9, 6.0, 6.0, 6.1, 6.1, 6.4, 6.4, 6.5, 6.5, 6.8,
        7.1, 7.4, 7.5, 7.5, 7.6, 7.6, 7.7, 7.7, 7.7, 7.8, 7.9, 8.3, 8.3, 8.3, 8.3,
        8.4, 8.5, 8.6, 8.6, 8.7, 8.7, 8.7, 8.7, 8.8, 8.8, 8.8, 8.8, 9.0, 9.0, 9.0,
        9.1, 9.1, 9.2, 9.3, 9.3, 9.3, 9.3, 9.5
      ],
      kit: {
        primary: '#F7B5CD',
        secondary: '#231F20',
        accent: '#231F20',
        pattern: 'halves',
        numColor: '#231F20'
      }
    },
    {
      id: 'haaland',
      personId: 259656,
      name: '埃尔林-哈兰德',
      enName: 'Erling Haaland',
      club: '曼城',
      nation: '挪威',
      flag: '🇳🇴',
      position: 'FW',
      positionLabel: '中锋',
      number: 9,
      tag: '62场5110分钟铁人 · 狂轰45球6助',
      honors: ['俱乐部49场+国家队13场', '5110分钟出场时间第1', '欧冠&世界杯14场7.54分'],
      annualHonors: {
        teamLabel: '曼城 / 挪威',
        teamTitle: '集体荣誉（2冠）',
        team: ['英格兰足总杯冠军', '英联杯冠军', '英超亚军', '社区盾杯亚军', '世界杯八强'],
        personal: [
          '英超金靴（27球）',
          '世欧预小组赛最佳射手（16球）',
          'PFA英超赛季最佳阵容',
          'FIFPRO年度世界最佳阵容'
        ]
      },
      summary: '2026统计周期内代表曼城与挪威出战62场，累计出场时间高达5110分钟（10人最高），轰入45粒进球并完成102次射正，D站赛后截尾均分达8.58分。',
      seasonStats: {
        apps: 62,
        clubApps: 49,
        ntApps: 13,
        minutes: 5110,
        goals: 45,
        assists: 6,
        motm: 13,
        dqdRaters: 382387,
        extraLabel: '射正球门',
        extraValue: '102次'
      },
      annualSplit: {
        club: { apps: 49, starts: 46, goals: 32, assists: 5, keyPasses: 36, xg: 26.60, dribblesWon: 21 },
        nt: { apps: 13, starts: 13, goals: 13, assists: 1, keyPasses: 11, xg: 10.53, dribblesWon: 2 }
      },
      initialVotes: 158900,
      officialTiers: [
        { tier: 'wc_ucl', matches: 14, minutes: 1233, avgRating: 7.5371 },
        { tier: 'top5', matches: 46, minutes: 3742, avgRating: 7.2440 },
        { tier: 'non_top5', matches: 2, minutes: 135, avgRating: 6.5467 }
      ],
      dqdRatingSamples: [
        4.0, 4.4, 5.3, 5.5, 5.7, 6.5, 6.7, 6.8, 7.0, 7.0, 7.0, 7.2, 7.3, 7.3, 7.7,
        7.8, 7.8, 8.3, 8.3, 8.4, 8.4, 8.5, 8.6, 8.8, 8.8, 8.9, 8.9, 9.0, 9.0, 9.0,
        9.0, 9.1, 9.1, 9.1, 9.1, 9.2, 9.2, 9.2, 9.2, 9.2, 9.3, 9.3, 9.3, 9.3, 9.3,
        9.3, 9.3, 9.3, 9.3, 9.4, 9.4, 9.5, 9.5, 9.5, 9.5, 9.6, 9.6, 9.6, 9.6, 9.7,
        9.7, 9.7
      ],
      kit: {
        primary: '#6CABDD',
        secondary: '#1C2C5B',
        accent: '#FFFFFF',
        pattern: 'solid',
        numColor: '#FFFFFF'
      }
    },
    {
      id: 'bellingham',
      personId: 517899,
      name: '贝林厄姆',
      enName: 'Jude Bellingham',
      club: '皇家马德里',
      nation: '英格兰',
      flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
      position: 'MF',
      positionLabel: '全能中场',
      number: 5,
      tag: '59场19球15助 · 381次成功对抗铁血B2B',
      honors: ['俱乐部43场+国家队16场', '世界杯&欧冠18场7.69分', '381次成功对抗'],
      annualHonors: {
        teamLabel: '皇家马德里 / 英格兰',
        teamTitle: '集体荣誉（0冠）',
        team: ['西甲亚军', '西班牙超级杯亚军', '世界杯季军'],
        personal: ['世界杯铜靴奖（7球）', 'FIFPRO年度世界最佳阵容']
      },
      summary: '2026统计周期内代表皇马与英格兰出战59场（4383分钟），贡献19球15助攻、109次成功过人与381次成功对抗，在欧冠与世界杯18场强强对话中交出7.69的高水准官方评分。',
      seasonStats: {
        apps: 59,
        clubApps: 43,
        ntApps: 16,
        minutes: 4383,
        goals: 19,
        assists: 15,
        motm: 17,
        dqdRaters: 415806,
        extraLabel: '成功对抗',
        extraValue: '381次'
      },
      annualSplit: {
        club: { apps: 43, starts: 36, goals: 11, assists: 8, keyPasses: 63, passAccuracy: 88.9, tacklesPerGame: 1.60 },
        nt: { apps: 16, starts: 13, goals: 8, assists: 7, keyPasses: 28, passAccuracy: 86.6, tacklesPerGame: 1.44 }
      },
      initialVotes: 174300,
      officialTiers: [
        { tier: 'wc_ucl', matches: 18, minutes: 1403, avgRating: 7.6887 },
        { tier: 'top5', matches: 38, minutes: 2835, avgRating: 7.5104 },
        { tier: 'non_top5', matches: 3, minutes: 145, avgRating: 7.1721 }
      ],
      dqdRatingSamples: [
        3.9, 4.1, 4.2, 5.0, 5.1, 5.4, 6.4, 6.7, 6.7, 6.8, 7.0, 7.2, 7.4, 7.4, 7.7,
        7.7, 7.8, 7.8, 8.0, 8.3, 8.4, 8.4, 8.4, 8.6, 8.6, 8.8, 8.9, 9.0, 9.0, 9.0,
        9.0, 9.1, 9.1, 9.1, 9.2, 9.2, 9.2, 9.2, 9.2, 9.2, 9.3, 9.3, 9.3, 9.3, 9.3,
        9.3, 9.3, 9.4, 9.4, 9.4, 9.4, 9.5, 9.5, 9.6, 9.7, 9.7, 9.7, 9.7, 9.8
      ],
      kit: {
        primary: '#F8FAFC',
        secondary: '#D4AF37',
        accent: '#1E293B',
        pattern: 'solid',
        numColor: '#1E293B'
      }
    },
    {
      id: 'dembele',
      personId: 204709,
      name: '登贝莱',
      enName: 'Ousmane Dembélé',
      club: '巴黎圣日耳曼',
      nation: '法国',
      flag: '🇫🇷',
      position: 'FW',
      positionLabel: '边锋/伪九',
      number: 10,
      tag: '56场28球17助 · 3354分钟高效造45球',
      honors: ['俱乐部42场+国家队14场', '世界杯&欧冠23场重锤', '111次关键传球'],
      annualHonors: {
        teamLabel: '巴黎圣日耳曼 / 法国',
        teamTitle: '集体荣誉（5冠）',
        team: [
          '欧冠冠军',
          '法甲冠军',
          '法国超级杯冠军（1月）',
          '欧洲超级杯冠军',
          '国际足联洲际杯冠军',
          '法国超级杯亚军（8月）',
          '世界杯第四名'
        ],
        personal: ['法甲赛季最佳球员', '法甲赛季最佳进球', '欧冠赛季最佳阵容', '法甲赛季最佳阵容']
      },
      summary: '2026统计周期内代表巴黎圣日耳曼与法国队出战56场（3354分钟），高效贡献28球17助攻与111次关键传球，平均每74.5分钟直接参与1球，在欧冠与世界杯出战多达23场。',
      seasonStats: {
        apps: 56,
        clubApps: 42,
        ntApps: 14,
        minutes: 3354,
        goals: 28,
        assists: 17,
        motm: 14,
        dqdRaters: 214080,
        extraLabel: '关键传球',
        extraValue: '111次'
      },
      annualSplit: {
        club: { apps: 42, starts: 28, goals: 22, assists: 14, keyPasses: 81, xg: 16.83, dribblesWon: 48 },
        nt: { apps: 14, starts: 12, goals: 6, assists: 3, keyPasses: 30, xg: 2.95, dribblesWon: 13 }
      },
      initialVotes: 92400,
      officialTiers: [
        { tier: 'wc_ucl', matches: 23, minutes: 1626, avgRating: 7.6006 },
        { tier: 'top5', matches: 31, minutes: 1608, avgRating: 7.6402 },
        { tier: 'non_top5', matches: 2, minutes: 120, avgRating: 6.9483 }
      ],
      dqdRatingSamples: [
        3.5, 3.5, 3.7, 3.9, 3.9, 4.0, 4.2, 4.2, 4.3, 4.4, 4.4, 4.6, 4.7, 4.8, 5.1,
        5.2, 5.4, 5.6, 5.7, 6.4, 6.6, 6.9, 7.0, 7.1, 7.4, 7.7, 7.7, 7.8, 7.8, 7.9,
        8.2, 8.2, 8.4, 8.4, 8.5, 8.5, 8.6, 8.6, 8.6, 8.6, 8.8, 8.8, 8.8, 8.9, 9.0,
        9.1, 9.1, 9.1, 9.1, 9.1, 9.2, 9.2, 9.3, 9.3, 9.4, 9.5
      ],
      kit: {
        primary: '#004170',
        secondary: '#DA291C',
        accent: '#FFFFFF',
        pattern: 'hechter',
        numColor: '#FFFFFF'
      }
    },
    {
      id: 'olise',
      personId: 475000,
      name: '奥利塞',
      enName: 'Michael Olise',
      club: '拜仁慕尼黑',
      nation: '法国',
      flag: '🇫🇷',
      position: 'FW',
      positionLabel: '右边锋/前腰',
      number: 17,
      tag: '66场双30+神迹(35球33助) · 190次关键传球',
      honors: ['俱乐部48场+国家队18场', '35球33助年度助攻王', 'D站截尾均分9.08前3'],
      annualHonors: {
        teamLabel: '拜仁慕尼黑 / 法国',
        teamTitle: '集体荣誉（3冠）',
        team: ['德甲冠军', '德国杯冠军', '德国超级杯冠军', '世界杯第四名'],
        personal: [
          '德甲赛季最佳球员',
          '拜仁慕尼黑赛季最佳球员',
          '德甲助攻王（19次助攻）',
          '世界杯助攻王（7次助攻）',
          '欧冠赛季最佳阵容',
          '德甲赛季最佳阵容'
        ]
      },
      summary: '2026统计周期内出战全场最多的66场比赛（拜仁48场+法国队18场，4879分钟），轰出惊人的35球33助攻“双30+”数据与190次关键传球，官方均分与D站口碑（9.08）双双稳居前三。',
      seasonStats: {
        apps: 66,
        clubApps: 48,
        ntApps: 18,
        minutes: 4879,
        goals: 35,
        assists: 33,
        motm: 27,
        dqdRaters: 352282,
        extraLabel: '关键传球',
        extraValue: '190次'
      },
      annualSplit: {
        club: { apps: 48, starts: 39, goals: 27, assists: 23, keyPasses: 154, xg: 14.44, dribblesWon: 130 },
        nt: { apps: 18, starts: 15, goals: 8, assists: 10, keyPasses: 36, xg: 4.23, dribblesWon: 31 }
      },
      initialVotes: 86700,
      officialTiers: [
        { tier: 'wc_ucl', matches: 19, minutes: 1560, avgRating: 7.7597 },
        { tier: 'top5', matches: 41, minutes: 3017, avgRating: 8.1122 },
        { tier: 'non_top5', matches: 6, minutes: 302, avgRating: 8.0212 }
      ],
      dqdRatingSamples: [
        3.4, 3.8, 4.1, 5.4, 7.1, 7.1, 7.8, 8.1, 8.2, 8.3, 8.5, 8.5, 8.6, 8.7, 8.8,
        8.9, 8.9, 9.0, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1, 9.2, 9.2, 9.2, 9.2, 9.3,
        9.3, 9.3, 9.3, 9.3, 9.3, 9.3, 9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.5, 9.5, 9.5,
        9.5, 9.5, 9.5, 9.5, 9.6, 9.6, 9.6, 9.6, 9.6, 9.6, 9.6, 9.6, 9.6, 9.6, 9.6,
        9.6, 9.6, 9.7, 9.7, 9.7, 9.8
      ],
      kit: {
        primary: '#DC052D',
        secondary: '#8B0018',
        accent: '#FFFFFF',
        pattern: 'solid',
        numColor: '#FFFFFF'
      }
    },
    {
      id: 'rice',
      personId: 241165,
      name: '赖斯',
      enName: 'Declan Rice',
      club: '阿森纳',
      nation: '英格兰',
      flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
      position: 'MF',
      positionLabel: '中前卫/后腰',
      number: 41,
      tag: '60场5027分钟铁血脊梁 · 268次夺回球权',
      honors: ['俱乐部50场+国家队10场', '268次夺回球权+107关键传球', 'D站截尾均分8.75第4'],
      annualHonors: {
        teamLabel: '阿森纳 / 英格兰',
        teamTitle: '集体荣誉（2冠）',
        team: ['英超冠军', '社区盾杯冠军', '欧冠亚军', '世界杯季军', '英联杯亚军'],
        personal: ['阿森纳赛季最佳球员', '欧冠赛季最佳阵容', 'PFA英超赛季最佳阵容']
      },
      summary: '2026统计周期内代表阿森纳与英格兰出战60场（5027分钟），贡献6球14助攻、107次关键传球与268次夺回球权，攻防覆盖冠绝英超与欧冠赛场，D站口碑均分高达8.75。',
      seasonStats: {
        apps: 60,
        clubApps: 50,
        ntApps: 10,
        minutes: 5027,
        goals: 6,
        assists: 14,
        motm: 10,
        dqdRaters: 278571,
        extraLabel: '夺回球权',
        extraValue: '268次'
      },
      annualSplit: {
        club: { apps: 50, starts: 47, goals: 4, assists: 11, keyPasses: 82, passAccuracy: 88.7, tacklesPerGame: 1.76 },
        nt: { apps: 10, starts: 10, goals: 2, assists: 3, keyPasses: 25, passAccuracy: 92.6, tacklesPerGame: 1.30 }
      },
      initialVotes: 98500,
      officialTiers: [
        { tier: 'wc_ucl', matches: 21, minutes: 1784, avgRating: 7.4802 },
        { tier: 'top5', matches: 38, minutes: 3180, avgRating: 7.4522 },
        { tier: 'non_top5', matches: 1, minutes: 63, avgRating: 8.3000 }
      ],
      dqdRatingSamples: [
        4.5, 6.3, 6.6, 6.9, 6.9, 7.2, 7.4, 7.5, 7.8, 7.9, 8.0, 8.2, 8.3, 8.3, 8.3,
        8.3, 8.3, 8.4, 8.4, 8.5, 8.5, 8.6, 8.6, 8.6, 8.7, 8.8, 8.9, 8.9, 8.9, 8.9,
        8.9, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1, 9.1, 9.2, 9.2, 9.2, 9.2, 9.3, 9.3,
        9.3, 9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.5, 9.5, 9.5, 9.6, 9.6, 9.6, 9.7
      ],
      kit: {
        primary: '#EF0107',
        secondary: '#FFFFFF',
        accent: '#063672',
        pattern: 'sleeves',
        numColor: '#FFFFFF'
      }
    },
    {
      id: 'upamecano',
      personId: 229355,
      name: '于帕梅卡诺',
      enName: 'Dayot Upamecano',
      club: '拜仁慕尼黑',
      nation: '法国',
      flag: '🇫🇷',
      position: 'DF',
      positionLabel: '中后卫',
      number: 2,
      tag: '55场316次夺回球权 · D站9.10分世一卫口碑',
      honors: ['俱乐部41场+国家队14场', '316次球权夺回+160解围', 'D站截尾均分9.10第2'],
      annualHonors: {
        teamLabel: '拜仁慕尼黑 / 法国',
        teamTitle: '集体荣誉（3冠）',
        team: ['德甲冠军', '德国杯冠军', '德国超级杯冠军', '世界杯第四名'],
        personal: ['德甲赛季最佳阵容']
      },
      summary: '2026统计周期内代表拜仁与法国国家队出战55场（4373分钟），完成316次夺回球权、160次解围与92.1%传球成功率，并带刀贡献6球4助攻，D站赛后口碑高达9.10分（10人第2）。',
      seasonStats: {
        apps: 55,
        clubApps: 41,
        ntApps: 14,
        minutes: 4373,
        goals: 6,
        assists: 4,
        motm: 4,
        dqdRaters: 122413,
        extraLabel: '夺回球权',
        extraValue: '316次'
      },
      annualSplit: {
        club: {
          apps: 41,
          starts: 38,
          goals: 6,
          assists: 3,
          passAccuracy: 92.1,
          tacklesPerGame: 2.44,
          interceptionsPerGame: 1.24,
          clearancesPerGame: 2.95,
          aerialsPerGame: 1.78
        },
        nt: {
          apps: 14,
          starts: 13,
          goals: 0,
          assists: 1,
          passAccuracy: 91.8,
          tacklesPerGame: 1.64,
          interceptionsPerGame: 2.00,
          clearancesPerGame: 2.79,
          aerialsPerGame: 1.29
        }
      },
      initialVotes: 62800,
      officialTiers: [
        { tier: 'wc_ucl', matches: 20, minutes: 1663, avgRating: 7.1472 },
        { tier: 'top5', matches: 30, minutes: 2442, avgRating: 7.2452 },
        { tier: 'non_top5', matches: 5, minutes: 268, avgRating: 7.0444 }
      ],
      dqdRatingSamples: [
        5.2, 5.2, 6.5, 6.9, 7.3, 7.4, 7.5, 7.7, 8.6, 8.6, 8.7, 8.8, 9.0, 9.0, 9.0,
        9.1, 9.1, 9.1, 9.2, 9.2, 9.2, 9.3, 9.3, 9.3, 9.3, 9.3, 9.4, 9.4, 9.4, 9.4,
        9.4, 9.4, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.5, 9.6, 9.6, 9.6, 9.6,
        9.6, 9.6, 9.7, 9.7, 9.7, 9.7, 9.7, 9.7, 9.8, 9.8
      ],
      kit: {
        primary: '#DC052D',
        secondary: '#8B0018',
        accent: '#FFFFFF',
        pattern: 'solid',
        numColor: '#FFFFFF'
      }
    }
  ],

  // 跳转文章评论区飘屏默认预览数据（配置真实 articleId 后自动无缝替换为所抓文章的真实评论流）
  initialDanmaku: [
    { id: 'd1', user: '安联草皮管理员', text: '59场56球17助+D站9.23分第一！哈里-凯恩不拿MVP天理难容！', up: 926 },
    { id: 'd2', user: '拉玛西亚晚风19', text: '19岁亚马尔60场36球25助+236次过人，金童破界！', up: 1140 },
    { id: 'd3', user: '伊蒂哈德战术板', text: '92.8%传球成功率！懂球的兄弟高低给罗世一腰留一张票', up: 780 },
    { id: 'd4', user: '潘帕斯永远10号', text: '53场43球23助官方评分8.40断层第一，必须留一票致敬球王', up: 1320 },
    { id: 'd5', user: '伯纳乌夜风', text: '381次成功对抗！大场面先生贝林厄姆必须有牌面', up: 845 },
    { id: 'd6', user: '北看台重炮41', text: '60场5027分钟铁人赖斯！268次夺回球权枪迷顶上去', up: 690 },
    { id: 'd7', user: '蓝月9号终结者', text: '5110分钟全勤轰45球，哈兰德禁区终结者', up: 735 },
    { id: 'd8', user: '慕尼黑啤酒馆', text: '奥利塞66场35球33助双30+神迹，安联新罗本太猛了', up: 812 },
    { id: 'd9', user: '王子公园魔翼', text: '登贝莱3354分钟造45球效率拉满，大巴黎核心', up: 540 },
    { id: 'd10', user: '南大王铁闸', text: 'D站赛后9.10分高居第二！于帕今年真是世一卫级铁闸', up: 605 },
    { id: 'd11', user: '红蓝信仰1899', text: '50%球迷票+25%官方+25%D站算下来亚马尔、梅西和哈里-凯恩咬得太紧了！', up: 884 },
    { id: 'd12', user: '三狮军团集结', text: '每次最多选3人：哈里-凯恩+赖斯+贝林三狮直接拉满', up: 568 }
  ]
};
