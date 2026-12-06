/**
 * Cloudflare Worker 入口（wrangler.toml 的 main）。
 *
 * 包一层 OpenNext 生成的 .open-next/worker.js：未登录访客的页面 HTML 先查 Cloudflare 边缘缓存，
 * 命中就直接返回，不再跑 Next.js 的 SSR 和 D1 查询。哪些请求能缓存见 src/lib/edge-page-cache.ts。
 * 写法参考 OpenNext 的 custom worker：https://opennext.js.org/cloudflare/howtos/custom-worker
 *
 * 响应头 x-edge-cache: HIT / MISS 可以看是否命中。
 */

// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- next build 时还不存在，所以不能用 @ts-expect-error
// @ts-ignore `.open-next/worker.js` 是 `opennextjs-cloudflare build` 生成的
import { default as openNextWorker } from "./.open-next/worker.js";
import {
  EDGE_PAGE_CACHE_TTL_SECONDS,
  isCacheablePageRequest,
  isCacheablePageResponse,
  pageCacheKey,
} from "./src/lib/edge-page-cache";

// OpenNext 模板导出的 Durable Object 类（本项目没用到，照原样导出）
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore 同上
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

type WorkerCtx = { waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void };
type OpenNextHandler = { fetch(request: Request, env: unknown, ctx: WorkerCtx): Promise<Response> };

/** 存进缓存时记下原来的 Cache-Control，取出来时还原（浏览器那边仍然不缓存，登录后不会看到旧页面） */
const ORIGINAL_CACHE_CONTROL = "x-original-cache-control";

function edgeCache(): Cache {
  return (caches as unknown as { default: Cache }).default;
}

function withHeader(response: Response, name: string, value: string): Response {
  const res = new Response(response.body, response);
  res.headers.set(name, value);
  return res;
}

const worker = {
  async fetch(request: Request, env: unknown, ctx: WorkerCtx): Promise<Response> {
    const handler = openNextWorker as OpenNextHandler;
    if (!isCacheablePageRequest(request)) {
      return handler.fetch(request, env, ctx);
    }

    const key = pageCacheKey(request);
    const cache = edgeCache();

    const hit = await cache.match(key);
    if (hit) {
      const res = new Response(hit.body, hit);
      res.headers.set("cache-control", hit.headers.get(ORIGINAL_CACHE_CONTROL) || "private, no-cache, no-store, max-age=0, must-revalidate");
      res.headers.delete(ORIGINAL_CACHE_CONTROL);
      res.headers.set("x-edge-cache", "HIT");
      return res;
    }

    const response = await handler.fetch(request, env, ctx);
    if (!isCacheablePageResponse(response)) {
      return withHeader(response, "x-edge-cache", "BYPASS");
    }

    const [forClient, forCache] = response.body ? response.body.tee() : [null, null];
    const stored = new Response(forCache, response);
    stored.headers.set(ORIGINAL_CACHE_CONTROL, response.headers.get("cache-control") || "");
    stored.headers.set("cache-control", `public, max-age=${EDGE_PAGE_CACHE_TTL_SECONDS}`);
    // 已经排除了 RSC 请求，不需要按 RSC / Next-Router-* 区分
    stored.headers.delete("vary");
    ctx.waitUntil(cache.put(key, stored).catch(() => undefined));

    const res = new Response(forClient, response);
    res.headers.set("x-edge-cache", "MISS");
    return res;
  },
};

export default worker;
