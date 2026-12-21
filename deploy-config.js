/**
 * 2026赛季懂球帝足坛MVP评选 - 纯云端 24 小时免开机架构配置
 *
 * 核心说明（零本机进程、零公司后端依赖）：
 * 1. 选票收票入库与实时榜单汇总计算 24 小时全在云端数据库 (Supabase Singapore) 自动完成，关机/合盖完全不影响线上投票与实时跳榜。
 * 2. 数据库主键级锁死“每个唯一账号/端内身份限投 1 次，每次 1~3 名不同候选人”，开启 RLS 行级防篡改。
 * 3. 运营管理可直接打开线上 admin.html 输入云端管理口令远程清零、锁票、改配置、导 CSV。
 */
window.MVP_DEPLOY_CONFIG = {
  // 新加坡节点 24 小时云端实时票库（公开 publishable key 仅开放投票 INSERT 与汇总只读 RPC）
  supabaseUrl: 'https://hhbhszxclkmdzsgbjkma.supabase.co',
  supabaseAnonKey: 'sb_publishable_MwcmZ4cfDf-577EkltVbog_X7zVLvLc',

  // 正式发主贴时若需强制拦截端外浏览器唤端可设为 true；测试跳转贴期间保持 false 兼容端内与端外真机实测
  requireDqdAppLogin: false,

  // 首帧从 0 票起算，并由云端实时汇总覆盖
  startFromZeroWhenOffline: true,

  cdnBase: '',
  apiBase: ''
};
