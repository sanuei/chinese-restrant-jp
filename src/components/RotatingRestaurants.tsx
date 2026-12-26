"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import RestaurantCardGrid from "@/components/RestaurantCardGrid";
import type { RestaurantCard } from "@/lib/restaurant-card-types";
import { getHourlyRotationSeed, rotateRestaurantsByTier } from "@/lib/restaurant-rotation";

type Props = {
  locale: string;
  title: string;
  limit: number;
  restaurants: RestaurantCard[];
  /** 构建时的轮换种子，保证首次渲染和静态 HTML 一致 */
  initialSeed: number;
};

const PAGE_BUTTON =
  "inline-flex items-center gap-1 rounded-lg border border-warm-200 bg-white px-4 py-2 text-sm font-medium text-ink-700 transition-colors hover:border-vermilion-300 hover:text-vermilion-700 disabled:cursor-not-allowed disabled:bg-warm-50 disabled:text-ink-400 disabled:opacity-60";

export default function RotatingRestaurants({ locale, title, limit, restaurants, initialSeed }: Props) {
  const t = useTranslations("home");
  const sectionRef = useRef<HTMLElement>(null);
  const [seed, setSeed] = useState(initialSeed);
  const [page, setPage] = useState(1);

  // 打开页面后换成当前这一小时的顺序
  useEffect(() => {
    const frame = requestAnimationFrame(() => setSeed(getHourlyRotationSeed()));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (restaurants.length === 0) return null;

  const rotated = rotateRestaurantsByTier(restaurants, seed, { tierSize: 36, diversifyCuisine: true });
  const totalPages = Math.ceil(rotated.length / limit);
  const goTo = (next: number) => {
    setPage(next);
    sectionRef.current?.scrollIntoView();
  };

  return (
    <section ref={sectionRef} id="top-restaurants" className="py-8 scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h2 className="font-serif font-bold text-2xl sm:text-3xl text-ink-900">{title}</h2>
          <p className="text-sm text-ink-400 mt-1">{t("section_top_hint")}</p>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              setSeed(seed + 1);
              setPage(1);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/85 transition-colors hover:border-gold-300/55 hover:bg-white/10 hover:text-gold-300"
          >
            <RefreshCw size={13} />
            {t("shuffle_batch")}
          </button>
          <Link href={`/${locale}/restaurants`} className="text-sm font-medium text-gold-300 hover:underline">
            {t("see_all")}
          </Link>
        </div>
      </div>

      <RestaurantCardGrid locale={locale} restaurants={rotated.slice((page - 1) * limit, page * limit)} />

      {totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label={t("pagination_label")}>
          <button type="button" disabled={page === 1} onClick={() => goTo(page - 1)} className={PAGE_BUTTON}>
            <ChevronLeft size={16} />
            {t("previous_page")}
          </button>
          <span className="min-w-20 text-center text-sm text-ink-400">
            {t("page_status", { current: page, total: totalPages })}
          </span>
          <button type="button" disabled={page === totalPages} onClick={() => goTo(page + 1)} className={PAGE_BUTTON}>
            {t("next_page")}
            <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </section>
  );
}
