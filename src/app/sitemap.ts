import type { MetadataRoute } from "next";
import { getLifePlaces, getRestaurants } from "@/lib/site-data";

export const dynamic = "force-static";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://gachi.soniclab.cc";
const locales = ["zh", "ja"] as const;
const staticRoutes = ["", "restaurants", "cuisines", "map", "life", "about", "contact"] as const;

function urlFor(path: string): string {
  return `${siteUrl}${path}`;
}

function languageAlternates(pathForLocale: (locale: (typeof locales)[number]) => string) {
  const languages: Record<string, string> = {};
  for (const locale of locales) {
    languages[locale] = urlFor(pathForLocale(locale));
  }
  languages["x-default"] = urlFor(pathForLocale("zh"));
  return languages;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [];

  for (const route of staticRoutes) {
    for (const locale of locales) {
      entries.push({
        url: urlFor(`/${locale}${route ? `/${route}` : ""}`),
        lastModified: now,
        changeFrequency: route === "" ? "daily" : "weekly",
        priority: route === "" ? 1 : 0.75,
        alternates: {
          languages: languageAlternates((l) => `/${l}${route ? `/${route}` : ""}`),
        },
      });
    }
  }

  const details = [
    ...getRestaurants().map((row) => ({ path: `restaurants/${row.id}`, updatedAt: row.updated_at })),
    ...getLifePlaces().map((row) => ({ path: `life/${row.id}`, updatedAt: row.updated_at })),
  ];
  for (const { path, updatedAt } of details) {
    for (const locale of locales) {
      entries.push({
        url: urlFor(`/${locale}/${path}`),
        lastModified: updatedAt ? new Date(`${updatedAt.replace(" ", "T").replace(/Z?$/, "Z")}`) : now,
        changeFrequency: "weekly",
        priority: 0.65,
        alternates: { languages: languageAlternates((l) => `/${l}/${path}`) },
      });
    }
  }

  return entries;
}
