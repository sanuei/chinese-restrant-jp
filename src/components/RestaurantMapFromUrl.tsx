"use client";

import { useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import RestaurantMap from "@/components/RestaurantMap";
import { authenticityTypes, cuisineTypes, dishTypes } from "@/lib/restaurant-types";

export type { MapRestaurant, MapStationPreset } from "@/components/RestaurantMap";

const oneOf = (value: string | null, allowed: readonly string[]) => (value && allowed.includes(value) ? value : "");

/** 从地址栏参数读取初始筛选条件；餐厅列表跳过来时用的是 dish_type / authenticity */
export default function RestaurantMapFromUrl(props: Omit<ComponentProps<typeof RestaurantMap>, "initialFilters">) {
  const params = useSearchParams();
  const minRating = params.get("minRating");
  return (
    <RestaurantMap
      key={params.toString()}
      {...props}
      initialFilters={{
        q: (params.get("q") || "").slice(0, 60),
        cuisine: oneOf(params.get("cuisine"), cuisineTypes),
        dishType: oneOf(params.get("dish_type") || params.get("dish"), dishTypes),
        authenticity: oneOf(params.get("authenticity") || params.get("auth"), authenticityTypes),
        station: oneOf(params.get("station"), props.stationPresets.map((preset) => preset.key)),
        minRating: minRating === "4.5" ? 4.5 : minRating === "4" ? 4 : 0,
      }}
    />
  );
}
