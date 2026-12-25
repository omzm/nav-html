// Cloudflare Worker（静态资源 + 一个接口）：GET /wallpaper → 必应今日壁纸（1920x1080 原图）
// 站点文件由 Workers Static Assets 直接提供（见 wrangler.jsonc），只有没匹配到静态文件的请求才会进到这里。
// 取图结果在 Cloudflare 边缘缓存一小时，浏览器也缓存一小时：两层缓存叠加，必应换图后最迟约两小时内同步。
// 任何一步失败都返回 502（不缓存），前端会自动退回本地 wallpaper.jpg。

const BING_API = 'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN';
const TTL = 3600; // 秒

// 子请求走 Cloudflare 缓存：成功的缓存一小时，错误不缓存
const cached = { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': TTL, '400-599': -1 } } };
const fail = (msg) => new Response(msg, { status: 502, headers: { 'Cache-Control': 'no-store' } });

async function wallpaper() {
  try {
    const meta = await fetch(BING_API, { ...cached, signal: AbortSignal.timeout(5000) });
    if (!meta.ok) return fail(`bing api ${meta.status}`);
    const path = (await meta.json())?.images?.[0]?.url;
    if (!path) return fail('bing api: no image url');

    // 只允许 www.bing.com，避免上游返回奇怪地址时被拿去请求别的主机
    const url = new URL(path, 'https://www.bing.com');
    if (url.hostname !== 'www.bing.com') return fail('unexpected image host');

    const img = await fetch(url, { ...cached, signal: AbortSignal.timeout(8000) });
    const type = img.headers.get('content-type') || '';
    if (!img.ok || !type.startsWith('image/')) return fail(`bing image ${img.status}`);

    return new Response(img.body, {
      headers: { 'Content-Type': type, 'Cache-Control': `public, max-age=${TTL}` },
    });
  } catch {
    return fail('wallpaper unavailable');
  }
}

// 网站图标：服务端逐家查（DuckDuckGo → faviconextractor），只有拿到真图才返回 200，
// 否则返回 404 让前端直接显示字母块。Google 的 s2 不参与：它查不到时会 301 到一个
// 默认地球图并以 200 返回，服务端和浏览器都分不清那是占位图还是真图标。
async function fetchIcon(url) {
  try {
    const r = await fetch(url, {
      cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, 404: 3600, '500-599': -1 } },
      signal: AbortSignal.timeout(5000),
    });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) return null;
    return { body: r.body, type };
  } catch {
    return null;
  }
}

async function favicon(domain) {
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(domain)) return new Response('bad domain', { status: 400 });
  const sources = [
    `https://icons.duckduckgo.com/ip3/${domain}.ico`,
    `https://www.faviconextractor.com/favicon/${encodeURIComponent(domain)}?larger=true`,
  ];
  for (const url of sources) {
    const hit = await fetchIcon(url);
    if (hit) return new Response(hit.body, { headers: { 'Content-Type': hit.type, 'Cache-Control': 'public, max-age=86400' } });
  }
  return new Response('no icon', { status: 404 });
}

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === '/wallpaper' && (request.method === 'GET' || request.method === 'HEAD')) return wallpaper();
    if (pathname === '/favicon' && request.method === 'GET') return favicon(searchParams.get('domain') || '');
    return env.ASSETS.fetch(request); // 其余交给静态资源（含标准 404）
  },
};
