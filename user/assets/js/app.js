/**
 * 落饼枫林 · 个人中心网页版
 * 由小程序 pages/user（登录 / 注册 / 个人中心 / 兑换 CDK / 协议）迁移
 */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG;
  var Api = window.Api;
  var Store = Api.Store;
  var K = CFG.storageKeys;

  var DEFAULT_AVATAR = 'assets/img/default_head.jpg';

  var state = {
    user: Store.get(K.user, null),
    token: Store.get(K.token, '') || '',
    agreed: Store.get(K.agree, false) === true,
    lastAccount: ''
  };

  var el = {
    shell: document.querySelector('.shell'),
    topnav: document.getElementById('topnav'),
    navUser: document.getElementById('topnav-user'),
    tabbar: document.getElementById('tabbar'),
    topbar: document.getElementById('topbar'),
    view: document.getElementById('view'),
    title: document.getElementById('topbar-title'),
    back: document.getElementById('btn-back'),
    action: document.getElementById('topbar-action'),
    toast: document.getElementById('toast'),
    loading: document.getElementById('loading'),
    loadingText: document.getElementById('loading-text')
  };

  /* ============================ 通用 UI ============================ */

  var toastTimer = null;

  function toast(message, type) {
    el.toast.textContent = message;
    el.toast.className = 'toast is-show' + (type ? ' is-' + type : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.className = 'toast';
    }, type === 'error' ? 3200 : 2200);
  }

  function showLoading(text) {
    el.loadingText.textContent = text || '加载中';
    el.loading.hidden = false;
  }

  function hideLoading() {
    el.loading.hidden = true;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function busy(button, text) {
    if (!button) return function () {};
    var original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<span class="btn__spinner"></span><span>' + escapeHtml(text || '处理中') + '</span>';
    return function () {
      button.disabled = false;
      button.innerHTML = original;
    };
  }

  function shortEmail(email) {
    if (!email) return '未绑定';
    return email.length >= 15 ? email.slice(0, 12) + '…' : email;
  }

  // 简易对话框
  function showDialog(options) {
    closeDialog();
    var mask = document.createElement('div');
    mask.className = 'dialog-mask';
    mask.innerHTML =
      '<div class="dialog" role="dialog" aria-modal="true">' +
        '<div class="dialog__title">' + escapeHtml(options.title || '提示') + '</div>' +
        '<div class="dialog__body">' + (options.html || '') + '</div>' +
        '<div class="dialog__actions">' +
          '<button type="button" class="dialog__btn" data-dialog-cancel>' + escapeHtml(options.cancelText || '关闭') + '</button>' +
          (options.onConfirm ? '<button type="button" class="dialog__btn dialog__btn--primary" data-dialog-ok>' + escapeHtml(options.confirmText || '确定') + '</button>' : '') +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);

    mask.addEventListener('click', function (event) {
      if (event.target === mask || event.target.hasAttribute('data-dialog-cancel')) {
        closeDialog();
        return;
      }
      if (event.target.hasAttribute('data-dialog-ok')) {
        closeDialog();
        if (options.onConfirm) options.onConfirm();
      }
    });
    return mask;
  }

  function closeDialog() {
    var old = document.querySelector('.dialog-mask');
    if (old) old.parentNode.removeChild(old);
  }

  /* ============================ 表单校验 ============================ */

  function fieldNode(form, name) {
    return form.querySelector('[data-field="' + name + '"]');
  }

  function setFieldError(form, name, message) {
    var box = form.querySelector('[data-error="' + name + '"]');
    var field = box ? box.closest('.field') : null;
    if (box) box.textContent = message || '';
    if (field) field.classList.toggle('is-invalid', !!message);
  }

  function clearErrors(form) {
    Array.prototype.forEach.call(form.querySelectorAll('[data-error]'), function (box) {
      box.textContent = '';
      var field = box.closest('.field');
      if (field) field.classList.remove('is-invalid');
    });
  }

  /**
   * rules: [{ name, required, message, test(value, form) -> string|'' }]
   */
  function validate(form, rules) {
    var firstMessage = '';
    rules.forEach(function (rule) {
      var input = fieldNode(form, rule.name);
      var value = input ? input.value.trim() : '';
      var message = '';

      if (rule.required && !value) {
        message = rule.message || '该项为必填';
      } else if (rule.test) {
        message = rule.test(value, form) || '';
      }

      setFieldError(form, rule.name, message);
      if (message && !firstMessage) firstMessage = message;
    });
    return { ok: !firstMessage, message: firstMessage };
  }

  var ACCOUNT_RE = /^[a-zA-Z0-9]+$/;
  var EMAIL_RE = /^[\w.+-]+@[\w-]+\.[\w.-]+$/;

  /* ============================ 视图：登录 ============================ */

  function renderLogin() {
    // 登录页不显示顶栏标题（保持清爽），登录说明入口在表单底部
    setHeader({ bare: true, docTitle: '用户登录' });

    return '' +
      '<div class="auth-top"><a data-link="home">← 返回首页</a></div>' +
      '<section class="auth-head auth-head--center">' +
        '<h1 class="auth-title">用户登录</h1>' +
        '<p class="auth-sub">登录后可同步积分、每日签到与兑换记录</p>' +
      '</section>' +
      '<form class="form" data-form="login" novalidate>' +
        '<label class="field">' +
          '<span class="field__label">账号</span>' +
          '<input class="input" type="text" data-field="user" maxlength="16" placeholder="请输入落枫帐号" autocomplete="username" ' +
            'value="' + escapeHtml(state.lastAccount) + '" />' +
          '<span class="field__error" data-error="user"></span>' +
        '</label>' +
        '<label class="field">' +
          '<span class="field__label">密码</span>' +
          '<span class="input-wrap">' +
            '<input class="input input--with-eye" type="password" data-field="pass" maxlength="16" placeholder="请输入密码" autocomplete="current-password" />' +
            '<button class="eye" type="button" data-toggle-pass>显示</button>' +
          '</span>' +
          '<span class="field__error" data-error="pass"></span>' +
        '</label>' +
        '<label class="agree" id="agree-row">' +
          '<input type="checkbox" data-field="agree"' + (state.agreed ? ' checked' : '') + ' />' +
          '<span>阅读并同意<a data-link="policy/0">《用户协议》</a>及<a data-link="policy/1">《隐私条款》</a></span>' +
        '</label>' +
        '<button class="btn btn--primary" type="submit">登录</button>' +
        '<div class="form-links">' +
          '<a data-link="register">注册账号</a>' +
          (CFG.features.resetPassword ? '<a data-link="reset">忘记密码</a>' : '') +
          '<a data-link="policy/2">登录遇到问题？</a>' +
        '</div>' +
      '</form>';
  }

  function onLoginSubmit(form) {
    clearErrors(form);
    var agree = form.querySelector('[data-field="agree"]');
    var result = validate(form, [
      { name: 'user', required: true, message: '帐号是必填项', test: function (v) {
          return ACCOUNT_RE.test(v) ? '' : '仅支持字母和数字';
        } },
      { name: 'pass', required: true, message: '密码是必填项' }
    ]);

    var agreeRow = document.getElementById('agree-row');
    if (agreeRow) agreeRow.classList.toggle('is-invalid', !agree.checked);

    if (!result.ok) { toast(result.message, 'error'); return; }
    if (!agree.checked) { toast('请先阅读并同意《用户协议》及《隐私条款》', 'error'); return; }

    var account = fieldNode(form, 'user').value.trim();
    var password = fieldNode(form, 'pass').value;
    var button = form.querySelector('button[type="submit"]');
    var restore = busy(button, '登录中');

    Api.normalLogin(account, password).then(function (data) {
      restore();

      state.token = data.token || '';
      state.user = data.user || { user: account };
      state.lastAccount = account;
      Store.set(K.token, state.token);
      Store.set(K.user, state.user);
      Store.set(K.agree, true);

      if (!state.token) {
        console.warn('[login] 登录成功，但返回数据中没有取到 token：', window.__lastAuthResponse);
      }

      toast('登录成功', 'ok');
      navigate('mine');
    }).catch(function (error) {
      restore();
      toast(error.message || '登录失败', 'error');
    });
  }

  /* ============================ 视图：注册 ============================ */

  function renderRegister() {
    setHeader({ title: '用户注册', back: 'login' });

    return '' +
      '<p class="lead">帐号仅支持字母和数字，注册后即可登录并参与签到</p>' +
      '<form class="form" data-form="register" novalidate>' +
        fieldText('user', '账号', '请输入帐号（字母或数字，最多 16 位）', { maxlength: 16, autocomplete: 'username' }) +
        fieldPassword('pass', '密码', '请输入密码（最多 16 位）', { maxlength: 16 }) +
        fieldPassword('repass', '重复密码', '请再次输入密码', { maxlength: 16 }) +
        fieldText('name', '用户昵称', '请输入昵称，最多 16 个字', { maxlength: 16 }) +
        '<button class="btn btn--primary" type="submit">注册</button>' +
        '<div class="form-links"><a data-link="login">已有帐号，去登录</a></div>' +
      '</form>';
  }

  function onRegisterSubmit(form) {
    clearErrors(form);
    var result = validate(form, [
      { name: 'user', required: true, message: '帐号是必填项', test: function (v) {
          return ACCOUNT_RE.test(v) ? '' : '仅支持字母和数字';
        } },
      { name: 'pass', required: true, message: '密码是必填项' },
      { name: 'repass', required: true, message: '请再次输入密码', test: function (v, f) {
          return v === fieldNode(f, 'pass').value ? '' : '两次密码不一致';
        } },
      { name: 'name', required: true, message: '昵称是必填项' }
    ]);

    if (!result.ok) { toast(result.message, 'error'); return; }

    var account = fieldNode(form, 'user').value.trim();
    var password = fieldNode(form, 'pass').value;
    var nickname = fieldNode(form, 'name').value.trim();
    var button = form.querySelector('button[type="submit"]');
    var restore = busy(button, '注册中');

    Api.register(account, password, nickname).then(function () {
      restore();
      state.lastAccount = account;
      toast('注册成功，请登录', 'ok');
      navigate('login');
    }).catch(function (error) {
      restore();
      toast(error.message || '注册失败', 'error');
    });
  }

  /* ============================ 视图：个人中心 ============================ */

  var ICON = {
    checkin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="15" rx="3"/><path d="M8 3.5v4M16 3.5v4M3.5 10.5h17"/><path d="m9.2 15.4 2 2 3.6-3.6"/></svg>',
    ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.6" y="7" width="18.8" height="10" rx="2.4"/><path d="M9 7v10" stroke-dasharray="2 2.2"/><path d="M12.2 10.6h6.2M12.2 13.4h4.2" stroke-width="1.5"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4.2" y="10.2" width="15.6" height="9.8" rx="2.6"/><path d="M8 10.2V7.6a4 4 0 0 1 8 0v2.6"/><path d="M12 14v2.2"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.2" y="5.4" width="17.6" height="13.2" rx="2.6"/><path d="m4.4 7.6 7.6 5 7.6-5"/></svg>',
    coin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.4"/><path d="M12 7.6v8.8M9.4 10.2h4.2a1.9 1.9 0 0 1 0 3.8H9.4"/></svg>',
    gift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.4" y="9" width="17.2" height="11.4" rx="2.2"/><path d="M2.6 9h18.8v3.2H2.6zM12 9v11.4"/><path d="M12 9c-1.4-3.2-6.2-3-5.4.5M12 9c1.4-3.2 6.2-3 5.4.5"/></svg>'
  };

  function currentAccount() {
    var user = state.user || {};
    return user.username || user.user || '';
  }

  function tile(action, icon, label, disabled) {
    return '' +
      '<button type="button" class="tile" data-action="' + action + '"' + (disabled ? ' disabled' : '') + '>' +
        '<span class="tile__icon">' + icon + '</span>' +
        '<span class="tile__label">' + escapeHtml(label) + '</span>' +
      '</button>';
  }

  function renderMine() {
    setHeader({ title: '个人中心', back: null });
    if (CFG.features.exchange) ensureWallet();

    var user = state.user || {};
    var account = currentAccount();
    var nickname = user.nickname || account || '默认昵称';
    var avatar = Store.get(K.avatar, '') || user.avatarUrl || DEFAULT_AVATAR;
    var points = (user.bonusgrade === undefined || user.bonusgrade === null || user.bonusgrade === '') ? '0' : user.bonusgrade;
    var level = (user.vipgrade === undefined || user.vipgrade === null || user.vipgrade === '') ? '—' : 'VIP' + user.vipgrade;
    var emailText = user.email ? shortEmail(user.email) : '未绑定';

    var tiles = [];
    if (CFG.features.dailyCheckin && !user.wxid) tiles.push(tile('checkin', ICON.checkin, '每日签到', !state.token));
    if (CFG.features.exchange) tiles.push(tile('exchange', ICON.coin, '话费券', !state.token));
    if (CFG.features.cdk) tiles.push(tile('cdk', ICON.ticket, '兑换 CDK', false));
    if (CFG.features.modifyPassword) tiles.push(tile('pass', ICON.lock, '修改密码', false));
    if (CFG.features.bindEmail) tiles.push(tile('email', ICON.mail, user.email ? '更换邮箱' : '绑定邮箱', false));

    var aboutRows = [
      row('policy/0', '用户协议', '', ''),
      row('policy/1', '隐私政策', '', ''),
      row('policy/2', '登录说明', '', '')
    ].join('');

    var heroHtml = '' +
      '<section class="hero">' +
        '<div class="hero__main">' +
          '<img class="hero__avatar" src="' + escapeHtml(avatar) + '" alt="头像" onerror="this.src=\'' + DEFAULT_AVATAR + '\'" />' +
          '<div class="hero__info">' +
            '<div class="hero__name">' + escapeHtml(nickname) + '</div>' +
            '<div class="hero__meta">' +
              (account ? escapeHtml('@' + account) : '') +
              (user.id ? '<span class="hero__dot">·</span>ID ' + escapeHtml(user.id) : '') +
            '</div>' +
          '</div>' +
          '<button type="button" class="hero__refresh" data-action="refresh">刷新</button>' +
        '</div>' +
        '<div class="hero__stats">' +
          '<div class="hero__stat"><b>' + escapeHtml(String(points)) + '</b><span>积分</span></div>' +
          '<div class="hero__stat"><b>' + escapeHtml(String(level)) + '</b><span>等级</span></div>' +
          '<div class="hero__stat"><b title="' + escapeHtml(user.email || '') + '">' + escapeHtml(emailText) + '</b><span>邮箱</span></div>' +
        '</div>' +
      '</section>' +
      (state.token ? '' : '<div class="form-tip">当前会话未取到登录凭证，签到等操作暂不可用；请退出登录后重试。</div>');

    var restHtml = '' +
      (CFG.features.exchange ? walletCardHtml() : '') +
      (tiles.length ? '<div class="tiles">' + tiles.join('') + '</div>' : '') +
      '<div class="group__title">关于</div>' +
      '<div class="group">' + aboutRows + '</div>' +
      '<button type="button" class="btn btn--quiet" data-action="logout">退出登录</button>' +
      '<p class="mine__foot">网页版 v1.1</p>';

    return '<div class="mine-grid">' +
      '<div class="mine-side">' + heroHtml + '</div>' +
      '<div class="mine-main">' + restHtml + '</div>' +
    '</div>';
  }

  function onRefresh() {
    if (!state.token) { toast('登录凭证缺失，请退出后重新登录', 'error'); return; }
    showLoading('刷新中');
    Api.tokenLogin(state.token).then(function (info) {
      hideLoading();
      var merged = Object.assign({}, info || {}, { token: state.token });
      state.user = merged;
      Store.set(K.user, merged);
      wallet.loaded = false;
      ensureWallet(true);
      toast('已更新最新资料', 'ok');
      render();
    }).catch(function (error) {
      hideLoading();
      toast(error.message || '刷新失败', 'error');
    });
  }
  function row(action, label, hint, tag, disabled, danger) {
    return '' +
      '<button type="button" class="row' + (danger ? ' row--danger' : '') + '" ' +
        'data-action="' + action + '"' + (disabled ? ' disabled' : '') + '>' +
        '<span class="row__label">' + escapeHtml(label) + '</span>' +
        (hint ? '<span class="row__hint">' + escapeHtml(hint) + '</span>' : '') +
        (tag ? '<span class="row__tag' + (tag === '可用' ? ' row__tag--brand' : '') + '">' + escapeHtml(tag) + '</span>' : '') +
        (danger ? '' : '<span class="row__chevron"></span>') +
      '</button>';
  }

  function onCheckin() {
    if (!state.token) { toast('登录凭证缺失，请退出后重新登录', 'error'); return; }
    showLoading('签到中');
    Api.dailyCheckin(state.token).then(function (ret) {
      hideLoading();
      var user = Object.assign({}, state.user || {});
      if (ret.bonusgrade !== undefined && ret.bonusgrade !== null) user.bonusgrade = ret.bonusgrade;
      state.user = user;
      Store.set(K.user, user);
      toast('签到成功，获得积分 +' + (ret.addBonusgrade != null ? ret.addBonusgrade : 0), 'ok');
      render();
    }).catch(function (error) {
      hideLoading();
      toast(error.message || '签到失败', 'error');
    });
  }

  function onLogout() {
    state.user = null;
    state.token = '';
    Store.remove(K.token);
    Store.remove(K.user);
    Store.remove(K.avatar);
    // 换账号时清掉金币与任务缓存，避免残留上一位用户的数据
    coin.games = {};
    coin.wallet = null;
    coin.tiers = [];
    coin.phone = '';
    coin.loaded = false;
    coin.error = '';
    wallet.loaded = false;
    wallet.payouts = [];
    pickedTier = 0;
    toast('已退出登录');
    navigate('login', true);
  }

  /* ============================ 金币 · 任务 · 兑换 ============================ */

  /**
   * 数据来源（后端 adcoin 服务）：
   *  - adHome：钱包 + 指定游戏今日进度与任务档位（看视频 / 点击广告的里程奖励）
   *  - walletHistory：钱包汇总 + 话费券兑换记录
   *  - walletExchange：按档位扣金币建单（档位对应话费券，页面只展示金币）
   * 金币结算发生在游戏内看广告时，网页端只读进度、做兑换。
   */

  var coin = {
    loading: false,
    loaded: false,
    games: {},     // gameId -> game 视图（today / tasks / mult / cooling）
    wallet: null,  // 账户视图（balance / pending / rate / tiers 等）
    tiers: [],
    tierNeed: {},  // 后端每档所需金币：tier -> coin
    phone: '',
    active: true,
    error: ''
  };

  var wallet = { loading: false, loaded: false, payouts: [], days: [], error: '' };

  var tasksOpen = {};      // gameId -> 折叠面板是否展开
  var pickedTier = 0;      // 兑换页选中的话费券档位

  var PAYOUT_STATUS = {
    created: '已提交，充值处理中',
    reviewing: '已提交，等待发放',
    processing: '充值处理中',
    done: '已到账',
    failed: '发放失败',
    canceled: '已取消'
  };

  function num(value) {
    var n = Number(value);
    return isFinite(n) ? n : 0;
  }

  function fmtNum(value) {
    return String(Math.round(num(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function rateOf() {
    return num(coin.wallet && coin.wallet.rate);
  }

  /**
   * 兑换档位表：[{ tier, coin, label }]
   *  - 面额与文案以 content.js 的 walletTiers 为准（后端只返回纯面额数组，没有文案）
   *  - 金币数优先用后端 adHome.tierNeed（后端是唯一扣币方，避免两边不一致）
   *  - 后端没返回时用本地 coin，再不行按 tier × rate 推算
   */
  function tierTable() {
    var local = contentOf().walletTiers || [];
    var serverNeed = coin.tierNeed || {};
    if (local.length) {
      return local.map(function (item) {
        var tier = num(item.tier);
        var serverCoin = num(serverNeed[tier]);
        return {
          tier: tier,
          coin: serverCoin || num(item.coin),
          label: item.label || (tier + '元话费券')
        };
      }).filter(function (item) { return item.tier > 0; });
    }
    return (coin.tiers || []).map(function (item) {
      var isObj = item && typeof item === 'object';
      var tier = isObj ? num(item.tier || item.value || item.id) : num(item);
      var coinNeed = isObj ? num(item.coin || item.need) : num(serverNeed[tier]);
      return {
        tier: tier,
        coin: coinNeed || Math.round(tier * rateOf()),
        label: tier + '元话费券'
      };
    }).filter(function (item) { return item.tier > 0; });
  }

  /** 档位对应的金币数 */
  function coinOfTier(tier) {
    var hit = tierTable().filter(function (item) { return item.tier === num(tier); })[0];
    return hit ? hit.coin : Math.round(num(tier) * rateOf());
  }

  function gameList() {
    return (contentOf().games || []).map(function (game, i) {
      return { key: game.apiId || game.id || ('g' + i), game: game };
    });
  }

  function rerenderIf(names) {
    if (!names.length) return;
    var current = parsePath().name;
    if (names.indexOf(current) >= 0) render();
  }

  /** 拉游戏任务与钱包（自带缓存，force 时强制刷新） */
  function ensureCoin(force) {
    if (!CFG.features.tasks || !state.token) return;
    if (coin.loading) return;
    if (coin.loaded && !force) return;

    var keys = gameList().map(function (x) { return x.key; });
    if (!keys.length) keys = ['capital-saga'];

    coin.loading = true;
    if (force) coin.error = '';

    var index = 0;
    function step() {
      if (index >= keys.length) {
        coin.loading = false;
        coin.loaded = true;
        rerenderIf(['games', 'mine', 'exchange']);
        return;
      }
      var key = keys[index++];
      Api.adHome(state.token, key).then(function (data) {
        coin.games[key] = (data && data.game) || null;
        if (data) {
          if (data.wallet) coin.wallet = data.wallet;
          if (data.tiers && data.tiers.length) coin.tiers = data.tiers;
          if (Array.isArray(data.tierNeed) && data.tierNeed.length) {
            var needMap = {};
            data.tierNeed.forEach(function (item) {
              var tier = num(item && item.tier);
              if (tier > 0) needMap[tier] = num(item.coin);
            });
            coin.tierNeed = needMap;
          }
          if (typeof data.phone === 'string') coin.phone = data.phone;
          coin.active = data.active !== false;
        }
        step();
      }).catch(function (error) {
        coin.loading = false;
        coin.loaded = true;
        coin.error = (error && error.message) || '任务读取失败';
        rerenderIf(['games', 'mine', 'exchange']);
      });
    }
    step();
  }

  /** 拉钱包与兑换记录 */
  function ensureWallet(force) {
    if (!CFG.features.exchange || !state.token) return;
    if (wallet.loading) return;
    if (wallet.loaded && !force) return;

    wallet.loading = true;
    if (force) wallet.error = '';

    Api.walletHistory(state.token, 10).then(function (data) {
      wallet.loading = false;
      wallet.loaded = true;
      wallet.error = '';
      if (data) {
        if (data.wallet) coin.wallet = data.wallet;
        wallet.payouts = data.payouts || [];
        wallet.days = data.days || [];
      }
      rerenderIf(['mine', 'exchange', 'earnings']);
    }).catch(function (error) {
      wallet.loading = false;
      wallet.loaded = true;
      wallet.error = (error && error.message) || '钱包读取失败';
      rerenderIf(['mine', 'exchange', 'earnings']);
    });
  }

  /** 个人中心的金币卡片 */
  function walletCardHtml(compact) {
    var data = coin.wallet || {};
    var balance = num(data.balance);
    var ready = !!coin.wallet;
    var pending = num(data.pending);

    return '' +
      '<section class="wallet' + (compact ? ' wallet--flush' : '') + '">' +
        '<div class="wallet__head">' +
          '<span class="wallet__title">金币余额</span>' +
          '<a class="wallet__link" data-link="earnings">收益明细</a>' +
          (compact ? '' : '<a class="wallet__link" data-link="exchange">兑换话费券</a>') +
        '</div>' +
        '<div class="wallet__amount">' +
          '<b>' + (ready ? fmtNum(balance) : '—') + '</b><span>币</span>' +
        '</div>' +
        (ready
          ? (pending > 0
              ? '<p class="wallet__hint">待确认 ' + fmtNum(pending) + ' 币，明细见「收益明细」</p>'
              : '<p class="wallet__hint">在游戏内看视频、点击广告可获得金币</p>')
          : '<p class="wallet__hint">' + (wallet.error ? escapeHtml(wallet.error) : '读取中…') + '</p>') +
      '</section>';
  }

  /** 游戏卡片下方可折叠的任务面板 */
  function taskPanelHtml(key) {
    if (!state.token) {
      return '' +
        '<div class="tasks tasks--guest">' +
          '<span class="tasks__title">金币任务</span>' +
          '<span class="tasks__brief">登录后可查看今日任务与金币进度</span>' +
          '<a class="tasks__cta" data-link="login">去登录</a>' +
        '</div>';
    }

    var data = coin.games[key];
    var open = !!tasksOpen[key];
    var head = '';
    var body = '';

    if (!data) {
      head = '<span class="tasks__title">金币任务</span>' +
        '<span class="tasks__brief">' + (coin.error ? escapeHtml(coin.error) : '读取中…') + '</span>';
    } else if (data.cooling) {
      head = '<span class="tasks__title">金币任务</span>' +
        '<span class="tasks__brief">今日任务已完成 · 冷却期还可领 ' +
          Math.max(0, num(data.cooling.cap) - num(data.cooling.used)) + ' 次</span>';
      body = '<p class="tasks__note">连续达标后进入冷却，冷却期每看一次视频得 ' +
        fmtNum(data.cooling.coin) + ' 币，明日恢复任务档位。</p>';
    } else {
      var today = data.today || {};
      var list = data.tasks || [];
      var claimed = list.filter(function (t) { return t.claimed; }).length;
      var mult = num(data.mult) / 100;

      head = '<span class="tasks__title">金币任务</span>' +
        '<span class="tasks__brief">已完成 ' + claimed + '/' + list.length +
          ' · 今日 +' + fmtNum(today.coin) + ' 币 · 倍率 ×' + mult.toFixed(2) + '</span>';

      body = (list.length
        ? '<ul class="task-list">' + list.map(function (task) {
            var count = task.key === 'click' ? num(today.click) : num(today.watch);
            var need = Math.max(1, num(task.need));
            var pct = Math.min(100, Math.round(Math.min(count, need) / need * 100));
            var label = (task.key === 'click' ? '点击广告' : '观看视频') + ' ' + need + ' 次';
            var tag = task.claimed ? '已发放' : (task.done ? '已达成' : '进行中');
            return '<li class="task' + (task.claimed ? ' is-claimed' : '') + '">' +
              '<div class="task__row">' +
                '<span class="task__name">' + escapeHtml(label) + '</span>' +
                '<span class="task__coin">+' + fmtNum(task.coin) + '</span>' +
              '</div>' +
              '<div class="task__bar"><i style="width:' + pct + '%"></i></div>' +
              '<div class="task__foot">' +
                '<span>' + Math.min(count, need) + '/' + need + '</span>' +
                '<em class="task__tag">' + tag + '</em>' +
              '</div>' +
            '</li>';
          }).join('') + '</ul>'
        : '<p class="tasks__note">今日没有可执行的任务</p>') +
        '<p class="tasks__note">金币在游戏内看广告时自动结算，进度与游戏内实时同步。</p>' +
        '<button type="button" class="tasks__refresh" data-action="refresh-tasks">刷新进度</button>';
    }

    return '' +
      '<div class="tasks' + (open ? ' is-open' : '') + '">' +
        '<button type="button" class="tasks__head" data-action="toggle-tasks" data-game="' + escapeHtml(key) + '">' +
          head +
          '<span class="tasks__chev"></span>' +
        '</button>' +
        (body ? '<div class="tasks__body"' + (open ? '' : ' hidden') + '>' + body + '</div>' : '') +
      '</div>';
  }

  /* ============================ 视图：兑换话费券 ============================ */

  function renderExchange() {
    setHeader({ title: '兑换话费券', back: 'mine' });
    ensureCoin();
    ensureWallet();

    var data = coin.wallet || {};
    var balance = num(data.balance);
    var models = tierTable();
    var values = models.map(function (m) { return m.tier; });
    var monthYuan = num(data.monthYuan);
    var capYuan = num(data.monthCapYuan);

    // 判断某个档位当前能否兑换
    function lackOf(tier) { return balance < coinOfTier(tier); }
    function overOf(tier) { return monthYuan + num(tier) > capYuan; }

    // 默认选中：第一个可兑的档位，没有就选第一档
    var affordable = values.filter(function (t) { return !lackOf(t) && !overOf(t); });
    if (!pickedTier || values.indexOf(pickedTier) < 0) {
      pickedTier = affordable.length ? affordable[0] : (values[0] || 0);
    }
    var pickedReady = values.indexOf(pickedTier) >= 0 && !lackOf(pickedTier) && !overOf(pickedTier);

    var tiersHtml = models.length
      ? models.map(function (item) {
          var tier = item.tier;
          var lack = lackOf(tier);
          var overCap = overOf(tier);
          var disabled = lack || overCap;
          return '<button type="button" class="tier' + (tier === pickedTier ? ' is-active' : '') +
            (disabled ? ' is-disabled' : '') + '" data-action="pick-tier" data-tier="' + tier + '"' +
            (disabled ? ' disabled' : '') + '>' +
            '<i class="tier__name">' + escapeHtml(item.label || (tier + '元话费券')) + '</i>' +
            '<b>' + fmtNum(item.coin) + '</b>' +
            '<span>币</span>' +
            '<em>' + (lack ? '金币不足' : (overCap ? '本月已达上限' : '可兑换')) + '</em>' +
          '</button>';
        }).join('')
      : '<p class="exchange__empty">话费券读取中…</p>';

    var phoneBound = coin.phone || '';
    var unableText = lackOf(pickedTier)
      ? '金币还不够，先去游戏里完成金币任务攒一攒吧。'
      : '本月兑换已达上限，下个月再来换吧。';

    var formHtml = '' +
      '<form class="form exchange-form" data-form="exchange" novalidate>' +
        '<label class="field">' +
          '<span class="field__label">充值手机号</span>' +
          '<input class="input" type="tel" data-field="phone" maxlength="11" inputmode="numeric" ' +
            'placeholder="' + (phoneBound ? '已绑定 ' + escapeHtml(phoneBound) + '，留空沿用' : '请输入 11 位手机号') + '" />' +
          '<span class="field__error" data-error="phone"></span>' +
        '</label>' +
        (phoneBound
          ? '<p class="exchange__bound">当前账号已绑定充值号码 ' + escapeHtml(phoneBound) + '，如需更换请填写新号码。</p>'
          : '') +
        '<button class="btn btn--primary" type="submit"' + (state.token && pickedReady ? '' : ' disabled') + '>立即兑换</button>' +
        (pickedReady
          ? ''
          : '<p class="exchange__bound">' + (models.length ? unableText : '正在读取话费券…') + '</p>') +
      '</form>';

    var payouts = wallet.payouts || [];
    var historyHtml = payouts.length
      ? '<ul class="payouts">' + payouts.map(function (item) {
          return '<li class="payout">' +
            '<span class="payout__face">' + (num(item.faceValue) ? num(item.faceValue) + '元话费券' : '话费券') + '</span>' +
            '<span class="payout__main">' +
              '<b>' + fmtNum(item.coinAmount) + ' 币 → ' + escapeHtml(item.phone || '') + '</b>' +
              '<em>' + escapeHtml(dateText(item.createdAt)) + '</em>' +
            '</span>' +
            '<span class="payout__tag">' + escapeHtml(PAYOUT_STATUS[item.status] || item.status || '') + '</span>' +
          '</li>';
        }).join('') + '</ul>'
      : '<p class="exchange__empty">' + (wallet.error ? escapeHtml(wallet.error) : '还没有兑换记录') + '</p>';

    var riskHtml = '' +
      '<section class="risk">' +
        '<h3 class="risk__title">兑换安全提示（请先阅读）</h3>' +
        '<ul class="risk__list">' +
          '<li>兑换话费券<b>全程免费</b>，不会收取任何费用。</li>' +
          '<li>我们<b>不会</b>索要验证码、银行卡号、支付密码，也<b>不会</b>要求您转账、扫码付款或点击陌生链接。</li>' +
          '<li>兑换失败或长时间未到账时，我们只会通过您填写的充值手机号、或官方邮箱 luobinfenglin@163.com 与您联系，仅核对订单信息。</li>' +
          '<li>工作人员不会主动加您的微信 / QQ。<b>凡是索要验证码、要求转账的“客服”，都是诈骗</b>，请立即挂断、拉黑并举报。</li>' +
        '</ul>' +
        '<p class="risk__foot">落饼枫林工作室仅通过本页面、上述充值手机号与官方邮箱处理兑换事宜，不会通过其他渠道主动联系您索要信息。对任何冒充行为，以及您向第三方提供信息、转账造成的损失，本平台不承担责任。</p>' +
      '</section>';

    return '' +
      '<div class="exchange-page">' +
        walletCardHtml(true) +
        riskHtml +
        '<div class="exchange-block">' +
          '<h3 class="exchange-block__title">选择话费券</h3>' +
          '<div class="tiers">' + tiersHtml + '</div>' +
          formHtml +
        '</div>' +
        '<div class="exchange-block">' +
          '<h3 class="exchange-block__title">兑换记录' +
            '<button type="button" class="exchange-block__refresh" data-action="refresh-exchange">刷新</button>' +
          '</h3>' +
          historyHtml +
        '</div>' +
      '</div>';
  }

  /* ============================ 视图：收益明细 ============================ */

  var DAY_STATUS = {
    pending: { label: '待结算·次日到账', cls: 'day__status--pending' },
    held: { label: '行为异常·审核中', cls: 'day__status--held' },
    settled: { label: '已到账', cls: 'day__status--done' },
    void: { label: '未通过·已核销', cls: 'day__status--void' }
  };

  function renderEarnings() {
    setHeader({ title: '收益明细', back: 'mine' });
    ensureWallet();

    var days = wallet.days || [];
    var rowsHtml = days.length
      ? '<ul class="days">' + days.map(function (item) {
          var meta = DAY_STATUS[item.status] || DAY_STATUS.pending;
          var canAppeal = item.status === 'held';
          var appealed = !!item.appeal;
          var games = (item.games || []).map(function (g) {
            return '<span class="day__game">' + escapeHtml(g.gameId) + ' · ' + fmtNum(g.coin) + ' 币</span>';
          }).join('');
          var action = '';
          if (canAppeal) {
            action = appealed
              ? '<span class="day__appeal day__appeal--done">已申请复核，等待处理</span>'
              : '<button type="button" class="btn day__appeal" data-action="appeal-review" data-date="' + escapeHtml(item.date) + '">申请复核</button>';
          }
          return '<li class="day">' +
            '<div class="day__main">' +
              '<div class="day__top"><b>' + escapeHtml(item.date) + '</b><span class="day__status ' + meta.cls + '">' + meta.label + '</span></div>' +
              '<div class="day__meta">看 ' + fmtNum(item.watch) + ' · 点 ' + fmtNum(item.click) + '</div>' +
              (games ? '<div class="day__games">' + games + '</div>' : '') +
            '</div>' +
            '<div class="day__side"><b>' + fmtNum(item.coin) + '</b><span>币</span>' + action + '</div>' +
          '</li>';
        }).join('') + '</ul>'
      : '<p class="exchange__empty">' + (wallet.error ? escapeHtml(wallet.error) : '暂无收益明细') + '</p>';

    return '' +
      '<div class="earnings-page">' +
        walletCardHtml(true) +
        '<div class="exchange-block">' +
          '<h3 class="exchange-block__title">最近 7 天明细</h3>' +
          rowsHtml +
        '</div>' +
        '<p class="earnings__note">审核中的收益进入人工复核，确认无误后补发；如对结果有疑问，可通过官方邮箱联系客服。</p>' +
      '</div>';
  }

  function appealReviewDialog(date) {
    if (!state.token) { toast('请先登录', 'error'); return; }
    var mask = showDialog({
      title: '申请复核',
      html: '<p class="dialog__tip">将对 ' + escapeHtml(date) + ' 的收益记录提交人工复核，可补充说明（选填）。</p>' +
        '<textarea class="dialog__textarea" data-appeal-reason maxlength="200" rows="3" placeholder="补充说明（选填）"></textarea>',
      confirmText: '提交复核',
      onConfirm: function () {
        // showDialog 先关闭弹窗再回调，这里在关闭前先持有 textarea 引用
        var reason = ta ? ta.value.trim() : '';
        submitAppealReview(date, reason);
      }
    });
    var ta = mask.querySelector('[data-appeal-reason]');
  }

  function submitAppealReview(date, reason) {
    Api.appealReview(state.token, date, reason).then(function () {
      toast('已提交复核，等待人工处理', 'ok');
      ensureWallet(true);
    }).catch(function (error) {
      toast((error && error.message) || '提交失败', 'error');
    });
  }

  function dateText(sec) {
    var n = Number(sec);
    if (!isFinite(n) || n <= 0) return '';
    var d = new Date(n * 1000);
    function pad(x) { return x < 10 ? '0' + x : String(x); }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function onExchangeSubmit(form) {
    if (!state.token) { toast('请先登录', 'error'); return; }
    if (!pickedTier) { toast('请先选择话费券', 'error'); return; }

    var need = coinOfTier(pickedTier);
    if (num((coin.wallet || {}).balance) < need) { toast('金币不足，先去游戏里完成任务吧', 'error'); return; }

    var phoneNode = fieldNode(form, 'phone');
    var phone = phoneNode ? phoneNode.value.trim() : '';
    if (phone && !/^1\d{10}$/.test(phone)) {
      setFieldError(form, 'phone', '请输入 11 位手机号');
      toast('手机号格式不正确', 'error');
      return;
    }
    if (!phone && !coin.phone) {
      setFieldError(form, 'phone', '请填写充值手机号');
      toast('请填写充值手机号', 'error');
      return;
    }

    var button = form.querySelector('button[type="submit"]');
    var restore = busy(button, '提交中');

    Api.walletExchange(state.token, pickedTier, phone).then(function (ret) {
      restore();
      if (ret && ret.wallet) coin.wallet = Object.assign({}, coin.wallet, ret.wallet);
      wallet.loaded = false;
      showDialog({
        title: '兑换已提交',
        html: '<p style="margin:0 0 8px">已用 <b>' + fmtNum(need) + ' 金币</b> 兑换话费券，发放中</p>' +
          '<p style="margin:0;color:#8b929c;font-size:12.5px">' +
            escapeHtml(PAYOUT_STATUS[(ret && ret.status) || 'reviewing'] || '已提交，等待发放') + '，到账后可在兑换记录中查看。</p>',
        cancelText: '知道了'
      });
      ensureWallet(true);
      render();
    }).catch(function (error) {
      restore();
      toast(error.message || '兑换失败，请稍后重试', 'error');
    });
  }

  /* ============================ 视图：兑换 CDK ============================ */

  function renderCdk() {
    setHeader({ title: '兑换 CDK', back: 'mine' });

    if (!CFG.features.cdk) {
      return '' +
        '<p class="lead">兑换通道维护中，开放后可在本页输入兑换码领取奖励</p>' +
        '<div class="form-tip">当前版本兑换接口尚未开放，如需启用：在 assets/js/config.js 中把 features.cdk 设为 true，并确认后端 exCDK 接口可用。</div>' +
        '<div class="form" style="margin-top:20px"><button class="btn btn--ghost" type="button" data-link="mine">返回个人中心</button></div>';
    }

    return '' +
      '<p class="lead">输入兑换码，奖励将直接发放到当前帐号</p>' +
      '<form class="form" data-form="cdk" novalidate>' +
        fieldText('cdk', 'CD Key', '请输入兑换码', { maxlength: 32 }) +
        '<button class="btn btn--primary" type="submit">兑换</button>' +
      '</form>';
  }

  function onCdkSubmit(form) {
    clearErrors(form);
    var result = validate(form, [{ name: 'cdk', required: true, message: '请输入兑换码' }]);
    if (!result.ok) { toast(result.message, 'error'); return; }

    var button = form.querySelector('button[type="submit"]');
    var restore = busy(button, '兑换中');

    Api.legacy('exCDK', {
      user: currentAccount(),
      cdk: fieldNode(form, 'cdk').value.trim(),
      token: state.token
    }).then(function (data) {
      restore();
      toast('兑换成功', 'ok');
      navigate('mine');
    }).catch(function (error) {
      restore();
      toast(error.message || '兑换失败', 'error');
    });
  }

  /* ============================ 视图：修改密码 ============================ */

  function renderModifyPassword() {
    setHeader({ title: '修改密码', back: 'mine' });
    return '' +
      '<p class="lead">修改成功后需使用新密码重新登录</p>' +

      '<form class="form" data-form="pass" novalidate>' +
        fieldPassword('oldp', '原密码', '请输入原密码', { maxlength: 32 }) +
        fieldPassword('newp', '新密码', '请输入新密码', { maxlength: 32 }) +
        fieldPassword('reNewP', '新密码重复', '请再次输入新密码', { maxlength: 32 }) +
        '<button class="btn btn--primary" type="submit">确认修改</button>' +
      '</form>';
  }

  function onModifySubmit(form) {
    clearErrors(form);
    var result = validate(form, [
      { name: 'oldp', required: true, message: '请输入旧密码' },
      { name: 'newp', required: true, message: '请输入新密码' },
      { name: 'reNewP', required: true, message: '请再次输入新密码', test: function (v, f) {
          return v === fieldNode(f, 'newp').value ? '' : '两次密码不一致';
        } }
    ]);
    if (!result.ok) { toast(result.message, 'error'); return; }

    var oldp = fieldNode(form, 'oldp').value;
    var newp = fieldNode(form, 'newp').value;
    if (oldp === newp) { toast('新旧密码相同', 'error'); return; }

    var button = form.querySelector('button[type="submit"]');
    var restore = busy(button, '提交中');

    Api.legacy('modifyPass', {
      user: currentAccount(),
      oldp: oldp,
      newp: newp,
      token: state.token
    }).then(function () {
      restore();
      toast('修改成功', 'ok');
      setTimeout(onLogout, 600);
    }).catch(function (error) {
      restore();
      toast(error.message || '修改失败', 'error');
    });
  }

  /* ============================ 视图：找回密码 ============================ */

  function renderResetPassword() {
    setHeader({ title: '找回密码', back: 'login' });
    return '' +
      '<p class="lead">通过帐号绑定的邮箱接收验证码，重置为随机新密码</p>' +
      '<form class="form" data-form="reset" novalidate>' +
        fieldText('user', '帐号', '请输入帐号', { maxlength: 32 }) +
        fieldText('email', '已绑定邮箱', '请输入已绑定邮箱', { maxlength: 32, type: 'email' }) +
        '<label class="field">' +
          '<span class="field__label">验证码</span>' +
          '<span class="input-wrap">' +
            '<input class="input input--with-btn" type="text" data-field="code" maxlength="6" placeholder="请输入 6 位验证码" />' +
            '<button class="eye eye--wide" type="button" data-action="send-reset-code">发送验证码</button>' +
          '</span>' +
          '<span class="field__error" data-error="code"></span>' +
        '</label>' +
        '<button class="btn btn--primary" type="submit">确认找回</button>' +
        '<div class="form-links"><a data-link="login">返回登录</a></div>' +
      '</form>';
  }

  function onSendResetCode(form) {
    var result = validate(form, [
      { name: 'user', required: true, message: '请输入帐号' },
      { name: 'email', required: true, message: '请输入邮箱地址', test: function (v) {
          return EMAIL_RE.test(v) ? '' : '请输入正确邮箱';
        } }
    ]);
    if (!result.ok) { toast(result.message, 'error'); return; }

    showLoading('发送中');
    Api.legacy('sendRetpEmail', {
      user: fieldNode(form, 'user').value.trim(),
      email: fieldNode(form, 'email').value.trim()
    }).then(function () {
      hideLoading();
      toast('验证码已发送，请查收邮件', 'ok');
    }).catch(function (error) {
      hideLoading();
      toast(error.message || '发送失败', 'error');
    });
  }

  function onResetSubmit(form) {
    clearErrors(form);
    var result = validate(form, [
      { name: 'user', required: true, message: '请输入帐号' },
      { name: 'email', required: true, message: '请输入邮箱地址', test: function (v) {
          return EMAIL_RE.test(v) ? '' : '请输入正确邮箱';
        } },
      { name: 'code', required: true, message: '请输入验证码' }
    ]);
    if (!result.ok) { toast(result.message, 'error'); return; }

    var button = form.querySelector('button[type="submit"]');
    var restore = busy(button, '提交中');

    Api.legacy('retriPass', {
      user: fieldNode(form, 'user').value.trim(),
      email: fieldNode(form, 'email').value.trim(),
      code: fieldNode(form, 'code').value.trim()
    }).then(function (data) {
      restore();
      var newPassword = data.ret || '';
      showDialog({
        title: '重置成功',
        html: '<p style="margin:0 0 10px">密码已重置，新密码为：</p>' +
              '<p style="margin:0;font-weight:600;font-size:16px;color:#1b1f24;word-break:break-all">' +
              escapeHtml(newPassword) + '</p>' +
              '<p style="margin:12px 0 0;color:#8b929c;font-size:12.5px">请登录后及时修改密码</p>',
        confirmText: '复制密码',
        cancelText: '关闭',
        onConfirm: function () {
          copyText(newPassword);
        }
      });
    }).catch(function (error) {
      restore();
      toast(error.message || '找回失败', 'error');
    });
  }

  /* ============================ 视图：绑定邮箱 ============================ */

  function renderBindEmail() {
    setHeader({ title: '绑定邮箱', back: 'mine' });
    return '' +
      '<p class="lead">绑定后可用于找回密码与接收通知</p>' +
      '<form class="form" data-form="email" novalidate>' +
        fieldText('email', '邮箱', '请输入邮箱地址', { maxlength: 32, type: 'email' }) +
        '<label class="field">' +
          '<span class="field__label">验证码</span>' +
          '<span class="input-wrap">' +
            '<input class="input input--with-btn" type="text" data-field="code" maxlength="6" placeholder="请输入 6 位验证码" />' +
            '<button class="eye eye--wide" type="button" data-action="send-bind-code">发送验证码</button>' +
          '</span>' +
          '<span class="field__error" data-error="code"></span>' +
        '</label>' +
        '<button class="btn btn--primary" type="submit">绑定</button>' +
      '</form>';
  }

  function onSendBindCode(form) {
    var result = validate(form, [
      { name: 'email', required: true, message: '请输入邮箱地址', test: function (v) {
          return EMAIL_RE.test(v) ? '' : '请输入正确邮箱';
        } }
    ]);
    if (!result.ok) { toast(result.message, 'error'); return; }

    showLoading('发送中');
    Api.legacy('sendEmail', {
      user: currentAccount(),
      name: (state.user && (state.user.nickname || state.user.name)) || '',
      email: fieldNode(form, 'email').value.trim(),
      token: state.token
    }).then(function () {
      hideLoading();
      toast('验证码已发送，请查收邮件', 'ok');
    }).catch(function (error) {
      hideLoading();
      toast(error.message || '发送失败', 'error');
    });
  }

  function onBindEmailSubmit(form) {
    clearErrors(form);
    var result = validate(form, [
      { name: 'email', required: true, message: '请输入邮箱地址', test: function (v) {
          return EMAIL_RE.test(v) ? '' : '请输入正确邮箱';
        } },
      { name: 'code', required: true, message: '请输入验证码' }
    ]);
    if (!result.ok) { toast(result.message, 'error'); return; }

    var email = fieldNode(form, 'email').value.trim();
    var button = form.querySelector('button[type="submit"]');
    var restore = busy(button, '绑定中');

    Api.legacy('bindEmail', {
      user: currentAccount(),
      code: fieldNode(form, 'code').value.trim(),
      token: state.token
    }).then(function () {
      restore();
      var user = Object.assign({}, state.user || {});
      user.email = email;
      state.user = user;
      Store.set(K.user, user);
      toast('绑定成功', 'ok');
      navigate('mine');
    }).catch(function (error) {
      restore();
      toast(error.message || '绑定失败', 'error');
    });
  }

  /* ============================ 视图：协议 ============================ */

  var POLICY_TITLES = { '0': '用户协议', '1': '隐私政策', '2': '登录说明' };

  function renderPolicy(param) {
    var type = POLICY_TITLES[param] ? param : '0';
    setHeader({ title: POLICY_TITLES[type], back: state.user ? 'mine' : 'login' });

    var lines = ((window.POLICY_TEXT && window.POLICY_TEXT[type]) || []).slice();
    var isDate = function (line) { return /^(发布日期|生效日期)/.test(line); };
    var dates = lines.filter(isDate);
    var body = lines.filter(function (line) { return !isDate(line); });

    var html = ['<article class="policy">'];
    body.forEach(function (line) {
      if (line.indexOf('#0#') === 0) {
        html.push('<h1 class="policy__title">' + escapeHtml(line.slice(3)) + '</h1>');
        if (dates.length) {
          html.push('<p class="policy__meta">' + escapeHtml(dates.join('　·　')) + '</p>');
        }
      } else if (line.indexOf('#1#') === 0) {
        html.push('<h2 class="policy__h">' + escapeHtml(line.slice(3)) + '</h2>');
      } else {
        html.push('<p class="policy__p">' + escapeHtml(line) + '</p>');
      }
    });

    html.push('<p class="policy__meta" style="margin-top:22px">如有疑问可邮件联系：luobinfenglin@163.com</p>');
    html.push('</article>');
    return html.join('');
  }

  function copyText(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('新密码已复制', 'ok');
      }).catch(function () {
        legacyCopy(text);
      });
    } else {
      legacyCopy(text);
    }
  }

  function legacyCopy(text) {
    var input = document.createElement('textarea');
    input.value = text;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    try {
      document.execCommand('copy');
      toast('新密码已复制', 'ok');
    } catch (e) {
      toast('复制失败，请手动选择', 'error');
    }
    document.body.removeChild(input);
  }

  /* ============================ 表单控件模板 ============================ */

  function fieldText(name, label, placeholder, opts) {
    opts = opts || {};
    return '' +
      '<label class="field">' +
        '<span class="field__label">' + escapeHtml(label) + '</span>' +
        '<input class="input" type="' + (opts.type || 'text') + '" data-field="' + name + '" ' +
          (opts.maxlength ? 'maxlength="' + opts.maxlength + '" ' : '') +
          (opts.autocomplete ? 'autocomplete="' + opts.autocomplete + '" ' : '') +
          'placeholder="' + escapeHtml(placeholder) + '" />' +
        '<span class="field__error" data-error="' + name + '"></span>' +
      '</label>';
  }

  function fieldPassword(name, label, placeholder, opts) {
    opts = opts || {};
    return '' +
      '<label class="field">' +
        '<span class="field__label">' + escapeHtml(label) + '</span>' +
        '<span class="input-wrap">' +
          '<input class="input input--with-eye" type="password" data-field="' + name + '" ' +
            (opts.maxlength ? 'maxlength="' + opts.maxlength + '" ' : '') +
            'placeholder="' + escapeHtml(placeholder) + '" />' +
          '<button class="eye" type="button" data-toggle-pass>显示</button>' +
        '</span>' +
        '<span class="field__error" data-error="' + name + '"></span>' +
      '</label>';
  }


  /* ============================ 视图：首页 / 游戏 ============================ */

  var carousel = { timer: null };

  function stopCarousel() {
    if (carousel.timer) { clearInterval(carousel.timer); carousel.timer = null; }
  }

  function startCarousel() {
    stopCarousel();
    var box = document.querySelector('.banner');
    if (!box) return;
    var slides = box.querySelectorAll('.banner__slide');
    if (slides.length < 2) return;
    var dots = box.querySelectorAll('.banner__dots i');
    var index = 0;
    carousel.timer = setInterval(function () {
      index = (index + 1) % slides.length;
      for (var i = 0; i < slides.length; i++) {
        slides[i].classList.toggle('is-active', i === index);
        if (dots[i]) dots[i].classList.toggle('is-active', i === index);
      }
    }, 5000);
  }

  function contentOf() {
    var base = window.CONTENT || {};
    return {
      banners: base.banners || [],
      posts: base.posts || [],
      games: base.games || [],
      walletTiers: base.walletTiers || []
    };
  }

  function bannerView(banners) {
    if (!banners.length) return '';
    var slides = banners.map(function (item, i) {
      var attr = item.link ? ' data-href="' + escapeHtml(item.link) + '"' : '';
      return '<figure class="banner__slide' + (i === 0 ? ' is-active' : '') + '"' + attr + '>' +
        '<img src="' + escapeHtml(item.imageUrl || '') + '" alt="' + escapeHtml(item.title || '活动') + '" />' +
        (item.title ? '<figcaption>' + escapeHtml(item.title) + '</figcaption>' : '') +
      '</figure>';
    }).join('');
    var dots = banners.length > 1
      ? '<div class="banner__dots">' + banners.map(function (_, i) {
          return '<i class="' + (i === 0 ? 'is-active' : '') + '" data-dot="' + i + '"></i>';
        }).join('') + '</div>'
      : '';
    return '<div class="banner">' + slides + dots + '</div>';
  }

  function postsView(posts) {
    if (!posts.length) {
      return '<div class="empty">' +
        '<span class="empty__icon">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.6h9.6L19 9v10.4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M14.2 4.8V9h4.4"/><path d="M8.4 13h7.2M8.4 16.4h4.8"/></svg>' +
        '</span>' +
        '<b>暂无精选内容，敬请期待</b>' +
        '<p>新攻略、公告与活动会在这里出现，先去看看我们的游戏吧。</p>' +
        '<a class="btn btn--ghost" data-link="games">浏览游戏作品</a>' +
      '</div>';
    }
    return '<div class="posts">' + posts.map(function (item) {
      var attr = item.link ? ' data-href="' + escapeHtml(item.link) + '"' : '';
      return '<article class="post"' + attr + '>' +
        '<span class="post__cover">' +
          (item.coverUrl
            ? '<img src="' + escapeHtml(item.coverUrl) + '" alt="" />'
            : '<span class="post__ph">' + escapeHtml((item.title || '文')[0]) + '</span>') +
        '</span>' +
        '<span class="post__main">' +
          '<b>' + escapeHtml(item.title || '') + '</b>' +
          '<em>' + escapeHtml(item.summary || '') + '</em>' +
        '</span>' +
      '</article>';
    }).join('') + '</div>';
  }

  var homeSynced = false;

  /** 拉一次远程配置（/homeConfig），拿到后覆盖本地默认并重绘 */
  function syncHomeConfig() {
    if (homeSynced || !Api.homeConfig) return;
    homeSynced = true;
    Api.homeConfig().then(function (data) {
      if (!data) return;
      var base = window.CONTENT || {};
      var banners = (data.banners && data.banners.length) ? data.banners : (base.banners || []);
      var posts = data.posts || [];
      if (!banners.length && !posts.length) return;
      window.CONTENT = Object.assign({}, base, { banners: banners, posts: posts });
      if (parsePath().name === 'home') render();
    }).catch(function () { /* 静默：保留本地兜底 */ });
  }

  function renderHome() {
    setHeader({ title: '首页', docTitle: '首页' });
    syncHomeConfig();
    var data = contentOf();
    return '' +
      bannerView(data.banners) +
      '<div class="section">' +
        '<div class="section__head">' +
          '<h2>精选内容</h2>' +
          '<span class="section__hint">攻略 · 公告 · 活动</span>' +
        '</div>' +
        postsView(data.posts) +
      '</div>';
  }

  /**
   * 下载地址：正常走 PGYER 直装包（302 到签名 APK，点击即下载）；
   * iOS 拿 APK 装不上，退回分发页，由 PGYER 给出对应的安装/查看引导。
   */
  function downloadHrefOf(game) {
    if (!game) return '';
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent || '');
    if (ios && game.pageUrl) return game.pageUrl;
    return game.downloadUrl || game.pageUrl || '';
  }

  function renderGames() {
    setHeader({ title: '游戏作品', docTitle: '游戏作品' });
    if (CFG.features.tasks) ensureCoin();

    var items = gameList();
    var list = items.length
      ? '<div class="games' + (items.length === 1 ? ' is-single' : '') + '">' + items.map(function (item) {
          var game = item.game;
          var tags = (game.tags || []).map(function (tag) {
            return '<span class="tag">' + escapeHtml(tag) + '</span>';
          }).join('');
          return '<article class="game-card">' +
            '<div class="game">' +
              '<img class="game__icon" src="' + escapeHtml(game.iconUrl || '') + '" alt="' + escapeHtml(game.name || '') + '" />' +
              '<div class="game__main">' +
                '<div class="game__head">' +
                  '<h3>' + escapeHtml(game.name || '') + '</h3>' + tags +
                '</div>' +
                '<p class="game__short">' + escapeHtml(game.short || '') + '</p>' +
                '<div class="game__meta">' +
                  '<span>热度 ' + escapeHtml(game.heat || '—') + '</span>' +
                  '<span>关注 ' + escapeHtml(game.follow || '—') + '</span>' +
                  '<span>更新 ' + escapeHtml(game.updated || '—') + '</span>' +
                '</div>' +
              '</div>' +
              (downloadHrefOf(game)
                ? '<a class="game__go" href="' + escapeHtml(downloadHrefOf(game)) + '" download rel="noopener">点击下载</a>'
                : '') +
            '</div>' +
            (CFG.features.tasks ? taskPanelHtml(item.key) : '') +
          '</article>';
        }).join('') + '</div>'
      : '<div class="empty"><b>游戏还在路上</b><p>新作品完成后会在这里第一时间上架。</p></div>';

    return '' +
      '<div class="section">' +
        '<div class="section__head">' +
          '<h2>游戏作品</h2>' +
          '<span class="section__hint">落饼枫林出品</span>' +
        '</div>' +
        list +
      '</div>';
  }

  /** 顶栏导航 / 底栏激活态 + 右侧登录态 */
  function syncNav(name) {
    var links = document.querySelectorAll('[data-nav]');
    for (var i = 0; i < links.length; i++) {
      var on = links[i].getAttribute('data-nav') === name;
      links[i].classList.toggle('is-active', on);
    }

    el.tabbar.hidden = !(name === 'home' || name === 'games' || name === 'mine');

    if (el.navUser) {
      if (state.user) {
        var avatar = Store.get(K.avatar, '') || state.user.avatarUrl || DEFAULT_AVATAR;
        el.navUser.innerHTML =
          '<a class="nav-user" data-link="mine">' +
            '<img src="' + escapeHtml(avatar) + '" alt="" onerror="this.src=\'' + DEFAULT_AVATAR + '\'" />' +
            '<span>' + escapeHtml(state.user.nickname || currentAccount() || '我的') + '</span>' +
          '</a>';
      } else {
        el.navUser.innerHTML = '<a class="nav-user nav-user--guest" data-link="login">登录 / 注册</a>';
      }
    }
  }

  /* ============================ 路由 ============================ */

  var ROUTES = {
    home: { render: renderHome, requiresAuth: false, shell: 'wide' },
    games: { render: renderGames, requiresAuth: false, shell: 'wide' },
    login: { render: renderLogin, requiresAuth: false },
    register: { render: renderRegister, requiresAuth: false },
    mine: { render: renderMine, requiresAuth: true, shell: 'wide' },
    exchange: { render: renderExchange, requiresAuth: true, shell: 'wide' },
    earnings: { render: renderEarnings, requiresAuth: true, shell: 'wide' },
    cdk: { render: renderCdk, requiresAuth: true },
    pass: { render: renderModifyPassword, requiresAuth: true },
    reset: { render: renderResetPassword, requiresAuth: false },
    email: { render: renderBindEmail, requiresAuth: true },
    policy: { render: renderPolicy, requiresAuth: false, shell: 'read' }
  };

  function setHeader(options) {
    options = options || {};

    // bare：隐藏整条顶栏（登录页）
    if (options.bare) {
      el.topbar.hidden = true;
      el.shell.classList.add('shell--bare');
      el.title.textContent = '';
      el.back.hidden = true;
      el.back.dataset.back = '';
      el.action.hidden = true;
      el.action.dataset.link = '';
    } else {
      el.topbar.hidden = false;
      el.shell.classList.remove('shell--bare');
      el.title.textContent = options.title || '';

      if (options.back) {
        el.back.hidden = false;
        el.back.dataset.back = options.back;
      } else {
        el.back.hidden = true;
        el.back.dataset.back = '';
      }

      if (options.action) {
        el.action.hidden = false;
        el.action.textContent = options.action.text;
        el.action.dataset.link = options.action.link;
      } else {
        el.action.hidden = true;
        el.action.dataset.link = '';
      }
    }

    var pageTitle = options.docTitle || options.title;
    document.title = pageTitle ? pageTitle + ' · 落饼枫林' : '落饼枫林';
  }

  /* 路径式路由（无 #）：/user/login、/user/mine、/user/policy/0 …
     BASE 是 index.html 所在目录，用 History API 跳转，刷新由托管方回落到 index.html */

  var BASE = (function () {
    var p = location.pathname.replace(/index\.html$/, '');
    if (/\/$/.test(p)) return p;
    var m = p.match(/^(.*\/)(login|register|mine|exchange|earnings|cdk|pass|reset|email|policy|home|games)(\/[^\/]*)?$/);
    return m ? m[1] : p.replace(/[^\/]*$/, '');
  })();

  function parsePath() {
    var tail = location.pathname;
    if (BASE !== '/' && tail.indexOf(BASE) === 0) tail = tail.slice(BASE.length);
    else tail = tail.replace(/^\//, '');
    tail = tail.replace(/index\.html$/, '').replace(/^\/+|\/+$/g, '');
    var parts = tail.split('/');
    return { name: parts[0] || '', param: parts[1] || '' };
  }

  function hrefFor(path) {
    return BASE + String(path || '').replace(/^#?\/+/, '');
  }

  function navigate(path, replace) {
    var target = hrefFor(path);
    if (location.pathname === target && !location.hash) { render(); return; }
    if (replace) {
      try {
        history.replaceState(null, '', target);
        render();
        return;
      } catch (e) {
        // file:// 下部分浏览器禁止 replaceState，退回普通跳转
      }
    }
    try {
      history.pushState(null, '', target);
      render();
    } catch (e) {
      location.href = target;
    }
  }

  function render() {
    var route = parsePath();
    var name = ROUTES[route.name] ? route.name : 'home';
    var def = ROUTES[name];

    // 登录态守卫（以用户信息为准，token 仅用作接口凭证）
    if (def.requiresAuth && !state.user) {
      navigate('login', true);
      return;
    }
    if (name === 'login' && state.user) {
      navigate('mine', true);
      return;
    }

    el.shell.className = 'shell shell--' + (def.shell || 'card');
    el.view.innerHTML = def.render(route.param);
    syncNav(name);
    window.scrollTo(0, 0);
    if (name === 'home') startCarousel(); else stopCarousel();
  }

  /* ============================ 事件绑定 ============================ */

  document.addEventListener('click', function (event) {
    var ext = event.target.closest('[data-href]');
    if (ext) {
      event.preventDefault();
      window.open(ext.getAttribute('data-href'), '_blank', 'noopener');
      return;
    }

    var linkNode = event.target.closest('[data-link]');
    if (linkNode && linkNode.dataset.link) {
      event.preventDefault();
      navigate(linkNode.dataset.link);
      return;
    }

    var toggle = event.target.closest('[data-toggle-pass]');
    if (toggle) {
      var wrap = toggle.closest('.input-wrap');
      var input = wrap ? wrap.querySelector('input') : null;
      if (input) {
        var toText = input.type === 'password';
        input.type = toText ? 'text' : 'password';
        toggle.textContent = toText ? '隐藏' : '显示';
      }
      return;
    }

    var actionNode = event.target.closest('[data-action]');
    if (actionNode) {
      if (actionNode.disabled) return;
      var action = actionNode.dataset.action;
      var form = actionNode.closest('form');

      if (action === 'toggle-tasks') {
        var panel = actionNode.closest('.tasks');
        var panelBody = panel ? panel.querySelector('.tasks__body') : null;
        if (panel && panelBody) {
          var willOpen = panelBody.hidden;
          panelBody.hidden = !willOpen;
          panel.classList.toggle('is-open', willOpen);
          tasksOpen[actionNode.dataset.game || ''] = willOpen;
        }
        return;
      }
      if (action === 'refresh-tasks') { ensureCoin(true); toast('已刷新任务进度', 'ok'); return; }
      if (action === 'refresh-exchange') {
        ensureCoin(true);
        ensureWallet(true);
        toast('已刷新', 'ok');
        return;
      }
      if (action === 'appeal-review') {
        appealReviewDialog(actionNode.dataset.date || '');
        return;
      }
      if (action === 'pick-tier') {
        pickedTier = Number(actionNode.dataset.tier) || 0;
        render();
        return;
      }
      if (action === 'checkin') { onCheckin(); return; }
      if (action === 'refresh') { onRefresh(); return; }
      if (action === 'logout') { onLogout(); return; }
      if (action === 'send-reset-code' && form) { onSendResetCode(form); return; }
      if (action === 'send-bind-code' && form) { onSendBindCode(form); return; }
      if (action === 'cdk' && !CFG.features.cdk) {
        toast('兑换功能暂未开放', 'error');
        return;
      }
      if (action.indexOf('policy/') === 0) { navigate(action); return; }
      if (ROUTES[action]) { navigate(action); return; }
    }
  });

  document.getElementById('btn-back').addEventListener('click', function () {
    var target = this.dataset.back;
    navigate(target || (state.user ? 'mine' : 'login'));
  });

  document.addEventListener('submit', function (event) {
    var form = event.target.closest('form[data-form]');
    if (!form) return;
    event.preventDefault();

    switch (form.dataset.form) {
      case 'login': onLoginSubmit(form); break;
      case 'register': onRegisterSubmit(form); break;
      case 'cdk': onCdkSubmit(form); break;
      case 'exchange': onExchangeSubmit(form); break;
      case 'pass': onModifySubmit(form); break;
      case 'reset': onResetSubmit(form); break;
      case 'email': onBindEmailSubmit(form); break;
    }
  });

  // 输入时清除该字段错误
  document.addEventListener('input', function (event) {
    var input = event.target.closest('[data-field]');
    if (!input) return;
    var form = input.closest('form');
    if (!form) return;
    var name = input.dataset.field;
    var box = form.querySelector('[data-error="' + name + '"]');
    if (box && box.textContent) setFieldError(form, name, '');
    var agreeRow = document.getElementById('agree-row');
    if (agreeRow && name === 'agree') agreeRow.classList.remove('is-invalid');
  });

  window.addEventListener('popstate', render);

  /* ============================ 启动 ============================ */

  if (state.token && !state.user) {
    state.token = '';
    Store.remove(K.token);
  }

  // 兼容旧的 #/xxx 链接：直接换成干净路径，不留在历史里
  if (/^#\//.test(location.hash || '')) {
    try {
      history.replaceState(null, '', hrefFor(location.hash.replace(/^#\/?/, '')));
    } catch (e) {
      location.hash = '';
    }
  }

  // 根路径（/user/ 或 /）落到默认页，地址栏也变成 /user/login 或 /user/mine
  if (!parsePath().name) {
    try {
      history.replaceState(null, '', hrefFor('home'));
    } catch (e) {
      // 忽略：无 History 权限时保持根路径也能渲染
    }
  }

  render();
})();

