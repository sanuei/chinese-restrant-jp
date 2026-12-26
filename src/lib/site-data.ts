import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { LifePlaceRow } from "@/lib/life-types";
import { isPermanentlyClosed, type RestaurantRow, type ReviewRow } from "@/lib/restaurant-types";

/**
 * 构建静态页面用的数据。只能在构建时（服务端组件）使用。
 * 文件由 scripts/fetch-snapshot.mjs 在构建前从 R2 下载，内容由 scripts/publish-snapshot.mjs 生成。
 */
type Snapshot = {
  generated_at: string;
  restaurants: RestaurantRow[];
  life_places: LifePlaceRow[];
  reviews: ReviewRow[];
  photo_keys: string[];
};

type SiteData = Omit<Snapshot, "photo_keys" | "reviews"> & {
  photoKeys: Set<string>;
  reviewsByRestaurant: Map<string, ReviewRow[]>;
};

let cached: SiteData | null = null;

function load(): SiteData {
  if (cached) return cached;

  const file = join(process.cwd(), ".site-data", "snapshot.json");
  const snapshot = JSON.parse(readFileSync(file, "utf8")) as Snapshot;
  const photoKeys = new Set(snapshot.photo_keys);

  // 只保留 R2 里真的有图的照片引用，页面上就不会出现裂图
  const withStoredPhotos = <T extends { photos: string | null }>(row: T): T => {
    const refs = JSON.parse(row.photos || "[]") as string[];
    return { ...row, photos: JSON.stringify(refs.filter((ref) => photoFile(ref, 800, photoKeys))) };
  };

  const reviewsByRestaurant = new Map<string, ReviewRow[]>();
  for (const review of snapshot.reviews) {
    const list = reviewsByRestaurant.get(review.restaurant_id);
    if (list) list.push(review);
    else reviewsByRestaurant.set(review.restaurant_id, [review]);
  }

  cached = {
    generated_at: snapshot.generated_at,
    restaurants: snapshot.restaurants
      .map(withStoredPhotos)
      .sort(
        (a, b) =>
          (b.trusted_rating || 0) - (a.trusted_rating || 0) || (b.raw_review_count || 0) - (a.raw_review_count || 0)
      ),
    life_places: snapshot.life_places
      .map(withStoredPhotos)
      .sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.review_count || 0) - (a.review_count || 0)),
    reviewsByRestaurant,
    photoKeys,
  };
  return cached;
}

/** 某个引用在 R2 里的文件名；没有想要的宽度时用其它已存的宽度代替 */
function photoFile(ref: string, width: number, keys: Set<string>): string | null {
  if (ref.startsWith("http")) return ref;
  for (const candidate of [width, 800, 600, 1000, 1200]) {
    const key = `photos/${createHash("sha256").update(`${ref}@${candidate}`).digest("hex")}.jpg`;
    if (keys.has(key)) return key;
  }
  return null;
}

/** 照片地址。传入的引用来自本模块返回的数据，一定有对应文件 */
export function photoSrc(ref: string, width = 800): string {
  const file = photoFile(ref, width, load().photoKeys);
  if (!file) return "";
  return file.startsWith("http") ? file : `/${file}`;
}

/** 全部上架餐厅，按可信评分从高到低 */
export function getRestaurants(): RestaurantRow[] {
  return load().restaurants;
}

/** 仍在营业的正宗中餐，首页各板块的候选池 */
export function getAuthenticRestaurants(): RestaurantRow[] {
  return load().restaurants.filter((r) => r.authenticity === "authentic" && !isPermanentlyClosed(r));
}

export function getRestaurant(id: string): RestaurantRow | null {
  return load().restaurants.find((r) => r.id === id) ?? null;
}

/** 可信度最高的 20 条评论 */
export function getReviews(restaurantId: string): ReviewRow[] {
  return [...(load().reviewsByRestaurant.get(restaurantId) ?? [])]
    .sort((a, b) => (b.credibility_score || 0) - (a.credibility_score || 0))
    .slice(0, 20);
}

/** 全部上架的生活专区门店（含已停业），按评分从高到低 */
export function getLifePlaces(): LifePlaceRow[] {
  return load().life_places;
}

export function getOpenLifePlaces(): LifePlaceRow[] {
  return load().life_places.filter((p) => p.business_status !== "CLOSED_PERMANENTLY");
}

export function getLifePlace(id: string): LifePlaceRow | null {
  return load().life_places.find((p) => p.id === id) ?? null;
}

export function countBy<T>(rows: T[], key: (row: T) => string | null): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    const value = key(row);
    if (value) counts[value] = (counts[value] || 0) + 1;
  }
  return counts;
}
