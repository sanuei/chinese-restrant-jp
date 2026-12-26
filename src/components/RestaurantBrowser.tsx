"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Filter, MapPin, Star, TrainFront } from "lucide-react";
import FavoriteButton from "@/components/FavoriteButton";
import RestaurantFilterBar from "@/components/RestaurantFilterBar";
import type { RestaurantCard } from "@/lib/restaurant-card-types";
import { getCuisineTypesForSearchQuery } from "@/lib/restaurant-search";
import { authenticityTypes, cuisineTypes, dishTypes } from "@/lib/restaurant-types";
import { getStationArea, getStationAreaLabel, stationAreas } from "@/lib/station-areas";

const DISPLAY_LIMIT = 120;
const SORT_OPTIONS = ["rating", "reviews", "newest"];

type Props = { locale: string; restaurants: RestaurantCard[] };

const oneOf = (value: string | null, allowed: readonly string[]) => (value && allowed.includes(value) ? value : "");

/** 按关键词匹配店名、地址、车站和摘要；「川菜」「粤菜」这类词还会匹配对应菜系 */
function matchesQuery(restaurant: RestaurantCard, query: string, cuisines: string[]): boolean {
  if (cuisines.includes(restaurant.cuisine_type)) return true;
  return `${restaurant.searchText || ""} ${restaurant.summary || ""}`.toLowerCase().includes(query);
}

function compare(a: RestaurantCard, b: RestaurantCard, sort: string): number {
  // 停业店保留供搜索查看，但自动沉底
  const closed = Number(a.closed === "permanent") - Number(b.closed === "permanent");
  if (closed) return closed;
  if (sort === "reviews") return b.googleReviews - a.googleReviews || b.rating - a.rating;
  if (sort === "newest") return (b.syncedAt || "").localeCompare(a.syncedAt || "") || b.rating - a.rating;
  return b.rating - a.rating || b.googleReviews - a.googleReviews;
}

/** 餐厅列表。全部数据已在页面里，筛选、排序都在浏览器完成 */
export function RestaurantBrowserFromUrl(props: Props) {
  const params = useSearchParams();
  return <RestaurantBrowser key={params.toString()} {...props} params={params} />;
}

export default function RestaurantBrowser({
  locale,
  restaurants: allRestaurants,
  params,
}: Props & { params?: Pick<URLSearchParams, "get"> }) {
  const isZh = locale === "zh";
  const t = useTranslations("restaurant");
  const ta = useTranslations("auth_badge");
  const tc = useTranslations("cuisine");
  const td = useTranslations("dish_type");

  const q = (params?.get("q") || "").trim();
  const cuisine = oneOf(params?.get("cuisine") ?? null, cuisineTypes);
  const dishType = oneOf(params?.get("dish_type") ?? null, dishTypes);
  const station = oneOf(params?.get("station") ?? null, stationAreas.map((area) => area.key));
  const authenticity = oneOf(params?.get("authenticity") ?? null, authenticityTypes);
  const minRating = Number(oneOf(params?.get("minRating") ?? null, ["3.5", "4", "4.5"]));
  const sort = oneOf(params?.get("sort") ?? null, SORT_OPTIONS) || "rating";
  const stationInfo = station ? getStationArea(station) : null;

  const query = q.toLowerCase();
  const queryCuisines: string[] = q ? getCuisineTypesForSearchQuery(q) : [];
  const matched = allRestaurants
    .filter(
      (r) =>
        (!q || matchesQuery(r, query, queryCuisines)) &&
        (!cuisine || r.cuisine_type === cuisine) &&
        (!dishType || r.dishType === dishType) &&
        (!station || r.stationKeys?.includes(station)) &&
        (!authenticity || r.authenticity === authenticity) &&
        (!minRating || r.rating >= minRating)
    )
    .sort((a, b) => compare(a, b, sort));
  const totalCount = matched.length;
  const restaurants = matched.slice(0, DISPLAY_LIMIT);

  const filterQuery = new URLSearchParams();
  if (q) filterQuery.set("q", q);
  if (cuisine) filterQuery.set("cuisine", cuisine);
  if (dishType) filterQuery.set("dish_type", dishType);
  if (station) filterQuery.set("station", station);
  if (authenticity) filterQuery.set("authenticity", authenticity);
  if (minRating) filterQuery.set("minRating", String(minRating));
  if (sort !== "rating") filterQuery.set("sort", sort);
  const filterQueryString = filterQuery.toString();
  const mapHref = `/${locale}/map${filterQueryString ? `?${filterQueryString}` : ""}`;
  const stationTitle = stationInfo ? getStationAreaLabel(stationInfo, locale) : "";
  const dishTitle = dishType ? td(dishType) : "";

  const headingTitle = q
    ? isZh
      ? `搜索结果: "${q}"`
      : `検索結果: "${q}"`
    : dishTitle
      ? isZh
        ? `${dishTitle}精选`
        : `${dishTitle}一覧`
      : stationTitle
        ? isZh
          ? `${stationTitle} 附近餐厅`
          : `${stationTitle} エリアのレストラン`
        : isZh
          ? "全部餐厅"
          : "すべてのレストラン";

  const countText = isZh
    ? totalCount > restaurants.length
      ? `找到 ${totalCount} 家门店（展示前 ${restaurants.length} 家）`
      : `共找到 ${totalCount} 家门店`
    : totalCount > restaurants.length
      ? `${totalCount}件ヒット（上位${restaurants.length}件を表示）`
      : `${totalCount}件の店舗`;

  const emptyText = isZh
    ? "没有找到符合条件的门店，试试切换品类或清空部分筛选条件。"
    : "該当する店舗が見つかりません。条件を変えてお試しください。";

  return (
    <div className="mx-auto max-w-7xl px-4 pt-4 pb-10 sm:px-6 md:py-10 lg:px-8">
      {/* 桌面端页头标题（移动端为极速扫店模式，首屏直接展示美团风吸顶搜索与4栏筛选） */}
      <div className="mb-5 hidden md:block">
        <div className="mb-1.5 inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] uppercase text-vermilion-700">
          <Filter size={13} />
          {isZh ? "餐厅与特色门店索引" : "Restaurant Index"}
        </div>
        <h1 className="font-serif text-3xl font-bold text-ink-900">{headingTitle}</h1>
        <p className="mt-1 text-sm text-ink-400">
          {isZh
            ? "按细分品类、熟食卤味、中华物产店、菜系、商圈与可信评分快速筛选东京与关东好店。"
            : "業態・料理ジャンル・駅エリア・信頼スコアで東京と関東のお店を絞り込み。"}
        </p>
      </div>

      {/* 全新双端自适应筛选栏（桌面宽敞双层面板 + 移动端美团4栏下拉抽屉） */}
      <RestaurantFilterBar
        locale={locale}
        initial={{
          q,
          cuisine,
          dishType,
          station,
          authenticity,
          minRating: minRating ? String(minRating) : "",
          sort,
        }}
        cuisineOptions={cuisineTypes.map((c) => ({ value: c, label: tc(c) }))}
        dishTypeOptions={dishTypes.map((d) => ({ value: d, label: td(d) }))}
        stationOptions={stationAreas.map((s) => ({
          value: s.key,
          label: getStationAreaLabel(s, locale),
        }))}
        authenticityOptions={authenticityTypes.map((a) => ({ value: a, label: ta(a) }))}
        mapHref={mapHref}
        totalCountText={countText}
      />

      {/* 门店列表 */}
      {restaurants.length === 0 ? (
        <div className="py-20 text-center text-sm text-ink-400">
          <p>{emptyText}</p>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 md:mt-6 md:grid-cols-2 md:gap-5 lg:grid-cols-3">
          {restaurants.map((restaurant) => {
            const { name, summary, priceLevel, stationLabel } = restaurant;
            const closedPermanently = restaurant.closed === "permanent";
            const closedTemporarily = restaurant.closed === "temporary";

            return (
              <Link
                key={restaurant.id}
                href={`/${locale}/restaurants/${restaurant.id}`}
                className={`restaurant-card group block overflow-hidden ${closedPermanently ? "opacity-75" : ""}`}
              >
                {/* ==================== 移动端：美团 App 经典左图右文紧凑信息流卡 ==================== */}
                <div className="flex gap-3 p-3 md:hidden">
                  <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-warm-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={restaurant.photo}
                      alt={name}
                      loading="lazy"
                      className={`h-full w-full object-cover ${closedPermanently ? "grayscale" : ""}`}
                    />
                    <span
                      className={`badge-${restaurant.authenticity} !px-1.5 !py-[1px] !text-[10px] absolute top-1.5 left-1.5`}
                    >
                      {ta(restaurant.authenticity)}
                    </span>
                    {(closedPermanently || closedTemporarily) && (
                      <span className="absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-center text-[10px] font-bold text-amber-200">
                        {closedPermanently
                          ? isZh
                            ? "已停业"
                            : "閉店"
                          : isZh
                            ? "暂停营业"
                            : "休業中"}
                      </span>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-1 font-serif text-[15px] font-bold leading-snug text-white">
                          {name}
                        </h3>
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[#f2cb72]/14 px-1.5 py-0.5 text-xs font-extrabold text-[#f2cb72]">
                          <Star size={11} className="fill-[#f2cb72] text-[#f2cb72]" />
                          {restaurant.rating.toFixed(1)}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-white/55">
                        <span className={`cuisine-tag !py-0 !px-1.5 !text-[10px] cuisine-${restaurant.cuisine_type}`}>
                          {tc(restaurant.cuisine_type)}
                        </span>
                        <span className="rounded border border-white/12 bg-white/[0.05] px-1.5 py-0 text-[10px] text-white/75">
                          {td(restaurant.dishType)}
                        </span>
                        {priceLevel && <span>{t(`price_level.${priceLevel}`)}</span>}
                      </div>

                      {summary && (
                        <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#cfc8bc]">
                          {summary}
                        </p>
                      )}
                    </div>

                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-white/45">
                      <span className="inline-flex min-w-0 items-center gap-1 truncate">
                        {stationLabel ? (
                          <>
                            <TrainFront size={11} className="shrink-0 text-[#f2cb72]/80" />
                            <span className="truncate">{stationLabel}</span>
                          </>
                        ) : (
                          <>
                            <MapPin size={11} className="shrink-0" />
                            <span className="truncate">{restaurant.area}</span>
                          </>
                        )}
                      </span>
                      <span className="shrink-0">
                        {restaurant.googleReviews || restaurant.trustedReviews}
                        {isZh ? "条评" : "件"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* ==================== 桌面端：精致 3 列大图卡 ==================== */}
                <div className="hidden md:block">
                  <div className="relative h-48 overflow-hidden bg-warm-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={restaurant.photo}
                      alt={name}
                      loading="lazy"
                      className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${closedPermanently ? "grayscale" : ""}`}
                    />
                    <div className="absolute top-3 right-3 flex gap-2">
                      {closedPermanently && (
                        <span className="inline-flex items-center rounded-full border border-red-400/50 bg-black/80 px-2.5 py-0.5 font-serif text-xs font-bold text-red-300 backdrop-blur-md">
                          {isZh ? "已停业" : "閉店"}
                        </span>
                      )}
                      {closedTemporarily && (
                        <span className="inline-flex items-center rounded-full border border-amber-400/50 bg-black/80 px-2.5 py-0.5 font-serif text-xs font-bold text-amber-200 backdrop-blur-md">
                          {isZh ? "暂停营业" : "休業中"}
                        </span>
                      )}
                      <span className={`badge-${restaurant.authenticity}`}>{ta(restaurant.authenticity)}</span>
                    </div>
                    <div className="absolute top-3 left-3">
                      <FavoriteButton
                        restaurantId={restaurant.id}
                        locale={locale}
                      />
                    </div>
                  </div>

                  <div className="p-5">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <h3 className="font-serif text-lg font-bold leading-tight text-ink-900 group-hover:text-gold-300 transition-colors">
                        {name}
                      </h3>
                      <div className="flex shrink-0 items-center gap-1 rounded-md bg-warm-50 px-2 py-1 text-ink-900">
                        <Star
                          size={14}
                          className="fill-gold-500 text-gold-500"
                          style={{ color: "var(--color-gold-500)", fill: "var(--color-gold-500)" }}
                        />
                        <span className="text-sm font-bold">{restaurant.rating.toFixed(1)}</span>
                      </div>
                    </div>

                    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-400">
                      <span className="inline-flex items-center gap-1">
                        {stationLabel ? (
                          <>
                            <TrainFront size={12} className="text-gold-300" />
                            <span>{stationLabel}</span>
                          </>
                        ) : (
                          <>
                            <MapPin size={12} />
                            <span>{restaurant.area}</span>
                          </>
                        )}
                      </span>
                      <span className={`cuisine-tag cuisine-${restaurant.cuisine_type}`}>{tc(restaurant.cuisine_type)}</span>
                      <span className="rounded border border-white/12 bg-white/[0.04] px-1.5 py-0.5 text-[11px] font-medium text-white/75">
                        {td(restaurant.dishType)}
                      </span>
                      {priceLevel && <span>{t(`price_level.${priceLevel}`)}</span>}
                    </div>

                    {summary && (
                      <div className="ai-summary-card text-sm leading-snug text-ink-700">
                        {summary}
                      </div>
                    )}

                    <div className="mt-4 flex items-center justify-between text-xs text-ink-400">
                      <span>
                        {restaurant.trustedReviews} {t("trusted_reviews")}
                      </span>
                      <span>Google: {restaurant.googleRating.toFixed(1)}</span>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
