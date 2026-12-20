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
    return Object.assign(
      {
        apikey: key,
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      extra || {}
    );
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

  root.MVP_CLOUD = {
    isConfigured: function () {
      return getCfg().enabled;
    },
    fetchState: fetchCloudVoteState,
    submitBallot: submitCloudBallot
  };
})(window);
