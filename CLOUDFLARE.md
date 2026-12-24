# Cloudflare Pages 迁移说明

本分支（`cloudflare-pages`）是站点从 Netlify 迁到 Cloudflare Pages 的落地分支。`main` 仍然指向 Netlify 的现状，两边互不影响；等 Cloudflare 侧验收通过后再决定是否合并。

## 为什么换

Netlify 免费版已改成积分制：每月 300 credits、硬上限、不能充值、不结转，用完整个团队站点全部 `Site not available`。单价是生产部署 15 credits/次、带宽 20 credits/GB、Web 请求 2 credits/万次，等于**一个月只能跑 20 次生产部署**。本仓库近 30 天有 46 次提交，额度撑不住。

Cloudflare Pages 免费版：静态请求与带宽不限量，500 次构建/月，单站点 20,000 文件、单文件 25 MiB，Pages Functions 走 Workers Free 的 10 万请求/天。本仓库 5,029 个文件、最大单文件 21.94 MB，都在额度内。

## Cloudflare 和 Netlify 的三处不兼容

| 原来靠 Netlify 的什么 | Cloudflare 上为什么不行 | 现在的做法 |
| --- | --- | --- |
| `_redirects` 把 `/user/api/*` 反代到 Lambda（`200`） | Cloudflare 的 Proxying 只支持站内相对地址，**不能代理外部域名** | 写进 `_worker.js` 的 `proxyApi()` |
| `_redirects` 把 `/user/<route>` 回落到 `/user/index.html` | 官方文档：`_redirects` 的规则**不作用于 Functions 处理的请求**；高级模式下所有请求都进 `_worker.js` | 写进 `_worker.js` 的 `serveSpa()`，URL 保持原样，页面里的 `<base>` 照旧工作 |
| `_headers` 给 `/data/**` 放开 CORS | Function 返回的响应不吃 `_headers` | `_worker.js` 的 `serveData()` 自己补；`_routes.json` 又把 `/data/**` 排除在 Worker 外，走静态资源时 `_headers` 兜底 |

## 本分支改了哪些文件

- `_worker.js`：四段式处理——接口代理、`/data/**` 补 CORS、用户中心干净路由回落、其余交回静态资源。SPA 路由表与 `app.js` 的 `ROUTES` 对齐，另外补上了 Netlify 上一直漏配的 `/user/earnings`。
- `_routes.json`（新增）：只让 14 条路径进 Worker，其余静态资源直出，省 Workers 请求额度也更快。
- `_redirects`：清空规则，只留注释说明原因（主分支不要合并这个文件）。
- `_headers`：语法两平台通用，只补了注释。

## 上线步骤

1. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git，选 `wenchangyu213/fallen-maple`。
2. 生产分支先填 `cloudflare-pages`（验收完再改回 `main`）。
3. 构建命令留空，构建输出目录填 `/`（仓库根目录就是站点根，没有构建步骤）。
4. 首次部署后拿 `xxx.pages.dev` 逐条走下面的验收清单。
5. 域名：`luobinfenglin.top` 要在注册商把 NS 改成 Cloudflare 分配的两个 nameserver（Cloudflare 的 apex 记录需要托管 DNS，不能只加 CNAME），然后在 Pages 项目里 Custom domains 添加 `luobinfenglin.top` 和 `www`。切换期间有短暂解析空窗，建议低峰操作。

## 验收清单（在 pages.dev 上先跑一遍）

| 检查 | 期望 |
| --- | --- |
| `/` | 主站首页正常，样式和图片都在 |
| `/user/login` 直接刷新 | 200，出登录页；不是 404 |
| `/user/policy/0` 直接刷新 | 200，协议页正常，CSS 没丢 |
| `/user/earnings` 直接刷新 | 200（Netlify 上这条是 404，属于历史漏配） |
| 登录一次 | 请求打到 `/user/api/getLogin` 之类并且返回正常，浏览器控制台没有 CORS 报错 |
| `/data/prismbastion/cdk.cdk` | 响应头有 `access-control-allow-origin: *` |
| `/data/capitalsaga/activity.json` 的 OPTIONS | 204 |

本地已验证：用 Node 模拟 `env.ASSETS` 跑了上述分支逻辑（SPA 回落、`/data` CORS、接口预检、静态资源不被改写），7 项断言全过。

## 已知细节

- `config.js` 的接口前缀按**当前页面 URL** 算：`/user/login` → `/user/api/` 正确；`/user/policy/0` 这种两层路径会算成 `/user/policy/api/`。协议页不发请求，暂时没有影响，真要修就改成按 `<base>` 或写死 `/user/api/`。
- 每次请求进 Worker 都算 Workers 请求量，所以 `_routes.json` 的白名单尽量窄；以后新增前端路由，要同时改 `_worker.js` 的 `SPA_ROUTES` 和 `_routes.json` 的 `include`。
- 回退：Netlify 项目不要删，DNS 指回去即可。

## 额度对照（2026-12）

| | Netlify Free | Cloudflare Pages Free |
| --- | --- | --- |
| 静态带宽/请求 | 计入 300 credits（约 15 GB 或 150 万请求/月） | 不限量 |
| 部署次数 | 15 credits/次，约 20 次/月 | 500 次/月，1 并发 |
| 站点文件 | 无明确上限 | 20,000 个，单文件 25 MiB |
| 动态请求 | Functions compute 计 credits | Workers 10 万请求/天，10ms CPU/次 |
