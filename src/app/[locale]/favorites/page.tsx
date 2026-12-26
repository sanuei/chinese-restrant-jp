import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import FavoritesList from "@/components/FavoritesList";
import { toRestaurantCard } from "@/lib/restaurant-cards";
import { getRestaurants } from "@/lib/site-data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === "zh" ? "我的收藏" : "お気に入り",
    alternates: { canonical: `/${locale}/favorites` },
    robots: { index: false, follow: false },
  };
}

export default async function FavoritesPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <FavoritesList locale={locale} restaurants={getRestaurants().map((row) => toRestaurantCard(row, locale))} />;
}
