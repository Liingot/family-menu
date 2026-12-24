# 家庭点菜应用（family-menu）工作区约定

## 1. 修改后自动测试并部署上线（强制）

- 只要在本工作区内修改了任何影响前端页面、后端接口或静态资源的代码，**修改完成后必须自动执行构建、测试并部署到线上**，不要等用户再单独提醒部署。
- 标准上线步骤：
  1. 在项目根目录执行 `npm run build && npm test`，确保构建与测试全部通过。
  2. 执行 `npm run deploy`（对应命令：`edgeone makers deploy -n family-menu-free -a overseas -e production`）。若沙箱环境无网络导致失败，单独将该部署命令以 `BypassSandbox: true` 重新执行。
  3. 仅在部署成功后再向用户汇报，并附上线上访问地址：`https://menu.liingot.dpdns.org`。
- 例外：若用户仅咨询问题、查看代码，或明确要求“先不部署 / 仅本地预览”，则不执行部署。

## 2. 线上环境与关键约束

- **线上访问地址**：`https://menu.liingot.dpdns.org`
- **托管平台**：腾讯云 EdgeOne Makers，项目名 `family-menu-free`，区域必须保持 **`-a overseas`**（免备案支持自定义域名与免费 HTTPS，切勿改为 `global`）。
- **边缘函数打包限制**：API 统一通过单入口 `edge-functions/api/[[default]].js` 路由；被其引入的 `server/` 模块会以 `iife`（browser 平台）打包，**禁止使用 `node:*` 内置模块或顶层 `await`**。
- **数据存储**：线上使用 Upstash Redis REST API（`UPSTASH_REDIS_REST_URL`、`UPSTASH_REDIS_REST_TOKEN` 已配置在 EdgeOne 环境变量与本地 `.env` 中，勿覆盖或泄露 `.env`）。
- **技术栈与风格**：Vue 3（JavaScript，不主动引入 TypeScript）+ Tailwind CSS v3 + Vite，使用 `npm` 管理依赖。
- **产品原则**：保持手机端极简直接的点菜体验（选菜、看图解做法、搜不到时自定义加菜、云同步今日菜单），不要私自恢复暗号登录、多角色切换、推送设置等已被用户精简的功能。
