import Link from "next/link";
import { getTranslations } from "next-intl/server";
import RestaurantCardGrid from "@/components/RestaurantCardGrid";
import RotatingRestaurants from "@/components/RotatingRestaurants";
import { toRestaurantCard } from "@/lib/restaurant-cards";
import { getHourlyRotationSeed } from "@/lib/restaurant-rotation";
import { getAuthenticRestaurants } from "@/lib/site-data";

type Props = {
  locale: string;
  title: string;
  limit?: number;
  sortMode?: "top" | "new";
};

/** 口碑推荐只在评分最高的这些店里轮换 */
const TOP_POOL_SIZE = 72;

export default async function TopRestaurants({ locale, title, limit = 6, sortMode = "top" }: Props) {
  const t = await getTranslations({ locale, namespace: "home" });

  if (sortMode === "top") {
    const pool = getAuthenticRestaurants().slice(0, TOP_POOL_SIZE);
    return (
      <RotatingRestaurants
        locale={locale}
        title={title}
        limit={limit}
        restaurants={pool.map((row) => toRestaurantCard(row, locale))}
        initialSeed={getHourlyRotationSeed()}
      />
    );
  }

  const newest = [...getAuthenticRestaurants()]
    .sort((a, b) => (b.last_synced_at || "").localeCompare(a.last_synced_at || ""))
    .slice(0, limit);
  return (
    <section className="py-8">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <h2 className="font-serif font-bold text-2xl sm:text-3xl text-ink-900">{title}</h2>
        <Link href={`/${locale}/restaurants?sort=newest`} className="text-sm font-medium text-gold-300 hover:underline">
          {t("see_all")}
        </Link>
      </div>
      <RestaurantCardGrid locale={locale} restaurants={newest.map((row) => toRestaurantCard(row, locale))} />
    </section>
  );
}
