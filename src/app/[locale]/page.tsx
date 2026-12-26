import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import HeroSection, { type HeroShowcaseRestaurant } from "@/components/HeroSection";
import MobileHomeHub from "@/components/MobileHomeHub";
import TopRestaurants from "@/components/TopRestaurants";
import TrendingRanking from "@/components/TrendingRanking";
import HomeDiscovery from "@/components/HomeDiscovery";
import LifeZoneHomeSection from "@/components/LifeZoneHomeSection";
import AdSlot from "@/components/AdSlot";
import JsonLd from "@/components/JsonLd";
import { buildOrganizationJsonLd } from "@/lib/json-ld";
import { countBy, getAuthenticRestaurants, getOpenLifePlaces, getRestaurants } from "@/lib/site-data";
import { parsePhotoReferences } from "@/lib/restaurant-types";
import { getHourlyRotationSeed, rotateRestaurantsByTier } from "@/lib/restaurant-rotation";
import { matchesStationArea, stationAreas, type StationAreaKey } from "@/lib/station-areas";
import type { LifePlaceRow } from "@/lib/life-types";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });
  return {
    title: t("hero_title"),
    description: t("hero_tagline"),
    alternates: {
      canonical: `/${locale}`,
      languages: {
        zh: "/zh",
        ja: "/ja",
        "x-default": "/zh",
      },
    },
  };
}

function getStationAreaCounts(): Record<StationAreaKey, number> {
  const restaurants = getRestaurants();
  return Object.fromEntries(
    stationAreas.map((area) => [
      area.key,
      restaurants.filter((r) => matchesStationArea(r.nearest_station, area)).length,
    ])
  ) as Record<StationAreaKey, number>;
}

/** 有实拍照片的高分正宗餐厅，按菜系打散取 16 家用于 3D 弧形画廊，每次构建换一批 */
function getHeroShowcaseRestaurants(): HeroShowcaseRestaurant[] {
  const pool = getAuthenticRestaurants()
    .filter((r) => parsePhotoReferences(r.photos).length > 0)
    .slice(0, 36);
  return rotateRestaurantsByTier(pool, getHourlyRotationSeed() + 777, {
    tierSize: 36,
    diversifyCuisine: true,
  }).slice(0, 16);
}

/** 优先从不同分类各挑 1 家组成 4 张精选卡，避免首页全是同一个品类 */
function getFeaturedLifePlaces(): LifePlaceRow[] {
  const pool = getOpenLifePlaces().slice(0, 24);
  const firstOfCategory = pool.filter((p, index) => pool.findIndex((o) => o.category === p.category) === index);
  return [...new Set([...firstOfCategory, ...pool])].slice(0, 4);
}

export default async function HomePage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "home" });
  const cuisineCounts = countBy(getRestaurants(), (r) => r.cuisine_type);
  const dishTypeCounts = countBy(getRestaurants(), (r) => r.dish_type);

  return (
    <>
      <JsonLd data={buildOrganizationJsonLd(locale)} />
      <MobileHomeHub locale={locale} />
      <HeroSection locale={locale} counts={cuisineCounts} showcaseRestaurants={getHeroShowcaseRestaurants()} />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <HomeDiscovery
          locale={locale}
          dishTypeCounts={dishTypeCounts}
          stationCounts={getStationAreaCounts()}
        />
        <div className="divider-chinese" />
        <LifeZoneHomeSection
          locale={locale}
          categoryCounts={countBy(getOpenLifePlaces(), (p) => p.category)}
          featuredPlaces={getFeaturedLifePlaces()}
        />
        <div className="divider-chinese" />
        <TrendingRanking locale={locale} />
        <div className="divider-chinese" />
        <AdSlot locale={locale} />
        <div className="divider-chinese" />
        <TopRestaurants locale={locale} title={t("section_top")} limit={9} sortMode="top" />
        <div className="divider-chinese" />
        <TopRestaurants locale={locale} title={t("section_new")} limit={6} sortMode="new" />
      </div>
    </>
  );
}
