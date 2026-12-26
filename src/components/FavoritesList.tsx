"use client";

import Link from "next/link";
import { Heart } from "lucide-react";
import RestaurantCardGrid from "@/components/RestaurantCardGrid";
import type { RestaurantCard } from "@/lib/restaurant-card-types";
import { useFavorites } from "@/lib/use-favorites";

export default function FavoritesList({ locale, restaurants }: { locale: string; restaurants: RestaurantCard[] }) {
  const favorites = useFavorites();
  const byId = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant]));
  const saved = favorites.flatMap((id) => byId.get(id) ?? []);

  const copy = locale === "zh"
    ? {
        eyebrow: "我的收藏",
        title: "收藏的餐厅",
        subtitle: "收藏保存在这台设备的浏览器里，点击卡片上的爱心可以取消。",
        empty: "还没有收藏任何餐厅，去列表看看吧。",
        browse: "浏览餐厅",
      }
    : {
        eyebrow: "Favorites",
        title: "お気に入りのレストラン",
        subtitle: "お気に入りはこの端末のブラウザに保存されます。カード上のハートで解除できます。",
        empty: "まだお気に入りに追加したレストランがありません。",
        browse: "レストランを探す",
      };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <div className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.18em] uppercase mb-2 text-vermilion-700">
          <Heart size={14} />
          {copy.eyebrow}
        </div>
        <h1 className="font-serif font-bold text-3xl mb-2 text-ink-900">{copy.title}</h1>
        <p className="text-sm text-ink-400">{copy.subtitle}</p>
      </div>

      {saved.length === 0 ? (
        <div className="text-center py-20 text-ink-400">
          <p className="mb-4">{copy.empty}</p>
          <Link href={`/${locale}/restaurants`} className="btn-primary inline-flex">
            {copy.browse}
          </Link>
        </div>
      ) : (
        <RestaurantCardGrid locale={locale} restaurants={saved} />
      )}
    </div>
  );
}
