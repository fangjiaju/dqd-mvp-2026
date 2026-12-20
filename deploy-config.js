/**
 * 2026赛季懂球帝足坛MVP评选 - 纯静态无后端架构配置
 *
 * 核心说明（无需公司后端接口、无需公司 GitLab）：
 * 1. 用户端内点进 H5 自动通过 WebViewJavascriptBridge (getUserInfo) 读取并绑定懂球帝 UID 与昵称（未登录自动唤起端内原生登录框）。
 * 2. 选票直接由前端通过 HTTPS 写入免费云端轻量票库 (Supabase REST + RLS 防篡改策略，24小时免开机收票，数据库层强校验每懂球帝账号限投1次、每次1~3人)。
 * 3. 你在本机随时运行 `python3 tally_votes.py` 即可拉取全量绑定选票明细、计算 50%/25%/25% 实时总榜并导出 Excel CSV。
 */
window.MVP_DEPLOY_CONFIG = {
  // 填入你的免费 Supabase 项目 URL 与公开 anon key（仅具备单次投票 INSERT 与汇总只读 RPC 权限，无法删改或读取他人隐私）
  supabaseUrl: '',
  supabaseAnonKey: '',

  // 正式发主贴上线时可设为 true：强制仅允许懂球帝 APP 内已自动绑定账号的用户提交（端外微信点开引导一键唤起懂球帝 APP 并自动带入已选球员）
  // 测试预览期保持 false：端内自动绑定懂球帝真实账号，端外电脑/手机浏览器也可按设备号测试完整收票与本机脚本统计流程
  requireDqdAppLogin: false,

  // 初始票数基准：true = 上线/实测从 0 票真实累计（首帧直接显示 0 票，每投一票肉眼可见实时跳动）
  startFromZeroWhenOffline: true,

  // 可选：静态资源 CDN 根路径（留空 '' 走当前仓库相对路径 ./assets/...）
  cdnBase: '',
  // 手机端跨网实时投票实测 HTTPS 接口隧道（指向本机实时票库，与 tally_votes.py 实时互通）
  apiBase: 'https://911db16c23d29d.app.lhr.life'
};
