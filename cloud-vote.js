/**
 * 纯静态前端直连云端轻量票库客户端 (Supabase PostgREST + RPC)
 * - 零第三方 SDK 依赖（原生 fetch，仅 ~3KB）
 * - 数据库主键级防重投 (voter_key = "dqd:<真实懂球帝UID>") + RLS 仅允许 INSERT，杜绝前端删改刷票
 */
(function (root) {
  'use strict';

  function getCfg() {
    var cfg = root.MVP_DEPLOY_CONFIG || {};
    var url = String(cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
    var key = String(cfg.supabaseAnonKey || '').trim();
    return {
      enabled: Boolean(url && key),
      url: url,
      key: key
    };
  }

  function buildHeaders(key, extra) {
    var base = {
      apikey: key,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    };
    // 兼容新版 sb_publishable_... 密钥（仅走 apikey 头）与旧版 JWT anon 密钥
    if (/^eyJ/i.test(key)) {
      base.Authorization = 'Bearer ' + key;
    }
    return Object.assign(base, extra || {});
  }

  async function fetchCloudVoteState(voterKey) {
    var cfg = getCfg();
    if (!cfg.enabled) return null;

    var resp = await fetch(cfg.url + '/rest/v1/rpc/get_mvp_vote_state', {
      method: 'POST',
      headers: buildHeaders(cfg.key),
      body: JSON.stringify({
        p_voter_key: String(voterKey || '')
      })
    });

    if (!resp.ok) {
      throw new Error('Cloud RPC status ' + resp.status);
    }
    var data = await resp.json();
    return data && typeof data === 'object' ? data : null;
  }

  async function submitCloudBallot(payload) {
    var cfg = getCfg();
    if (!cfg.enabled) {
      return { ok: false, notConfigured: true };
    }

    var row = {
      voter_key: String(payload.voterKey || '').trim(),
      dqd_uid: String(payload.dqdUid || '').trim(),
      dqd_username: String(payload.dqdUsername || '').trim(),
      picks: Array.isArray(payload.picks) ? payload.picks : [],
      device_id: String(payload.deviceId || '').trim(),
      user_agent: String((typeof navigator !== 'undefined' && navigator.userAgent) || '').slice(0, 180)
    };

    var resp = await fetch(cfg.url + '/rest/v1/mvp_ballots', {
      method: 'POST',
      headers: buildHeaders(cfg.key, { Prefer: 'return=minimal' }),
      body: JSON.stringify(row)
    });

    if (resp.status === 201 || resp.status === 200 || resp.status === 204) {
      var latest = await fetchCloudVoteState(row.voter_key).catch(function () {
        return null;
      });
      return { ok: true, data: latest };
    }

    var errBody = await resp.json().catch(function () {
      return {};
    });
    var code = String((errBody && errBody.code) || '');
    var msg = String((errBody && (errBody.message || errBody.details)) || '');

    if (resp.status === 409 || code === '23505') {
      var synced = await fetchCloudVoteState(row.voter_key).catch(function () {
        return null;
      });
      return {
        ok: false,
        duplicate: true,
        message: '每个懂球帝账号限投一次，你的账号已完成投票',
        data: synced
      };
    }

    if (resp.status === 401 || resp.status === 403 || code === '42501') {
      return {
        ok: false,
        closed: true,
        message: '本次投票已截止或当前无投票权限'
      };
    }

    return {
      ok: false,
      message: msg || '云端选票提交异常，请稍后重试'
    };
  }

  async function adminManageCloud(adminToken, action, payload) {
    var cfg = getCfg();
    if (!cfg.enabled) {
      return { ok: false, notConfigured: true };
    }
    var resp = await fetch(cfg.url + '/rest/v1/rpc/admin_manage_mvp', {
      method: 'POST',
      headers: buildHeaders(cfg.key),
      body: JSON.stringify({
        p_admin_token: String(adminToken || '').trim(),
        p_action: String(action || 'overview'),
        p_payload: payload && typeof payload === 'object' ? payload : {}
      })
    });
    var body = await resp.json().catch(function () {
      return null;
    });
    if (!resp.ok) {
      var errMsg = (body && (body.message || body.details)) || '管理口令错误或云端请求失败';
      return { ok: false, unauthorized: resp.status === 401 || resp.status === 403 || (body && body.code === '42501'), message: errMsg };
    }
    return { ok: true, data: body };
  }

  root.MVP_CLOUD = {
    isConfigured: function () {
      return getCfg().enabled;
    },
    fetchState: fetchCloudVoteState,
    submitBallot: submitCloudBallot,
    adminManage: adminManageCloud
  };
})(window);
