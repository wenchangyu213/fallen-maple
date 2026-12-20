# 落饼枫林 · 网页版

由微信小程序 `落饼枫林/miniprogram` 迁移而来的网页版，纯静态 HTML + CSS + 原生 JS，无需构建、无第三方运行时依赖（RSA 加密复用小程序内的 `jsencrypt`）。包含小程序 tabBar 的三个页面（首页 / 游戏 / 我的）以及账号相关的全部子页面。

## 运行

```bash
# 推荐：本地起一个带接口代理的静态服务（默认 5173 端口）
node server.js            # http://127.0.0.1:5173

# 换端口
# bash:       PORT=8080 node server.js
# PowerShell: $env:PORT=8080; node server.js
```

`server.js` 同时做两件事：静态托管本目录、把 `/api/*` 反向代理到后端，从而绕过浏览器跨域限制。页面检测到自己在 5173 端口时会自动使用 `/api/` 前缀。

直接双击 `index.html` 也能打开界面，但浏览器会拦截跨域请求（后端未返回 `Access-Control-Allow-Origin`），登录等操作会提示「网络请求失败」。要用 file:// 方式跑，需先在 AWS Lambda 函数 URL 上配置 CORS（允许来源、`content-type` 请求头、POST 方法）。

## 目录

```
user/
├─ index.html              应用外壳（顶栏 / 视图容器 / 提示与加载层）
├─ server.js               本地静态服务 + /api 反向代理（零依赖）
└─ assets/
   ├─ css/app.css          全部样式
   ├─ img/default_head.jpg 默认头像（来自小程序）
   ├─ img/banner.jpg      首页 Banner 兜底图（来自小程序）
   ├─ img/game-stock.jpg  股市风云录图标（来自小程序）
   ├─ img/logo-mark.png   工作室标志（导航与移动端顶栏用，去底透明）
   ├─ img/favicon.ico     站点图标（16/24/32/48/64 多尺寸）
   ├─ img/favicon-192.png / favicon-32.png / apple-touch-icon-180.png
   └─ js/
      ├─ config.js         后端地址、RSA 公钥、接口映射、功能开关
      ├─ api.js            本地存储、RSA 加密、请求封装、业务接口
      ├─ policy.js         用户协议 / 隐私政策 / 登录说明文本
      ├─ content.js        首页 Banner / 精选内容 / 游戏列表的本地兜底数据
      ├─ app.js            路由、视图渲染、表单校验、交互
      └─ jsencrypt.min.js  RSA 加密库（复制自 miniprogram/utils）
```

## 功能对照

| 小程序页面 | 网页路由 | 说明 |
| --- | --- | --- |
| `pages/index` | `/user/home` | 首页：活动 Banner 轮播（数据取自 `/homeConfig`，失败回退本地 `content.js`）+ 精选内容卡片列表 + 空态 |
| `pages/games` | `/user/games` | 游戏作品列表（图标、名称、标签、简介、热度 / 关注 / 更新）；「点击下载」直连 PGYER 直装包（`/app/install/<aKey>` 会 302 到签名 APK），iOS 退回 PGYER 分发页；每张游戏卡下方挂可折叠的「金币任务」面板（今日进度、倍率、各档位奖励，数据取自 `/adHome`） |
| `pages/user`（未登录） | `/user/login` | 账号密码登录、协议勾选，注册 / 忘记密码 / 登录说明入口 |
| `pages/user`（已登录） | `/user/mine` | 用户中心：信息卡（头像、昵称、账号、ID、刷新）+ 积分 / 等级 / 邮箱三格 + 金币余额卡（余额 / 兑换入口）+ 功能宫格 + 关于 + 退出登录 |
| `pages/user-register` | `/user/register` | 账号 / 密码 / 重复密码 / 昵称 |
| `pages/user-excdk` | `/user/cdk` | 兑换 CDK |
| —（后端 `adcoin` 钱包能力） | `/user/exchange` | 兑换话费券：金币余额、兑换安全提示、话费券档位（标注面额 + 所需金币）、充值手机号、提交兑换、兑换记录；档位在 `content.js` 的 `walletTiers` 里配（`{ tier, coin, label? }`，`tier` 必须与后端 `adcoin` 的 tiers 一致，金币数以后端 `adHome.tierNeed` 为准） |
| `pages/user-modifypassword` | `/user/pass` | 修改密码（成功后自动退出，需用新密码重新登录） |
| `pages/user-bindemail` | `/user/email` | 绑定 / 更换邮箱（先发验证码，再提交验证码） |
| `pages/user-retPass` | `/user/reset` | 邮箱验证码找回密码（需先绑定邮箱，新密码可一键复制） |
| `pages/user-policy` | `/user/policy/:type` | 用户协议（0）、隐私政策（1）、登录说明（2） |
| `pages/user-bindwx` | — | 微信登录 / 绑定微信属平台专有能力，网页版不迁移 |

## 响应式

- **手机（<600px）**：整屏卡片 + 顶部标题栏 + 底部 tabBar（首页 / 游戏 / 我的，仅这三页显示），表单与协议页走居中卡片。
- **平板（600–899px）**：顶栏做成圆角浮层，内容收窄到 680px，tabBar 保留。
- **桌面（≥900px）**：隐藏 tabBar，换成站点式顶部导航（品牌 + 首页 / 游戏 / 我的 + 右上角登录态）。首页 Banner 16:6、精选内容三列栅格、游戏卡片列表；个人中心身份卡横跨整行、下方内容收窄居中。

路由用 History API（地址里没有 `#`）：`/user/login`、`/user/mine`、`/user/policy/0` 都是可直接分享、可直接刷新的真实路径。旧的 `#/xxx` 链接打开后会自动换成 `/user/xxx`。深层路由靠 `index.html` 里注入的 `<base>` 保证 `assets/` 相对路径不跑偏；Netlify 侧由 `_redirects` 把这些路径回落到 `index.html`，本地 `node server.js` 也对无扩展名路径做同样回落。

登录状态存 `localStorage`（`AuthToken` / `LocalUser` / `AvatarUrl` / `PolicyAgreed`），键名与小程序 `wx.getStorageSync` 一致。

## 接口契约

后端所有接口统一返回同一信封：

```json
{ "retData": { "data": {}, "errCode": 0, "errMsg": "Success" }, "timestamp": "1797300480" }
```

`errCode === 0` 才算成功，失败直接弹 `errMsg`（如 `100002`「账号或密码错误」、`100005`「令牌校验失败」、`100009`「兑换码不存在」）。数据体在 `retData.data`，登录 token 在 `retData.data.token`。

`api.js` 的 `unwrap()` 统一解包：以 `errCode` 判定，兼容旧字段 `result === 'Success'`，返回 `retData.data`；登录另用 `pickToken()` 逐层兜底取 token。

| 接口 | 入参 | 返回 data |
| --- | --- | --- |
| `cmd: fallenmaple_normalLogin` | `user`、`pass`（RSA） | 用户字段 + `token` |
| `cmd: fallenmaple_register` | `user`、`pass`（RSA）、`repass: ""`、`name` | — |
| `cmd: fallenmaple_dailyCheckin` | `token` | `bonusgrade`、`addBonusgrade` |
| `/getLogin` | `token` | 用户字段（不含 token，用于「刷新」资料） |
| `/exCDK` | `user`、`cdk`、`token` | 兑换结果 |
| `/modifyPass` | `user`、`oldp`、`newp`、`token` | — |
| `/sendEmail` | `user`、`name`、`email`、`token` | — |
| `/bindEmail` | `user`、`code`、`token` | — |
| `/sendRetpEmail` | `user`、`email` | — |
| `/retriPass` | `user`、`email`、`code` | 新密码 |
| `/adHome` | `token`、`gameId` | `wallet`（balance / pending / rate / tiers 相关）、`game`（today / tasks / mult / cooling）、`tiers`、`phone` |
| `/walletHistory` | `token`、`limit` | `wallet`、`payouts`（兑换记录） |
| `/walletExchange` | `token`、`tier`（面额，元）、`phone`（空则沿用已绑定） | `outBillNo`、`status`、`faceValue`、`wallet` |
| `/walletBindPhone` | `token`、`phone` | `phone`（脱敏） |

密码用 `config.js` 里的 RSA 公钥加密后再提交，公钥与小程序 `utils/util.js` 一致，两端共用同一后端。

## 功能开关

```js
features: {
  dailyCheckin: true,     // 每日签到
  cdk: true,              // 兑换 CDK
  modifyPassword: true,   // 修改密码
  bindEmail: true,        // 绑定 / 更换邮箱
  resetPassword: true,    // 找回密码（登录页「忘记密码」）
  tasks: true,            // 金币任务面板（游戏页，折叠）
  exchange: true          // 话费券兑换页与个人中心金币卡片
}
```

以上接口均已用真实账号验证可用；置为 `false` 时个人中心对应入口自动隐藏。

## 与小程序实现的差异

- 登录页无顶栏（不显示「我的」），只有居中的「用户登录」+ 一行说明，无品牌块；页面名写入浏览器标签页（如「用户登录 · 落饼枫林」）。
- 用户中心按主流 App 重做：顶部渐变信息卡 + 三格数据（积分 / 等级 / 邮箱）+ 四宫格功能入口 + 关于列表 + 独立退出按钮；右上「刷新」调用 `/getLogin` 拉取最新资料。
- 小程序里兑换 CDK 是写死的 `return`（固定提示「无效的CDK」），改密 / 绑邮箱 / 找回密码入口被注释；网页版全部接真实接口并已跑通。
- 协议文本做了平台通用化：不出现「微信 / 小程序」等平台名称，统一表述为「本平台」；登录说明按网页版改写。
- 表单校验由 weui 的 `mp-form` 规则改为原生实现，提示文案保持一致；提示与加载状态改为网页版 toast / 浮层。
- 兑换档位：面额与顺序来自前端 `content.js` 的 `walletTiers`，所需金币优先取后端 `adHome.tierNeed`（后端才是真正扣币方），后端没给时才用本地 `coin`。档位值必须与后端 `adcoin` 的 tiers 一致，否则会报「请选择有效的兑换档位」。\n- 兑换页顶部有防诈骗提示块（`.risk`）：声明全程免费、不索要验证码/银行卡/密码、扫码转账均为诈骗、只通过页面手机号与官方邮箱联系，并附免责说明。改文案在 `app.js` 的 `renderExchange()` 里 `riskHtml`。\n- 金币（话费币）任务与奖励兑换是后端 `adcoin` 服务已有的能力，小程序端未做入口；网页版补了个人中心金币卡、游戏卡折叠任务面板和 `/user/exchange` 话费券兑换页。记币在游戏内看激励视频时完成；待确认 → 可兑的结算由后台批次处理，网页端只读进度、做兑换，不参与发币。
## 部署与跨域（重要）

线上由 Netlify 托管（`luobinfenglin.top`）。后端 Lambda 的 CORS 只在**实际响应**里回 `access-control-allow-origin`，对 `OPTIONS` 预检不应答（返回 200 但无 CORS 头），因此前端做了两件事：

1. **请求体用 `text/plain;charset=UTF-8` 发 JSON**。这属于「简单请求」，浏览器不发预检，直接请求，响应带的 `Access-Control-Allow-Origin` 就能通过；后端只看 body，不看 Content-Type，照常解析。
2. **仓库根目录 `_redirects` 做同源反代**：`/user/api/*` → Lambda。同源之后连 CORS 都不需要，`POST /user/api/` 实测 200。

`config.js` 的前缀策略与兜底：

| 打开方式 | 请求前缀 | 说明 |
| --- | --- | --- |
| `node server.js`（5173） | `/api/` | 内置反向代理 |
| Netlify / 其它静态托管 | 页面同目录 `api/` | 命中 `_redirects`；返回 404 或 405 时自动改走直连后端，成功后记住前缀 |

> 以前用 `application/json` 会被预检卡死，现象是「网络请求失败 / net::ERR_FAILED」；微信小程序用 `wx.request`，不受同源策略约束，所以同一套后端在小程序里一直正常。这就是「小程序能登、网页登不上」的原因。
## 适配

顶栏标题绝对定位居中，左右按钮宽度不影响居中位置。手机（320 / 360 / 430 px）满屏展示；≥600 px 起改为 460 px 卡片 + 圆角阴影，**卡片高度随内容自适应**（内容少时垂直居中，内容超屏时贴顶并整页滚动），不再拉满整屏。提示 toast 固定在视口顶部居中，与卡片高度无关。768 / 1366 / 1669 / 1440 px 下均无横向溢出。
