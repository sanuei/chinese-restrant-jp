import { Suspense } from "react";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import RestaurantBrowser, { RestaurantBrowserFromUrl } from "@/components/RestaurantBrowser";
import { toSearchableCard } from "@/lib/restaurant-cards";
import { getRestaurants } from "@/lib/site-data";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const isZh = locale === "zh";
  return {
    title: isZh ? "东京中餐餐厅索引" : "東京の中国料理レストラン一覧",
    description: isZh
      ? "按菜系、品类、熟食卤味、中华物产店、正宗度与可信评分筛选东京和关东中餐。"
      : "料理ジャンル、業態、認定、信頼スコアで東京・関東のガチ中華を検索できます。",
    alternates: {
      canonical: `/${locale}/restaurants`,
      languages: { zh: "/zh/restaurants", ja: "/ja/restaurants", "x-default": "/zh/restaurants" },
    },
  };
}

export default async function RestaurantsPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const props = { locale, restaurants: getRestaurants().map((row) => toSearchableCard(row, locale)) };

  // 静态 HTML 里是未筛选的列表，浏览器打开后再按地址栏参数筛选
  return (
    <Suspense fallback={<RestaurantBrowser {...props} />}>
      <RestaurantBrowserFromUrl {...props} />
    </Suspense>
  );
}
