# 家里点菜（Family Menu）

面向家里人使用的极简手机点菜 Web 应用，基于 **Vue 3 + Tailwind CSS + 腾讯云 EdgeOne Pages（边缘函数 + KV 存储）** 构建，自带免费 HTTPS 二级域名（`*.edgeone.app`），支持中国大陆手机流量/Wi-Fi 免代理直连。

## 核心特性

- **仅限自家人访问**：首次设置家庭暗号即锁定，未登录状态下所有业务与图片接口均返回 `401`；内置按 IP 输错 5 次锁定 10 分钟保护；支持随时在“设置”中更换家庭暗号，旧设备立即下线。
- **按餐次协同点菜**：支持今天午餐/晚餐、明天午餐/晚餐切换，全家人往同一桌菜单加菜，可见点菜人称呼、随时添加忌口备注、勾选“已做好”或撤回。
- **自家菜谱管理**：内置 24 道常见中式家常菜，全员可自由增删改，支持手机拍照/相册选图并自动在客户端裁剪压缩上传。

---

## 本地运行与测试

```bash
# 安装依赖
npm install

# 启动本地全栈开发服务（局域网手机同 Wi-Fi 也可访问）
npm run dev

# 运行后端与门禁自动化测试
npm test

# 构建生产包
npm run build
```

本地开发模式下，数据自动持久化在项目根目录的 `.local-kv.json`（已加入 `.gitignore`）。

---

## 部署到腾讯云 EdgeOne Pages 获取免费域名

### 第 1 步：安装并登录 EdgeOne CLI

```bash
npm install -g edgeone
edgeone login --site china
```

> 如果是海外账号可使用 `edgeone login --site global`。命令会打开浏览器完成腾讯云/EdgeOne 授权登录。

### 第 2 步：首次部署拿到免费 `*.edgeone.app` 域名

在项目根目录执行：

```bash
npm run build
edgeone pages deploy -n family-menu
```

命令完成后会直接输出你的永久免费访问地址（例如 `https://family-menu-xxxx.edgeone.app`）。

### 第 3 步：创建并绑定免费 KV 存储（仅需一次）

1. 登录 [腾讯云 EdgeOne Pages 控制台](https://console.cloud.tencent.com/edgeone/pages)（或 [EdgeOne Makers 控制台](https://pages.edgeone.ai/)）。
2. 在左侧进入 **KV 存储**，新建一个命名空间（免费额度 1 GB，例如命名为 `family-menu-kv`）。
3. 进入刚才部署的 `family-menu` 项目 -> **项目设置 / KV 绑定**，将该命名空间绑定到项目，**变量名务必填写**：
   ```
   FAMILY_MENU_KV
   ```
4. （可选）在项目的 **环境变量** 中预先配置 `FAMILY_PASSCODE`（如 `88662026`），即可在上线瞬间自动完成家庭暗号初始化；如果不填，首次打开网址时会由你自己在手机页面上设定初始暗号。
5. 保存后重新触发一次部署（`edgeone pages deploy -n family-menu`），即可把免费域名发到家庭微信群使用！

### （可选）后续绑定自定义免费域名

如果以后希望换更短的免费域名（如 `dpdns.org`），可在 EdgeOne 项目设置 -> 自定义域名中直接添加，平台会自动签发免费 HTTPS 证书。
