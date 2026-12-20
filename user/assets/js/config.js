/**
 * 落饼枫林 · 个人中心网页版 · 配置
 *
 * host：后端接口地址，与小程序 app.js 中的 HOST 保持一致
 * 若用 `node server.js` 在本地 5173 端口启动，会自动走同源代理 /api/，避免浏览器跨域
 */
(function () {
  'use strict';

  var HOST = 'https://fd2w7fqcbxn5tjonr2eyg5rdk40tylhh.lambda-url.ap-northeast-1.on.aws/';

  /**
   * 接口前缀。后端不带 CORS 响应头，浏览器直连会被拦截，所以一律走同源代理：
   *  - 本地 `node server.js`（5173 端口）→ /api/
   *  - 线上静态托管 → 与页面同目录的 api/（由仓库根目录 _worker.js 转发到后端）
   *  - file:// 直接打开 → 退回直连后端，仅用于排查
   */
  var apiBase = (function () {
    if (/^https?:$/.test(location.protocol)) {
      if (location.port === '5173') return '/api/';
      try { return new URL('api/', location.href).href; } catch (e) { return HOST; }
    }
    return HOST;
  })();

  window.APP_CONFIG = {
    // 实际请求用的前缀
    host: apiBase,
    // 真实后端地址（代理模式下用于提示）
    originHost: HOST,
    // 代理端口，与 server.js 保持一致
    proxyPort: '5173',

    // 与小程序 utils/util.js 中完全相同的 RSA 公钥（密码加密用）
    rsaPublicKey: [
      '-----BEGIN PUBLIC KEY-----',
      'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAsYeh+oZskOh7QdH564dQ',
      '+m9FyApdbEVK8tZukvdngCO2ud4tJelGBO3XAHQnvZi9FPqQDGxczk34YBAuyRAT',
      'A2fVmGJ4sIlTC4ZHBdMligNrMhiJ36vNMmMgbaQaO3QlYcDva6as6U4za/Oh98y8',
      '+LgMv1cCJULA7sTePqZPLQ879oYWAkfe3J3mb6qa6WGlKcBRsFwDak9XTPFTlFEQ',
      '4wwJBDSquL9n1yNVVCYAWgQOopJto365mLnUuZHoN+ugBbY+Hps2NERkAVvQIzwx',
      '+LNtqaIkUpB9L6r3tuQ4pQ6wJWXvnpmKp9MDKETd0kg+mWFnvgxwubQsBY2ETI7U',
      'BQIDAQAB',
      '-----END PUBLIC KEY-----'
    ].join('\n'),

    /**
     * 旧版 REST 接口（对应小程序 app.js 中被注释的 api 映射）
     * 后端未开放的能力，把 features 里对应开关保持 false 即可
     */
    endpoints: {
      getLogin: 'getLogin',
      getUser: 'getUser',
      exCDK: 'exCDK',
      sendEmail: 'sendEmail',
      bindEmail: 'bindEmail',
      modifyPass: 'modifyPass',
      sendRetpEmail: 'sendRetpEmail',
      retriPass: 'retriPass',
      homeConfig: 'homeConfig',
      // 金币任务与奖励兑换（与游戏内看广告结算同源）
      adHome: 'adHome',
      walletHistory: 'walletHistory',
      walletExchange: 'walletExchange',
      walletBindPhone: 'walletBindPhone',
      adAppealReview: 'adAppealReview'
    },

    /**
     * 功能开关：以下能力均已用真实账号验证后端可用（2026-12）
     *  - dailyCheckin：每日签到，cmd 协议，返回 { bonusgrade, addBonusgrade }
     *  - cdk：兑换 CDK，REST /exCDK，无效码返回 errCode 100009「兑换码不存在」
     *  - modifyPassword：修改密码，REST /modifyPass
     *  - bindEmail：绑定/更换邮箱，REST /sendEmail + /bindEmail
     *  - resetPassword：找回密码，REST /sendRetpEmail + /retriPass（需先绑定邮箱）
     * 置为 false 时个人中心对应入口会自动隐藏
     */
    features: {
      dailyCheckin: true,
      cdk: true,
      modifyPassword: true,
      bindEmail: true,
      resetPassword: true,
      // 金币任务（游戏作品页折叠面板）与奖励兑换页
      tasks: true,
      exchange: true
    },

    // 本地缓存键名，与小程序 wx.getStorageSync 的 key 保持一致
    storageKeys: {
      token: 'AuthToken',
      user: 'LocalUser',
      avatar: 'AvatarUrl',
      agree: 'PolicyAgreed'
    }
  };
})();
