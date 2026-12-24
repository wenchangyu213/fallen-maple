/**
 * Cloudflare Workers：静态资源 + 单个 Worker（cloudflare-pages 分支）
 *
 * 部署形态见根目录 wrangler.jsonc：
 *   main                          = ./src/worker.js
 *   assets.directory              = ./             （仓库根目录就是站点根）
 *   assets.binding                = ASSETS
 *   assets.run_worker_first       = 仅 /user/api/* 和 12 条前端路由
 *
 * 关键点：run_worker_first 是数组时，**只有命中的路径才会调用 Worker**，
 * 其余请求（图片、字体、/data、blogs、games 等）由静态资源直接返回，
 * 既不消耗 Workers 每天 10 万次的请求额度，也不会被这里改写。
 *
 * 一个文件顶替 Netlify 上的三件事，因为 Cloudflare 的规则和 Netlify 并不等价：
 *   1) _redirects 的 `/user/api/* -> Lambda 200` 反代：Cloudflare 的 _redirects
 *      **只支持站内相对地址，不能代理外部域名**，所以必须在代码里转。
 *   2) _redirects 的用户中心干净路由回落：_redirects 的规则不作用于 Worker
 *      处理的请求，所以 /user/login 这类路径的 index.html 回落写在代码里。
 *   3) _headers 给 /data/** 放开的 CORS：Worker 返回的响应不吃 _headers，
 *      这里自己补；\/data 没被 run_worker_first 命中时走静态资源，由 _headers 兜底。
 *
 * 其余请求一律原样交回静态资源（env.ASSETS），不影响主站页面。
 */

const BACKEND = 'https://fd2w7fqcbxn5tjonr2eyg5rdk40tylhh.lambda-url.ap-northeast-1.on.aws/';
const API_SEGMENT = '/user/api/';

/** 用户中心的纯前端路由（与 user/assets/js/app.js 的 ROUTES 对齐） */
const SPA_ROUTES = new Set([
  '/user/home',
  '/user/games',
  '/user/login',
  '/user/register',
  '/user/mine',
  '/user/exchange',
  '/user/earnings',
  '/user/cdk',
  '/user/pass',
  '/user/reset',
  '/user/email',
  '/user/policy'
]);

/** 前缀型前端路由，/user/policy/0 这类带参数的要一起回落 */
const SPA_PREFIXES = ['/user/policy/'];

/** 回落目标：用户中心的单页入口 */
const SPA_ENTRY = '/user/index.html';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};

/** /data/** 是公开只读数据（cdk 码表、活动配置），允许任意来源脚本读取 */
const DATA_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Max-Age': '86400'
};

function respond(payload, status) {
  return new Response(typeof payload === 'string' ? payload : JSON.stringify(payload), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, CORS_HEADERS)
  });
}

/** 末尾斜杠统一去掉，再判断是不是前端路由 */
function isSpaRoute(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (SPA_ROUTES.has(path)) return true;
  return SPA_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** 把干净链接渲染成用户中心入口，URL 保持原样（页面里的 <base> 会据此算资源路径） */
async function serveSpa(request, url, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);

  const entry = new URL(SPA_ENTRY, url.origin);
  const res = await env.ASSETS.fetch(new Request(entry.toString(), { method: request.method, headers: request.headers }));
  if (!res.ok) return res;

  const headers = new Headers(res.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-cache');
  return new Response(request.method === 'HEAD' ? null : res.body, { status: 200, headers });
}

/** 静态数据统一补 CORS，不依赖 _headers 是否生效 */
async function serveData(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: DATA_CORS_HEADERS });
  }

  const res = await env.ASSETS.fetch(request);
  const headers = new Headers(res.headers);
  Object.keys(DATA_CORS_HEADERS).forEach((key) => headers.set(key, DATA_CORS_HEADERS[key]));
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** <任意路径>/user/api/<接口名> -> Lambda，顺带补齐 CORS（后端不返回 OPTIONS 预检头） */
async function proxyApi(request, url, env) {
  const index = url.pathname.indexOf(API_SEGMENT);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  // 注意：登录/注册这类 cmd 式接口打的是 `POST /user/api/`（路径以斜杠结尾、后面没有名字），
  // 对应后端 Lambda 的根路径；REST 式接口才是 `/user/api/<name>`。
  // 所以这里只拦截「多段路径」，空名字要放行。
  const name = url.pathname.slice(index + API_SEGMENT.length).replace(/^\/+/, '');
  if (name.includes('/')) return respond({ error: 'bad api path' }, 400);

  // 来源暗号：后端配置 ORIGIN_VERIFY 后，没这个头且模式为 enforce 的请求会被拒。
  // 只从 Worker secret 读，不进仓库；未配置时不发这个头，后端也就不会校验。
  const forwardHeaders = { 'Content-Type': request.headers.get('Content-Type') || 'application/json' };
  if (env && env.ORIGIN_SECRET) forwardHeaders['X-Origin-Verify'] = env.ORIGIN_SECRET;

  try {
    const upstream = await fetch(BACKEND + name + url.search, {
      method: request.method,
      headers: forwardHeaders,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text()
    });

    const body = await upstream.arrayBuffer();
    return new Response(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('Content-Type') || 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...CORS_HEADERS
      }
    });
  } catch (error) {
    return respond({ error: 'upstream failed', message: String((error && error.message) || error) }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1) 网页版用户中心的同源接口代理
    if (url.pathname.includes(API_SEGMENT)) return proxyApi(request, url, env);

    // 2) /data/** 静态数据开放 CORS
    if (url.pathname.startsWith('/data/')) return serveData(request, env);

    // 3) 用户中心干净路由回落到单页入口
    if (isSpaRoute(url.pathname)) return serveSpa(request, url, env);

    // 4) 其它一律交回静态资源
    return env.ASSETS.fetch(request);
  }
};
