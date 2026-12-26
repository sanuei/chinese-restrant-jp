"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { MapPin, Star } from "lucide-react";
import FavoriteButton from "@/components/FavoriteButton";
import type { RestaurantCard } from "@/lib/restaurant-card-types";

export default function RestaurantCardGrid({ locale, restaurants }: { locale: string; restaurants: RestaurantCard[] }) {
  const isZh = locale === "zh";
  const tr = useTranslations("restaurant");
  const ta = useTranslations("auth_badge");
  const tc = useTranslations("cuisine");

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {restaurants.map((restaurant) => (
        <Link
          key={restaurant.id}
          href={`/${locale}/restaurants/${restaurant.id}`}
          className={`restaurant-card group block ${restaurant.closed === "permanent" ? "opacity-75" : ""}`}
        >
          <div className="relative h-48 overflow-hidden bg-warm-100">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={restaurant.photo}
              alt={restaurant.name}
              loading="lazy"
              className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${restaurant.closed === "permanent" ? "grayscale" : ""}`}
            />
            <div className="absolute top-3 right-3 flex gap-2">
              {restaurant.closed && (
                <span className="inline-flex items-center rounded-full border border-amber-400/50 bg-black/80 px-2.5 py-0.5 font-serif text-xs font-bold text-amber-200 backdrop-blur-md">
                  {restaurant.closed === "permanent" ? (isZh ? "已停业" : "閉店") : isZh ? "暂停营业" : "休業中"}
                </span>
              )}
              <span className={`badge-${restaurant.authenticity}`}>{ta(restaurant.authenticity)}</span>
            </div>
            <div className="absolute top-3 left-3">
              <FavoriteButton restaurantId={restaurant.id} locale={locale} />
            </div>
          </div>

          <div className="p-5">
            <div className="flex justify-between items-start mb-2">
              <h3 className="font-bold text-lg leading-tight text-ink-900 line-clamp-1">{restaurant.name}</h3>
              <div className="flex items-center gap-1 bg-warm-50 px-2 py-1 rounded-md text-ink-900">
                <Star size={14} className="fill-gold-500 text-gold-500" />
                <span className="font-bold text-sm">{restaurant.rating.toFixed(1)}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs mb-4 text-ink-400">
              <span className="flex items-center gap-1">
                <MapPin size={12} />
                {restaurant.stationLabel || restaurant.area}
              </span>
              <span className={`cuisine-tag cuisine-${restaurant.cuisine_type}`}>{tc(restaurant.cuisine_type)}</span>
              {restaurant.priceLevel && <span>{tr(`price_level.${restaurant.priceLevel}`)}</span>}
            </div>

            {/* line-clamp 会裁掉 .ai-summary-card::before 的「AI」角标，所以截断交给内层元素 */}
            {restaurant.summary && (
              <div className="ai-summary-card text-sm leading-snug text-ink-700">
                <span className="line-clamp-2">{restaurant.summary}</span>
              </div>
            )}

            <div className="mt-4 text-xs flex justify-between items-center text-ink-400">
              <span>{restaurant.trustedReviews} {tr("trusted_reviews")}</span>
              <span>Google: {restaurant.googleRating.toFixed(1)}</span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
