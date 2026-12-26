import type { Authenticity, CuisineType, DishType, PriceLevel } from "@/lib/restaurant-types";

export type RestaurantCard = {
  id: string;
  name: string;
  summary: string | null;
  photo: string;
  authenticity: Authenticity;
  cuisine_type: CuisineType;
  dishType: DishType;
  priceLevel: PriceLevel | null;
  stationLabel: string | null;
  area: string;
  rating: number;
  googleRating: number;
  googleReviews: number;
  trustedReviews: number;
  closed: "permanent" | "temporary" | null;
  syncedAt?: string;
  stationKeys?: string[];
  searchText?: string;
};
