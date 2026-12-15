/**
 * Cloudflare Pages 高级模式 Worker：为网页版用户中心提供同源接口代理。
 *
 * 为什么需要它：后端 Lambda 不返回 CORS 响应头，浏览器从静态站点直连会被拦截，
 * 表现为「网络请求失败」。这里把 <任意路径>/user/api/<接口名> 转发到后端，
 * 并补上 CORS 头，前端只访问同源地址即可。
 *
 * 部署：本文件放在 Pages 项目输出根目录（与 index.html、_headers 同级）。
 * 其它请求一律交回静态资源，不影响主站页面。
 */

const BACKEND = 'https://fd2w7fqcbxn5tjonr2eyg5rdk40tylhh.lambda-url.ap-northeast-1.on.aws/';
const API_SEGMENT = '/user/api/';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
};

function respond(payload, status) {
  return new Response(typeof payload === 'string' ? payload : JSON.stringify(payload), {
    status: status || 200,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, CORS_HEADERS)
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const index = url.pathname.indexOf(API_SEGMENT);

    // 不是接口请求，原样交给静态资源
    if (index === -1) return env.ASSETS.fetch(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const name = url.pathname.slice(index + API_SEGMENT.length).replace(/^\/+/, '');
    if (!name || name.includes('/')) return respond({ error: 'bad api path' }, 400);

    try {
      const upstream = await fetch(BACKEND + name + url.search, {
        method: request.method,
        headers: { 'Content-Type': request.headers.get('Content-Type') || 'application/json' },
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
};
