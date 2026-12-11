import { getDb } from "@/lib/cloudflare";
import { getCurrentUser } from "@/lib/session";
import { getFavoritedIds } from "@/lib/favorites";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ChevronLeft, ChevronRight, RefreshCw, Star, MapPin } from "lucide-react";
import FavoriteButton from "@/components/FavoriteButton";
import { getHourlyRotationSeed, rotateRestaurantsByTier } from "@/lib/restaurant-rotation";
import { cachedData } from "@/lib/data-cache";
import {
  getRating,
  getRestaurantName,
  getRestaurantSummary,
  normalizeAuthenticity,
  normalizeCuisineType,
  normalizePriceLevel,
  getStationLabel,
  FIRST_PHOTO_SQL,
  parsePhotoReferences,
  photoSrc,
  type RestaurantRow,
} from "@/lib/restaurant-types";

type SortMode = "top" | "new";

type Props = {
  locale: string;
  title: string;
  limit?: number;
  page?: number;
  paginated?: boolean;
  sortMode?: SortMode;
  rotationSeed?: number | null;
};

// 卡片只显示第一张图，photos 只取首个引用（见 FIRST_PHOTO_SQL）
const CARD_COLUMNS = `id, name_zh, name_ja, name_original, address, city, ward, price_level,
  cuisine_type, authenticity, raw_rating, trusted_rating, raw_review_count, trusted_review_count,
  ai_summary_zh, ai_summary_ja, nearest_station, nearest_station_zh, station_distance_m,
  ${FIRST_PHOTO_SQL}`;

const LIST_FILTER = `is_active = 1 AND authenticity = 'authentic'
  AND COALESCE(business_status, 'OPERATIONAL') != 'CLOSED_PERMANENTLY'`;

// 列表内容对所有访客都一样，10 分钟内复用同一份结果
const LIST_CACHE_TTL_SECONDS = 600;

type RankedId = { id: string; cuisine_type: string | null };

function buildTopHref(locale: string, page: number, seed: number | null | undefined): string {
  const params = new URLSearchParams();
  if (page > 1) params.set("topPage", String(page));
  if (typeof seed === "number") params.set("topSeed", String(seed));
  const qs = params.toString();
  return `/${locale}${qs ? `?${qs}` : ""}#top-restaurants`;
}

export default async function TopRestaurants({
  locale,
  title,
  limit = 6,
  page = 1,
  paginated = false,
  sortMode = "top",
  rotationSeed = null,
}: Props) {
  const tc = await getTranslations({ locale, namespace: "cuisine" });
  const ta = await getTranslations({ locale, namespace: "auth_badge" });
  const tr = await getTranslations({ locale, namespace: "restaurant" });
  const th = await getTranslations({ locale, namespace: "home" });

  const db = await getDb();
  let restaurants: RestaurantRow[] = [];
  let currentPage = Math.max(1, page);
  let totalPages = 1;
  const effectiveSeed = sortMode === "top"
    ? (typeof rotationSeed === "number" ? rotationSeed : getHourlyRotationSeed())
    : null;

  try {
    if (sortMode === "top") {
      // 第一步：只取 id + 菜系做轮换（原先这里把 228 家的整行卡片数据全拉出来，再只用其中 9 家）。
      // 按高分梯队每小时轮换 + 菜系打散，保证第一页始终都是高口碑尖子生，同时不再永远固定展示那几家店
      const ranked = await cachedData("top:ranked-ids", LIST_CACHE_TTL_SECONDS, async () => {
        const { results = [] } = await db.prepare(
          `SELECT id, cuisine_type FROM restaurants
           WHERE ${LIST_FILTER}
           ORDER BY trusted_rating DESC, raw_review_count DESC`
        ).all<RankedId>();
        return results || [];
      });

      const rotated = rotateRestaurantsByTier(ranked, effectiveSeed!, {
        tierSize: 36,
        diversifyCuisine: true,
      });

      if (paginated) {
        totalPages = Math.max(1, Math.ceil(rotated.length / limit));
        currentPage = Math.min(currentPage, totalPages);
      }

      const offset = paginated ? (currentPage - 1) * limit : 0;
      const pageIds = rotated.slice(offset, offset + limit).map((row) => row.id);

      // 第二步：只为当前这一页的几家店取卡片数据，并保持轮换后的顺序
      if (pageIds.length > 0) {
        const cards = await cachedData(
          `top:cards:${pageIds.join(",")}`,
          LIST_CACHE_TTL_SECONDS,
          async () => {
            const placeholders = pageIds.map(() => "?").join(", ");
            const { results = [] } = await db.prepare(
              `SELECT ${CARD_COLUMNS} FROM restaurants WHERE id IN (${placeholders})`
            ).bind(...pageIds).all<RestaurantRow>();
            return results || [];
          }
        );
        const byId = new Map(cards.map((row) => [row.id, row]));
        restaurants = pageIds
          .map((id) => byId.get(id))
          .filter((row): row is RestaurantRow => Boolean(row));
      }
    } else {
      if (paginated) {
        const total = await cachedData("new:count", LIST_CACHE_TTL_SECONDS, async () => {
          const row = await db.prepare(
            `SELECT COUNT(*) AS count FROM restaurants WHERE ${LIST_FILTER}`
          ).first<{ count: number }>();
          return row?.count || 0;
        });
        totalPages = Math.max(1, Math.ceil(total / limit));
        currentPage = Math.min(currentPage, totalPages);
      }

      const offset = paginated ? (currentPage - 1) * limit : 0;
      restaurants = await cachedData(`new:cards:${limit}:${offset}`, LIST_CACHE_TTL_SECONDS, async () => {
        const { results = [] } = await db.prepare(
          `SELECT ${CARD_COLUMNS} FROM restaurants
           WHERE ${LIST_FILTER}
           ORDER BY last_synced_at DESC, updated_at DESC, trusted_rating DESC
           LIMIT ? OFFSET ?`
        ).bind(limit, offset).all<RestaurantRow>();
        return results || [];
      });
    }
  } catch (error) {
    console.error("Database query error:", error);
  }

  const isLoggedIn = Boolean(await getCurrentUser());
  const favoritedIds = await getFavoritedIds(restaurants.map((restaurant) => restaurant.id));

  // 开发环境如果没有数据，提供一个占位提示
  if (restaurants.length === 0) {
    return (
      <section className="py-8">
        <h2 className="font-serif font-bold text-2xl sm:text-3xl mb-5 text-ink-900">{title}</h2>
        <div className="text-center py-10 bg-warm-100 rounded-2xl text-ink-400">
          尚未采集餐厅数据，请运行同步脚本获取数据。
        </div>
      </section>
    );
  }

  return (
    <section id={paginated ? "top-restaurants" : undefined} className="py-8 scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h2 className="font-serif font-bold text-2xl sm:text-3xl text-ink-900">
            {title}
          </h2>
          {sortMode === "top" && (
            <p className="text-sm text-ink-400 mt-1">{th("section_top_hint")}</p>
          )}
        </div>
        <div className="flex items-center gap-4">
          {sortMode === "top" && effectiveSeed !== null && (
            <Link
              href={buildTopHref(locale, 1, effectiveSeed + 1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/85 transition-colors hover:border-gold-300/55 hover:bg-white/10 hover:text-gold-300"
            >
              <RefreshCw size={13} />
              {th("shuffle_batch")}
            </Link>
          )}
          <Link href={`/${locale}/restaurants`} className="text-sm font-medium text-gold-300 hover:underline">
            {th("see_all")}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {restaurants.map((restaurant) => {
          const name = getRestaurantName(restaurant, locale);
          const summary = getRestaurantSummary(restaurant, locale);
          const authenticity = normalizeAuthenticity(restaurant.authenticity);
          const cuisineType = normalizeCuisineType(restaurant.cuisine_type);
          const priceLevel = normalizePriceLevel(restaurant.price_level);
          
          let photoUrl = "https://images.unsplash.com/photo-1563245372-f21724e3856d?q=80&w=600&auto=format&fit=crop";
          const photos = parsePhotoReferences(restaurant.photos);
          if (photos.length > 0) {
            // 经由 /api/photo 代理（R2 缓存），不再每次展示都直连 Google 计费
            photoUrl = photoSrc(photos[0], 600);
          }

          return (
            <Link key={restaurant.id} href={`/${locale}/restaurants/${restaurant.id}`} className="restaurant-card group block">
              <div className="relative h-48 overflow-hidden bg-warm-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img 
                  src={photoUrl} 
                  alt={name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute top-3 right-3 flex gap-2">
                  <span className={`badge-${authenticity}`}>
                    {ta(authenticity)}
                  </span>
                </div>
                <div className="absolute top-3 left-3">
                  <FavoriteButton
                    restaurantId={restaurant.id}
                    initialFavorited={favoritedIds.has(restaurant.id)}
                    isLoggedIn={isLoggedIn}
                    locale={locale}
                  />
                </div>
              </div>
              
              <div className="p-5">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-bold text-lg leading-tight text-ink-900 line-clamp-1">
                    {name}
                  </h3>
                  <div className="flex items-center gap-1 bg-warm-50 px-2 py-1 rounded-md text-ink-900">
                    <Star size={14} className="fill-gold-500 text-gold-500" />
                    <span className="font-bold text-sm">{getRating(restaurant).toFixed(1)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs mb-4 text-ink-400">
                  <span className="flex items-center gap-1">
                    <MapPin size={12} />
                    {getStationLabel(restaurant, locale) || restaurant.ward || restaurant.city}
                  </span>
                  <span className={`cuisine-tag cuisine-${cuisineType}`}>{tc(cuisineType)}</span>
                  {priceLevel && <span>{tr(`price_level.${priceLevel}`)}</span>}
                </div>

                {/* line-clamp 会带 overflow:hidden，直接挂在卡片上会把
                    .ai-summary-card::before 那个露在边框外的「AI」角标裁掉一半，
                    所以截断交给内层元素做 */}
                {summary && (
                  <div className="ai-summary-card text-sm leading-snug text-ink-700">
                    <span className="line-clamp-2">{summary}</span>
                  </div>
                )}
                
                <div className="mt-4 text-xs flex justify-between items-center text-ink-400">
                  <span>{restaurant.trusted_review_count || 0} {tr("trusted_reviews")}</span>
                  <span>Google: {(restaurant.raw_rating || 0).toFixed(1)}</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {paginated && totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label={th("pagination_label")}>
          {currentPage > 1 ? (
            <Link
              href={buildTopHref(locale, currentPage - 1, rotationSeed)}
              className="inline-flex items-center gap-1 rounded-lg border border-warm-200 bg-white px-4 py-2 text-sm font-medium text-ink-700 transition-colors hover:border-vermilion-300 hover:text-vermilion-700"
            >
              <ChevronLeft size={16} />
              {th("previous_page")}
            </Link>
          ) : (
            <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-warm-200 bg-warm-50 px-4 py-2 text-sm font-medium text-ink-400 opacity-60">
              <ChevronLeft size={16} />
              {th("previous_page")}
            </span>
          )}

          <span className="min-w-20 text-center text-sm text-ink-400">
            {th("page_status", { current: currentPage, total: totalPages })}
          </span>

          {currentPage < totalPages ? (
            <Link
              href={buildTopHref(locale, currentPage + 1, rotationSeed)}
              className="inline-flex items-center gap-1 rounded-lg border border-warm-200 bg-white px-4 py-2 text-sm font-medium text-ink-700 transition-colors hover:border-vermilion-300 hover:text-vermilion-700"
            >
              {th("next_page")}
              <ChevronRight size={16} />
            </Link>
          ) : (
            <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-warm-200 bg-warm-50 px-4 py-2 text-sm font-medium text-ink-400 opacity-60">
              {th("next_page")}
              <ChevronRight size={16} />
            </span>
          )}
        </nav>
      )}
    </section>
  );
}
