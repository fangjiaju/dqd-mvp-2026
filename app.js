/**
 * 2026赛季懂球帝足坛MVP评选 · 双模块分页交互引擎 (同时驱动 方案①顶部双栏导航版 & 方案②底部双栏TabBar版)
 * 核心结构：
 * 1. 仅保留【投票主场】与【实时榜单】两大核心模块；
 * 2. 【实时榜单】顶部内嵌文章评论区实时飘屏，直接抓取所绑定的懂球帝跳转文章 (article_id) 评论区内容；
 * 3. 内置懂球帝客户端 WebViewJavascriptBridge (getUserInfo + dongqiudi:///native/login) 真实端内鉴权适配；
 * 4. 每个懂球帝账号限投一次，每次最多投给三名球员；三维权重：球迷票数 50% + 官方评分 25% + D站球迷评分 25%。
 */

(function () {
  const STORAGE_KEY = 'dqd_mvp_2026_live_v55';
  const LOCAL_ADMIN_CFG_KEY = 'dqd_mvp_2026_admin_local_cfg_v55';
  const CLIENT_ID_KEY = 'dqd_mvp_2026_preview_cid';
  const DATA = window.MVP_DATA;
  const BASE_CANDIDATES_SNAPSHOT = JSON.parse(JSON.stringify(DATA.candidates));
  const FORMULA = window.MVP_FORMULA;
  const MAX_ACCOUNT_VOTES = (DATA.meta && DATA.meta.maxVotesPerAccount) || 3;
  const IS_IN_DQD_APP = /NewsApp/i.test(navigator.userAgent || '');
  const IS_PROD_VIEW =
    (document.body && document.body.dataset && document.body.dataset.mode === 'prod') ||
    /[?&]prod=1\b/.test(window.location.search || '');
  const IS_MOBILE_TOUCH = /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent || '');

  const DEPLOY_CFG = window.MVP_DEPLOY_CONFIG || {};
  const CDN_BASE = String(DEPLOY_CFG.cdnBase || '').replace(/\/+$/, '');
  const API_BASE = String(DEPLOY_CFG.apiBase || '').replace(/\/+$/, '');
  let liveApiBase = API_BASE;
  let lastRepoApiRefreshTs = 0;

  async function refreshLiveApiBaseFromRepo(force = false) {
    if (window.MVP_CLOUD && typeof window.MVP_CLOUD.isConfigured === 'function' && window.MVP_CLOUD.isConfigured()) {
      return liveApiBase;
    }
    if (!/github\.io$/i.test(window.location.hostname || '')) return liveApiBase;
    const now = Date.now();
    if (!force && now - lastRepoApiRefreshTs < 8000) return liveApiBase;
    lastRepoApiRefreshTs = now;
    try {
      const resp = await fetch(
        `https://api.github.com/repos/fangjiaju/dqd-mvp-2026/contents/deploy-config.js?t=${now}`
      );
      if (!resp.ok) return liveApiBase;
      const json = await resp.json();
      if (json && typeof json.content === 'string') {
        const decoded = atob(json.content.replace(/\s+/g, ''));
        const m = decoded.match(/apiBase:\s*'([^']*)'/);
        if (m && m[1]) {
          liveApiBase = m[1].trim().replace(/\/+$/, '');
        }
      }
    } catch (_) {}
    return liveApiBase;
  }

  function resolveAssetUrl(relPath) {
    if (!relPath) return '';
    if (/^(https?:|data:|blob:)/i.test(relPath)) return relPath;
    return CDN_BASE ? `${CDN_BASE}/${String(relPath).replace(/^\.?\//, '')}` : relPath;
  }

  // 单流极速首屏图包加载器（利用新加坡 Cloudflare CDN 320KB/s 单流吞吐一次性拉完首屏全部 12 张图，彻底规避 12 次独立慢启动握手）
  const TRANSPARENT_1PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const SUPA_CDN_PACK_BASE = 'https://hhbhszxclkmdzsgbjkma.supabase.co/storage/v1/object/public/mvp-assets/v6';
  let fastPackFailed = false;
  let rankAvaPackRequested = false;

  function hydrateFastPackImages() {
    const pack = window.__MVP_FAST_IMGS;
    if (!pack) return;
    if (pack.logo_white) {
      document.querySelectorAll('img.dp-official-logo').forEach((el) => {
        if (el.src !== pack.logo_white) el.src = pack.logo_white;
      });
      if (dqdBrandLogoImg && dqdBrandLogoImg.src !== pack.logo_white) {
        dqdBrandLogoImg.src = pack.logo_white;
      }
    }
    if (pack.hero_mural) {
      document.querySelectorAll('img.dp-hero-mural-img').forEach((el) => {
        if (el.src !== pack.hero_mural) el.src = pack.hero_mural;
      });
    }
    document.querySelectorAll('img[data-fast-key]').forEach((img) => {
      const k = img.dataset.fastKey;
      if (k && pack[k] && img.src !== pack[k]) {
        img.src = pack[k];
      }
    });
  }

  function loadScriptWithFallback(primaryUrl, fallbackUrl, onAllFailed) {
    let settled = false;
    const tryFallback = () => {
      if (settled) return;
      const s2 = document.createElement('script');
      s2.async = true;
      s2.src = fallbackUrl;
      s2.onload = () => {
        settled = true;
        hydrateFastPackImages();
      };
      s2.onerror = () => {
        if (!settled && onAllFailed) onAllFailed();
      };
      document.head.appendChild(s2);
    };

    const s1 = document.createElement('script');
    s1.async = true;
    s1.src = primaryUrl;
    const backupTimer = setTimeout(() => {
      if (!settled) tryFallback();
    }, 4500);
    s1.onload = () => {
      settled = true;
      clearTimeout(backupTimer);
      hydrateFastPackImages();
    };
    s1.onerror = () => {
      clearTimeout(backupTimer);
      tryFallback();
    };
    document.head.appendChild(s1);
  }

  function ensureRankAvatarsPackLoaded() {
    if (rankAvaPackRequested) return;
    if (window.__MVP_FAST_IMGS && window.__MVP_FAST_IMGS['ava:yamal']) return;
    rankAvaPackRequested = true;
    const isLocalHost = /^(localhost|127\.0\.0\.1|10\.|192\.168\.)/.test(window.location.hostname || '');
    const primary = isLocalHost ? './assets/rank-avatars.js?v=6.0' : `${SUPA_CDN_PACK_BASE}/rank-avatars.js`;
    const fallback = './assets/rank-avatars.js?v=6.0';
    loadScriptWithFallback(primary, fallback, () => {
      document.querySelectorAll('img[data-fallback-src]').forEach((img) => {
        if (img.src === TRANSPARENT_1PX && img.dataset.fallbackSrc) {
          img.src = img.dataset.fallbackSrc;
        }
      });
    });
  }

  window.addEventListener('mvp:fast-imgs', hydrateFastPackImages);

  (function bootstrapFirstScreenImagePack() {
    if (window.__MVP_FAST_IMGS && window.__MVP_FAST_IMGS['card:yamal']) {
      setTimeout(hydrateFastPackImages, 0);
      return;
    }
    const isLocalHost = /^(localhost|127\.0\.0\.1|10\.|192\.168\.)/.test(window.location.hostname || '');
    const primary = isLocalHost ? './assets/first-screen-imgs.js?v=6.1' : `${SUPA_CDN_PACK_BASE}/first-screen-imgs-v61.js`;
    const fallback = './assets/first-screen-imgs.js?v=6.1';
    loadScriptWithFallback(primary, fallback, () => {
      fastPackFailed = true;
      document.querySelectorAll('img[data-fallback-src]').forEach((img) => {
        if (img.dataset.fallbackSrc) img.src = img.dataset.fallbackSrc;
      });
    });
  })();

  // 单张兜底多 CDN 容灾（仅在 error 事件时触发，绝不主动打断正在下载的图片）
  const BACKUP_ASSET_CDNS = [
    'https://testingcf.jsdelivr.net/gh/fangjiaju/dqd-mvp-2026@v5.6',
    'https://gcore.jsdelivr.net/gh/fangjiaju/dqd-mvp-2026@v5.6'
  ];

  function extractRelativeAssetPath(urlStr) {
    if (!urlStr || String(urlStr).startsWith('data:')) return '';
    const m = String(urlStr).match(/(?:^|\/)(assets\/[^?#]+)(\?[^#]*)?/);
    return m ? m[1] + (m[2] || '') : '';
  }

  function failoverImgToNextCdn(imgEl) {
    if (!imgEl || imgEl.tagName !== 'IMG') return;
    const rel = imgEl.dataset.relAsset || extractRelativeAssetPath(imgEl.getAttribute('src') || imgEl.src);
    if (!rel) return;
    imgEl.dataset.relAsset = rel;
    const step = Number(imgEl.dataset.cdnStep || '0');
    if (step >= BACKUP_ASSET_CDNS.length) return;
    imgEl.dataset.cdnStep = String(step + 1);
    imgEl.src = `${BACKUP_ASSET_CDNS[step]}/${rel}`;
  }

  window.addEventListener(
    'error',
    (ev) => {
      const target = ev && ev.target;
      if (target && target.tagName === 'IMG') {
        failoverImgToNextCdn(target);
      }
    },
    true
  );

  function resolveApiUrl(apiPath) {
    const host = String(window.location.hostname || '');
    // 若当前直接通过实测隧道域名 (*.lhr.life / *.trycloudflare.com) 或本机/局域网访问，直接走同源接口零跨域延迟
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /\.(lhr\.life|localhost\.run|trycloudflare\.com)$/i.test(host)
    ) {
      return apiPath;
    }
    return `${liveApiBase}${apiPath}`;
  }

  // 若配置了独立 CDN 域名，自动将页面内静态品牌图与顶部剪影底衬切换至 CDN 地址
  if (CDN_BASE) {
    document.querySelectorAll('img.dp-hero-mural-img, img.dp-official-logo').forEach((imgEl) => {
      const rawSrc = imgEl.getAttribute('src');
      if (rawSrc && rawSrc.startsWith('./assets/')) {
        imgEl.src = resolveAssetUrl(rawSrc);
      }
    });
    document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((linkEl) => {
      const rawHref = linkEl.getAttribute('href');
      if (rawHref && rawHref.startsWith('./assets/')) {
        linkEl.href = resolveAssetUrl(rawHref);
      }
    });
  }

  // 预加载官方懂球帝横版绿标白字 Logo 供分享海报 Canvas 原比例绘制
  const dqdBrandLogoImg = new Image();
  const brandLogoUrl = resolveAssetUrl('./assets/brand/dqd-logo-white.png');
  if (/^https?:\/\//i.test(brandLogoUrl) && !brandLogoUrl.startsWith(window.location.origin)) {
    dqdBrandLogoImg.crossOrigin = 'anonymous';
  }
  dqdBrandLogoImg.src = brandLogoUrl;

  function getOrCreatePreviewClientId() {
    try {
      let cid = localStorage.getItem(CLIENT_ID_KEY);
      if (!cid) {
        cid = 'cid_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
        localStorage.setItem(CLIENT_ID_KEY, cid);
      }
      return cid;
    } catch (e) {
      return 'cid_fallback';
    }
  }
  const PREVIEW_CLIENT_ID = getOrCreatePreviewClientId();

  const START_ZERO_OFFLINE = Boolean(DEPLOY_CFG.startFromZeroWhenOffline);
  const defaultVotes = {};
  DATA.candidates.forEach((c) => {
    defaultVotes[c.id] = START_ZERO_OFFLINE ? 0 : c.initialVotes;
  });

  const saved = loadSavedState();
  const rawHashPage = (location.hash || '').replace('#', '');
  const validPages = ['vote', 'rank'];
  const initialPage = rawHashPage === 'community' ? 'rank' : validPages.includes(rawHashPage) ? rawHashPage : 'vote';

  function resolveInitialPicksFromQuery(alreadyVotedIds) {
    if (Array.isArray(alreadyVotedIds) && alreadyVotedIds.length > 0) return [];
    try {
      const params = new URLSearchParams(window.location.search || '');
      const rawPicks = params.get('picks') || '';
      if (!rawPicks) return [];
      const validIdSet = new Set(DATA.candidates.map((c) => c.id));
      const picked = [];
      rawPicks.split(',').forEach((item) => {
        const id = item.trim();
        if (validIdSet.has(id) && !picked.includes(id) && picked.length < MAX_ACCOUNT_VOTES) {
          picked.push(id);
        }
      });
      if (picked.length > 0) {
        params.delete('picks');
        const nextQuery = params.toString();
        const nextUrl = window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + (window.location.hash || '');
        history.replaceState(null, '', nextUrl);
      }
      return picked;
    } catch (_) {
      return [];
    }
  }

  const systemPrefersDark =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;

  const state = {
    theme: IS_PROD_VIEW ? (systemPrefersDark ? 'dark' : 'light') : saved.theme === 'dark' ? 'dark' : 'light',
    activePage: initialPage,
    stage: IS_PROD_VIEW ? 'voting' : saved.stage || 'voting',
    env: IS_IN_DQD_APP ? 'app_guest' : 'app_logged', // 'app_logged' | 'app_guest' | 'wechat'
    dqdAuth: {
      inApp: IS_IN_DQD_APP,
      authorization: '',
      uuid: ''
    },
    dqdUser: {
      uid: '',
      username: '',
      avatar: '',
      isLogged: false
    },
    articleId: resolveBoundArticleId(),
    danmakuLiveSynced: false,
    leaderboardTab: 'overall',                       // 'overall' | 'fan' | 'official' | 'dqd'
    expandedPlayerId: null,                          // 当前在【年度数据】页展开查看多维图的球员 ID
    annualScope: 'both',                             // 'both' | 'club' | 'nt'
    posFilter: 'ALL',                                // 'ALL' | 'FW' | 'MID_DEF'
    votesById: saved.votesById || { ...defaultVotes },
    participantCount:
      saved.participantCount != null
        ? saved.participantCount
        : START_ZERO_OFFLINE
        ? 0
        : DATA.meta.baseParticipantCount,
    myReviewerNo: saved.myReviewerNo || null,
    votedIds: saved.votedIds || [],
    selectedCart: resolveInitialPicksFromQuery(saved.votedIds || []),
    danmakuPaused: false,
    danmaku: JSON.parse(JSON.stringify(DATA.initialDanmaku || [])),
    standings: null
  };

  function resolveBoundArticleId() {
    try {
      const params = new URLSearchParams(window.location.search || '');
      const fromQuery = params.get('article_id') || params.get('articleId') || params.get('aid');
      if (fromQuery && /^\d+$/.test(fromQuery.trim())) {
        return fromQuery.trim();
      }
      const refMatch = String(document.referrer || '').match(/(?:news\/|article_?id=)(\d{5,12})/i);
      if (refMatch && refMatch[1]) {
        return refMatch[1];
      }
    } catch (e) {
      // ignore
    }
    const cfgId = DATA.articleCommentConfig && String(DATA.articleCommentConfig.articleId || '').trim();
    return cfgId || '';
  }

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function persistState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          theme: state.theme,
          stage: state.stage,
          votesById: state.votesById,
          participantCount: state.participantCount,
          myReviewerNo: state.myReviewerNo,
          votedIds: state.votedIds
        })
      );
    } catch (e) {
      // ignore
    }
  }

  /* ==================== 懂球帝端内 JSBridge 自动登录与账号实时绑定 ==================== */
  const AUTOLOGIN_GUARD_KEY = 'dqd_mvp_2026_autologin_once';

  function hasNativeDqdContainer() {
    return Boolean(
      IS_IN_DQD_APP ||
        (window.DQDBridge && typeof window.DQDBridge.findNative === 'function' && window.DQDBridge.findNative()) ||
        window.WebViewJavascriptBridge ||
        window.$bridge
    );
  }

  // 仅当客户端 JSBridge 已在当前域名实际响应且明确返回未登录时为 true（避免非白名单外部域名跳转文章误弹登录死循环）
  function isConfirmedAppUnlogged() {
    return Boolean(
      window.__dqd_user_bridge_state &&
        window.__dqd_user_bridge_state.completedOnce &&
        !state.dqdUser.isLogged
    );
  }

  function getCurrentVoterKey() {
    if (state.dqdUser.uid) {
      return `dqd:${state.dqdUser.uid}`;
    }
    if (state.dqdUser.username) {
      return `dqd_name:${state.dqdUser.username}`;
    }
    if (state.dqdAuth.authorization) {
      return `dqd_auth:${state.dqdAuth.authorization.slice(0, 48)}`;
    }
    if (IS_IN_DQD_APP) {
      return `dqd_app:${PREVIEW_CLIENT_ID}`;
    }
    return `device:${PREVIEW_CLIENT_ID}`;
  }

  function buildWakeDqdAppUrl() {
    let target = buildCleanVotingShareUrl();
    try {
      const u = new URL(target);
      if (state.selectedCart.length > 0) {
        u.searchParams.set('picks', state.selectedCart.join(','));
      }
      target = u.toString();
    } catch (_) {}
    return `dongqiudi:///url/${encodeURIComponent(target)}`;
  }

  function triggerNativeDqdLogin(manual = false) {
    if (!hasNativeDqdContainer()) {
      if (manual) {
        openEnvInterceptModal('wechat');
      }
      return;
    }
    if (!manual) {
      try {
        if (sessionStorage.getItem(AUTOLOGIN_GUARD_KEY) === '1') return;
        sessionStorage.setItem(AUTOLOGIN_GUARD_KEY, '1');
      } catch (_) {}
    }
    showToast('正在唤起懂球帝账号登录…');
    setTimeout(() => {
      window.location.href = 'dongqiudi:///native/login';
    }, manual ? 120 : 280);
  }

  function applyNormalizedDqdUser(info) {
    if (!info || typeof info !== 'object') return;
    const uid = String(info.uid || '').trim();
    const username = String(info.username || '').trim();
    const avatar = String(info.avatar || '').trim();
    const auth = String(info.authorization || '').trim();
    const devUuid = String(info.uuid || '').trim();
    const isLogged = Boolean(info.isLogged || uid || username || auth);

    if (isLogged) {
      const prevKey = getCurrentVoterKey();
      state.dqdUser = { uid, username, avatar, isLogged: true };
      state.dqdAuth.inApp = true;
      state.dqdAuth.authorization = auth || (uid ? `uid:${uid}` : `user:${username}`);
      state.dqdAuth.uuid = devUuid;
      state.env = 'app_logged';
      renderHeaderAndBadges();
      if (getCurrentVoterKey() !== prevKey) {
        syncVoteStateFromServer();
      }
      return;
    }

    if (hasNativeDqdContainer()) {
      state.dqdUser = { uid: '', username: '', avatar: '', isLogged: false };
      state.dqdAuth.authorization = '';
      state.env = 'app_guest';
      renderHeaderAndBadges();
      // 用户点进 H5 若处于懂球帝端内未登录状态，自动唤起一次原生登录框完成账号绑定
      triggerNativeDqdLogin(false);
    }
  }

  function initDqdClientAuth() {
    window.addEventListener('dqd:user-info', (ev) => {
      applyNormalizedDqdUser((ev && ev.detail) || {});
    });

    if (window.__dqd_user) {
      applyNormalizedDqdUser(window.__dqd_user);
    } else if (
      window.__dqd_user_bridge_state &&
      window.__dqd_user_bridge_state.completedOnce &&
      hasNativeDqdContainer()
    ) {
      applyNormalizedDqdUser({ isLogged: false });
    } else if (!DEPLOY_CFG.requireDqdAppLogin) {
      // 端外真机多账号实测辅助：支持在链接后加 ?test_user=球迷A 模拟不同懂球帝绑定账号在同一台手机连续测试实时跳票
      try {
        const params = new URLSearchParams(window.location.search || '');
        const mockNick = (params.get('test_user') || '').trim();
        const mockUid = (params.get('test_uid') || '').trim();
        if (mockNick || mockUid) {
          applyNormalizedDqdUser({
            uid: mockUid,
            username: mockNick || `球迷${mockUid}`,
            isLogged: true
          });
        }
      } catch (_) {}
    }

    const requestRefresh = () => {
      if (typeof window.refreshDqdBridgeUser === 'function') {
        window.refreshDqdBridgeUser();
      }
    };

    if (hasNativeDqdContainer()) {
      requestRefresh();
      let tries = 0;
      const pollTimer = setInterval(() => {
        tries += 1;
        if (state.dqdUser.isLogged || tries > 13) {
          clearInterval(pollTimer);
          return;
        }
        requestRefresh();
      }, 450);
    }

    // 从端内原生登录页返回 H5 时自动重读 getUserInfo 并实时刷新已绑定账号
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && hasNativeDqdContainer() && !state.dqdUser.isLogged) {
        requestRefresh();
      }
    });
    window.addEventListener('pageshow', () => {
      if (hasNativeDqdContainer() && !state.dqdUser.isLogged) {
        requestRefresh();
      }
    });
    window.addEventListener('focus', () => {
      if (hasNativeDqdContainer() && !state.dqdUser.isLogged) {
        requestRefresh();
      }
    });
  }

  /* ==================== 云端轻量票库 / 本地票池读写同步 ==================== */
  function buildVoteApiHeaders() {
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Preview-Client-Id': PREVIEW_CLIENT_ID
    };
    if (state.dqdAuth.authorization) {
      headers['X-DQD-Authorization'] = state.dqdAuth.authorization;
    }
    if (state.dqdAuth.uuid) {
      headers['X-DQD-UUID'] = state.dqdAuth.uuid;
    }
    if (state.dqdUser.uid) {
      headers['X-DQD-UID'] = state.dqdUser.uid;
    }
    if (state.dqdUser.username) {
      headers['X-DQD-Username'] = encodeURIComponent(state.dqdUser.username);
    }
    return headers;
  }

  function buildCleanVotingShareUrl() {
    let shareUrl = window.location.href.split('#')[0];
    try {
      const u = new URL(window.location.href);
      u.pathname = u.pathname.replace(/\/(index|bottom-nav)\.html$/, '/mvp.html');
      u.hash = '';
      shareUrl = u.toString();
    } catch (_) {}
    return shareUrl;
  }

  function applyDynamicConfigPayload(dcfg) {
    if (!dcfg || typeof dcfg !== 'object') return;
    state.dynamicConfig = { ...(state.dynamicConfig || {}), ...dcfg };

    // 1. 若 URL 参数未强制指定 article_id，则优先应用后台热配置的 articleId
    let hasQueryAid = false;
    try {
      const params = new URLSearchParams(window.location.search || '');
      hasQueryAid = Boolean(params.get('article_id') || params.get('articleId') || params.get('aid'));
    } catch (_) {}
    if (!hasQueryAid && typeof dcfg.articleId === 'string') {
      const nextAid = dcfg.articleId.trim();
      if (nextAid && nextAid !== state.articleId) {
        state.articleId = nextAid;
        fetchJumpArticleComments();
      }
    }

    // 2. 基于原始快照合并后台热编辑的球员年度数据与荣誉
    const overrides = dcfg.candidateOverrides && typeof dcfg.candidateOverrides === 'object' ? dcfg.candidateOverrides : {};
    DATA.candidates.forEach((cand, idx) => {
      const snap = BASE_CANDIDATES_SNAPSHOT[idx];
      if (!snap) return;
      cand.annualHonors = JSON.parse(JSON.stringify(snap.annualHonors));
      cand.annualSplit = JSON.parse(JSON.stringify(snap.annualSplit));
      const ov = overrides[cand.id];
      if (!ov || typeof ov !== 'object') return;
      if (ov.teamLabel) cand.annualHonors.teamLabel = String(ov.teamLabel);
      if (ov.teamTitle) cand.annualHonors.teamTitle = String(ov.teamTitle);
      if (Array.isArray(ov.team)) cand.annualHonors.team = ov.team.map(String);
      if (Array.isArray(ov.personal)) cand.annualHonors.personal = ov.personal.map(String);
      if (ov.clubStats && typeof ov.clubStats === 'object') {
        Object.keys(ov.clubStats).forEach((k) => {
          const n = Number(ov.clubStats[k]);
          if (Number.isFinite(n)) cand.annualSplit.club[k] = n;
        });
      }
      if (ov.ntStats && typeof ov.ntStats === 'object') {
        Object.keys(ov.ntStats).forEach((k) => {
          const n = Number(ov.ntStats[k]);
          if (Number.isFinite(n)) cand.annualSplit.nt[k] = n;
        });
      }
    });
  }

  function applyLocalAdminFallback() {
    try {
      const raw = localStorage.getItem(LOCAL_ADMIN_CFG_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      if (parsed.votesById && typeof parsed.votesById === 'object') {
        state.votesById = { ...state.votesById, ...parsed.votesById };
      }
      if (typeof parsed.participantCount === 'number') {
        state.participantCount = parsed.participantCount;
      }
      if (typeof parsed.votingClosed === 'boolean') {
        state.stage = parsed.votingClosed ? 'finale' : 'voting';
      }
      if (parsed.dynamicConfig) {
        applyDynamicConfigPayload(parsed.dynamicConfig);
      }
    } catch (_) {}
  }

  let lastServerVoteSig = '';

  function applyServerVotePayload(data) {
    if (!data || typeof data !== 'object') return;
    const nextVotes =
      data.votesById && typeof data.votesById === 'object'
        ? { ...state.votesById, ...data.votesById }
        : state.votesById;
    const nextParticipants =
      typeof data.participantCount === 'number' ? data.participantCount : state.participantCount;
    const nextStage =
      typeof data.votingClosed === 'boolean' ? (data.votingClosed ? 'finale' : 'voting') : state.stage;
    const nextVotedIds = Array.isArray(data.votedIds) ? data.votedIds : state.votedIds;
    const nextReviewerNo = 'myReviewerNo' in data ? data.myReviewerNo : state.myReviewerNo;

    const sig = JSON.stringify({
      v: nextVotes,
      p: nextParticipants,
      s: nextStage,
      vid: nextVotedIds,
      r: nextReviewerNo,
      cfg: data.dynamicConfig || null
    });
    if (sig === lastServerVoteSig) {
      return;
    }
    lastServerVoteSig = sig;

    state.votesById = nextVotes;
    state.participantCount = nextParticipants;
    state.stage = nextStage;
    if (data.dynamicConfig && typeof data.dynamicConfig === 'object') {
      applyDynamicConfigPayload(data.dynamicConfig);
    }
    if (Array.isArray(data.votedIds)) {
      state.votedIds = data.votedIds;
      state.selectedCart = state.selectedCart.filter((id) => !state.votedIds.includes(id));
    }
    if ('myReviewerNo' in data) {
      state.myReviewerNo = data.myReviewerNo;
    }
    persistState();
    renderAll();
    updateCountdown();
  }

  async function syncVoteStateFromServer() {
    // 1. 优先直连免后端轻量云端票库 (Supabase PostgREST RPC)
    if (window.MVP_CLOUD && typeof window.MVP_CLOUD.isConfigured === 'function' && window.MVP_CLOUD.isConfigured()) {
      try {
        const cloudData = await window.MVP_CLOUD.fetchState(getCurrentVoterKey());
        if (cloudData) {
          applyServerVotePayload(cloudData);
          return;
        }
      } catch (_) {
        // 云端瞬时波动时优雅降级保留当前视图
      }
    }

    if (window.location.protocol === 'file:') {
      applyLocalAdminFallback();
      renderAll();
      updateCountdown();
      return;
    }
    try {
      const resp = await fetch(resolveApiUrl('/api/vote-state'), {
        method: 'GET',
        headers: buildVoteApiHeaders()
      });
      if (!resp.ok) {
        applyLocalAdminFallback();
        renderAll();
        updateCountdown();
        return;
      }
      const json = await resp.json();
      if (json && json.code === 0 && json.data) {
        applyServerVotePayload(json.data);
      }
    } catch (err) {
      // 若隧道刚发生轮换导致 GitHub Pages 静态缓存旧地址失联，自动从 GitHub API 秒拉最新隧道地址重连
      const prevBase = liveApiBase;
      const refreshedBase = await refreshLiveApiBaseFromRepo();
      if (refreshedBase && refreshedBase !== prevBase) {
        try {
          const retryResp = await fetch(resolveApiUrl('/api/vote-state'), {
            method: 'GET',
            headers: buildVoteApiHeaders()
          });
          if (retryResp.ok) {
            const retryJson = await retryResp.json();
            if (retryJson && retryJson.code === 0 && retryJson.data) {
              applyServerVotePayload(retryJson.data);
              return;
            }
          }
        } catch (_) {}
      }
      applyLocalAdminFallback();
      renderAll();
      updateCountdown();
    }
  }

  /* ==================== 跳转文章评论区抓取与实时飘屏解析 ==================== */
  function normalizeFetchedComments(payload) {
    if (!payload) return [];
    // 优先兼容 24 小时云函数 (article-comments) 已关联好昵称的 comments 数组
    if (Array.isArray(payload.comments)) {
      return payload.comments
        .filter((c) => c && typeof c.text === 'string' && c.text.trim() !== '')
        .map((c, idx) => ({
          id: String(c.id || `cloud_cmt_${idx}`),
          user: String(c.user || '').trim(),
          text: String(c.text).trim(),
          up: Math.max(0, Number(c.up || 0) || 0)
        }));
    }

    const root = payload.data != null ? payload.data : payload;
    let rawList = [];
    const userMap = new Map();

    if (Array.isArray(root)) {
      rawList = root;
    } else if (typeof root === 'object') {
      if (Array.isArray(root.user_list)) {
        root.user_list.forEach((u) => {
          const uid = String((u && u.id) || '').trim();
          const uname = String((u && (u.username || u.name)) || '').trim();
          if (uid && uname && uid !== '99999999') {
            userMap.set(uid, uname);
          }
        });
      }
      // 兼容 comment-list-getByArticleId (含热门评论 recommend_list + 最新评论 comment_list/list)
      const hotPart = Array.isArray(root.recommend_list)
        ? root.recommend_list
        : Array.isArray(root.hot_list)
        ? root.hot_list
        : [];
      const normalPart = Array.isArray(root.list)
        ? root.list
        : Array.isArray(root.comment_list)
        ? root.comment_list
        : Array.isArray(root.comments)
        ? root.comments
        : Array.isArray(root.data)
        ? root.data
        : [];
      rawList = [...hotPart, ...normalPart];
    }

    const seenIds = new Set();
    const cleaned = [];

    rawList.forEach((item, idx) => {
      if (!item) return;
      if (item.attributes != null && Number(item.attributes) !== 0) return;
      const text = String(item.content || item.text || '')
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) return;

      const id = String(item.id || `art_cmt_${idx}`);
      if (seenIds.has(id)) return;
      seenIds.add(id);

      const uid = String(item.user_id || '').trim();
      const user =
        (item.user && (item.user.username || item.user.name)) ||
        item.username ||
        item.user_name ||
        item.author ||
        userMap.get(uid) ||
        '';
      const up = Number(item.up || item.up_total || item.praise || item.likes || 0);

      cleaned.push({
        id,
        user: String(user).trim(),
        text: text.length > 56 ? text.slice(0, 56) + '…' : text,
        up: Number.isFinite(up) && up > 0 ? up : 0
      });
    });

    return cleaned;
  }

  let commentFetchInFlight = false;

  async function fetchJumpArticleComments() {
    if (commentFetchInFlight) return;
    const syncBadge = document.getElementById('danmakuSyncBadge');
    const supaUrl = String((DEPLOY_CFG && DEPLOY_CFG.supabaseUrl) || '').trim().replace(/\/+$/, '');
    const aid = String(state.articleId || '').trim();

    let url = '';
    if (supaUrl) {
      // 直连 24 小时云函数抓取懂球帝文章评论（若已配置 articleId 精准抓取；未填时亦自动探测头条跳转贴）
      const qs = aid
        ? `article_id=${encodeURIComponent(aid)}`
        : 'hint=dqd-mvp-2026';
      url = `${supaUrl}/functions/v1/article-comments?${qs}`;
    } else if (aid) {
      const endpoint = resolveApiUrl('/api/article-comments');
      const sep = endpoint.includes('?') ? '&' : '?';
      url = `${endpoint}${sep}article_id=${encodeURIComponent(aid)}`;
    } else {
      if (syncBadge) syncBadge.textContent = '同步主贴评论区';
      return;
    }

    commentFetchInFlight = true;
    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' }
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();

      // 若云函数自动识别到了刚发布的跳转文章 ID，自动回填绑定以打通【去评论上墙】
      if (!state.articleId && json && json.article_id && /^\d+$/.test(String(json.article_id))) {
        state.articleId = String(json.article_id);
      }

      const parsed = normalizeFetchedComments(json);
      const presetList = Array.isArray(DATA.initialDanmaku) ? DATA.initialDanmaku : [];

      if (parsed.length > 0) {
        // 一旦文章评论区有真实用户评论，立即将真实评论排在最前抓入飘屏，并保留原有热评垫底使三轨饱满不断流
        const realTextSet = new Set(parsed.map((c) => `${c.user}|${c.text}`));
        const keptPresets = presetList.filter((p) => !realTextSet.has(`${p.user}|${p.text}`));
        state.danmaku = [...parsed, ...keptPresets];
        state.danmakuLiveSynced = true;
        if (syncBadge) syncBadge.textContent = `实时同步 ${parsed.length} 条评论`;
        renderDanmaku();
      } else {
        // 评论区暂未产生新评论时保留默认飘屏
        state.danmaku = JSON.parse(JSON.stringify(presetList));
        if (syncBadge) {
          syncBadge.textContent = state.articleId ? '同步主贴评论区' : '同步主贴评论区';
        }
        renderDanmaku();
      }
    } catch (_) {
      // 网络瞬时波动时静默保持当前飘屏流畅滚动
    } finally {
      commentFetchInFlight = false;
    }
  }

  function handleJumpToArticleComments() {
    if (state.articleId) {
      if (IS_IN_DQD_APP) {
        window.location.href = `dongqiudi:///news/${state.articleId}`;
      } else {
        window.location.href = `https://n.dongqiudi.com/webapp/news.html/?articleId=${state.articleId}`;
      }
      return;
    }
    showToast('发布跳转文章后填入 article_id，点击即可拉起该文章原生评论区上墙');
  }

  /* ==================== 日/夜双模主题切换 ==================== */
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const btnTheme = document.getElementById('btnToggleTheme');
    if (btnTheme) {
      btnTheme.textContent = state.theme === 'dark' ? '☀️ 日间' : '🌙 夜间';
    }
  }

  function hasVotedOnce() {
    return state.votedIds.length > 0;
  }

  function getRemainingQuota() {
    return hasVotedOnce() ? 0 : MAX_ACCOUNT_VOTES;
  }

  function recomputeStandings() {
    state.standings = FORMULA.evaluateStandings({
      candidates: DATA.candidates,
      votesById: state.votesById,
      competitionWeights: DATA.meta.competitionWeights
    });
  }

  function formatNumber(num) {
    return Math.round(num).toLocaleString('zh-CN');
  }

  function formatWanVotes(num) {
    if (num >= 10000) {
      return (num / 10000).toFixed(1) + '万票';
    }
    return formatNumber(num) + '票';
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast-msg';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 2100);
  }

  function getPosShortCn(pos) {
    if (pos === 'FW') return '前锋';
    if (pos === 'MF') return '中场';
    return '后卫';
  }

  function getClubTone(candidate) {
    if (candidate.id === 'bellingham') return '#E2B27A';
    if (candidate.id === 'messi') return '#F472B6';
    return candidate.kit.primary;
  }

  function getPlayerRawPhotoUrl(candidate) {
    if (DATA.playerPhotos && DATA.playerPhotos[candidate.id]) {
      return DATA.playerPhotos[candidate.id];
    }
    return candidate.photoUrl || '';
  }

  function getPlayerPhotoUrl(candidate) {
    if (window.__MVP_FAST_IMGS && window.__MVP_FAST_IMGS[`card:${candidate.id}`]) {
      return window.__MVP_FAST_IMGS[`card:${candidate.id}`];
    }
    return getPlayerRawPhotoUrl(candidate);
  }

  function getPlayerHdPhotoUrl(candidate) {
    if (DATA.playerHdPhotos && DATA.playerHdPhotos[candidate.id]) {
      return DATA.playerHdPhotos[candidate.id];
    }
    return getPlayerRawPhotoUrl(candidate);
  }

  function getPlayerHdFallbackPhotoUrl(candidate) {
    if (DATA.playerHdFallbackPhotos && DATA.playerHdFallbackPhotos[candidate.id]) {
      return DATA.playerHdFallbackPhotos[candidate.id];
    }
    return getPlayerRawPhotoUrl(candidate);
  }

  // 球星卡超清大图 (819×1024) 内存解码缓存池：点击瞬间 0ms 弹出已就绪大图（未就绪时 0ms 先显内存卡面并无缝升级超清）
  const hdCardReadyMap = new Map();
  const hdCardPromiseMap = new Map();

  function preloadPlayerHdCard(candidateId) {
    if (!candidateId) return Promise.resolve('');
    if (hdCardReadyMap.has(candidateId)) {
      return Promise.resolve(hdCardReadyMap.get(candidateId));
    }
    if (hdCardPromiseMap.has(candidateId)) {
      return hdCardPromiseMap.get(candidateId);
    }
    const cand = DATA.candidates.find((item) => item.id === candidateId);
    if (!cand) return Promise.resolve('');

    const isLocalHost = /^(localhost|127\.0\.0\.1|10\.|192\.168\.)/.test(window.location.hostname || '');
    const primaryUrl = isLocalHost ? getPlayerHdFallbackPhotoUrl(cand) : getPlayerHdPhotoUrl(cand);
    const backupUrl = getPlayerHdFallbackPhotoUrl(cand);
    const tryUrls = primaryUrl === backupUrl ? [primaryUrl] : [primaryUrl, backupUrl];

    const loadOne = (url) =>
      new Promise((resolve, reject) => {
        if (!url) {
          reject(new Error('empty'));
          return;
        }
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().catch(() => {}).finally(() => resolve(url));
          } else {
            resolve(url);
          }
        };
        img.onerror = () => reject(new Error('load_err'));
        img.src = url;
      });

    const p = (async () => {
      for (const u of tryUrls) {
        try {
          const okUrl = await loadOne(u);
          if (okUrl) {
            hdCardReadyMap.set(candidateId, okUrl);
            return okUrl;
          }
        } catch (_) {}
      }
      return '';
    })().finally(() => {
      hdCardPromiseMap.delete(candidateId);
    });

    hdCardPromiseMap.set(candidateId, p);
    return p;
  }

  function scheduleIdleHdCardsPrewarm() {
    let started = false;
    const runQueue = async () => {
      if (started) return;
      started = true;
      const ids = DATA.candidates.map((c) => c.id);
      for (let i = 0; i < ids.length; i += 2) {
        if (document.hidden) {
          await new Promise((r) => setTimeout(r, 1200));
        }
        await Promise.all(ids.slice(i, i + 2).map((id) => preloadPlayerHdCard(id)));
      }
    };
    window.addEventListener(
      'mvp:fast-imgs',
      () => {
        setTimeout(runQueue, 1600);
      },
      { once: true }
    );
    setTimeout(runQueue, 3600);
  }

  // 懂球帝官方接口提取的俱乐部与国家队队徽解析渲染器
  function resolveTeamLogoEntry(rawName) {
    const key = String(rawName || '').trim();
    if (!key || !DATA.teamLogos) return null;
    const hit = DATA.teamLogos[key];
    if (!hit) return null;
    if (hit.aliasOf && DATA.teamLogos[hit.aliasOf]) {
      return DATA.teamLogos[hit.aliasOf];
    }
    return hit.fastKey || hit.cdnUrl || hit.src ? hit : null;
  }

  function getTeamLogoBestSrc(entry) {
    if (!entry) return '';
    if (entry.fastKey && window.__MVP_FAST_IMGS && window.__MVP_FAST_IMGS[entry.fastKey]) {
      return window.__MVP_FAST_IMGS[entry.fastKey];
    }
    if (entry.src) return entry.src;
    const isLocalHost = /^(localhost|127\.0\.0\.1|10\.|192\.168\.)/.test(window.location.hostname || '');
    return (isLocalHost && entry.localUrl) || entry.cdnUrl || entry.localUrl || '';
  }

  function renderTeamLogosHTML(labelText, variant = 'sm') {
    const raw = String(labelText || '').trim();
    if (!raw) return '';
    const isLocalHost = /^(localhost|127\.0\.0\.1|10\.|192\.168\.)/.test(window.location.hostname || '');
    const groups = raw
      .split(/\s*\/\s*/)
      .map((g) => g.trim())
      .filter(Boolean);

    const groupHTML = groups
      .map((grp) => {
        const names = grp
          .split(/\s*[、,，]\s*/)
          .map((n) => n.trim())
          .filter(Boolean);
        return names
          .map((nm) => {
            const entry = resolveTeamLogoEntry(nm);
            if (!entry) return `<span>${escapeHTML(nm)}</span>`;
            const kindCls = entry.kind === 'nation' ? 'is-nation' : 'is-club';
            const fastSrc =
              (entry.fastKey && window.__MVP_FAST_IMGS && window.__MVP_FAST_IMGS[entry.fastKey]) || entry.src || '';
            const fallbackUrl = (isLocalHost && entry.localUrl) || entry.cdnUrl || entry.localUrl || '';
            const activeSrc = fastSrc || (fastPackFailed ? fallbackUrl : TRANSPARENT_1PX);
            const fastAttr = entry.fastKey ? ` data-fast-key="${escapeHTML(entry.fastKey)}"` : '';
            const fbAttr = fallbackUrl ? ` data-fallback-src="${escapeHTML(fallbackUrl)}"` : '';
            return `<img src="${escapeHTML(activeSrc)}"${fastAttr}${fbAttr} alt="${escapeHTML(entry.name)}" title="${escapeHTML(entry.name)}" class="dp-team-crest ${kindCls}" decoding="async" />`;
          })
          .join('');
      })
      .join('<span class="dp-team-sep" aria-hidden="true">/</span>');

    return `<span class="dp-team-badges is-${escapeHTML(variant)}">${groupHTML}</span>`;
  }

  function isPosterPhotoUrl(url) {
    if (!url) return false;
    if (String(url).startsWith('data:image/')) return true;
    return /\.(jpe?g|webp)(\?.*)?$/i.test(url);
  }

  function renderPlayerBust(candidate, ctxTag = 'card') {
    const rawPhotoUrl = getPlayerRawPhotoUrl(candidate);
    if (rawPhotoUrl) {
      const isPoster = isPosterPhotoUrl(rawPhotoUrl);
      if (isPoster && (ctxTag === 'pod' || ctxTag === 'list')) {
        const rawCleanUrl =
          (DATA.playerCleanPhotos && DATA.playerCleanPhotos[candidate.id]) || rawPhotoUrl;
        const fastAva = window.__MVP_FAST_IMGS && window.__MVP_FAST_IMGS[`ava:${candidate.id}`];
        const avaSrc = fastAva || (fastPackFailed ? rawCleanUrl : TRANSPARENT_1PX);
        const focus = (DATA.playerAvatarFocus && DATA.playerAvatarFocus[candidate.id]) || {
          pos: '50% 26%',
          scale: 1.75
        };
        ensureRankAvatarsPackLoaded();
        return `<img src="${escapeHTML(avaSrc)}" data-fast-key="ava:${escapeHTML(candidate.id)}" data-fallback-src="${escapeHTML(rawCleanUrl)}" alt="${escapeHTML(candidate.name)}" class="pcard-real-img is-poster-art" style="object-position:${focus.pos};transform:scale(${focus.scale});transform-origin:${focus.pos};" decoding="async" />`;
      }
      const fastCard = window.__MVP_FAST_IMGS && window.__MVP_FAST_IMGS[`card:${candidate.id}`];
      const cardSrc = fastCard || (fastPackFailed ? rawPhotoUrl : TRANSPARENT_1PX);
      return `<img src="${escapeHTML(cardSrc)}" data-fast-key="card:${escapeHTML(candidate.id)}" data-fallback-src="${escapeHTML(rawPhotoUrl)}" alt="${escapeHTML(candidate.name)}" class="pcard-real-img ${isPoster ? 'is-poster-art' : ''}" decoding="async" />`;
    }

    const tone = getClubTone(candidate);
    const { kit, id } = candidate;
    const uid = `${id}_${ctxTag}_${Math.random().toString(36).slice(2, 6)}`;

    let stripes = '';
    if (kit.pattern === 'stripes') {
      stripes = `
        <rect x="36" y="76" width="11" height="90" fill="${kit.secondary}" opacity="0.78" />
        <rect x="59" y="76" width="11" height="90" fill="${kit.secondary}" opacity="0.78" />
        <rect x="82" y="76" width="11" height="90" fill="${kit.secondary}" opacity="0.78" />
      `;
    } else if (kit.pattern === 'hechter') {
      stripes = `
        <rect x="58" y="76" width="14" height="90" fill="${kit.secondary}" opacity="0.85" />
        <rect x="56" y="76" width="1.5" height="90" fill="#ffffff" opacity="0.6" />
        <rect x="72.5" y="76" width="1.5" height="90" fill="#ffffff" opacity="0.6" />
      `;
    } else if (kit.pattern === 'sleeves') {
      stripes = `
        <rect x="10" y="80" width="24" height="72" fill="#ffffff" opacity="0.82" />
        <rect x="96" y="80" width="26" height="72" fill="#ffffff" opacity="0.82" />
      `;
    }

    const bodyPath = 'M48 75 L65 84 L82 75 L112 88 C119 93 123 104 125 162 H15 C17 104 21 93 28 88 L48 75 Z';

    return `
      <svg class="pcard-bust-svg" viewBox="0 0 132 162" fill="none" aria-hidden="true">
        <defs>
          <clipPath id="tc_${uid}">
            <path d="${bodyPath}" />
          </clipPath>
          <linearGradient id="hg_${uid}" x1="65" y1="14" x2="65" y2="78" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4A5662" />
            <stop offset="100%" stop-color="#262E35" />
          </linearGradient>
          <linearGradient id="jg_${uid}" x1="25" y1="74" x2="112" y2="162" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${kit.primary}" stop-opacity="0.92" />
            <stop offset="100%" stop-color="#151A1E" stop-opacity="0.98" />
          </linearGradient>
          <linearGradient id="rl_${uid}" x1="18" y1="16" x2="64" y2="150" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#E2B27A" stop-opacity="0.85" />
            <stop offset="100%" stop-color="#E2B27A" stop-opacity="0.06" />
          </linearGradient>
          <linearGradient id="rr_${uid}" x1="118" y1="16" x2="72" y2="150" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="${tone}" stop-opacity="0.92" />
            <stop offset="100%" stop-color="#30B544" stop-opacity="0.22" />
          </linearGradient>
        </defs>

        <path
          d="M65 16 C53 16 46 25 46 38 C46 47 49 54 53 59 L52 73 L65 80 L78 73 L77 59 C81 54 84 47 84 38 C84 25 77 16 65 16 Z"
          fill="url(#hg_${uid})"
        />
        <g clip-path="url(#tc_${uid})">
          <path d="${bodyPath}" fill="url(#jg_${uid})" />
          ${stripes}
          <path d="M48 75 L65 90 L82 75" stroke="rgba(255,255,255,0.45)" stroke-width="2" fill="none" />
        </g>
        <path
          d="M64 16 C53 16 46 25 46 38 C46 47 49 54 53 59 L51 75 L28 88 C21 93 17 103 15 156"
          stroke="url(#rl_${uid})"
          stroke-width="1.6"
          stroke-linecap="round"
        />
        <path
          d="M66 16 C77 16 84 25 84 38 C84 47 81 54 77 59 L79 75 L112 88 C119 93 123 103 125 156"
          stroke="url(#rr_${uid})"
          stroke-width="1.8"
          stroke-linecap="round"
        />
      </svg>
    `;
  }

  function getCleanPrimaryStat(c) {
    if (c.position === 'FW') {
      return `${c.seasonStats.apps}场 · ${c.seasonStats.goals}球 ${c.seasonStats.assists}助`;
    }
    if (c.position === 'MF') {
      if (c.seasonStats.goals >= 15 || c.seasonStats.assists >= 12) {
        return `${c.seasonStats.apps}场 · ${c.seasonStats.goals}球 ${c.seasonStats.assists}助`;
      }
      return `${c.seasonStats.apps}场 · ${c.seasonStats.extraLabel}${c.seasonStats.extraValue}`;
    }
    return `${c.seasonStats.apps}场 · ${c.seasonStats.extraLabel}${c.seasonStats.extraValue}`;
  }

  /* ==================== 双模块独立页面路由切换 (投票主场 / 四维总榜) ==================== */
  function switchPage(pageName, shouldScrollTop = true) {
    if (!validPages.includes(pageName)) pageName = 'vote';
    state.activePage = pageName;

    try {
      const searchStr = window.location.search || '';
      history.replaceState(null, '', searchStr + '#' + pageName);
    } catch (e) {
      // ignore
    }

    const switchLink = document.getElementById('linkSwitchLayout');
    if (switchLink) {
      const baseHref = switchLink.getAttribute('href').split('?')[0].split('#')[0];
      const searchStr = window.location.search || '';
      switchLink.setAttribute('href', `${baseHref}${searchStr}#${pageName}`);
    }

    document.getElementById('pageVote').classList.toggle('hidden', pageName !== 'vote');
    document.getElementById('pageRank').classList.toggle('hidden', pageName !== 'rank');
    if (pageName === 'rank') {
      renderLeaderboard();
    }

    document.querySelectorAll('#pageNavTabs [data-page]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.page === pageName);
    });

    const votingDock = document.getElementById('votingDock');
    if (votingDock) {
      votingDock.classList.toggle('hidden', pageName !== 'vote');
    }

    if (shouldScrollTop) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  /* ==================== 渲染：赛事顶栏与徽标 ==================== */
  function renderHeaderAndBadges() {
    const isFinale = state.stage === 'finale';

    const btnVoting = document.getElementById('btnStageVoting');
    const btnFinale = document.getElementById('btnStageFinale');
    if (btnVoting) btnVoting.classList.toggle('active', !isFinale);
    if (btnFinale) btnFinale.classList.toggle('active', isFinale);
    document.querySelectorAll('.env-seg .dp-seg-opt').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.env === state.env);
    });

    document.getElementById('statParticipants').textContent = formatNumber(state.participantCount);

    const userChip = document.getElementById('btnUserBindChip');
    if (userChip) {
      userChip.classList.remove('is-bound', 'is-unlogged');
      if (state.dqdUser.isLogged) {
        const displayLabel = state.dqdUser.username
          ? `@${state.dqdUser.username}`
          : `UID:${state.dqdUser.uid}`;
        userChip.textContent = `✓ 已绑定 ${displayLabel}`;
        userChip.classList.add('is-bound');
        userChip.classList.remove('hidden');
      } else if (isConfirmedAppUnlogged() || (!IS_PROD_VIEW && state.env === 'app_guest')) {
        userChip.textContent = '登录懂球帝账号 ›';
        userChip.classList.add('is-unlogged');
        userChip.classList.remove('hidden');
      } else if (DEPLOY_CFG.requireDqdAppLogin || (!IS_PROD_VIEW && state.env === 'wechat')) {
        userChip.textContent = '打开懂球帝APP投票 ›';
        userChip.classList.add('is-unlogged');
        userChip.classList.remove('hidden');
      } else {
        userChip.classList.add('hidden');
      }
    }

    const topShareText = document.getElementById('topShareText');
    if (topShareText) {
      topShareText.textContent = '分享';
    }

    const badgeEl = document.getElementById('navVoteBadge');
    if (badgeEl) {
      if (state.selectedCart.length > 0 && !isFinale) {
        badgeEl.textContent = String(state.selectedCart.length);
        badgeEl.classList.remove('hidden');
      } else {
        badgeEl.classList.add('hidden');
      }
    }

    if (state.leaderboardTab === 'editorial') {
      state.leaderboardTab = 'overall';
    }
  }

  /* ==================== 渲染：模块1【投票主场】 ==================== */
  function resolveHonorTrophyUrl(honorTitle) {
    if (!honorTitle || !DATA.trophyIcons) return '';
    return DATA.trophyIcons[honorTitle] || '';
  }

  function renderCandidateGrid() {
    document.querySelectorAll('#positionFilters .dp-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pos === state.posFilter);
    });

    const enrichedMap = {};
    state.standings.candidates.forEach((c) => {
      enrichedMap[c.id] = c;
    });

    const filtered = DATA.candidates
      .map((raw) => enrichedMap[raw.id])
      .filter((c) => {
        if (state.posFilter === 'FW') return c.position === 'FW';
        if (state.posFilter === 'MID_DEF') return c.position === 'MF' || c.position === 'DF';
        return true;
      });

    const isFinale = state.stage === 'finale';
    const gridEl = document.getElementById('candidateGrid');
    const gridKey = filtered.map((c) => c.id).join(',');

    function computeVoteBtnMeta(c) {
      const inCart = state.selectedCart.includes(c.id);
      const alreadyVoted = state.votedIds.includes(c.id);
      let btnCls = 'dp-vote-btn';
      let btnTxt = '+ 选TA';
      if (isFinale) {
        btnCls += ' closed';
        btnTxt = '已截止';
      } else if (alreadyVoted) {
        btnCls += ' voted';
        btnTxt = '✓ 已投';
      } else if (hasVotedOnce()) {
        btnCls += ' closed';
        btnTxt = '+ 选TA';
      } else if (inCart) {
        btnCls += ' picked';
        btnTxt = '✓ 已选';
      }
      return { inCart, alreadyVoted, btnCls, btnTxt };
    }

    // 若当前网格卡片结构已渲染，仅就地更新票数与按钮状态，绝不重建 DOM 或打断正在加载的 <img>！
    if (gridEl.dataset.gridKey === gridKey && gridEl.children.length === filtered.length) {
      filtered.forEach((c) => {
        const cardEl = gridEl.querySelector(`[data-card-id="${c.id}"]`);
        if (!cardEl) return;
        const { inCart, alreadyVoted, btnCls, btnTxt } = computeVoteBtnMeta(c);
        cardEl.classList.toggle('is-picked', inCart);
        cardEl.classList.toggle('is-voted-today', alreadyVoted);
        const numEl = cardEl.querySelector('.dp-vote-num');
        const nextNumStr = formatNumber(c.metrics.votes);
        if (numEl && numEl.textContent !== nextNumStr) {
          numEl.textContent = nextNumStr;
        }
        const btnEl = cardEl.querySelector('[data-vote-btn]');
        if (btnEl) {
          if (btnEl.className !== btnCls) btnEl.className = btnCls;
          if (btnEl.textContent !== btnTxt) btnEl.textContent = btnTxt;
        }
      });
      return;
    }

    gridEl.dataset.gridKey = gridKey;
    gridEl.innerHTML = filtered
      .map((c) => {
        const { inCart, alreadyVoted, btnCls, btnTxt } = computeVoteBtnMeta(c);
        const tone = getClubTone(c);
        const photoUrl = getPlayerPhotoUrl(c);
        const hasPoster = isPosterPhotoUrl(photoUrl);
        const isLongName = c.name.length >= 7;

        return `
          <article
            class="dp-player-card ${inCart ? 'is-picked' : ''} ${alreadyVoted ? 'is-voted-today' : ''}"
            data-card-id="${c.id}"
            style="--club-aura:${tone}4D; --club-solid:${tone};"
          >
            <div class="dp-pcard-stage ${hasPoster ? 'has-poster-photo' : ''}">
              ${
                hasPoster
                  ? ''
                  : `<div class="dp-pcard-club-pill">
                      <i class="dp-club-dot"></i>
                      <span>${getPosShortCn(c.position)} ·</span>${renderTeamLogosHTML(c.club, 'sm')}
                    </div>
                    <span class="dp-pcard-num-bg din-num">${c.number}</span>`
              }
              <div class="dp-pcard-figure">
                ${renderPlayerBust(c, 'card')}
              </div>
            </div>

            <div class="dp-pcard-body">
              <div class="dp-pcard-title-row">
                <div class="dp-pcard-name-line">
                  <h3 class="dp-pcard-name ${isLongName ? 'is-long-name' : ''}">${escapeHTML(c.name)}</h3>
                </div>
                ${hasPoster ? `<span class="dp-pcard-subclub"><span>${getPosShortCn(c.position)} ·</span>${renderTeamLogosHTML(c.club, 'sm')}</span>` : ''}
              </div>
              <div class="dp-pcard-stat">${escapeHTML(getCleanPrimaryStat(c))}</div>
              <div class="dp-pcard-scores">
                <span class="dp-score-tag">官方均分：<b class="din-num">${c.metrics.officialWeighted.toFixed(2)}</b></span>
                <span class="dp-score-tag">D站球迷均分：<b class="din-num">${c.metrics.dqdTrimmed.toFixed(2)}</b></span>
              </div>
              <button type="button" class="dp-honor-btn" data-honor-btn="${c.id}">
                <span>全年数据及荣誉</span>
                <span class="dp-honor-arrow" aria-hidden="true">›</span>
              </button>
            </div>

            <div class="dp-pcard-foot">
              <div class="dp-vote-count">
                <span class="dp-vote-prefix">他已获得</span>
                <div class="dp-vote-mainline">
                  <span class="dp-vote-num din-num">${formatNumber(c.metrics.votes)}</span>
                  <span class="dp-vote-unit">票</span>
                </div>
              </div>
              <button type="button" class="${btnCls}" data-vote-btn="${c.id}">${btnTxt}</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  /* ==================== 渲染：模块2【四维总榜】(顶部跳转文章评论飘屏 + 40/25/25/10 四维排行) ==================== */
  let lastRenderedDanmakuSig = '';

  function renderDanmaku() {
    const viewport = document.getElementById('danmakuViewport');
    if (!viewport) return;

    const sourceList =
      state.danmaku && state.danmaku.length > 0
        ? state.danmaku
        : [{ id: 'empty_1', user: '', text: '跳转文章评论区火热讨论中，快去留言为球星拉票！', up: 0 }];

    // 仅在抓到新评论或列表实际变化时更新飘屏 DOM，避免定时轮询打断正在平滑滚动的弹幕动画
    const dmSig = sourceList.map((d) => `${d.id}:${d.up}:${d.text}`).join('|');
    if (viewport.dataset.dmSig === dmSig && dmSig === lastRenderedDanmakuSig && viewport.children.length > 0) {
      return;
    }
    lastRenderedDanmakuSig = dmSig;
    viewport.dataset.dmSig = dmSig;

    // 确保每条轨道都有足够气泡循环无缝滚动
    const padded = [...sourceList];
    while (padded.length < 6) {
      padded.push(...sourceList);
    }

    const tracks = [[], [], []];
    padded.forEach((dm, idx) => {
      tracks[idx % 3].push(dm);
    });

    const durations = ['27s', '33s', '24s'];
    const delays = ['-3s', '-13s', '-8s'];

    viewport.innerHTML = tracks
      .map((list, tIdx) => {
        const loopList = [...list, ...list];
        const bubblesHTML = loopList
          .map((dm) => {
            const userHTML = dm.user ? `<span class="dm-user">@${escapeHTML(dm.user)}：</span>` : '';
            const upHTML = dm.up > 0 ? `<span class="dm-up din-num">👍${formatNumber(dm.up)}</span>` : '';
            return `
              <div class="dm-bubble">
                ${userHTML}<span>${escapeHTML(dm.text)}</span>${upHTML}
              </div>
            `;
          })
          .join('');
        return `<div class="dm-track" style="--dm-dur:${durations[tIdx]}; animation-delay:${delays[tIdx]};">${bubblesHTML}</div>`;
      })
      .join('');
  }

  function getSortedByCurrentTab() {
    const list = [...state.standings.candidates];
    const tab = state.leaderboardTab;
    if (tab === 'fan') return list.sort((a, b) => b.sharesPct.fan - a.sharesPct.fan);
    if (tab === 'official') return list.sort((a, b) => b.sharesPct.official - a.sharesPct.official);
    if (tab === 'dqd') return list.sort((a, b) => b.sharesPct.dqd - a.sharesPct.dqd);
    return list;
  }

  function formatTabShare(item) {
    const tab = state.leaderboardTab;
    if (tab === 'fan') return item.sharesPct.fan.toFixed(2) + '%';
    if (tab === 'official') return item.sharesPct.official.toFixed(2) + '%';
    if (tab === 'dqd') return item.sharesPct.dqd.toFixed(2) + '%';
    return item.activeDisplayScore.toFixed(2) + '%';
  }

  function formatTabSubMeta(item) {
    const tab = state.leaderboardTab;
    if (tab === 'fan') return formatWanVotes(item.equivalentVotes.fan);
    if (tab === 'official') return `均分${item.metrics.officialWeighted.toFixed(2)} · 折${formatWanVotes(item.equivalentVotes.official)}`;
    if (tab === 'dqd') return `均分${item.metrics.dqdTrimmed.toFixed(2)} · 折${formatWanVotes(item.equivalentVotes.dqd)}`;
    return `折算 ${formatWanVotes(item.equivalentVotes.activeTotal)}`;
  }

  function renderDeltaHTML() {
    return '';
  }

  function renderTrackHTML(item, maxLeaderValue) {
    const tab = state.leaderboardTab;
    const safeMax = Math.max(maxLeaderValue || 1, 0.01);

    if (tab === 'fan') {
      const pct = Math.min(100, (item.sharesPct.fan / safeMax) * 100);
      return `<div class="dp-st-track"><div class="dp-st-seg fan" style="width:${pct.toFixed(1)}%"></div></div>`;
    }
    if (tab === 'official') {
      const pct = Math.min(100, (item.sharesPct.official / safeMax) * 100);
      return `<div class="dp-st-track"><div class="dp-st-seg off" style="width:${pct.toFixed(1)}%"></div></div>`;
    }
    if (tab === 'dqd') {
      const pct = Math.min(100, (item.sharesPct.dqd / safeMax) * 100);
      return `<div class="dp-st-track"><div class="dp-st-seg dqd" style="width:${pct.toFixed(1)}%"></div></div>`;
    }

    const scale = 100 / safeMax;
    const w1 = item.contributions.fanVote * scale;
    const w2 = item.contributions.officialRating * scale;
    const w3 = item.contributions.dqdRating * scale;
    return `
      <div class="dp-st-track">
        <div class="dp-st-seg fan" style="width:${w1.toFixed(2)}%"></div>
        <div class="dp-st-seg off" style="width:${w2.toFixed(2)}%"></div>
        <div class="dp-st-seg dqd" style="width:${w3.toFixed(2)}%"></div>
      </div>
    `;
  }

  function getTabLeaderMax(sorted) {
    if (!sorted.length) return 1;
    const top = sorted[0];
    const tab = state.leaderboardTab;
    if (tab === 'fan') return top.sharesPct.fan;
    if (tab === 'official') return top.sharesPct.official;
    if (tab === 'dqd') return top.sharesPct.dqd;
    return top.activeDisplayScore;
  }

  /* ==================== 年度官方多维数据模型（按位置定制 7维/9维 + 俱乐部与国家队完全分开） ==================== */
  function getPositionDimensions(candidate) {
    if (candidate.position === 'FW') {
      return [
        { key: 'apps', label: '出场数', short: '出场数', decimals: 0, suffix: '', min: 0, clubCap: 50, ntCap: 18 },
        { key: 'starts', label: '首发数', short: '首发数', decimals: 0, suffix: '', min: 0, clubCap: 48, ntCap: 16 },
        { key: 'goals', label: '进球', short: '进球', decimals: 0, suffix: '', min: 0, clubCap: 42, ntCap: 15 },
        { key: 'assists', label: '助攻', short: '助攻', decimals: 0, suffix: '', min: 0, clubCap: 25, ntCap: 10 },
        { key: 'keyPasses', label: '关键传球', short: '关键传球', decimals: 0, suffix: '', min: 0, clubCap: 155, ntCap: 38 },
        { key: 'xg', label: '预期进球', short: '预期进球', decimals: 2, suffix: '', min: 0, clubCap: 31, ntCap: 11 },
        { key: 'dribblesWon', label: '成功过人', short: '成功过人', decimals: 0, suffix: '', min: 0, clubCap: 205, ntCap: 40 }
      ];
    }
    if (candidate.position === 'MF') {
      return [
        { key: 'apps', label: '出场数', short: '出场数', decimals: 0, suffix: '', min: 0, clubCap: 50, ntCap: 18 },
        { key: 'starts', label: '首发数', short: '首发数', decimals: 0, suffix: '', min: 0, clubCap: 48, ntCap: 16 },
        { key: 'goals', label: '进球', short: '进球', decimals: 0, suffix: '', min: 0, clubCap: 14, ntCap: 9 },
        { key: 'assists', label: '助攻', short: '助攻', decimals: 0, suffix: '', min: 0, clubCap: 14, ntCap: 8 },
        { key: 'keyPasses', label: '关键传球', short: '关键传球', decimals: 0, suffix: '', min: 0, clubCap: 90, ntCap: 30 },
        { key: 'passAccuracy', label: '传球成功率', short: '传球成功率', decimals: 1, suffix: '%', min: 72, clubCap: 95, ntCap: 95 },
        { key: 'tacklesPerGame', label: '场均抢断', short: '场均抢断', decimals: 2, suffix: '', min: 0.4, clubCap: 2.5, ntCap: 2.5 }
      ];
    }
    // DF 后卫 9 维
    return [
      { key: 'apps', label: '出场数', short: '出场数', decimals: 0, suffix: '', min: 0, clubCap: 50, ntCap: 18 },
      { key: 'starts', label: '首发数', short: '首发数', decimals: 0, suffix: '', min: 0, clubCap: 48, ntCap: 16 },
      { key: 'goals', label: '进球', short: '进球', decimals: 0, suffix: '', min: 0, clubCap: 8, ntCap: 3 },
      { key: 'assists', label: '助攻', short: '助攻', decimals: 0, suffix: '', min: 0, clubCap: 5, ntCap: 3 },
      { key: 'passAccuracy', label: '传球成功率', short: '传球成功率', decimals: 1, suffix: '%', min: 75, clubCap: 95, ntCap: 95 },
      { key: 'tacklesPerGame', label: '场均抢断', short: '场均抢断', decimals: 2, suffix: '', min: 0.4, clubCap: 2.7, ntCap: 2.7 },
      { key: 'interceptionsPerGame', label: '场均拦截', short: '场均拦截', decimals: 2, suffix: '', min: 0.3, clubCap: 2.2, ntCap: 2.2 },
      { key: 'clearancesPerGame', label: '场均解围', short: '场均解围', decimals: 2, suffix: '', min: 0.5, clubCap: 3.4, ntCap: 3.4 },
      { key: 'aerialsPerGame', label: '场均争顶', short: '场均争顶', decimals: 2, suffix: '', min: 0.3, clubCap: 2.3, ntCap: 2.3 }
    ];
  }

  function formatMetricVal(val, dim) {
    const num = Number(val || 0);
    return num.toFixed(dim.decimals) + (dim.suffix || '');
  }

  function normalizeDimRatio(val, minVal, capVal) {
    const num = Number(val || 0);
    const span = Math.max(0.0001, capVal - minVal);
    const raw = (num - minVal) / span;
    return Math.max(0.20, Math.min(1.0, 0.20 + 0.80 * Math.max(0, Math.min(1, raw))));
  }

  function buildSingleScopeRadarSVG(candidate, scopeKey) {
    const dims = getPositionDimensions(candidate);
    const split = candidate.annualSplit || { club: {}, nt: {} };
    const isNt = scopeKey === 'nt';
    const dataObj = (isNt ? split.nt : split.club) || {};
    const strokeColor = isNt ? '#1D9FF9' : '#30B544';
    const fillColor = isNt ? 'rgba(29, 159, 249, 0.18)' : 'rgba(48, 181, 68, 0.20)';

    const N = dims.length;
    const cx = 172;
    const cy = 122;
    const maxR = 65;
    const labelR = 80;
    const angles = dims.map((_, i) => -Math.PI / 2 + (2 * Math.PI * i) / N);

    const ringPolygon = (ratio) =>
      angles
        .map((a) => `${(cx + maxR * ratio * Math.cos(a)).toFixed(1)},${(cy + maxR * ratio * Math.sin(a)).toFixed(1)}`)
        .join(' ');

    const ringsSVG = [0.25, 0.50, 0.75, 1.0]
      .map((r) => `<polygon points="${ringPolygon(r)}" fill="none" stroke="var(--dp-radar-grid)" stroke-width="1" />`)
      .join('');

    const axesSVG = angles
      .map(
        (a) =>
          `<line x1="${cx}" y1="${cy}" x2="${(cx + maxR * Math.cos(a)).toFixed(1)}" y2="${(cy + maxR * Math.sin(a)).toFixed(1)}" stroke="var(--dp-radar-grid)" stroke-width="1" />`
      )
      .join('');

    const coords = dims.map((d, i) => {
      const cap = isNt ? d.ntCap : d.clubCap;
      const ratio = normalizeDimRatio(dataObj[d.key], d.min, cap);
      return [cx + maxR * ratio * Math.cos(angles[i]), cy + maxR * ratio * Math.sin(angles[i])];
    });

    const ptsStr = coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const dotsSVG = coords
      .map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.8" fill="${strokeColor}" />`)
      .join('');

    const labelsSVG = dims
      .map((d, i) => {
        const a = angles[i];
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const lx = cx + labelR * cosA;
        let ly = cy + labelR * sinA;
        let anchor = 'middle';
        if (cosA > 0.24) anchor = 'start';
        else if (cosA < -0.24) anchor = 'end';

        if (sinA < -0.85) ly -= 7;
        else if (sinA > 0.82) ly += 5;

        const valStr = formatMetricVal(dataObj[d.key], d);
        return `
          <text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" font-size="10.5" fill="var(--dp-color2)" font-weight="600">
            <tspan x="${lx.toFixed(1)}" dy="0">${escapeHTML(d.short)}</tspan>
            <tspan x="${lx.toFixed(1)}" dy="12.5" font-family="D-DIN Exp, sans-serif" font-size="10.5" fill="${strokeColor}" font-weight="700">${escapeHTML(valStr)}</tspan>
          </text>
        `;
      })
      .join('');

    const scopeCn = isNt ? '国家队' : '俱乐部';
    return `
      <svg class="dp-hm-radar-svg" viewBox="0 0 344 238" aria-label="${escapeHTML(candidate.name)}2026${scopeCn}多维数据图">
        ${ringsSVG}
        ${axesSVG}
        <polygon points="${ptsStr}" fill="${fillColor}" stroke="${strokeColor}" stroke-width="2.2" />
        ${dotsSVG}
        ${labelsSVG}
      </svg>
    `;
  }

  function renderSingleScopeStatsHTML(candidate, scopeKey) {
    const dims = getPositionDimensions(candidate);
    const split = candidate.annualSplit || { club: {}, nt: {} };
    const isNt = scopeKey === 'nt';
    const dataObj = (isNt ? split.nt : split.club) || {};
    const ah = candidate.annualHonors || {};
    const clubTeamLabel = ((ah.teamLabel || '').split('/')[0] || '').trim() || candidate.club;
    const teamName = isNt ? candidate.nation : clubTeamLabel;
    const periodLabel = isNt ? '2026国家队赛事独立统计' : '2026俱乐部赛事独立统计';
    const isSevenDims = dims.length === 7;

    const cellsHTML = dims
      .map((d, idx) => {
        const valStr = formatMetricVal(dataObj[d.key], d);
        const spanCls = isSevenDims && idx < 4 ? 'span-3' : 'span-4';
        return `
          <div class="dp-hm-stat-cell ${spanCls}">
            <strong class="dp-hm-stat-val din-num">${escapeHTML(valStr)}</strong>
            <span class="dp-hm-stat-lbl">${escapeHTML(d.label)}</span>
          </div>
        `;
      })
      .join('');

    return `
      <div class="dp-hm-scope-meta">
        <span class="dp-hm-team-pill ${isNt ? 'nt' : 'club'}" aria-label="${escapeHTML(teamName)}">
          ${renderTeamLogosHTML(teamName, 'pill')}
        </span>
        <span class="dp-hm-period">${periodLabel}</span>
      </div>

      <div class="dp-hm-radar-box">
        ${buildSingleScopeRadarSVG(candidate, scopeKey)}
      </div>

      <div class="dp-hm-stat-grid ${isNt ? 'is-nt' : 'is-club'}">
        ${cellsHTML}
      </div>
    `;
  }

  function renderLeaderboard() {
    document.querySelectorAll('#leaderboardTabs .dp-seg-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.leaderboardTab);
    });

    const sorted = getSortedByCurrentTab();
    const maxLeaderVal = getTabLeaderMax(sorted);
    const podiumEl = document.getElementById('podiumContainer');
    const podiumExpandEl = document.getElementById('podiumExpandHost');
    const listEl = document.getElementById('rankListContainer');
    const legendEl = document.getElementById('stackedLegend');

    legendEl.classList.toggle('hidden', state.leaderboardTab !== 'overall');

    const lbSig = `${state.leaderboardTab}|${state.stage}|${state.votedIds.join(',')}|${sorted
      .map((i) => `${i.id}:${i.metrics.votes}:${i.activeDisplayScore.toFixed(3)}`)
      .join('|')}`;
    if (podiumEl.dataset.lbSig === lbSig) {
      return;
    }
    podiumEl.dataset.lbSig = lbSig;

    const podiumOrder = [
      { item: sorted[1], place: 2, badge: 'NO.2' },
      { item: sorted[0], place: 1, badge: state.stage === 'finale' && state.leaderboardTab === 'overall' ? '👑 MVP' : 'NO.1' },
      { item: sorted[2], place: 3, badge: 'NO.3' }
    ];

    podiumEl.innerHTML = podiumOrder
      .map(({ item, place, badge }) => {
        const tone = getClubTone(item);
        const isVoted = state.votedIds.includes(item.id);
        return `
          <div class="dp-pod-card place-${place}" style="--club-aura:${tone}66;">
            <div class="dp-pod-top-badges">
              <span class="dp-pod-badge">${badge}</span>
              ${isVoted ? '<em class="dp-voted-mini">✓已投</em>' : ''}
            </div>
            <div class="dp-pod-ava">${renderPlayerBust(item, 'pod')}</div>
            <div class="dp-pod-name">${escapeHTML(item.name)}</div>
            <div class="dp-pod-score din-num">${formatTabShare(item)}</div>
            <div class="dp-pod-sub din-num">${escapeHTML(formatTabSubMeta(item))}</div>
          </div>
        `;
      })
      .join('');

    if (podiumExpandEl) {
      podiumExpandEl.innerHTML = '';
    }

    listEl.innerHTML = sorted
      .slice(3)
      .map((item, idx) => {
        const rankStr = String(idx + 4).padStart(2, '0');
        const tone = getClubTone(item);
        const isVoted = state.votedIds.includes(item.id);
        return `
          <div class="dp-st-item">
            <div class="dp-st-row" style="--club-aura:${tone}66;">
              <div class="dp-st-row-main">
                <div class="dp-st-rank din-num">${rankStr}</div>
                <div class="dp-st-ava">${renderPlayerBust(item, 'list')}</div>
                <div class="dp-st-mid">
                  <div class="dp-st-top">
                    <div class="dp-st-who">
                      <span class="dp-st-name">${escapeHTML(item.name)}</span>
                      ${isVoted ? '<em class="dp-voted-mini">✓已投</em>' : ''}
                      <span class="dp-st-club">${renderTeamLogosHTML(item.club, 'sm')}</span>
                      ${renderDeltaHTML(item)}
                    </div>
                    <div class="dp-st-pts-wrap">
                      <span class="dp-st-pts din-num">${formatTabShare(item)}</span>
                      <span class="dp-st-sub din-num">${escapeHTML(formatTabSubMeta(item))}</span>
                    </div>
                  </div>
                  ${renderTrackHTML(item, maxLeaderVal)}
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* ==================== 渲染：选票提交底栏 (每账号固定 3 个选票槽位) ==================== */
  function renderFloatingDock() {
    const slotsEl = document.getElementById('dockSlots');
    const submitBtn = document.getElementById('btnSubmitBallot');
    const mainTxt = document.getElementById('submitMainText');

    const mapById = {};
    state.standings.candidates.forEach((c) => {
      mapById[c.id] = c;
    });

    const getSlotLabel = (player) => (player.id === 'kane' ? '哈里-凯恩' : player.name.split('-').pop());
    const slotsHTML = [];
    const votedOnce = hasVotedOnce();
    for (let i = 0; i < MAX_ACCOUNT_VOTES; i++) {
      if (votedOnce) {
        if (i < state.votedIds.length) {
          const p = mapById[state.votedIds[i]];
          slotsHTML.push(`
            <div class="dp-slot voted" title="已投：${escapeHTML(p.name)}">
              <span class="dp-slot-num din-num">✓#${p.number}</span>
              <span class="dp-slot-nm">${escapeHTML(getSlotLabel(p))}</span>
            </div>
          `);
        } else {
          slotsHTML.push(`<div class="dp-slot"><span>—</span></div>`);
        }
      } else if (i < state.selectedCart.length) {
        const p = mapById[state.selectedCart[i]];
        slotsHTML.push(`
          <button type="button" class="dp-slot filled" data-remove-id="${p.id}" title="移出">
            <span class="dp-slot-rm">×</span>
            <span class="dp-slot-num din-num">#${p.number}</span>
            <span class="dp-slot-nm">${escapeHTML(getSlotLabel(p))}</span>
          </button>
        `);
      } else {
        slotsHTML.push(`<div class="dp-slot"><span>选票${i + 1}</span></div>`);
      }
    }
    slotsEl.innerHTML = slotsHTML.join('');

    const isFinale = state.stage === 'finale';
    submitBtn.classList.remove('poster-mode');

    if (isFinale) {
      submitBtn.disabled = false;
      submitBtn.classList.add('poster-mode');
      mainTxt.textContent = '查看MVP加冕海报';
      return;
    }

    if (votedOnce) {
      submitBtn.disabled = false;
      submitBtn.classList.add('poster-mode');
      mainTxt.textContent = '已投票 · 查看海报';
      return;
    }

    if (state.selectedCart.length > 0) {
      submitBtn.disabled = false;
      mainTxt.textContent = `确认投票 (${state.selectedCart.length}/${MAX_ACCOUNT_VOTES})`;
    } else {
      submitBtn.disabled = true;
      mainTxt.textContent = '请选择球员';
    }
  }

  function renderAll() {
    applyTheme();
    recomputeStandings();
    renderHeaderAndBadges();
    renderCandidateGrid();
    renderDanmaku();
    if (state.activePage === 'rank') {
      renderLeaderboard();
    }
    renderFloatingDock();
    switchPage(state.activePage, false);
  }

  /* ==================== 投票与分享动作 ==================== */
  function togglePickCandidate(candidateId) {
    if (state.stage === 'finale') {
      showToast('投票已截止，请前往【实时榜单】查看最终排名');
      return;
    }

    if (hasVotedOnce()) {
      showToast('每个懂球帝账号限投一次，你已完成投票');
      return;
    }

    const idx = state.selectedCart.indexOf(candidateId);
    if (idx !== -1) {
      state.selectedCart.splice(idx, 1);
      renderHeaderAndBadges();
      renderCandidateGrid();
      renderFloatingDock();
      return;
    }

    if (state.selectedCart.length >= MAX_ACCOUNT_VOTES) {
      showToast('每次最多投给三名球员');
      return;
    }

    state.selectedCart.push(candidateId);
    renderHeaderAndBadges();
    renderCandidateGrid();
    renderFloatingDock();
  }

  function openDefaultPoster() {
    if (state.stage === 'finale') {
      openPosterModal([state.standings.candidates[0].id], 'finale');
      return;
    }
    // 方式① + 方式B：已投票用户展示自己的 1~3 张选票同框海报；尚未完成投票的用户展示无偏向的活动通用邀请海报
    if (state.votedIds.length > 0) {
      openPosterModal(state.votedIds, 'ballot');
    } else {
      openPosterModal([], 'invite');
    }
  }

  function handleBallotSubmitClick() {
    if (state.stage === 'finale') {
      openPosterModal([state.standings.candidates[0].id], 'finale');
      return;
    }
    if (hasVotedOnce()) {
      openPosterModal(state.votedIds, 'ballot');
      return;
    }
    if (state.selectedCart.length === 0) return;

    // 1. 真实懂球帝客户端内且 JSBridge 明确确认未登录时，唤起客户端原生登录协议完成绑定
    if (isConfirmedAppUnlogged() && !state.dqdAuth.authorization) {
      triggerNativeDqdLogin(true);
      return;
    }

    // 2. 若开启了正式上线强校验 (requireDqdAppLogin: true)，端外浏览器引导一键唤起懂球帝 APP 并保留已选球员
    if (DEPLOY_CFG.requireDqdAppLogin && !state.dqdUser.isLogged && !hasNativeDqdContainer()) {
      openEnvInterceptModal('wechat');
      return;
    }

    if (!IS_PROD_VIEW && state.env === 'wechat') {
      openEnvInterceptModal('wechat');
      return;
    }
    if (!IS_PROD_VIEW && state.env === 'app_guest' && !state.dqdUser.isLogged) {
      openEnvInterceptModal('app_guest');
      return;
    }

    commitBallotSubmission();
  }

  async function commitBallotSubmission() {
    const submittedIds = [...state.selectedCart];
    if (!submittedIds.length) return;

    const submitBtn = document.getElementById('btnSubmitBallot');
    if (submitBtn) submitBtn.disabled = true;

    // 1. 优先写入免费云端轻量票库 (Supabase PostgREST 实名绑定直写，免公司后端)
    if (window.MVP_CLOUD && typeof window.MVP_CLOUD.isConfigured === 'function' && window.MVP_CLOUD.isConfigured()) {
      try {
        const res = await window.MVP_CLOUD.submitBallot({
          voterKey: getCurrentVoterKey(),
          dqdUid: state.dqdUser.uid,
          dqdUsername: state.dqdUser.username,
          picks: submittedIds,
          deviceId: PREVIEW_CLIENT_ID
        });
        if (res && res.ok) {
          state.selectedCart = [];
          if (res.data) {
            applyServerVotePayload(res.data);
          } else {
            submittedIds.forEach((id) => {
              state.votesById[id] = (state.votesById[id] || 0) + 1;
              if (!state.votedIds.includes(id)) state.votedIds.push(id);
            });
            if (!state.myReviewerNo) {
              state.participantCount += 1;
              state.myReviewerNo = state.participantCount;
            }
            persistState();
            renderAll();
          }
          const whoTag = state.dqdUser.username ? `（@${state.dqdUser.username}）` : '';
          showToast(`投票成功${whoTag}，选票已实时计入票库！`);
          openPosterModal(state.votedIds.length ? state.votedIds : submittedIds, 'ballot');
          return;
        }
        if (res && res.duplicate) {
          state.selectedCart = [];
          if (res.data) {
            applyServerVotePayload(res.data);
          }
          if (submitBtn) submitBtn.disabled = false;
          showToast(res.message || '每个懂球帝账号限投一次，你的账号已完成投票');
          return;
        }
        if (res && !res.notConfigured) {
          if (submitBtn) submitBtn.disabled = false;
          showToast(res.message || '云端选票提交异常，请稍后重试');
          syncVoteStateFromServer();
          return;
        }
      } catch (err) {
        if (submitBtn) submitBtn.disabled = false;
        showToast('网络连接波动，请稍后重试提交');
        return;
      }
    }

    // 2. 本地 Python server.py 预览接口兜底（支持隧道轮换 0 延迟自动纠偏重试）
    if (window.location.protocol !== 'file:') {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const resp = await fetch(resolveApiUrl('/api/vote'), {
            method: 'POST',
            headers: buildVoteApiHeaders(),
            body: JSON.stringify({
              candidate_ids: submittedIds,
              dqd_uid: state.dqdUser.uid,
              dqd_username: state.dqdUser.username
            })
          });
          const json = await resp.json().catch(() => null);
          if (resp.ok && json && json.code === 0 && json.data) {
            state.selectedCart = [];
            applyServerVotePayload(json.data);
            showToast(`投票成功，已写入实时票池（+${submittedIds.length}票）`);
            openPosterModal(state.votedIds.length ? state.votedIds : submittedIds, 'ballot');
            return;
          }
          if (json && json.message) {
            if (submitBtn) submitBtn.disabled = false;
            showToast(json.message);
            syncVoteStateFromServer();
            return;
          }
          break;
        } catch (err) {
          if (attempt === 0) {
            await refreshLiveApiBaseFromRepo(true);
          }
        }
      }
    }

    submittedIds.forEach((id) => {
      state.votesById[id] = (state.votesById[id] || 0) + 1;
      if (!state.votedIds.includes(id)) state.votedIds.push(id);
    });

    if (!state.myReviewerNo) {
      state.participantCount += 1;
      state.myReviewerNo = state.participantCount;
    }

    state.selectedCart = [];
    persistState();
    renderAll();

    showToast(`投票成功，已为 ${submittedIds.length} 位球星计入实时选票`);
    openPosterModal(state.votedIds, 'ballot');
  }

  /* ==================== 规范弹窗模块 (规则 / 四维投票比例雷达卡 / 实名选票 / 海报) ==================== */
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalSheet = document.getElementById('modalSheet');
  const modalBody = document.getElementById('modalBody');

  function openModal(html, opts = {}) {
    if (modalSheet) {
      modalSheet.classList.toggle('is-pure-image', Boolean(opts && opts.pureImage));
    }
    modalBody.innerHTML = html;
    modalBackdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    modalBackdrop.classList.add('hidden');
    if (modalSheet) {
      modalSheet.classList.remove('is-pure-image');
    }
    modalBody.innerHTML = '';
    document.body.style.overflow = '';
  }

  function openPlayerHonorsModal(candidateId) {
    const c =
      state.standings.candidates.find((item) => item.id === candidateId) ||
      DATA.candidates.find((item) => item.id === candidateId);
    if (!c || !c.annualHonors) return;

    const ah = c.annualHonors;
    const tone = getClubTone(c);
    const isChampItem = (title) => title.includes('冠军') && !title.includes('亚军');

    // 确保集体荣誉中所有冠军项一律排在最前（保持原有相对顺序）
    const sortedTeam = [
      ...(ah.team || []).filter((item) => isChampItem(item)),
      ...(ah.team || []).filter((item) => !isChampItem(item))
    ];

    const renderHonorRows = (items, sectionType) =>
      (items || [])
        .map((item) => {
          const trophyUrl = resolveHonorTrophyUrl(item);
          const isChamp = sectionType === 'team' && isChampItem(item);
          const rowCls = isChamp ? 'is-champ' : sectionType === 'personal' ? 'is-personal' : '';
          const trophySlotHTML = trophyUrl
            ? `<span class="dp-hm-trophy-slot has-trophy"><img src="${escapeHTML(trophyUrl)}" alt="${escapeHTML(item)}" class="dp-hm-trophy-img" /></span>`
            : '';
          return `
            <div class="dp-hm-row ${rowCls}">
              <span class="dp-hm-label">${escapeHTML(item)}</span>
              ${trophySlotHTML}
            </div>
          `;
        })
        .join('');

    openModal(`
      <div class="dp-honors-modal-head" style="--club-aura:${tone}66;">
        <div class="dp-hm-ava">${renderPlayerBust(c, 'pod')}</div>
        <div class="dp-hm-who">
          <div class="dp-hm-title">
            <span>${escapeHTML(c.name)}</span>
            <span class="dp-hm-num din-num">#${c.number}</span>
          </div>
          <div class="dp-hm-sub"><span>${getPosShortCn(c.position)} ·</span>${renderTeamLogosHTML(ah.teamLabel, 'md')}</div>
        </div>
      </div>

      <div class="dp-hm-tabs" id="hmTabBar" role="tablist" aria-label="全年数据及荣誉切换">
        <button type="button" class="dp-hm-tab active" data-hm-tab="club" role="tab" aria-selected="true">俱乐部数据</button>
        <button type="button" class="dp-hm-tab" data-hm-tab="nt" role="tab" aria-selected="false">国家队数据</button>
        <button type="button" class="dp-hm-tab" data-hm-tab="honors" role="tab" aria-selected="false">全年荣誉</button>
      </div>

      <div class="dp-hm-pane" data-hm-pane="club">
        ${renderSingleScopeStatsHTML(c, 'club')}
      </div>

      <div class="dp-hm-pane hidden" data-hm-pane="nt">
        ${renderSingleScopeStatsHTML(c, 'nt')}
      </div>

      <div class="dp-hm-pane hidden" data-hm-pane="honors">
        <div class="dp-hm-sec">
          <div class="dp-hm-sec-title"><i class="dp-hm-bar gold"></i><span>${escapeHTML(ah.teamTitle)}</span></div>
          <div class="dp-hm-list">
            ${renderHonorRows(sortedTeam, 'team')}
          </div>
        </div>

        <div class="dp-hm-sec">
          <div class="dp-hm-sec-title"><i class="dp-hm-bar green"></i><span>个人荣誉</span></div>
          <div class="dp-hm-list">
            ${renderHonorRows(ah.personal, 'personal')}
          </div>
        </div>
      </div>
    `);

    const tabBar = document.getElementById('hmTabBar');
    if (tabBar) {
      tabBar.addEventListener('click', (e) => {
        const tabBtn = e.target.closest('[data-hm-tab]');
        if (!tabBtn) return;
        const targetTab = tabBtn.dataset.hmTab;
        tabBar.querySelectorAll('[data-hm-tab]').forEach((b) => {
          const active = b.dataset.hmTab === targetTab;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        modalBody.querySelectorAll('[data-hm-pane]').forEach((pane) => {
          pane.classList.toggle('hidden', pane.dataset.hmPane !== targetTab);
        });
      });
    }
  }

  function openPlayerCardPreviewModal(candidateId) {
    const c =
      state.standings.candidates.find((item) => item.id === candidateId) ||
      DATA.candidates.find((item) => item.id === candidateId);
    if (!c) return;

    const readyHdUrl = hdCardReadyMap.get(c.id);
    const instantSrc = readyHdUrl || getPlayerPhotoUrl(c) || getPlayerHdPhotoUrl(c);
    openModal(
      `<img id="playerCardHdImg" class="pcard-hd-pure-img" data-preview-id="${escapeHTML(c.id)}" src="${escapeHTML(instantSrc)}" alt="${escapeHTML(c.name)}" />`,
      { pureImage: true }
    );

    if (!readyHdUrl) {
      preloadPlayerHdCard(c.id).then((loadedHdUrl) => {
        if (!loadedHdUrl) return;
        const imgEl = document.getElementById('playerCardHdImg');
        if (imgEl && imgEl.dataset.previewId === c.id && imgEl.src !== loadedHdUrl) {
          imgEl.src = loadedHdUrl;
        }
      });
    }
  }

  function openRulesModal() {
    const dcfg = state.dynamicConfig || {};
    const ruleSub = (dcfg.ruleSubtitle && dcfg.ruleSubtitle.trim()) || '统计周期 2026.01.01 - 2026.12.15';
    const ruleNote =
      (dcfg.ruleVoteNote && dcfg.ruleVoteNote.trim()) || '每个懂球帝账号限投一次，每次最多投给三名球员。';

    openModal(`
      <h3 class="modal-title">2026年度MVP评选规则</h3>
      <p class="modal-subtitle">${escapeHTML(ruleSub)}</p>

      <div class="rule-block">
        <h4>一、 三维投票比例权重</h4>
        <div class="math-box">总得票率 = 50%球迷票 + 25%官方均分 + 25%D站球迷均分</div>
        <ul class="rule-list">
          <li>• <strong>球迷票数 (50%)</strong>：候选人 H5 得票占 10 人总票数比例。</li>
          <li>• <strong>官方均分 (25%)</strong>：全年俱乐部+国家队赛事与出场时间加权均分折算票比。</li>
          <li>• <strong>D站球迷均分 (25%)</strong>：全年出场比赛 D站赛后评分 10% 去极值均分折算票比。</li>
        </ul>
      </div>

      <div class="rule-block" style="margin-bottom:0;">
        <h4>二、 投票说明</h4>
        <p style="font-size:12px;color:var(--dp-color4);line-height:18px;">
          ${escapeHTML(ruleNote)}
        </p>
      </div>
    `);
  }

  function openEnvInterceptModal(envType) {
    const isRealStrict = Boolean(DEPLOY_CFG.requireDqdAppLogin || IS_PROD_VIEW);
    if (envType === 'wechat') {
      const btnLbl = isRealStrict ? '打开懂球帝 APP 绑定账号投票' : '模拟唤起 APP 并提交选票';
      openModal(`
        <h3 class="modal-title">请在懂球帝 APP 内完成投票</h3>
        <p class="modal-subtitle">每个懂球帝账号限投一次，每次最多投给三名球员</p>
        <div class="rule-block">
          <p style="font-size:13px;color:var(--dp-color4);line-height:20px;">
            为确保选票与真实懂球帝账号唯一绑定，点击下方按钮将唤起懂球帝客户端，自动登录并带入你已选的球员。
          </p>
        </div>
        <button type="button" class="modal-primary-btn" id="btnWakeAppNow">${btnLbl}</button>
      `);
      document.getElementById('btnWakeAppNow').addEventListener('click', () => {
        if (isRealStrict) {
          window.location.href = buildWakeDqdAppUrl();
          return;
        }
        state.env = 'app_logged';
        closeModal();
        commitBallotSubmission();
      });
    } else {
      const btnLbl = hasNativeDqdContainer() ? '立即唤起懂球帝登录' : '模拟登录并提交选票';
      openModal(`
        <h3 class="modal-title">懂球帝账号登录绑定</h3>
        <p class="modal-subtitle">每个懂球帝账号限投一次，每次最多投给三名球员</p>
        <div class="rule-block">
          <p style="font-size:13px;color:var(--dp-color4);line-height:20px;">
            登录后将自动绑定你的懂球帝 UID 与昵称并完成本次选票计入。
          </p>
        </div>
        <button type="button" class="modal-primary-btn" id="btnSimLoginNow">${btnLbl}</button>
      `);
      document.getElementById('btnSimLoginNow').addEventListener('click', () => {
        if (hasNativeDqdContainer()) {
          closeModal();
          triggerNativeDqdLogin(true);
          return;
        }
        state.env = 'app_logged';
        closeModal();
        commitBallotSubmission();
      });
    }
  }

  /* ==================== 分享海报生成 (方式① 未投通用邀请海报 + 方式B 已投 1~3 张球星卡同框海报) ==================== */
  const posterImageCache = new Map();

  function loadPosterImage(src) {
    if (!src) return Promise.resolve(null);
    const resolved = resolveAssetUrl(src);
    if (posterImageCache.has(resolved)) return posterImageCache.get(resolved);
    const p = new Promise((resolve) => {
      const img = new Image();
      if (/^https?:\/\//i.test(resolved) && !resolved.startsWith(window.location.origin)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = resolved;
    });
    posterImageCache.set(resolved, p);
    return p;
  }

  function drawClippedPosterImg(ctx, img, x, y, w, h, r, borderHex = '#E2B27A', borderWidth = 2) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fillStyle = '#1D2328';
    ctx.fill();
    if (img) {
      ctx.clip();
      ctx.drawImage(img, x, y, w, h);
    }
    ctx.restore();
    if (borderHex && borderWidth > 0) {
      ctx.strokeStyle = borderHex;
      ctx.lineWidth = borderWidth;
      roundRectStroke(ctx, x, y, w, h, r);
    }
  }

  async function openPosterModal(candidateIds, explicitMode) {
    const isFinale = state.stage === 'finale' || explicitMode === 'finale';
    const mode = isFinale
      ? 'finale'
      : explicitMode === 'invite' || (!candidateIds || candidateIds.length === 0)
      ? 'invite'
      : 'ballot';

    const allPicked =
      mode === 'invite'
        ? []
        : (candidateIds && candidateIds.length ? candidateIds : [state.standings.candidates[0].id])
            .map((id) => state.standings.candidates.find((c) => c.id === id))
            .filter(Boolean)
            .slice(0, 3);

    const reviewerNo = state.myReviewerNo || state.participantCount;

    const modalTitle =
      mode === 'invite'
        ? '2026年度MVP全民评选邀请海报'
        : isFinale
        ? '2026年度MVP荣耀加冕海报'
        : `我的2026年度MVP选票海报（已选${allPicked.length}人）`;

    const modalSub =
      mode === 'invite'
        ? '尚未投票展示全明星邀请海报，完成投票后自动生成你的专属选票海报'
        : '长按海报可直接存至相册，或点击下方按钮分享投票链接';

    const btnText = '分享投票链接';

    openModal(`
      <h3 class="modal-title">${escapeHTML(modalTitle)}</h3>
      <p class="modal-subtitle">${escapeHTML(modalSub)}</p>
      <div class="poster-preview-wrap">
        <canvas id="mvpPosterCanvas" class="poster-canvas" width="720" height="1040"></canvas>
        <img id="mvpPosterImg" class="poster-canvas hidden" alt="2026年度MVP分享海报" />
        <button type="button" class="modal-primary-btn" id="btnDownloadPoster">${escapeHTML(btnText)}</button>
      </div>
    `);

    const canvas = document.getElementById('mvpPosterCanvas');
    const posterImg = document.getElementById('mvpPosterImg');
    await drawPosterCanvas(canvas, { mode, allPicked, reviewerNo, isFinale });

    try {
      if (canvas && canvas.isConnected) {
        const posterDataUrl = canvas.toDataURL('image/png');
        if (posterImg && posterDataUrl) {
          posterImg.src = posterDataUrl;
          posterImg.classList.remove('hidden');
          canvas.classList.add('hidden');
        }
      }
    } catch (e) {
      // keep canvas visible as fallback
    }

    const dlBtn = document.getElementById('btnDownloadPoster');
    if (dlBtn) {
      dlBtn.addEventListener('click', async () => {
        let shareUrl = window.location.href.split('#')[0];
        try {
          const u = new URL(window.location.href);
          u.pathname = u.pathname.replace(/\/(index|bottom-nav)\.html$/, '/mvp.html');
          u.hash = '';
          shareUrl = u.toString();
        } catch (_) {}

        const shareTitle = '2026赛季懂球帝足坛年度MVP评选';
        const shareDesc =
          mode !== 'invite' && allPicked.length > 0 && !isFinale
            ? `我已投给 ${allPicked.map((p) => p.name).join('、')}，快来懂球帝投出你的年度MVP！`
            : '10大足坛巨星巅峰竞逐，快来懂球帝投出你的年度MVP！';
        const copyPayload = `${shareTitle}｜${shareDesc} ${shareUrl}`;

        async function copyShareText(text) {
          if (navigator.clipboard && window.isSecureContext) {
            try {
              await navigator.clipboard.writeText(text);
              return true;
            } catch (_) {}
          }
          try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', 'readonly');
            ta.style.position = 'fixed';
            ta.style.top = '-9999px';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            ta.setSelectionRange(0, text.length);
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            return ok;
          } catch (_) {
            return false;
          }
        }

        // 1. 懂球帝 App 端内优先唤起客户端原生分享面板，并同步写入剪贴板兜底
        if (
          IS_IN_DQD_APP &&
          window.WebViewJavascriptBridge &&
          typeof window.WebViewJavascriptBridge.callHandler === 'function'
        ) {
          copyShareText(copyPayload);
          try {
            const iconUrl = new URL(resolveAssetUrl('./assets/brand/dqd-icon.png'), shareUrl).toString();
            window.WebViewJavascriptBridge.callHandler('share', {
              title: shareTitle,
              content: shareDesc,
              url: shareUrl,
              image_url: iconUrl
            });
            return;
          } catch (_) {}
        }

        // 2. 移动端系统浏览器支持 Web Share API 时直接拉起原生链接分享面板
        if (IS_MOBILE_TOUCH && typeof navigator.share === 'function') {
          try {
            await navigator.share({
              title: shareTitle,
              text: shareDesc,
              url: shareUrl
            });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }

        // 3. 通用剪贴板一键复制投票链接（兼容 HTTP 局域网与桌面浏览器）
        const copied = await copyShareText(copyPayload);
        showToast(copied ? '投票链接已复制，快去分享给好友吧' : `请复制投票链接分享：${shareUrl}`);
      });
    }
  }

  async function drawPosterCanvas(canvas, { mode, allPicked, reviewerNo, isFinale }) {
    if (!canvas) return;
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready.catch(() => {});
    }

    // 预加载所需全部图片（官方Logo + 1~3张已选卡 或 10张全明星卡）
    const enrichedMap = {};
    state.standings.candidates.forEach((c) => {
      enrichedMap[c.id] = c;
    });
    const tenCandidates = DATA.candidates.map((raw) => enrichedMap[raw.id] || raw);
    const targetPlayers = mode === 'invite' ? tenCandidates : allPicked;

    const clubCrestSrcFor = (p) => {
      const entry = resolveTeamLogoEntry(p.club);
      return getTeamLogoBestSrc(entry);
    };
    const brandSrc =
      (window.__MVP_FAST_IMGS && window.__MVP_FAST_IMGS.logo_white) ||
      resolveAssetUrl('./assets/brand/dqd-logo-white.png');
    const [brandImg, ...loadedAssets] = await Promise.all([
      loadPosterImage(brandSrc),
      ...targetPlayers.map((p) => loadPosterImage(getPlayerPhotoUrl(p))),
      ...targetPlayers.map((p) => loadPosterImage(clubCrestSrcFor(p)))
    ]);
    const playerImgs = loadedAssets.slice(0, targetPlayers.length);
    const clubImgs = loadedAssets.slice(targetPlayers.length);

    function drawPosAndClubCrest(ctx2d, posText, clubImg, fallbackClub, suffixText, centerX, baselineY, fontSize, iconH) {
      ctx2d.save();
      ctx2d.fillStyle = '#929CAD';
      ctx2d.font = `${fontSize >= 18 ? 500 : 400} ${fontSize}px "PingFang SC", sans-serif`;
      const prefix = `${posText} · `;
      const suffix = suffixText || '';
      const prefixW = ctx2d.measureText(prefix).width;
      const suffixW = suffix ? ctx2d.measureText(suffix).width : 0;
      let badgeW = 0;
      if (clubImg && clubImg.naturalWidth && clubImg.naturalHeight) {
        badgeW = iconH * (clubImg.naturalWidth / clubImg.naturalHeight);
      } else if (clubImg) {
        badgeW = iconH;
      } else {
        badgeW = ctx2d.measureText(fallbackClub || '').width;
      }
      const gapAfterBadge = suffix ? 4 : 0;
      const totalW = prefixW + badgeW + gapAfterBadge + suffixW;
      let curX = centerX - totalW / 2;
      ctx2d.textAlign = 'left';
      ctx2d.fillText(prefix, curX, baselineY);
      curX += prefixW;
      if (clubImg) {
        const iconY = baselineY - iconH * 0.80;
        ctx2d.drawImage(clubImg, curX, iconY, badgeW, iconH);
      } else if (fallbackClub) {
        ctx2d.fillText(fallbackClub, curX, baselineY);
      }
      curX += badgeW + gapAfterBadge;
      if (suffix) {
        ctx2d.fillText(suffix, curX, baselineY);
      }
      ctx2d.restore();
    }
    // 防止用户快速关闭弹窗后空绘
    if (!canvas.isConnected) return;

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    // 1. 沉浸深色球场背景 + 顶部品牌绿聚光 + 内边框
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1D2328');
    bg.addColorStop(0.55, '#161B1F');
    bg.addColorStop(1, '#111518');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const topGlow = ctx.createRadialGradient(W * 0.5, 90, 20, W * 0.5, 90, 340);
    topGlow.addColorStop(0, 'rgba(48, 181, 68, 0.22)');
    topGlow.addColorStop(1, 'rgba(48, 181, 68, 0)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, W, 420);

    ctx.strokeStyle = '#2B353D';
    ctx.lineWidth = 2;
    roundRectStroke(ctx, 26, 26, W - 52, H - 52, 16);

    // 2. 顶部官方懂球帝横版绿标白字组合 (遵循规范 §01 & §05)
    const logoH = 38;
    const logoW = Math.round(logoH * (423 / 108)); // 149px
    const logoX = 172;
    const logoY = 56;
    if (brandImg) {
      ctx.drawImage(brandImg, logoX, logoY, logoW, logoH);
    }
    const sepX = logoX + logoW + 19; // 0.5H
    ctx.fillStyle = 'rgba(255, 255, 255, 0.40)';
    ctx.fillRect(sepX, logoY + 4, 1.5, Math.round(logoH * 0.8)); // 0.8H
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px "Source Han Sans SC", "PingFang SC", sans-serif';
    ctx.fillText('2026年度评选', sepX + 19, logoY + 27);

    // 主标题（2026 用 D-DIN Exp Bold 品牌绿，足坛年度MVP 用重黑体白字）
    const yearStr = '2026';
    const titleStr = '足坛年度MVP';
    ctx.font = '700 50px "D-DIN Exp", sans-serif';
    const yearW = ctx.measureText(yearStr).width;
    ctx.font = '800 46px "Source Han Sans SC", "PingFang SC", sans-serif';
    const titleW = ctx.measureText(titleStr).width;
    const titleGap = 12;
    const titleStartX = (W - (yearW + titleGap + titleW)) / 2;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#30B544';
    ctx.font = '700 50px "D-DIN Exp", sans-serif';
    ctx.fillText(yearStr, titleStartX, 156);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 46px "Source Han Sans SC", "PingFang SC", sans-serif';
    ctx.fillText(titleStr, titleStartX + yearW + titleGap, 156);

    // 副标题（根据模式区分，已绑定懂球帝昵称时直接展示专属 @昵称）
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFD58D';
    ctx.font = '500 20px "PingFang SC", sans-serif';
    const boundNickPrefix = state.dqdUser && state.dqdUser.username ? `@${state.dqdUser.username} · ` : '';
    const subHeaderText =
      mode === 'invite'
        ? `10大候选巨星巅峰竞逐 · 已有 ${formatNumber(state.participantCount)} 人参与`
        : isFinale
        ? '三维投票比例模型最终加冕'
        : `${boundNickPrefix}第 ${formatNumber(reviewerNo)} 位懂球帝年度评审官`;
    ctx.fillText(subHeaderText, W / 2, 194, W - 96);

    // 3. 中央主舞台容器
    const stageX = 52;
    const stageY = 222;
    const stageW = W - 104; // 616
    const stageH = 532;
    ctx.fillStyle = '#262E35';
    roundRectFill(ctx, stageX, stageY, stageW, stageH, 16);
    ctx.strokeStyle = 'rgba(48, 181, 68, 0.50)';
    ctx.lineWidth = 2;
    roundRectStroke(ctx, stageX, stageY, stageW, stageH, 16);

    if (mode === 'invite') {
      // ========== 方式①：未投票通用邀请海报（5×2 全明星10张官方球星卡同框矩阵） ==========
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 20px "PingFang SC", sans-serif';
      ctx.fillText('2026赛季 10 大候选巨星全明星阵容', W / 2, 258);

      const cw = 102;
      const ch = 127.5; // 4:5 官方比例
      const gapX = 13;
      const startX = (W - (cw * 5 + gapX * 4)) / 2; // 79

      targetPlayers.forEach((p, idx) => {
        const col = idx % 5;
        const row = Math.floor(idx / 5);
        const cx = startX + col * (cw + gapX);
        const cy = row === 0 ? 284 : 458;
        drawClippedPosterImg(ctx, playerImgs[idx], cx, cy, cw, ch, 7, 'rgba(226, 178, 122, 0.72)', 1.5);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#E5E7EB';
        ctx.font = '500 14.5px "PingFang SC", sans-serif';
        ctx.fillText(p.name, cx + cw / 2, cy + ch + 22, cw + 4);
      });

      ctx.fillStyle = 'rgba(48, 181, 68, 0.14)';
      roundRectFill(ctx, startX, 662, cw * 5 + gapX * 4, 46, 10);
      ctx.fillStyle = '#5CE070';
      ctx.font = '500 17px "PingFang SC", sans-serif';
      ctx.fillText('每个账号限投一次（最多3名球员）· 球迷票占 50% 核心权重', W / 2, 691);

      ctx.fillStyle = '#FFD58D';
      ctx.font = '600 20px "PingFang SC", sans-serif';
      ctx.fillText('✦ 上懂球帝参与投票，解锁你的专属年度评审官海报 ✦', W / 2, 794);
    } else if (targetPlayers.length === 1) {
      // ========== 方式B (1票) / 开奖日单人主卡 ==========
      const primary = targetPlayers[0];
      const tone = getClubTone(primary);
      const clubSpot = ctx.createRadialGradient(W / 2, 352, 10, W / 2, 352, 195);
      clubSpot.addColorStop(0, tone + '55');
      clubSpot.addColorStop(1, 'transparent');
      ctx.fillStyle = clubSpot;
      ctx.fillRect(stageX + 2, stageY + 2, stageW - 4, 260);

      const pw = 164;
      const ph = 205;
      drawClippedPosterImg(ctx, playerImgs[0], W / 2 - pw / 2, 248, pw, ph, 12, '#E2B27A', 2.5);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 42px "PingFang SC", sans-serif';
      ctx.fillText(primary.name, W / 2, 498);

      ctx.fillStyle = '#929CAD';
      ctx.font = '500 19px "PingFang SC", sans-serif';
      drawPosAndClubCrest(
        ctx,
        getPosShortCn(primary.position),
        clubImgs[0],
        primary.club,
        `（2026全周期${primary.seasonStats.apps}场）`,
        W / 2,
        532,
        19,
        21
      );

      ctx.fillStyle = 'rgba(226, 178, 122, 0.14)';
      roundRectFill(ctx, 96, 554, W - 192, 42, 10);
      ctx.fillStyle = '#FFD58D';
      ctx.font = '500 18.5px "PingFang SC", sans-serif';
      ctx.fillText(primary.tag, W / 2, 581, W - 216);

      const cols = [
        { lbl: '已获选票', val: formatWanVotes(primary.metrics.votes) },
        { lbl: '官方均分', val: primary.metrics.officialWeighted.toFixed(2) },
        { lbl: 'D站球迷均分', val: primary.metrics.dqdTrimmed.toFixed(2) }
      ];
      cols.forEach((col, i) => {
        const x = 164 + i * 196;
        ctx.fillStyle = i === 0 ? '#30B544' : '#FFFFFF';
        ctx.font = '700 34px "D-DIN Exp", sans-serif';
        ctx.fillText(col.val, x, 662);
        ctx.fillStyle = '#929CAD';
        ctx.font = '400 17.5px "PingFang SC", sans-serif';
        ctx.fillText(col.lbl, x, 692);
      });

      ctx.fillStyle = '#30B544';
      ctx.font = '600 21px "PingFang SC", sans-serif';
      ctx.fillText(
        isFinale
          ? `👑 ${primary.name} · 2026赛季足坛年度MVP`
          : `✓ 我的年度MVP选票：${primary.name}`,
        W / 2,
        794
      );
    } else if (targetPlayers.length === 2) {
      // ========== 方式B (2票)：双星官方球星卡并排同框 ==========
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFD58D';
      ctx.font = '600 19px "PingFang SC", sans-serif';
      ctx.fillText('我的 2026 年度MVP双星选票', W / 2, 260);

      const cardW = 266;
      const cardH = 450;
      const gap = 24;
      const startX = (W - (cardW * 2 + gap)) / 2; // 82
      const cardY = 280;

      targetPlayers.forEach((p, idx) => {
        const cx = startX + idx * (cardW + gap);
        const centerX = cx + cardW / 2;
        ctx.fillStyle = '#1D2328';
        roundRectFill(ctx, cx, cardY, cardW, cardH, 12);
        ctx.strokeStyle = '#333D46';
        ctx.lineWidth = 1.5;
        roundRectStroke(ctx, cx, cardY, cardW, cardH, 12);

        // 选票序号胶囊
        ctx.fillStyle = 'rgba(48, 181, 68, 0.16)';
        roundRectFill(ctx, centerX - 44, cardY + 14, 88, 24, 12);
        ctx.fillStyle = '#5CE070';
        ctx.font = '600 13px "PingFang SC", sans-serif';
        ctx.fillText(`✓ 选票 ${idx + 1}`, centerX, cardY + 31);

        // 4:5 官方球星卡
        const pw = 184;
        const ph = 230;
        drawClippedPosterImg(ctx, playerImgs[idx], centerX - pw / 2, cardY + 50, pw, ph, 10, '#E2B27A', 2);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 25px "PingFang SC", sans-serif';
        ctx.fillText(p.name, centerX, cardY + 314, cardW - 20);

        ctx.fillStyle = '#929CAD';
        ctx.font = '400 15px "PingFang SC", sans-serif';
        drawPosAndClubCrest(ctx, getPosShortCn(p.position), clubImgs[idx], p.club, '', centerX, cardY + 340, 15, 17);

        ctx.fillStyle = '#30B544';
        ctx.font = '700 23px "D-DIN Exp", sans-serif';
        ctx.fillText(formatWanVotes(p.metrics.votes), centerX, cardY + 378);

        ctx.fillStyle = '#D5D5D5';
        ctx.font = '400 14px "PingFang SC", sans-serif';
        ctx.fillText(
          `官方均分 ${p.metrics.officialWeighted.toFixed(2)} · D站 ${p.metrics.dqdTrimmed.toFixed(2)}`,
          centerX,
          cardY + 408,
          cardW - 18
        );
      });

      ctx.fillStyle = '#30B544';
      ctx.font = '600 21px "PingFang SC", sans-serif';
      ctx.fillText(`✓ 我的选票：${targetPlayers.map((p) => p.name).join(' · ')}`, W / 2, 794, W - 104);
    } else {
      // ========== 方式B (3票)：三张官方球星卡同框并排 ==========
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFD58D';
      ctx.font = '600 19px "PingFang SC", sans-serif';
      ctx.fillText('我的 2026 年度MVP三张选票', W / 2, 260);

      const cardW = 182;
      const cardH = 450;
      const gap = 13;
      const startX = (W - (cardW * 3 + gap * 2)) / 2; // 74
      const cardY = 280;

      targetPlayers.forEach((p, idx) => {
        const cx = startX + idx * (cardW + gap);
        const centerX = cx + cardW / 2;
        ctx.fillStyle = '#1D2328';
        roundRectFill(ctx, cx, cardY, cardW, cardH, 12);
        ctx.strokeStyle = '#333D46';
        ctx.lineWidth = 1.5;
        roundRectStroke(ctx, cx, cardY, cardW, cardH, 12);

        // 选票序号胶囊
        ctx.fillStyle = 'rgba(48, 181, 68, 0.16)';
        roundRectFill(ctx, centerX - 42, cardY + 13, 84, 23, 12);
        ctx.fillStyle = '#5CE070';
        ctx.font = '600 12.5px "PingFang SC", sans-serif';
        ctx.fillText(`✓ 选票 ${idx + 1}`, centerX, cardY + 29);

        // 4:5 官方球星卡
        const pw = 152;
        const ph = 190;
        drawClippedPosterImg(ctx, playerImgs[idx], centerX - pw / 2, cardY + 46, pw, ph, 8, '#E2B27A', 2);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 21px "PingFang SC", sans-serif';
        ctx.fillText(p.name, centerX, cardY + 272, cardW - 16);

        ctx.fillStyle = '#929CAD';
        ctx.font = '400 14px "PingFang SC", sans-serif';
        drawPosAndClubCrest(ctx, getPosShortCn(p.position), clubImgs[idx], p.club, '', centerX, cardY + 298, 14, 16);

        ctx.fillStyle = '#30B544';
        ctx.font = '700 22px "D-DIN Exp", sans-serif';
        ctx.fillText(formatWanVotes(p.metrics.votes), centerX, cardY + 342);

        ctx.fillStyle = '#D5D5D5';
        ctx.font = '400 13.5px "PingFang SC", sans-serif';
        ctx.fillText(`官方均分 ${p.metrics.officialWeighted.toFixed(2)}`, centerX, cardY + 378);
        ctx.fillText(`D站球迷均分 ${p.metrics.dqdTrimmed.toFixed(2)}`, centerX, cardY + 404);
      });

      ctx.fillStyle = '#30B544';
      ctx.font = '600 20px "PingFang SC", sans-serif';
      ctx.fillText(`✓ 我的选票：${targetPlayers.map((p) => p.name).join(' · ')}`, W / 2, 794, W - 104);
    }

    // 4. 底部扫码引导区（留足右侧二维码 24px 安全间距，彻底杜绝文字与二维码重叠）
    const footX = 52;
    const footY = 828;
    const footW = W - 104; // 616
    const footH = 152;
    ctx.fillStyle = '#262E35';
    roundRectFill(ctx, footX, footY, footW, footH, 16);

    const qrSize = 104;
    const qrX = footX + footW - 22 - qrSize; // 542
    const qrY = footY + 24; // 852
    const maxLeftTextW = qrX - (footX + 26) - 18; // 446px 安全宽度

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 22px "PingFang SC", sans-serif';
    ctx.fillText('上懂球帝 APP · 投出你的年度MVP', footX + 26, footY + 52, maxLeftTextW);
    ctx.fillStyle = '#929CAD';
    ctx.font = '400 15.5px "PingFang SC", sans-serif';
    ctx.fillText('球迷票50% · 官方均分25% · D站球迷均分25%', footX + 26, footY + 88, maxLeftTextW);
    ctx.fillStyle = '#30B544';
    ctx.font = '500 16.5px "PingFang SC", sans-serif';
    ctx.fillText('每个懂球帝账号限投一次 · 每次最多投给三名球员', footX + 26, footY + 118, maxLeftTextW);

    ctx.fillStyle = '#FFFFFF';
    roundRectFill(ctx, qrX, qrY, qrSize, qrSize, 8);
    const qrTargetUrl =
      (state.dynamicConfig && state.dynamicConfig.posterQrUrl && state.dynamicConfig.posterQrUrl.trim()) ||
      buildCleanVotingShareUrl();
    if (window.MVP_QR && typeof window.MVP_QR.encode === 'function') {
      const qr = window.MVP_QR.encode(qrTargetUrl);
      const quiet = 3;
      const totalModules = qr.size + quiet * 2;
      const cell = qrSize / totalModules;
      ctx.fillStyle = '#0C1014';
      for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
          if (qr.modules[r][c]) {
            const px = qrX + (c + quiet) * cell;
            const py = qrY + (r + quiet) * cell;
            ctx.fillRect(px, py, Math.ceil(cell * 100) / 100 + 0.08, Math.ceil(cell * 100) / 100 + 0.08);
          }
        }
      }
    }
  }

  function roundRectFill(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.fill();
  }

  function roundRectStroke(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
    ctx.stroke();
  }

  /* ==================== 顶部评选阶段徽记刷新 ==================== */
  function updateCountdown() {
    const timerEl = document.getElementById('countdownTimer');
    const divEl = document.getElementById('heroFinaleDivider');
    if (!timerEl) return;

    if (state.stage === 'finale') {
      const winner = state.standings ? state.standings.candidates[0] : null;
      timerEl.textContent = winner
        ? `👑 ${winner.name} (${winner.activeDisplayScore.toFixed(2)}%) 加冕`
        : '👑 已揭晓';
      timerEl.classList.remove('hidden');
      if (divEl) divEl.classList.remove('hidden');
      return;
    }

    timerEl.textContent = '';
    timerEl.classList.add('hidden');
    if (divEl) divEl.classList.add('hidden');
  }

  /* ==================== 事件监听 ==================== */
  function bindEvents() {
    const btnTheme = document.getElementById('btnToggleTheme');
    if (btnTheme) {
      btnTheme.addEventListener('click', () => {
        state.theme = state.theme === 'dark' ? 'light' : 'dark';
        persistState();
        applyTheme();
        showToast(state.theme === 'dark' ? '已切换至：夜间模式 (#131313)' : '已切换至：日间模式 (#F2F2F6)');
      });
    }

    const devDrawer = document.getElementById('devDrawer');
    const btnToggleDev = document.getElementById('btnToggleDevPanel');
    const btnCloseDev = document.getElementById('btnCloseDevPanel');
    if (btnToggleDev && devDrawer) {
      btnToggleDev.addEventListener('click', () => {
        devDrawer.classList.toggle('hidden');
      });
    }
    if (btnCloseDev && devDrawer) {
      btnCloseDev.addEventListener('click', () => {
        devDrawer.classList.add('hidden');
      });
    }

    if (IS_PROD_VIEW && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq && typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', (ev) => {
          state.theme = ev.matches ? 'dark' : 'light';
          applyTheme();
        });
      }
    }

    document.getElementById('pageNavTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-page]');
      if (!btn) return;
      switchPage(btn.dataset.page, true);
    });

    const btnStageVoting = document.getElementById('btnStageVoting');
    if (btnStageVoting) {
      btnStageVoting.addEventListener('click', () => {
        state.stage = 'voting';
        persistState();
        renderAll();
        updateCountdown();
        showToast('已切换至：投票进行中（50%球迷+25%官方+25%D站实时计榜）');
      });
    }

    const btnStageFinale = document.getElementById('btnStageFinale');
    if (btnStageFinale) {
      btnStageFinale.addEventListener('click', () => {
        state.stage = 'finale';
        persistState();
        renderAll();
        updateCountdown();
        showToast('已切换至：投票已截止（最终MVP结果加冕）');
      });
    }

    document.querySelectorAll('.env-seg .dp-seg-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.env = btn.dataset.env;
        renderHeaderAndBadges();
        const names = {
          app_logged: '懂球帝App已登录态',
          app_guest: 'App未登录态',
          wechat: '微信外链环境'
        };
        showToast(`环境模拟：${names[state.env]}`);
      });
    });

    const btnResetVotes = document.getElementById('btnResetVotes');
    if (btnResetVotes) {
      btnResetVotes.addEventListener('click', async () => {
        if (window.location.protocol !== 'file:') {
          try {
            const resp = await fetch(resolveApiUrl('/api/dev-reset-my-votes'), {
              method: 'POST',
              headers: buildVoteApiHeaders()
            });
            const json = await resp.json().catch(() => null);
            if (resp.ok && json && json.code === 0 && json.data) {
              state.selectedCart = [];
              applyServerVotePayload(json.data);
              showToast('服务端当前测试账号的 3 张选票已重置');
              return;
            }
          } catch (e) {
            // ignore
          }
        }
        state.votedIds = [];
        state.selectedCart = [];
        persistState();
        renderAll();
        showToast('当前账号 3 张选票状态已重置');
      });
    }

    const btnUserChip = document.getElementById('btnUserBindChip');
    if (btnUserChip) {
      btnUserChip.addEventListener('click', () => {
        if (state.dqdUser.isLogged) {
          const who = state.dqdUser.username
            ? `@${state.dqdUser.username}`
            : `UID:${state.dqdUser.uid}`;
          showToast(`已绑定懂球帝账号 ${who}（每账号限投一次）`);
          return;
        }
        if (hasNativeDqdContainer() || (!IS_PROD_VIEW && state.env === 'app_guest')) {
          triggerNativeDqdLogin(true);
          return;
        }
        openEnvInterceptModal('wechat');
      });
    }

    document.getElementById('btnOpenRules').addEventListener('click', openRulesModal);
    document.getElementById('btnTopShare').addEventListener('click', openDefaultPoster);
    document.getElementById('btnSubmitBallot').addEventListener('click', handleBallotSubmitClick);
    document.getElementById('btnGoArticleComment').addEventListener('click', handleJumpToArticleComments);

    document.getElementById('positionFilters').addEventListener('click', (e) => {
      const btn = e.target.closest('.dp-chip');
      if (!btn) return;
      state.posFilter = btn.dataset.pos;
      renderCandidateGrid();
    });

    const candGridEl = document.getElementById('candidateGrid');
    const prewarmCardOnTouch = (e) => {
      const cardEl = e.target && e.target.closest && e.target.closest('[data-card-id]');
      if (cardEl && cardEl.dataset.cardId) {
        preloadPlayerHdCard(cardEl.dataset.cardId);
      }
    };
    candGridEl.addEventListener('pointerdown', prewarmCardOnTouch, { passive: true });
    candGridEl.addEventListener('touchstart', prewarmCardOnTouch, { passive: true });

    candGridEl.addEventListener('click', (e) => {
      const voteBtn = e.target.closest('[data-vote-btn]');
      if (voteBtn) {
        togglePickCandidate(voteBtn.dataset.voteBtn);
        return;
      }
      const honorBtn = e.target.closest('[data-honor-btn]');
      if (honorBtn) {
        openPlayerHonorsModal(honorBtn.dataset.honorBtn);
        return;
      }
      const cardEl = e.target.closest('[data-card-id]');
      if (cardEl && cardEl.dataset.cardId) {
        openPlayerCardPreviewModal(cardEl.dataset.cardId);
      }
    });

    document.getElementById('dockSlots').addEventListener('click', (e) => {
      const rmEl = e.target.closest('[data-remove-id]');
      if (rmEl) {
        togglePickCandidate(rmEl.dataset.removeId);
      }
    });

    document.getElementById('leaderboardTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.dp-seg-item');
      if (!btn) return;
      state.leaderboardTab = btn.dataset.tab;
      renderLeaderboard();
    });

    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    modalBackdrop.addEventListener('click', (e) => {
      if (e.target === modalBackdrop) closeModal();
    });
  }

  /* ==================== 三首 BGM 随机首曲 + 全曲库循环播放器（右上角纯旋转音符开关） ==================== */
  function initBgmPlayer() {
    const btn = document.getElementById('btnToggleBgm');
    if (!btn) return;

    const rawList = (Array.isArray(DATA.bgmPlaylist) ? DATA.bgmPlaylist : []).filter(
      (item) => item && typeof item.src === 'string' && item.src.trim() !== ''
    );

    // 每次进入页面使用真随机数打乱播放队列，确保每位用户每次点进来的第一首 BGM 随机不固定，随后三首循环连播
    function randomInt(maxExclusive) {
      if (maxExclusive <= 1) return 0;
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        return arr[0] % maxExclusive;
      }
      return Math.floor(Math.random() * maxExclusive);
    }

    const sessionPlaylist = rawList.slice();
    for (let i = sessionPlaylist.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1);
      const tmp = sessionPlaylist[i];
      sessionPlaylist[i] = sessionPlaylist[j];
      sessionPlaylist[j] = tmp;
    }

    const getPlaylist = () => sessionPlaylist;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.loop = false;
    audio.setAttribute('playsinline', 'true');
    audio.setAttribute('webkit-playsinline', 'true');

    // 44字节极小静音 WAV，用于在移动端首次触屏瞬间同步解锁 iOS/微信 Audio 权限，确保后台 Blob 缓冲完成后自动流畅起播
    const SILENT_UNLOCK_WAV =
      'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

    let trackIdx = 0;
    let isPlaying = false;
    let playPending = false;
    let userMuted = false;
    let gestureUnlocked = false;
    let wantPlayWhenBuffered = true;
    let resumeOnVisible = false;
    let consecutiveErrors = 0;

    // 内存 Blob 预缓冲池：整首歌完整拉入手机内存后再交给 <audio> 播放，100% 根除国内 5G 网络抖动导致的边下边播卡顿
    const trackBlobCache = new Map();
    const trackFetchPromises = new Map();

    function syncBgmBtnUI() {
      btn.classList.toggle('is-playing', isPlaying);
      btn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
    }

    async function fetchTrackBlobUrl(index) {
      const list = getPlaylist();
      if (!list.length) return '';
      const normIdx = ((index % list.length) + list.length) % list.length;
      const item = list[normIdx];
      if (!item) return '';
      if (trackBlobCache.has(item.id)) {
        return trackBlobCache.get(item.id);
      }
      if (trackFetchPromises.has(item.id)) {
        return trackFetchPromises.get(item.id);
      }

      const urls = [item.src, item.fallbackSrc].filter(Boolean);
      const p = (async () => {
        for (const u of urls) {
          try {
            const resp = await fetch(u, { cache: 'force-cache' });
            if (!resp.ok) continue;
            const buf = await resp.arrayBuffer();
            if (buf && buf.byteLength > 4096) {
              const blobUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/mp4' }));
              trackBlobCache.set(item.id, blobUrl);
              return blobUrl;
            }
          } catch (_) {
            // 自动尝试备用源
          }
        }
        return '';
      })().finally(() => {
        trackFetchPromises.delete(item.id);
      });

      trackFetchPromises.set(item.id, p);
      return p;
    }

    function prefetchNextTrackInIdle(currentIdx) {
      const list = getPlaylist();
      if (list.length <= 1) return;
      const nextIdx = (currentIdx + 1) % list.length;
      setTimeout(() => {
        if (!userMuted) {
          fetchTrackBlobUrl(nextIdx);
        }
      }, 1500);
    }

    async function playTrackAtIndex(index) {
      const list = getPlaylist();
      if (!list.length || userMuted) return false;
      if (playPending) return false;
      trackIdx = ((index % list.length) + list.length) % list.length;
      const item = list[trackIdx];

      playPending = true;
      try {
        const blobUrl = await fetchTrackBlobUrl(trackIdx);
        if (userMuted) return false;
        const finalSrc = blobUrl || item.fallbackSrc || item.src;
        if (!finalSrc) return false;

        if (audio.getAttribute('data-track-id') !== item.id || audio.src !== finalSrc) {
          audio.src = finalSrc;
          audio.setAttribute('data-track-id', item.id);
        }
        await audio.play();
        consecutiveErrors = 0;
        isPlaying = true;
        wantPlayWhenBuffered = false;
        syncBgmBtnUI();
        prefetchNextTrackInIdle(trackIdx);
        return true;
      } catch (err) {
        isPlaying = !audio.paused && audio.getAttribute('data-track-id') === item.id;
        syncBgmBtnUI();
        return isPlaying;
      } finally {
        playPending = false;
      }
    }

    function playCurrentTrack() {
      return playTrackAtIndex(trackIdx);
    }

    function playNextTrack() {
      const list = getPlaylist();
      if (!list.length || userMuted) return;
      playTrackAtIndex(trackIdx + 1);
    }

    audio.addEventListener('ended', () => {
      if (audio.getAttribute('data-track-id')) {
        playNextTrack();
      }
    });

    audio.addEventListener('play', () => {
      if (audio.getAttribute('data-track-id')) {
        isPlaying = true;
        syncBgmBtnUI();
      }
    });

    audio.addEventListener('pause', () => {
      if (audio.ended && !userMuted) return;
      isPlaying = false;
      syncBgmBtnUI();
    });

    audio.addEventListener('error', () => {
      const list = getPlaylist();
      if (!list.length || userMuted || !audio.getAttribute('data-track-id')) return;
      consecutiveErrors += 1;
      if (consecutiveErrors < list.length) {
        playNextTrack();
      }
    });

    function unlockAudioOnGestureSync() {
      if (gestureUnlocked) return;
      gestureUnlocked = true;
      const item = getPlaylist()[trackIdx];
      // 若首曲 Blob 已在内存中就绪，直接同步起播；否则先用 44B 静音帧同步解锁 WebKit Audio 权限，待缓冲完即刻无卡顿起播
      if (item && trackBlobCache.has(item.id)) {
        playCurrentTrack();
        return;
      }
      if (!audio.getAttribute('data-track-id')) {
        try {
          audio.src = SILENT_UNLOCK_WAV;
          const p = audio.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      }
      wantPlayWhenBuffered = true;
      playCurrentTrack();
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const list = getPlaylist();
      if (!list.length) {
        showToast('BGM 音频待接入');
        return;
      }
      if (isPlaying || (!audio.paused && audio.getAttribute('data-track-id'))) {
        userMuted = true;
        wantPlayWhenBuffered = false;
        audio.pause();
        isPlaying = false;
        syncBgmBtnUI();
      } else {
        userMuted = false;
        if (!gestureUnlocked) {
          unlockAudioOnGestureSync();
        } else {
          playCurrentTrack();
        }
      }
    });

    // 移动端 WebView / Safari / 微信首次触摸同步解锁音频权限
    const unlockEvents = ['touchstart', 'touchend', 'pointerdown', 'click'];
    function handleFirstGestureUnlock(e) {
      if (e && e.target && btn.contains(e.target)) return;
      removeUnlockListeners();
      if (userMuted || isPlaying) return;
      if (!getPlaylist().length) return;
      unlockAudioOnGestureSync();
    }
    function removeUnlockListeners() {
      unlockEvents.forEach((evt) => document.removeEventListener(evt, handleFirstGestureUnlock, true));
    }
    unlockEvents.forEach((evt) =>
      document.addEventListener(evt, handleFirstGestureUnlock, { capture: true, passive: true })
    );

    document.addEventListener('WeixinJSBridgeReady', () => {
      if (!userMuted && !isPlaying && getPlaylist().length) {
        playCurrentTrack();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (isPlaying) {
          resumeOnVisible = true;
          audio.pause();
        }
      } else if (resumeOnVisible && !userMuted) {
        resumeOnVisible = false;
        playCurrentTrack();
      }
    });

    syncBgmBtnUI();
    if (getPlaylist().length) {
      // 等首屏单流图包加载完成后（或最多 1.8 秒后）在后台静默将首曲拉入内存 Blob，绝不与首屏抢带宽，拉完后零卡顿起播
      let bgmBooted = false;
      const bootBgmPrefetch = () => {
        if (bgmBooted) return;
        bgmBooted = true;
        setTimeout(() => {
          if (!userMuted) {
            fetchTrackBlobUrl(0).then((blobUrl) => {
              if (blobUrl && !userMuted && !isPlaying && wantPlayWhenBuffered) {
                playCurrentTrack();
              }
            });
          }
        }, 400);
      };
      window.addEventListener('mvp:fast-imgs', bootBgmPrefetch, { once: true });
      setTimeout(bootBgmPrefetch, 2200);
    }
  }

  bindEvents();
  initBgmPlayer();
  scheduleIdleHdCardsPrewarm();
  initDqdClientAuth();
  persistState();
  renderAll();
  updateCountdown();

  // 启动服务端真实票数同步（在 github.io 上先秒拉最新隧道地址规避 10 分钟静态缓存）+ 5秒高频实时轮询
  refreshLiveApiBaseFromRepo().finally(() => {
    syncVoteStateFromServer();
  });
  setInterval(() => {
    if (!document.hidden) {
      syncVoteStateFromServer();
    }
  }, 5000);

  // 自动抓取绑定的跳转文章评论区内容，并每 8 秒持续检测新评论（无论初始带入还是后台动态绑定 articleId 均实时生效）
  fetchJumpArticleComments();
  setInterval(() => {
    if (!document.hidden) {
      fetchJumpArticleComments();
    }
  }, 8000);
})();
