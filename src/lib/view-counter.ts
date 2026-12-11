/**
 * 餐厅详情页浏览量计数：worker.ts（边缘缓存层）和 views.ts（页面渲染时）共用。
 * 这里不能 import next/* —— worker.ts 在 Next.js 之外运行。
 */

// 爬虫不计入热度，否则榜单会被 Googlebot / 各种预览抓取带偏
export const BOT_UA =
  /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|headless|lighthouse|curl|wget|python-requests|okhttp|go-http/i;

/** worker.ts 已经在边缘记过这次浏览时，转给 Next.js 的请求带上这个头，渲染时就不再重复记 */
export const VIEW_RECORDED_HEADER = "x-gachi-view-recorded";

type D1Like = {
  prepare(sql: string): { bind(...values: unknown[]): { run(): Promise<unknown> } };
};

export function utcDay(offsetDays = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function isBotUserAgent(ua: string | null | undefined): boolean {
  return !ua || BOT_UA.test(ua);
}

/** 给某家餐厅今天的浏览量 +1（返回写库的 Promise，调用方自己决定是否 waitUntil） */
export function incrementRestaurantView(db: D1Like, restaurantId: string): Promise<unknown> {
  return db
    .prepare(
      `INSERT INTO restaurant_views (restaurant_id, view_date, views)
       VALUES (?, ?, 1)
       ON CONFLICT(restaurant_id, view_date) DO UPDATE SET views = views + 1`
    )
    .bind(restaurantId, utcDay())
    .run();
}
