/**
 * 未登录访客的页面 HTML 在 Cloudflare 边缘缓存几分钟（由根目录的 worker.ts 使用）。
 *
 * 为什么：所有页面都是 force-dynamic，首页每次都要跑 7 条以上 D1 查询 + 整页 React SSR，
 * CPU 中位数约 9ms，经常超过 Workers 免费套餐的 10ms 上限 → 返回 503（错误 1102）。
 * 2026-12-04 起每天几百次，主要是首页 /zh（监控每 5 分钟访问一次 + Meta 等爬虫）。
 * 命中缓存时 Worker 只需不到 1ms CPU。
 *
 * 只缓存「所有未登录访客看到的都一样」的页面：
 *  - 已登录（有 Auth.js session cookie）→ 不缓存（导航栏显示头像，列表页有收藏状态）
 *  - 餐厅 / 生活详情页 → 2026-12-11 起也缓存：浏览量改由 worker.ts 在边缘记录（命中缓存也照样计数），
 *    见 view-counter.ts。爬虫大量抓详情页，原先每次都要完整渲染，是 CPU 超限的主要来源之一
 *  - 收藏、AI 鉴定页 → 不缓存（和用户相关）
 *  - Next 客户端跳转的 RSC 请求 → 不缓存（同一 URL 返回的是 RSC 数据，不是 HTML）
 *
 * 过期策略（stale-while-revalidate）：缓存里最多存 EDGE_PAGE_CACHE_MAX_AGE_SECONDS，
 * 超过 EDGE_PAGE_CACHE_TTL_SECONDS 就算「旧」：照样立刻返回旧页面，同时在后台通过
 * WORKER_SELF_REFERENCE 让另一次独立调用重新渲染（CPU 限额按调用算，访客这次请求只花 1ms 左右）。
 * 这样除了每个机房第一次访问，访客几乎不会再碰到渲染超时的 503。
 */

/** 边缘缓存时间（秒）。数据一天才更新几次，首页的轮换也是按小时的。
 *  2026-12-06 上线时是 600 秒：监控每 5 分钟访问一次，一半请求赶上过期，未命中时仍会 CPU 超限，所以改成 1 小时 */
export const EDGE_PAGE_CACHE_TTL_SECONDS = 3600;

/** 缓存里实际保存的时长（秒）。过了 TTL 但没超过这个时间的页面先返回旧的，后台刷新 */
export const EDGE_PAGE_CACHE_MAX_AGE_SECONDS = 7 * 24 * 3600;

/** 存进缓存时记下写入时间（毫秒），用来判断是否该后台刷新 */
export const CACHED_AT_HEADER = "x-edge-cached-at";

/** 后台刷新请求带上这个头：跳过缓存读取，直接渲染 */
export const REFRESH_HEADER = "x-edge-cache-refresh";

/** Auth.js v5 的 session cookie（HTTPS 下带 __Secure- 前缀，过大时会拆成 .0 .1） */
const SESSION_COOKIE = "authjs.session-token";

const LOCALE_PAGE = /^\/(zh|ja)(\/.*)?$/;

/** 这些页面不缓存（locale 之后的路径） */
const UNCACHED_PAGES = [
  /^\/favorites(\/|$)/,
  /^\/verify(\/|$)/,
];

export function hasSessionCookie(cookieHeader: string | null): boolean {
  return Boolean(cookieHeader && cookieHeader.includes(SESSION_COOKIE));
}

/** 这个请求能不能用边缘缓存（读和写都看这个） */
export function isCacheablePageRequest(request: Request): boolean {
  if (request.method !== "GET") return false;

  const url = new URL(request.url);
  // workers.dev 上 Cache API 不生效，本地开发也不缓存
  if (url.hostname.endsWith(".workers.dev") || url.hostname === "localhost") return false;

  const match = LOCALE_PAGE.exec(url.pathname);
  if (!match) return false;
  const rest = match[2] || "/";
  if (UNCACHED_PAGES.some((re) => re.test(rest))) return false;

  // Next 客户端跳转 / 预取 / Server Action
  const h = request.headers;
  if (h.has("rsc") || h.has("next-router-prefetch") || h.has("next-action") || url.searchParams.has("_rsc")) {
    return false;
  }

  if (hasSessionCookie(h.get("cookie"))) return false;

  return true;
}

/** 广告和社交平台附加的跟踪参数，不影响页面内容，不应该让同一页面各缓存一份 */
const TRACKING_PARAMS = /^(utm_[a-z]+|fbclid|gclid|gbraid|wbraid|yclid|msclkid|igshid|mc_[a-z]+|_ga|ref)$/i;

/** 缓存键：只用 URL（去掉 hash 和跟踪参数，参数排序），不带 cookie 等请求头 */
export function pageCacheKey(request: Request): Request {
  const url = new URL(request.url);
  url.hash = "";
  for (const name of [...url.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(name)) url.searchParams.delete(name);
  }
  url.searchParams.sort();
  return new Request(url.toString(), { method: "GET" });
}

/** 这个响应能不能存进缓存：200 的 HTML，且不设 cookie */
export function isCacheablePageResponse(response: Response): boolean {
  if (response.status !== 200) return false;
  if (response.headers.has("set-cookie")) return false;
  const type = response.headers.get("content-type") || "";
  return type.includes("text/html");
}

/** 缓存里的页面写入多久了（秒）。没有写入时间的旧条目当作已过期，触发一次后台刷新 */
export function cachedAgeSeconds(cached: Response, now = Date.now()): number {
  const at = Number(cached.headers.get(CACHED_AT_HEADER));
  if (!Number.isFinite(at) || at <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, (now - at) / 1000);
}

const RESTAURANT_DETAIL = /^\/(zh|ja)\/restaurants\/([^/]+)\/?$/;

/** 餐厅详情页的餐厅 id（用来在边缘记浏览量），不是详情页时返回 null */
export function restaurantIdFromPath(pathname: string): string | null {
  const match = RESTAURANT_DETAIL.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[2]);
  } catch {
    return null;
  }
}
