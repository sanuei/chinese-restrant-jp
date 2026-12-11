import { headers } from "next/headers";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/cloudflare";
import { cachedData } from "@/lib/data-cache";
import { getHourlyRotationSeed, rotateRestaurantsByTier } from "@/lib/restaurant-rotation";
import { FIRST_PHOTO_SQL, type RestaurantRow } from "@/lib/restaurant-types";
import { incrementRestaurantView, isBotUserAgent, utcDay, VIEW_RECORDED_HEADER } from "@/lib/view-counter";

/** 排行榜统计窗口：最近 7 天，让榜单能反映「最近在热」而不是历史总量 */
const WINDOW_DAYS = 7;
/** 榜单缓存 10 分钟，避免每次首页渲染都跑一次 GROUP BY。
 *  2026-12-11 起从 KV 换成边缘 Cache API（data-cache.ts）：KV 免费额度每天只有 1000 次写入，
 *  这一项原来每天要写 200 次左右 */
const CACHE_TTL_SECONDS = 600;
const CACHE_KEY_PREFIX = "ranking:trending:authentic:v2";

/** 榜单卡片用到的字段，不用 SELECT *，少拉一半列 */
export type TrendingRestaurant = Pick<
  RestaurantRow,
  | "id"
  | "name_zh"
  | "name_ja"
  | "name_original"
  | "ward"
  | "city"
  | "cuisine_type"
  | "authenticity"
  | "raw_rating"
  | "trusted_rating"
  | "photos"
> & { view_count: number };

// 榜单卡片只显示第一张图，photos 只取首个引用（restaurant_views 没有 photos 列，不会歧义）
const TRENDING_COLUMNS = `r.id, r.name_zh, r.name_ja, r.name_original, r.ward, r.city,
  r.cuisine_type, r.authenticity, r.raw_rating, r.trusted_rating, ${FIRST_PHOTO_SQL}`;

/**
 * 记录一次餐厅详情页浏览。
 *
 * 用 waitUntil 把写库丢到响应之后，不占用页面的关键路径；
 * 统计出任何问题都只是少记一次，绝不能让详情页挂掉。
 */
export async function recordRestaurantView(restaurantId: string): Promise<void> {
  try {
    const h = await headers();
    // 边缘缓存层（worker.ts）已经记过这次浏览，不重复计数
    if (h.get(VIEW_RECORDED_HEADER) === "1") return;
    if (isBotUserAgent(h.get("user-agent"))) return;

    const db = await getDb();
    const write = incrementRestaurantView(db, restaurantId);

    const { ctx } = await getCloudflareContext();
    ctx.waitUntil(
      write.catch((error: unknown) => {
        console.error("[views] record failed:", error);
      })
    );
  } catch (error) {
    console.error("[views] record skipped:", error);
  }
}

async function queryTrending(limit: number): Promise<TrendingRestaurant[]> {
  const db = await getDb();
  const since = utcDay(-WINDOW_DAYS);

  const { results = [] } = await db
    .prepare(
      `SELECT ${TRENDING_COLUMNS}, SUM(v.views) AS view_count
       FROM restaurant_views v
       JOIN restaurants r ON r.id = v.restaurant_id
       WHERE v.view_date >= ? AND r.is_active = 1 AND r.authenticity = 'authentic'
         AND COALESCE(r.business_status, 'OPERATIONAL') != 'CLOSED_PERMANENTLY'
       GROUP BY r.id
       ORDER BY view_count DESC, r.trusted_rating DESC
       LIMIT ?`
    )
    .bind(since, limit)
    .all<TrendingRestaurant>();

  const ranked = results || [];
  if (ranked.length >= limit) return ranked;

  // 冷启动兜底：统计数据还不够时从高分池按小时轮换补齐，避免榜单空着且不与口碑区重复撞脸
  const seen = ranked.map((row) => row.id);
  const placeholders = seen.length ? `AND r.id NOT IN (${seen.map(() => "?").join(",")})` : "";
  const needed = limit - ranked.length;
  const poolLimit = Math.max(needed * 4, 48);
  const { results: fillerPool = [] } = await db
    .prepare(
      `SELECT ${TRENDING_COLUMNS}, 0 AS view_count
       FROM restaurants r
       WHERE r.is_active = 1 AND r.authenticity = 'authentic'
         AND COALESCE(r.business_status, 'OPERATIONAL') != 'CLOSED_PERMANENTLY' ${placeholders}
       ORDER BY r.trusted_rating DESC, r.raw_review_count DESC
       LIMIT ?`
    )
    .bind(...seen, poolLimit)
    .all<TrendingRestaurant>();

  // 与首页口碑推荐错开不同种子偏移，避免两排同时出现同一批店
  const rotatedFiller = rotateRestaurantsByTier(
    fillerPool || [],
    getHourlyRotationSeed() + 31337,
    { tierSize: poolLimit, diversifyCuisine: true }
  );

  return [...ranked, ...rotatedFiller.slice(0, needed)];
}

/**
 * 首页热度榜。缓存 10 分钟 —— 榜单本来就不需要实时，
 * 换掉每次渲染一次 GROUP BY 的开销（Workers 上 CPU 是硬约束）。
 */
export async function getTrendingRestaurants(limit = 12): Promise<TrendingRestaurant[]> {
  try {
    return await cachedData(`${CACHE_KEY_PREFIX}:${limit}`, CACHE_TTL_SECONDS, () => queryTrending(limit));
  } catch (error) {
    console.error("[views] ranking query failed:", error);
    return [];
  }
}
