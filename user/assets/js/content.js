/**
 * 落饼枫林 · 网页版 · 静态内容
 *
 * 由小程序 miniprogram/config/content.js 迁移：
 *  - 首页 banner / 精选内容：先本地兜底，联网后由 /homeConfig 覆盖
 *  - 游戏作品：本地静态配置，与小程序保持一致
 */
(function () {
  'use strict';

  var banners = [
    {
      id: 'default-banner',
      imageUrl: 'assets/img/banner.jpg',
      title: '落饼枫林',
      page: '',
      link: ''
    }
  ];

  // 精选内容（攻略 / 公告 / 帖），link 为空则不可点击
  var posts = [];

  var games = [
    {
      id: 'stock',
      // 金币任务 / 看广告结算用的游戏标识，与游戏内上报保持一致
      apiId: 'capital-saga',
      name: '股市风云录',
      iconUrl: 'assets/img/game-stock.jpg',
      tags: ['模拟', '单机', '竖屏'],
      short: '一局 30 个交易日，看你能把本金翻多少。',
      heat: '20.8k',
      follow: '16.6k',
      updated: '2026-11-26',
      version: '1.0.53(1053)',
      // PGYER 直装包：/app/install/<aKey> 会 302 到带签名的 APK 直链，点击即下载。
      // 换包时把 https://www.pgyer.com/app/build/<aKey> 里的 aKey 换到下面两处即可。
      downloadUrl: 'https://www.pgyer.com/app/install/1e2b761480e448d1195b42a5846db198',
      // 分发页：iOS 或需要看版本信息时用它
      pageUrl: 'https://www.pgyer.com/app/build/1e2b761480e448d1195b42a5846db198'
    },
    {
      id: 'puzzle',
      // 金币任务 / 看广告结算用的游戏标识，与游戏内上报（adreport/api.js 的 GAME_ID）一致
      apiId: 'puzzle-bay',
      name: '拼图益次元',
      iconUrl: 'assets/img/game-puzzle.jpg',
      tags: ['益智', '拼图', '单机'],
      short: '十座小岛、176 关拼图，把散落的碎片一块块归位。',
      // 热度 / 关注为占位展示值，与股市风云录同一口径，暂未接真实统计
      heat: '12.4k',
      follow: '9.8k',
      updated: '2026-12-23',
      version: '1.0.14(15)',
      // 同股市风云录：/app/install/<aKey> 会 302 到现签的 APK 直链，点击即下载
      downloadUrl: 'https://www.pgyer.com/app/install/715bd7eb432f83e97680167670e47039',
      pageUrl: 'https://www.pgyer.com/app/build/715bd7eb432f83e97680167670e47039'
    }
  ];

  // 话费券档位（兑换页用，改档位只改这里）
  //  - tier：提交给后端的档位值，必须与后端 adcoin 的 tiers 一致
  //  - coin：兑换该档所需金币，页面只展示金币
  var walletTiers = [
    { tier: 10, coin: 368000 },
    { tier: 20, coin: 732000 },
    { tier: 50, coin: 1680000 },
    { tier: 100, coin: 3280000 }
  ];

  window.CONTENT = {
    banners: banners,
    posts: posts,
    games: games,
    walletTiers: walletTiers
  };
})();
