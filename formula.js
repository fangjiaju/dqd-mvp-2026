/**
 * 2026赛季懂球帝足坛MVP评选 - 三维投票比例与折算票池引擎
 * 统计周期：2026-01-01 至 2026-12-15（俱乐部 + 国家队全量比赛）
 *
 * 核心公式（严格以三维投票比例为基础，10位候选人总占比恒等于 100.00%）：
 * 1. 维度权重分配：
 *    - W1 球迷H5投票比例：50%
 *    - W2 赛季官方评分折算投票比例：25%
 *    - W3 懂球帝站内球迷评分折算投票比例：25%
 *
 * 2. 各维度单维投票比例 p_{i,k} (每维 10 人总和 = 100%)：
 *    - p_{i,1} (H5球迷得票率)：V_i / sum(V_j)
 *    - p_{i,2} (官方评分折算票比)：先按赛事系数(世界杯/欧冠 1.15、五大联赛/欧国联 1.00、非五大联赛 0.90) × 出场时间求加权官方均分 R^{off}_i，
 *      再按扣除及格基准线 6.50 的 1.5 次方放大分差 w^{off}_i = (R^{off}_i - 6.50)^{1.5}，取 p_{i,2} = w^{off}_i / sum(w^{off}_j)
 *    - p_{i,3} (D站评分折算票比)：取全周期单场站内评分 10% 截尾均值(剔除最高5%与最低5%极端场次) R^{dqd}_i，
 *      同法计算 w^{dqd}_i = (R^{dqd}_i - 6.50)^{1.5}，取 p_{i,3} = w^{dqd}_i / sum(w^{dqd}_j)
 *
 * 3. 最终综合投票比例 & 动态锚定折算总票数：
 *    - TotalShare_i = 0.50*p_{i,1} + 0.25*p_{i,2} + 0.25*p_{i,3}  (10人之和 = 100.00%)
 *    - 折算票池锚定：以 H5 真实总票数 V_fan 为 50% 基准锚点，全场总票池 P_total = V_fan / 0.50 = 2 * V_fan，各维折算票数 = 对应维票池 × p_{i,k}。
 */

(function (global) {
  const WEIGHTS = {
    fanVote: 0.50,
    officialRating: 0.25,
    dqdRating: 0.25
  };
  const PUBLIC_WEIGHT_SUM = 1.0;

  const RATING_BASELINE = 6.50;
  const RATING_EXPONENT = 1.5;

  /**
   * 计算赛事难度与出场时间加权的官方评分 R^{off}_i
   */
  function calcOfficialMetric(officialTiers, competitionWeights) {
    let weightedSum = 0;
    let weightTotal = 0;
    let rawMinuteRatingSum = 0;
    let totalMinutes = 0;

    officialTiers.forEach((item) => {
      const alpha = (competitionWeights[item.tier] && competitionWeights[item.tier].alpha) || 1.0;
      const w = alpha * item.minutes;
      weightedSum += w * item.avgRating;
      weightTotal += w;
      rawMinuteRatingSum += item.minutes * item.avgRating;
      totalMinutes += item.minutes;
    });

    return {
      weightedRating: weightTotal > 0 ? weightedSum / weightTotal : 0,
      rawAvgRating: totalMinutes > 0 ? rawMinuteRatingSum / totalMinutes : 0
    };
  }

  /**
   * 计算 10% 截尾均值 (剔除最高 5% 与最低 5% 极端场次) R^{dqd}_i
   */
  function calcTrimmedDqdMetric(samples) {
    if (!samples || samples.length === 0) {
      return { trimmedMean: 0, rawMean: 0, droppedLow: [], droppedHigh: [] };
    }
    const sorted = [...samples].sort((a, b) => a - b);
    const rawMean = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
    const trimCount = Math.max(1, Math.floor(sorted.length * 0.05));
    const trimmed = sorted.slice(trimCount, sorted.length - trimCount);
    const trimmedMean = trimmed.reduce((acc, v) => acc + v, 0) / trimmed.length;

    return {
      trimmedMean,
      rawMean,
      droppedLow: sorted.slice(0, trimCount),
      droppedHigh: sorted.slice(sorted.length - trimCount)
    };
  }

  function normalizeTo60_100(valuesMap) {
    const vals = Object.values(valuesMap);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const span = maxVal - minVal;

    const normMap = {};
    Object.keys(valuesMap).forEach((id) => {
      normMap[id] = span <= 1e-12 ? 80 : 60 + 40 * ((valuesMap[id] - minVal) / span);
    });

    return { normMap, minVal, maxVal };
  }

  /**
   * 主计算入口：计算每维得票比例、折算票数及最终综合投票比例（50% 球迷票 + 25% 官方均分 + 25% D站球迷均分）
   */
  function evaluateStandings({ candidates, votesById, competitionWeights }) {
    const totalVotes = candidates.reduce((sum, c) => {
      const v = votesById[c.id] != null ? votesById[c.id] : c.initialVotes;
      return sum + Math.max(0, v);
    }, 0);

    // 以 H5 真实总选票 (50%) 动态锚定全场与各维折算票池
    const pools = {
      fan: totalVotes,
      official: Math.round(totalVotes * (WEIGHTS.officialRating / WEIGHTS.fanVote)),
      dqd: Math.round(totalVotes * (WEIGHTS.dqdRating / WEIGHTS.fanVote)),
      total100: 0
    };
    pools.total100 = pools.fan + pools.official + pools.dqd;

    const wFanMap = {};
    const wOffMap = {};
    const wDqdMap = {};
    const extraMetrics = {};

    candidates.forEach((c) => {
      const votes = Math.max(0, votesById[c.id] != null ? votesById[c.id] : c.initialVotes);
      const offRes = calcOfficialMetric(c.officialTiers, competitionWeights);
      const dqdRes = calcTrimmedDqdMetric(c.dqdRatingSamples);

      // 去基线 (6.50) 1.5 次方放大权重
      const offExcessWeight = Math.pow(Math.max(0.05, offRes.weightedRating - RATING_BASELINE), RATING_EXPONENT);
      const dqdExcessWeight = Math.pow(Math.max(0.05, dqdRes.trimmedMean - RATING_BASELINE), RATING_EXPONENT);

      wFanMap[c.id] = votes;
      wOffMap[c.id] = offExcessWeight;
      wDqdMap[c.id] = dqdExcessWeight;

      extraMetrics[c.id] = {
        votes,
        officialWeighted: offRes.weightedRating,
        officialRaw: offRes.rawAvgRating,
        offExcessWeight,
        dqdTrimmed: dqdRes.trimmedMean,
        dqdRaw: dqdRes.rawMean,
        dqdExcessWeight,
        dqdDroppedLow: dqdRes.droppedLow,
        dqdDroppedHigh: dqdRes.droppedHigh
      };
    });

    const sumFan = Object.values(wFanMap).reduce((a, b) => a + b, 0);
    const sumOff = Object.values(wOffMap).reduce((a, b) => a + b, 0);
    const sumDqd = Object.values(wDqdMap).reduce((a, b) => a + b, 0);

    // 各维单维得票比例 p_{i,k} (0 ~ 1)
    const p1Map = {};
    const p2Map = {};
    const p3Map = {};

    candidates.forEach((c) => {
      p1Map[c.id] = sumFan > 0 ? wFanMap[c.id] / sumFan : 0.1;
      p2Map[c.id] = sumOff > 0 ? wOffMap[c.id] / sumOff : 0.1;
      p3Map[c.id] = sumDqd > 0 ? wDqdMap[c.id] / sumDqd : 0.1;
    });

    const n1 = normalizeTo60_100(p1Map);
    const n2 = normalizeTo60_100(p2Map);
    const n3 = normalizeTo60_100(p3Map);

    const enriched = candidates.map((c) => {
      const p1 = p1Map[c.id];
      const p2 = p2Map[c.id];
      const p3 = p3Map[c.id];

      // 各维对总投票比例的加权百分点贡献 (单位: %)
      const contribFanPct = WEIGHTS.fanVote * p1 * 100;         // 占 50% 池
      const contribOffPct = WEIGHTS.officialRating * p2 * 100;  // 占 25% 池
      const contribDqdPct = WEIGHTS.dqdRating * p3 * 100;       // 占 25% 池

      const finalSharePct = contribFanPct + contribOffPct + contribDqdPct; // 10人合计 100.00%

      // 各维折算票数
      const eqFanVotes = extraMetrics[c.id].votes;
      const eqOffVotes = Math.round(pools.official * p2);
      const eqDqdVotes = Math.round(pools.dqd * p3);
      const finalTotalVotes = eqFanVotes + eqOffVotes + eqDqdVotes;

      return {
        ...c,
        metrics: {
          ...extraMetrics[c.id],
          voteShare: p1,
          officialShare: p2,
          dqdShare: p3
        },
        sharesPct: {
          fan: p1 * 100,
          official: p2 * 100,
          dqd: p3 * 100
        },
        equivalentVotes: {
          fan: eqFanVotes,
          official: eqOffVotes,
          dqd: eqDqdVotes,
          provisionalTotal: finalTotalVotes,
          finalTotal: finalTotalVotes,
          activeTotal: finalTotalVotes
        },
        contributions: {
          fanVote: contribFanPct,
          officialRating: contribOffPct,
          dqdRating: contribDqdPct,
          publicPct: finalSharePct
        },
        standardized: {
          s1: n1.normMap[c.id],
          s2: n2.normMap[c.id],
          s3: n3.normMap[c.id]
        },
        provisionalSharePct: finalSharePct,
        finalSharePct,
        activeDisplayScore: finalSharePct
      };
    });

    // 同票率决胜规则：优先比较综合投票比例 -> H5真实票数 -> 官方加权评分
    const sortByRule = (list, shareGetter) => {
      return [...list].sort((a, b) => {
        const diff = shareGetter(b) - shareGetter(a);
        if (Math.abs(diff) > 1e-9) return diff;
        if (b.metrics.votes !== a.metrics.votes) return b.metrics.votes - a.metrics.votes;
        return b.metrics.officialWeighted - a.metrics.officialWeighted;
      });
    };

    const overallRanked = sortByRule(enriched, (item) => item.activeDisplayScore).map((item, index) => ({
      ...item,
      rank: index + 1
    }));

    const averages = {
      s1: enriched.reduce((acc, i) => acc + i.standardized.s1, 0) / enriched.length,
      s2: enriched.reduce((acc, i) => acc + i.standardized.s2, 0) / enriched.length,
      s3: enriched.reduce((acc, i) => acc + i.standardized.s3, 0) / enriched.length
    };

    return {
      WEIGHTS,
      PUBLIC_WEIGHT_SUM,
      RATING_BASELINE,
      RATING_EXPONENT,
      totalVotes,
      pools,
      candidates: overallRanked,
      averages
    };
  }

  global.MVP_FORMULA = {
    WEIGHTS,
    PUBLIC_WEIGHT_SUM,
    RATING_BASELINE,
    RATING_EXPONENT,
    evaluateStandings
  };
})(window);
