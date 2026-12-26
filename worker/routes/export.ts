import { getDb, getImagesBucket } from "@/lib/cloudflare";
import { isAdminRequest } from "@/lib/admin-auth";

/** 构建静态页面用的数据快照，存在同一个 R2 桶里（不对外提供） */
const SNAPSHOT_KEY = "site-data/snapshot.json";

const PAGE_SIZE = 50;

// 每家店最多用前 5 张照片
const PHOTOS_SQL = `CASE WHEN json_valid(photos) THEN
    (SELECT json_group_array(value) FROM (SELECT value FROM json_each(photos) LIMIT 5))
  ELSE '[]' END AS photos`;

const QUERIES: Record<string, string> = {
  restaurants: `SELECT id, name_zh, name_ja, name_original, address, city, ward, lat, lng, phone, website,
      google_maps_url, price_level, cuisine_type, dish_type, authenticity, authenticity_score,
      authenticity_reason_zh, authenticity_reason_ja, raw_rating, trusted_rating, raw_review_count,
      trusted_review_count, ai_summary_zh, ai_summary_ja, opening_hours, nearest_station,
      nearest_station_zh, station_distance_m, business_status, last_synced_at, created_at, updated_at,
      ${PHOTOS_SQL}
    FROM restaurants WHERE is_active = 1 ORDER BY id`,
  life_places: `SELECT id, name_zh, name_ja, name_original, category, chinese_support, address, city, ward,
      lat, lng, nearest_station, nearest_station_zh, station_distance_m, phone, website, google_maps_url,
      rating, review_count, summary_zh, summary_ja, tags_zh, tags_ja, opening_hours, business_status,
      created_at, updated_at, ${PHOTOS_SQL}
    FROM life_places WHERE is_active = 1 ORDER BY id`,
  reviews: `SELECT v.id, v.restaurant_id, v.author_name, v.author_photo_url, v.rating, v.text, v.published_at,
      v.credibility_score, v.credibility_action
    FROM reviews v JOIN restaurants r ON r.id = v.restaurant_id
    WHERE r.is_active = 1 AND v.credibility_action != 'remove' ORDER BY v.id`,
};

/**
 * GET /api/admin/export?table=restaurants&offset=0
 * 分页导出，每次只处理几十行，保证不超过免费版 10ms CPU。
 */
export async function GET(req: Request): Promise<Response> {
  if (!(await isAdminRequest(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const table = params.get("table") || "";
  const sql = Object.hasOwn(QUERIES, table) ? QUERIES[table] : null;
  if (!sql) return Response.json({ error: "Unknown table" }, { status: 400 });

  const offset = Math.max(0, Number.parseInt(params.get("offset") || "0", 10) || 0);
  const db = await getDb();
  const { results = [] } = await db.prepare(`${sql} LIMIT ? OFFSET ?`).bind(PAGE_SIZE, offset).all();
  return Response.json({ rows: results, nextOffset: results.length === PAGE_SIZE ? offset + PAGE_SIZE : null });
}

/** PUT /api/admin/export：保存拼好的快照，请求体直接流进 R2，不解析 */
export async function PUT(req: Request): Promise<Response> {
  if (!(await isAdminRequest(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!req.body) return Response.json({ error: "Empty body" }, { status: 400 });

  const bucket = await getImagesBucket();
  await bucket.put(SNAPSHOT_KEY, req.body, { httpMetadata: { contentType: "application/json" } });
  return Response.json({ success: true });
}
