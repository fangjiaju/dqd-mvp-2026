/**
 * 2026赛季懂球帝足坛MVP评选 - 官方 HTTPS 域名与 CDN 静态资源基址配置
 *
 * 部署模式说明：
 * 1. 【同目录部署 / 本地预览】（默认留空 ''）：
 *    HTML 与 assets/ 位于同一目录（例如一并放到 https://n.dongqiudi.com/webapp/mvp_2026/），无需修改此文件。
 *
 * 2. 【HTML 放 https://n.dongqiudi.com/webapp/ + 静态资源分离上传懂球帝 CDN】：
 *    将 assets/ 目录上传至懂球帝 OSS/CDN（并为该 CDN 目录开启 Access-Control-Allow-Origin: https://n.dongqiudi.com 以支持 Canvas 合成海报），
 *    再将下方 cdnBase 填入 CDN 目录 URL（末尾不加斜杠），例如：
 *      cdnBase: 'https://sd.qunliao.info/webapp/mvp_2026'
 *    页面内全部球星卡、奖杯高清图、10人剪影底衬、官方 Logo 与 3 首压缩版 BGM (.m4a) 将自动切换至 CDN 加速加载。
 *
 * 3. 【接口服务分离部署】：
 *    若投票与评论接口未反代在当前域名根路径 /api 下，可将 apiBase 设为反代子路径或独立 HTTPS 接口域名（末尾不加斜杠），例如：
 *      apiBase: 'https://n.dongqiudi.com/webapp/mvp_2026'
 */
window.MVP_DEPLOY_CONFIG = {
  cdnBase: '',
  apiBase: ''
};
