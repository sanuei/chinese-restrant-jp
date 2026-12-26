import {
  getRating,
  getRestaurantName,
  getRestaurantSummary,
  getStationLabel,
  isPermanentlyClosed,
  isTemporarilyClosed,
  normalizeAuthenticity,
  normalizeCuisineType,
  normalizeDishType,
  normalizePriceLevel,
  parsePhotoReferences,
  type RestaurantRow,
} from "@/lib/restaurant-types";
import type { RestaurantCard } from "@/lib/restaurant-card-types";
import { photoSrc } from "@/lib/site-data";
import { matchesStationArea, stationAreas } from "@/lib/station-areas";

const FALLBACK_PHOTO =
  "https://images.unsplash.com/photo-1563245372-f21724e3856d?q=80&w=600&auto=format&fit=crop";

/** 把数据行转成卡片需要的最少字段，构建时算好，浏览器直接用 */
export function toRestaurantCard(row: RestaurantRow, locale: string): RestaurantCard {
  const photos = parsePhotoReferences(row.photos);
  return {
    id: row.id,
    name: getRestaurantName(row, locale),
    summary: getRestaurantSummary(row, locale),
    photo: photos.length > 0 ? photoSrc(photos[0], 600) : FALLBACK_PHOTO,
    authenticity: normalizeAuthenticity(row.authenticity),
    cuisine_type: normalizeCuisineType(row.cuisine_type),
    dishType: normalizeDishType(row.dish_type),
    priceLevel: normalizePriceLevel(row.price_level),
    stationLabel: getStationLabel(row, locale),
    area: row.ward || row.city || "",
    rating: getRating(row),
    googleRating: row.raw_rating || 0,
    googleReviews: row.raw_review_count || 0,
    trustedReviews: row.trusted_review_count || 0,
    closed: isPermanentlyClosed(row) ? "permanent" : isTemporarilyClosed(row) ? "temporary" : null,
  };
}

/** 列表页的筛选还需要搜索文本、商圈和收录时间 */
export function toSearchableCard(row: RestaurantRow, locale: string): RestaurantCard {
  return {
    ...toRestaurantCard(row, locale),
    syncedAt: row.last_synced_at || row.updated_at || "",
    stationKeys: stationAreas.filter((area) => matchesStationArea(row.nearest_station, area)).map((area) => area.key),
    searchText: [
      ...new Set([
        row.name_zh,
        row.name_ja,
        row.name_original,
        row.address,
        row.nearest_station,
        row.nearest_station_zh,
        row.cuisine_type,
      ]),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase(),
  };
}
