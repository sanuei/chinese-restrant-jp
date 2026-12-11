// 首页这类"所有人看到都一样"的数据（菜系计数、首页精选池等）没必要每次渲染都打 D1。
// 这里做两层缓存：
//   1. isolate 内存 Map：同一个 Worker 实例里的后续请求直接复用，0 次 I/O；
//   2. Cloudflare Cache API（caches.default，按机房缓存）：新起的 isolate 也能命中，
//      不占 KV 每日 1000 次写入额度，也不计入 D1 读取行数。
// 任意一层失败都会安静地回退到直接查库，不影响页面渲染。

type MemoryEntry = { expiresAt: number; value: unknown };

const memory = new Map<string, MemoryEntry>();
const MEMORY_MAX_ENTRIES = 200;
const CACHE_ORIGIN = "https://gachi.soniclab.cc/__data-cache/";
const KEY_VERSION = "v1";

function edgeCache(): Cache | null {
  try {
    const store = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
    return store?.default ?? null;
  } catch {
    return null;
  }
}

function remember(key: string, value: unknown, ttlSeconds: number) {
  if (memory.size >= MEMORY_MAX_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
  memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

/**
 * 读缓存，未命中时调用 loader 取数并写回。
 * loader 抛错时不缓存，错误照常抛给调用方（调用方原本就有 try/catch 兜底）。
 */
export async function cachedData<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
  const fullKey = `${KEY_VERSION}:${key}`;
  const now = Date.now();

  const hit = memory.get(fullKey);
  if (hit && hit.expiresAt > now) return hit.value as T;

  const cache = edgeCache();
  const request = new Request(`${CACHE_ORIGIN}${encodeURIComponent(fullKey)}`);

  if (cache) {
    try {
      const res = await cache.match(request);
      if (res) {
        const value = (await res.json()) as T;
        // 边缘缓存剩余寿命不可知，内存层只保留一小段，避免比边缘层活得更久
        remember(fullKey, value, Math.min(60, ttlSeconds));
        return value;
      }
    } catch {
      // 缓存读失败就当未命中
    }
  }

  const value = await loader();
  remember(fullKey, value, ttlSeconds);

  if (cache) {
    try {
      await cache.put(
        request,
        new Response(JSON.stringify(value), {
          headers: {
            "content-type": "application/json",
            "cache-control": `public, max-age=${ttlSeconds}`,
          },
        })
      );
    } catch {
      // 写失败不影响本次返回
    }
  }

  return value;
}
