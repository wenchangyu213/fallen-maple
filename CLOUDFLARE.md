# Cloudflare Workers 迁移说明

本分支（`cloudflare-pages`，名字没改但实际走的是 Workers）是站点从 Netlify 迁出的落地分支。`main` 仍指向 Netlify 的现状，两边互不影响。

## 为什么换、为什么是 Workers

Netlify 免费版改成了积分制：每月 300 credits、硬上限、不能充值、不结转，用完整个团队站点全部 `Site not available`。单价是生产部署 15 credits/次、带宽 20 credits/GB、Web 请求 2 credits/万次，换算下来**一个月只有 20 次生产部署、约 15 GB 流量**。本仓库近 30 天 46 次提交，5,000 日活大约需要 300 GB/月流量，两个维度都撑不住。

选 Workers 而不是 Pages，是因为账号里已经找不到 Pages 建项入口，只剩「Set up your application（Workers Builds）」。功能上两者等价：静态资源都不计费、都支持 `_headers`/`_redirects`、都能用 `env.ASSETS` 取文件。

## 仓库结构

| 文件 | 作用 |
| --- | --- |
| `wrangler.jsonc` | 部署配置：Worker 入口、静态资源目录、`run_worker_first` 白名单 |
| `src/worker.js` | 唯一的 Worker 代码：接口反代、`/data` CORS、用户中心干净路由回落 |
| `.assetsignore` | 哪些仓库文件不当作静态资源上传（`.git`、`src`、配置、文档） |
| `_headers` | `/data/**` 的 CORS 响应头（未进 Worker 的静态请求走它） |
| `_redirects` | 空规则，只留注释。Cloudflare 不能代理外部域名，规则全在 Worker 里 |

## 静态与动态的划分（这是额度闸门）

`wrangler.jsonc` 里的 `assets.run_worker_first` 是一个数组：

```jsonc
"run_worker_first": [
  "/user/api/*",
  "/user/home", "/user/games", "/user/login", "/user/register",
  "/user/mine", "/user/exchange", "/user/earnings", "/user/cdk",
  "/user/pass", "/user/reset", "/user/email", "/user/policy", "/user/policy/*"
]
```

语义是「**只有命中这些路径才调用 Worker**」，其余请求全部由静态资源服务直接返回。所以：

- 图片、字体、`blogs/`、`games/`、`portfolio/`、`preview/`、`/data/**` → 不进 Worker，**不消耗每天 10 万次请求额度**。
- 用户中心 12 条前端路由和 `/user/api/*` → 进 Worker，负责 SPA 回落和 Lambda 反代。

⚠️ 新增前端路由必须两处同时改：`src/worker.js` 的 `SPA_ROUTES` 和 `wrangler.jsonc` 的 `run_worker_first`。漏了前者页面 404；漏了后者请求被静态服务接走、SPA 回落失效。

## 部署

**方式一：Workers Builds（对应 Dashboard 的 Set up your application）**

1. Workers & Pages → Create application → 选 `wenchangyu213/fallen-maple` → Begin setup。
2. Project name 填 `fallen-maple`（必须与 `wrangler.jsonc` 的 `name` 一致，否则会被当成另一个 Worker 新建）。
3. Build command 留空；Deploy command 保持 `npx wrangler deploy`；Preview command 保持 `npx wrangler preview`。
4. Save and Deploy。日志里应出现 `Read ... files from the assets directory`（扫描到的条目数，含被忽略的）和 `Total Upload: ~4 KiB`（这是 Worker 代码本身，静态资源另算）。

**方式二：本地发布**：`npx wrangler login` 后在仓库根执行 `npx wrangler deploy`。

## 验收清单（先在 `fallen-maple.<子域>.workers.dev` 跑）

| 检查 | 期望 |
| --- | --- |
| `/` | 主站首页正常，样式、图片都在 |
| `/user/login` 直接刷新 | 200 出登录页；不是 404 |
| `/user/policy/0` 直接刷新 | 200，CSS 没丢 |
| `/user/earnings` 直接刷新 | 200（Netlify 上这条一直 404，属历史漏配） |
| 登录一次 | 请求打到 `/user/api/...` 并正常返回，控制台无 CORS 报错 |
| `/data/prismbastion/cdk.cdk` | 响应头有 `access-control-allow-origin: *` |
| `/portfolio/games/star-tunnel-rush/src/settings.json` | 200（Cocos bundle，别被 `.assetsignore` 误伤） |

## 额度与风险

| 项 | 免费版 | 我们的用量 |
| --- | --- | --- |
| 静态资源请求/带宽 | 不计费、不设限 | 5,000 日活 ≈ 300 GB/月，随意 |
| Worker 请求 | 10 万次/天，超了命中的动态路径返回 Error 1027（静态资源仍可出） | 只有用户中心与接口，约 3,000 次/天 |
| 静态文件数 | 20,000 / 版本 | 约 5,000 |
| 单文件大小 | 25 MiB | 最大 21.94 MB（思源黑体 Bold） |

两个真实踩过的坑：

1. `.assetsignore` 里**不带前导斜杠的目录名会匹配任意层级**。最初写成 `src/`，把 `portfolio/games/*/src/`（Cocos 引擎 bundle）和 `preview/*/src/` 全排掉了，线上会白屏。现已全部改成根锚定：`/src/`、`/knowledges/`。
2. `_headers`、`_redirects` 会被 wrangler 当配置读取、不当资源上传，日志里 `Ignoring asset: _headers` 是正常现象，**不要**把它们写进 `.assetsignore`，否则 `/data` 的 CORS 会丢。

冲破 10 万/天时升 Workers Paid（$5/月，1,000 万请求/月）。

## 安全与限频

目标不是抗 DDoS（静态在边缘，Cloudflare 兜得住），而是**给滥用设上限**。两件事配套使用。

### 1. 来源暗号（Worker → Lambda）

Function URL 是公网公开地址，而且就写在前端源码里，任何人可以绕过 Cloudflare 直连。Worker 反代时会带上 `X-Origin-Verify`，后端在 `helpers/originGuard.js` 校验。

配置两步，顺序不能反：

1. Lambda 环境变量：`ORIGIN_VERIFY=<一段随机串>`，`ORIGIN_VERIFY_MODE=log`
2. Worker secret：`npx wrangler secret put ORIGIN_SECRET`（值必须与上面完全一致）

`log` 模式只记日志不拦，用来确认线上到底谁在调用。**等微信小程序（目前直连 Lambda、不带这个头）发版带上同一个头之后**，再把 `ORIGIN_VERIFY_MODE` 改成 `enforce`，否则会把线上小程序全部打挂。

豁免名单：`payoutCallback`（话费渠道回调，自带签名）、`payoutPoll` / `adDailySettle`（EventBridge 定时任务）。

注意它只挡「直连 Lambda」；攻击者打你自己的域名时是 Worker 替他带的暗号，那条链路要靠下面的限速和保留并发兜。

### 2. 验证码邮件限频（后端）

`/sendEmail`、`/sendRetpEmail` 会真发 163 邮件，被刷的后果是发件账号被网易判成垃圾邮件源（授权码失效、要人工申诉）。现在三条规则：

- 同一收件邮箱 60 秒冷却
- 同一 IP 每天 20 次
- 同一账号每天 5 次

状态存在 `COMMON_AD_COIN` 的 `RATE#mail` 前缀条目上，带 `ExpireAt` 由 TTL 清，不新建表、不影响原有 `U#`/`D#`/`DEV#`/`PO#`/`CFG` 查询。DynamoDB 异常时 fail-open（放行并打日志），避免数据库抖动时把正常用户挡在门外。

新增错误码：`100033` 来源校验失败、`100034` 发送过于频繁、`100035` 今日次数达上限。

### 3. 还没做的（都在控制台配，不在仓库里）

| 项 | 作用 | 建议 |
| --- | --- | --- |
| Cloudflare WAF 限速规则 | `/user/api/*` 每 IP 20 次/分钟 | 尽早配 |
| Lambda 保留并发 = 20 | 成本硬上限，超出的调用直接 429 且不计费 | 尽早配 |
| AWS 预算告警 $1 | 被刷当天就能收到通知 | 尽早配 |
| Function URL 改 `AWS_IAM` + SigV4 | 唯一能在「计费之前」拒掉直连的方案 | 真有异常流量再上 |

## Applixir 相关

Applixir 的站点审核门槛是每天至少 5,000 次广告曝光或日活，并要求在根域名放 `ads.txt`。目前仓库里既没有 `ads.txt`，也没有任何 applixir 代码。接入时把 `ads.txt` 放在仓库根目录即可：它不在 `run_worker_first` 名单里，会被当静态文件直出，也不受 SPA 回落影响。

## 回退

Netlify 项目不要删。域名解析指回 Netlify，或把 `main` 重新部署回去即可；`main` 分支从未改动。
