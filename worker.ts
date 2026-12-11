/**
 * Cloudflare Worker 入口（wrangler.toml 的 main）。
 *
 * 包一层 OpenNext 生成的 .open-next/worker.js：未登录访客的页面 HTML 先查 Cloudflare 边缘缓存，
 * 命中就直接返回，不再跑 Next.js 的 SSR 和 D1 查询。哪些请求能缓存见 src/lib/edge-page-cache.ts。
 * 写法参考 OpenNext 的 custom worker：https://opennext.js.org/cloudflare/howtos/custom-worker
 *
 * 响应头 x-edge-cache: HIT / STALE（返回旧页面，后台刷新）/ MISS / BYPASS 可以看是否命中。
 */

// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- next build 时还不存在，所以不能用 @ts-expect-error
// @ts-ignore `.open-next/worker.js` 是 `opennextjs-cloudflare build` 生成的
import { default as openNextWorker } from "./.open-next/worker.js";
import {
  CACHED_AT_HEADER,
  EDGE_PAGE_CACHE_MAX_AGE_SECONDS,
  EDGE_PAGE_CACHE_TTL_SECONDS,
  REFRESH_HEADER,
  cachedAgeSeconds,
  isCacheablePageRequest,
  isCacheablePageResponse,
  pageCacheKey,
  restaurantIdFromPath,
} from "./src/lib/edge-page-cache";
import { incrementRestaurantView, isBotUserAgent, VIEW_RECORDED_HEADER } from "./src/lib/view-counter";

// OpenNext 模板导出的 Durable Object 类（本项目没用到，照原样导出）
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore 同上
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

type WorkerCtx = { waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void };
type OpenNextHandler = { fetch(request: Request, env: unknown, ctx: WorkerCtx): Promise<Response> };
type D1Like = Parameters<typeof incrementRestaurantView>[0];
type Env = {
  DB?: D1Like;
  WORKER_SELF_REFERENCE?: { fetch(request: Request): Promise<Response> };
};

/** 存进缓存时记下原来的 Cache-Control，取出来时还原（浏览器那边仍然不缓存，登录后不会看到旧页面） */
const ORIGINAL_CACHE_CONTROL = "x-original-cache-control";

/** 同一个 isolate 里，同一页面的后台刷新只发一次 */
const refreshing = new Set<string>();

function edgeCache(): Cache {
  return (caches as unknown as { default: Cache }).default;
}

function withHeader(response: Response, name: string, value: string): Response {
  const res = new Response(response.body, response);
  res.headers.set(name, value);
  return res;
}

/** 从缓存取出的页面恢复成给浏览器的样子 */
function fromCache(hit: Response, state: string): Response {
  const res = new Response(hit.body, hit);
  res.headers.set("cache-control", hit.headers.get(ORIGINAL_CACHE_CONTROL) || "private, no-cache, no-store, max-age=0, must-revalidate");
  res.headers.delete(ORIGINAL_CACHE_CONTROL);
  res.headers.delete(CACHED_AT_HEADER);
  res.headers.set("x-edge-cache", state);
  return res;
}

/** 复制一份渲染结果存进缓存，返回给浏览器的那一份 */
function storeAndPass(key: Request, response: Response, ctx: WorkerCtx): Response {
  const [forClient, forCache] = response.body ? response.body.tee() : [null, null];
  const stored = new Response(forCache, response);
  stored.headers.set(ORIGINAL_CACHE_CONTROL, response.headers.get("cache-control") || "");
  stored.headers.set("cache-control", `public, max-age=${EDGE_PAGE_CACHE_MAX_AGE_SECONDS}`);
  stored.headers.set(CACHED_AT_HEADER, String(Date.now()));
  // 已经排除了 RSC 请求，不需要按 RSC / Next-Router-* 区分
  stored.headers.delete("vary");
  ctx.waitUntil(edgeCache().put(key, stored).catch(() => undefined));
  return new Response(forClient, response);
}

/**
 * 后台刷新一个已过期的缓存页面。
 * 通过 WORKER_SELF_REFERENCE 发起：那是另一次独立的 Worker 调用，渲染用的是它自己的 CPU 限额，
 * 这次给访客返回旧页面的调用只是在等 I/O，CPU 几乎不涨。
 */
function refreshInBackground(request: Request, key: Request, env: Env, ctx: WorkerCtx) {
  const self = env.WORKER_SELF_REFERENCE;
  if (!self || refreshing.has(key.url)) return;
  refreshing.add(key.url);

  const headers = new Headers(request.headers);
  headers.set(REFRESH_HEADER, "1");
  headers.delete("cookie");
  const refreshRequest = new Request(request.url, { method: "GET", headers });

  ctx.waitUntil(
    (async () => {
      try {
        const response = await self.fetch(refreshRequest);
        if (isCacheablePageResponse(response)) {
          // 只是为了写缓存，读完丢掉给访客的那一份
          const passed = storeAndPass(key, response, ctx);
          await passed.arrayBuffer();
        }
      } catch {
        // 刷新失败就继续用旧页面，下次访问再试
      } finally {
        refreshing.delete(key.url);
      }
    })()
  );
}

/** 详情页浏览量在边缘记：命中缓存也要计数，热度榜才不会失真 */
function recordView(restaurantId: string | null, request: Request, env: Env, ctx: WorkerCtx) {
  if (!restaurantId || !env.DB) return;
  if (isBotUserAgent(request.headers.get("user-agent"))) return;
  ctx.waitUntil(
    incrementRestaurantView(env.DB, restaurantId).catch((error: unknown) => {
      console.error("[views] edge record failed:", error);
    })
  );
}

const worker = {
  async fetch(request: Request, rawEnv: unknown, ctx: WorkerCtx): Promise<Response> {
    const handler = openNextWorker as OpenNextHandler;
    const env = (rawEnv || {}) as Env;

    // 后台刷新请求：直接渲染，由发起刷新的那次调用写缓存
    if (request.headers.get(REFRESH_HEADER) === "1") {
      const headers = new Headers(request.headers);
      headers.delete(REFRESH_HEADER);
      headers.set(VIEW_RECORDED_HEADER, "1"); // 刷新不是真实浏览
      return handler.fetch(new Request(request, { headers }), rawEnv, ctx);
    }

    if (!isCacheablePageRequest(request)) {
      return handler.fetch(request, rawEnv, ctx);
    }

    const key = pageCacheKey(request);
    const restaurantId = restaurantIdFromPath(new URL(request.url).pathname);

    const hit = await edgeCache().match(key);
    if (hit) {
      recordView(restaurantId, request, env, ctx);
      if (cachedAgeSeconds(hit) > EDGE_PAGE_CACHE_TTL_SECONDS) {
        refreshInBackground(request, key, env, ctx);
        return fromCache(hit, "STALE");
      }
      return fromCache(hit, "HIT");
    }

    // 详情页由这里记浏览量，告诉页面渲染时不要再记一次
    let forward = request;
    if (restaurantId) {
      const headers = new Headers(request.headers);
      headers.set(VIEW_RECORDED_HEADER, "1");
      forward = new Request(request, { headers });
    }

    const response = await handler.fetch(forward, rawEnv, ctx);
    if (!isCacheablePageResponse(response)) {
      return withHeader(response, "x-edge-cache", "BYPASS");
    }

    recordView(restaurantId, request, env, ctx);
    const res = storeAndPass(key, response, ctx);
    res.headers.set("x-edge-cache", "MISS");
    return res;
  },
};

export default worker;
