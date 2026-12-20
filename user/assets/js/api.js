/**
 * 落饼枫林 · 个人中心网页版 · 接口层
 * 对应小程序 pages/user/* 中的 wx.request 调用
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG;
  var TIMEOUT = 15000;

  /* ---------------- 本地存储 ---------------- */

  var Store = {
    get: function (key, fallback) {
      try {
        var raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        try { return JSON.parse(raw); } catch (e) { return raw; }
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 隐私模式忽略 */ }
    },
    remove: function (key) {
      try { localStorage.removeItem(key); } catch (e) { /* 忽略 */ }
    }
  };

  /* ---------------- RSA 加密（与小程序 encryptRSA 等价） ---------------- */

  var encryptor = null;

  function rsaEncrypt(text) {
    if (!window.JSEncrypt) throw new Error('加密组件未加载，请检查 jsencrypt.min.js');
    if (!encryptor) {
      encryptor = new window.JSEncrypt();
      encryptor.setPublicKey(CFG.rsaPublicKey);
    }
    var out = encryptor.encrypt(text);
    if (!out) throw new Error('密码加密失败，请重试');
    return out;
  }

  /* ---------------- 请求 ---------------- */

  function url(path) {
    if (/^https?:\/\//.test(path) || path.charAt(0) === '/') return path;
    return CFG.host.replace(/\/?$/, '/') + path.replace(/^\//, '');
  }

  var PROXY_MISS = 'PROXY_MISS';

  // 真正发请求：入参是完整地址
  function send(fullUrl, payload) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT) : null;

    return fetch(fullUrl, {
      method: 'POST',
      // 用 text/plain 发 JSON：这是「简单请求」，浏览器不会先发 OPTIONS 预检。\n      // 后端 Lambda 的 CORS 只在实际响应里回 Access-Control-Allow-Origin，预检它不应答，\n      // 所以一旦用 application/json 就会被预检卡死（小程序 wx.request 无同源策略，故不受影响）。\n      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify(payload || {}),
      signal: controller ? controller.signal : undefined,
      mode: 'cors',
      credentials: 'omit'
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) {
        // 404：代理不存在；405：静态托管不接受 POST（GitHub Pages 就是这种）——都视为「没有同源代理」
        if (res.status === 404 || res.status === 405) throw new Error(PROXY_MISS);
        throw new Error('服务异常（HTTP ' + res.status + '），请稍后重试');
      }
      return res.text().then(function (text) {
        try {
          return JSON.parse(text);
        } catch (e) {
          if (/^\s*</.test(text)) throw new Error(PROXY_MISS);
          throw new Error('返回数据格式异常，请稍后重试');
        }
      });
    }, function (err) {
      if (timer) clearTimeout(timer);
      if (err && err.name === 'AbortError') throw new Error('请求超时，请检查网络后重试');
      throw new Error('网络请求失败：后端未开启跨域（CORS），浏览器直连会被拦截，请走同源代理（node server.js 或 _worker.js）');
    });
  }

  // 直连地址（同源代理不可用时的兜底）
  function directUrl(path, useBase) {
    var base = (useBase || CFG.originHost).replace(/\/?$/, '/');
    if (path === CFG.host) return base;
    if (/^https?:\/\//.test(path)) return path;
    return base + String(path).replace(/^\/+/, '');
  }

  /**
   * 统一入口：默认走同源代理（CFG.host）
   * 若代理不存在（静态托管没部署 _worker.js，返回 404 或网页），自动退回直连后端再试一次；
   * 直连仍失败时会提示「后端未开启 CORS」，便于定位。
   */
  var directBase = null; // 直连兜底成功后记住，本页后续请求直接直连，不再每次白试一次代理

  function post(path, payload) {
    if (directBase) return send(directUrl(path, directBase), payload);
    return send(url(path), payload).catch(function (error) {
      var proxied = CFG.host !== CFG.originHost;
      if (error && error.message === PROXY_MISS && proxied) {
        return send(directUrl(path), payload).then(function (json) {
          directBase = CFG.originHost;
          return json;
        });
      }
      if (error && error.message === PROXY_MISS) {
        throw new Error('接口未连通：当前站点没有同源代理，请部署 _worker.js，或改用 node server.js 本地预览');
      }
      throw error;
    });
  }
  /* ---------------- 业务接口 ---------------- */

  // 登录返回里的 token 字段名不完全固定，逐层兜底取一次
  function pickToken(payload, depth) {
    depth = depth || 0;
    if (!payload || typeof payload !== 'object' || depth > 2) return '';

    var keys = ['token', 'Token', 'authToken', 'auth_token', 'accessToken',
                'access_token', 'session', 'sessionId', 'ticket'];
    for (var i = 0; i < keys.length; i++) {
      var value = payload[keys[i]];
      if ((typeof value === 'string' || typeof value === 'number') && value !== '') return String(value);
    }

    var nests = ['user', 'data', 'info', 'ret', 'detail'];
    for (var j = 0; j < nests.length; j++) {
      var nested = pickToken(payload[nests[j]], depth + 1);
      if (nested) return nested;
    }
    return '';
  }

  // 统一响应信封：{ retData: { data, errCode, errMsg } }，errCode 为 0 视为成功
  function unwrap(data) {
    var ret = data && data.retData;
    if (!ret || typeof ret !== 'object') throw new Error('返回数据异常，请稍后重试');
    var code = ret.errCode;
    var ok = code === 0 || code === '0' || ret.result === 'Success';
    if (!ok) throw new Error(ret.errMsg || ret.msg || '操作失败，请稍后重试');
    if (ret.data && typeof ret.data === 'object') return ret.data;
    if (ret.res && typeof ret.res === 'object') return ret.res;
    return ret;
  }

  // 普通帐号登录：cmd = fallenmaple_normalLogin
  function normalLogin(account, password) {
    return post(CFG.host, {
      cmd: 'fallenmaple_normalLogin',
      user: account,
      pass: rsaEncrypt(password)
    }).then(function (data) {
      window.__lastAuthResponse = data;
      var user = unwrap(data);
      var token = pickToken(user) || pickToken(data && data.retData);
      return { token: token, user: user };
    });
  }

  // 注册：cmd = fallenmaple_register
  function register(account, password, nickname) {
    return post(CFG.host, {
      cmd: 'fallenmaple_register',
      user: account,
      pass: rsaEncrypt(password),
      repass: '',
      name: nickname
    }).then(unwrap);
  }

  // 每日签到：cmd = fallenmaple_dailyCheckin，返回 { bonusgrade, addBonusgrade }
  function dailyCheckin(token) {
    return post(CFG.host, {
      cmd: 'fallenmaple_dailyCheckin',
      token: token
    }).then(unwrap);
  }

  // 旧版 REST 接口，同样使用 { retData: { data, errCode, errMsg } } 信封
  function legacy(name, payload) {
    var path = CFG.endpoints[name];
    if (!path) return Promise.reject(new Error('接口未配置'));
    return post(path, payload).then(unwrap);
  }

  // 以下为子页面接口，参数与小程序保持一致
  function exCdk(token, user, cdk) {
    return legacy('exCDK', { user: user, cdk: cdk, token: token });
  }
  function modifyPass(token, user, oldp, newp) {
    return legacy('modifyPass', { user: user, oldp: oldp, newp: newp, token: token });
  }
  function sendBindCode(token, user, name, email) {
    return legacy('sendEmail', { user: user, name: name || '', email: email, token: token });
  }
  function bindEmail(token, user, code) {
    return legacy('bindEmail', { user: user, code: code, token: token });
  }
  function sendResetCode(user, email) {
    return legacy('sendRetpEmail', { user: user, email: email });
  }
  function resetPass(user, email, code) {
    return legacy('retriPass', { user: user, email: email, code: code });
  }

  // 首页内容配置（公开接口，无登录态）
  function homeConfig() {
    return legacy('homeConfig', {});
  }

  // 用 Token 拉取最新用户资料
  function tokenLogin(token) {
    return legacy('getLogin', { token: token });
  }

  // 用帐号换取资料
  function userInfo(user) {
    return legacy('getUser', { user: user });
  }

  /* ---------------- 金币任务 / 奖励兑换 ---------------- */

  // 首页数据：钱包 + 该游戏的今日进度与任务（券由后端签发，网页端不消费）
  function adHome(token, gameId) {
    return legacy('adHome', { token: token, gameId: gameId || 'capital-saga' });
  }

  // 钱包汇总 + 兑换记录
  function walletHistory(token, limit) {
    return legacy('walletHistory', { token: token, limit: limit || 10 });
  }

  // 申请复核（仅审核中条目可申诉）
  function appealReview(token, date, reason) {
    return legacy('adAppealReview', { token: token, date: date, reason: reason || '' });
  }

  // 兑换话费档位：tier 为面额（元），phone 为空时后端沿用已绑定的号码
  function walletExchange(token, tier, phone) {
    return legacy('walletExchange', { token: token, tier: tier, phone: phone || '' });
  }

  // 绑定 / 更换充值手机号
  function walletBindPhone(token, phone) {
    return legacy('walletBindPhone', { token: token, phone: phone });
  }

  window.Api = {
    Store: Store,
    rsaEncrypt: rsaEncrypt,
    unwrap: unwrap,
    normalLogin: normalLogin,
    register: register,
    dailyCheckin: dailyCheckin,
    legacy: legacy,
    exCdk: exCdk,
    modifyPass: modifyPass,
    sendBindCode: sendBindCode,
    bindEmail: bindEmail,
    sendResetCode: sendResetCode,
    resetPass: resetPass,
    homeConfig: homeConfig,
    tokenLogin: tokenLogin,
    userInfo: userInfo,
    adHome: adHome,
    walletHistory: walletHistory,
    appealReview: appealReview,
    walletExchange: walletExchange,
    walletBindPhone: walletBindPhone
  };
})();