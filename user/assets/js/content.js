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
      name: '股市风云录',
      iconUrl: 'assets/img/game-stock.jpg',
      tags: ['模拟', '单机', '竖屏'],
      short: '一局 30 个交易日，看你能把本金翻多少。',
      heat: '20.8k',
      follow: '16.6k',
      updated: '2026-11-26',
      version: '1.0.30(31)',
      taptapUrl: 'https://www.taptap.cn/app/1060843'
    }
  ];

  window.CONTENT = {
    banners: banners,
    posts: posts,
    games: games
  };
})();
