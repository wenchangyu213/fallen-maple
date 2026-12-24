/**
 * 落饼枫林 · 个人中心网页版 · 本地调试服务器（零依赖）
 *
 *   node server.js            默认 http://127.0.0.1:5173
 *   PORT=8080 node server.js  自定义端口
 *   API_HOST=... node server.js
 *
 * 作用：
 *  1. 静态托管本目录（index.html / assets）
 *  2. 把 /api/* 反向代理到后端，绕过浏览器跨域限制
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');

const PORT = Number(process.env.PORT || 5173);
const UPSTREAM = process.env.API_HOST || 'https://fd2w7fqcbxn5tjonr2eyg5rdk40tylhh.lambda-url.ap-northeast-1.on.aws/';
// 与 Cloudflare Worker 保持一致：后端开了来源校验（enforce）时，本地预览也必须带这枚暗号
const ORIGIN_SECRET = process.env.ORIGIN_VERIFY || '';
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function proxy(req, res) {
  const target = UPSTREAM.replace(/\/?$/, '/') + req.url.replace(/^\/api\//, '');
  const chunks = [];

  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const upstreamHeaders = {
      'Content-Type': req.headers['content-type'] || 'application/json',
      'Content-Length': body.length
    };
    if (ORIGIN_SECRET) upstreamHeaders['X-Origin-Verify'] = ORIGIN_SECRET;

    const options = {
      method: req.method,
      headers: upstreamHeaders
    };

    const upstream = https.request(target, options, (upRes) => {
      const headers = Object.assign({}, upRes.headers);
      delete headers['content-encoding'];
      delete headers['transfer-encoding'];
      delete headers['content-length'];
      headers['access-control-allow-origin'] = '*';
      res.writeHead(upRes.statusCode || 502, headers);
      upRes.pipe(res);
    });

    upstream.on('error', (err) => {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ code: -1, msg: '代理请求失败：' + err.message }));
    });

    upstream.end(body);
  });
}

function serveStatic(req, res) {
  let pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  if (pathname === '/') pathname = '/index.html';

  const filePath = path.join(ROOT, path.normalize(pathname).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      // 干净链接（无 #）的深链路：没有扩展名就回落到单页入口，交给前端路由
      if (!path.extname(filePath)) {
        fs.readFile(path.join(ROOT, 'index.html'), (e2, html) => {
          if (e2) { res.writeHead(500).end('index.html 读取失败'); return; }
          res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
          res.end(html);
        });
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>404</h1><p>未找到：' + pathname + '</p>');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

http.createServer((req, res) => {
  if (req.url && req.url.indexOf('/api/') === 0) {
    proxy(req, res);
    return;
  }
  serveStatic(req, res);
}).listen(PORT, () => {
  console.log('落饼枫林 · 个人中心网页版已启动：http://127.0.0.1:' + PORT);
  console.log('接口代理：/api/*  ->  ' + UPSTREAM);
});

