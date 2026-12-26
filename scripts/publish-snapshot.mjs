#!/usr/bin/env node
/**
 * 把数据库里的内容导出成静态网站用的数据快照。
 *
 *   1. 通过 /api/admin/export 分页读出餐厅、生活门店和评论
 *   2. 给最近入库、还没有照片的店补抓照片（存进 R2）
 *   3. 把快照存进 R2，并更新 site-version.json
 *
 * 推送 site-version.json 后，Cloudflare 会自动重新生成网站。
 *
 * 环境变量：ADMIN_SECRET（必填）、SYNC_API_BASE（默认线上地址）
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const API_BASE = (process.env.SYNC_API_BASE || "https://gachi.soniclab.cc").replace(/\/+$/, "");
const ADMIN_SECRET = process.env.ADMIN_SECRET;

const MIN_RESTAURANTS = 200;
/** 每家店抓几张照片；详情页最多显示 3 张 */
const PHOTOS_PER_PLACE = 3;
/** photo_reference 会过期，只给最近入库的店补照片，避免反复白扣额度 */
const NEW_PLACE_DAYS = 14;
const PHOTO_WIDTHS = [800, 600, 1000, 1200];

async function api(path, init = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${ADMIN_SECRET}` },
  });
  if (!response.ok) {
    const error = new Error(`${init.method || "GET"} ${path} HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function exportTable(table) {
  const rows = [];
  let offset = 0;
  while (offset !== null) {
    const page = await api(`/api/admin/export?table=${table}&offset=${offset}`);
    rows.push(...page.rows);
    offset = page.nextOffset;
  }
  return rows;
}

async function listPhotoKeys() {
  const keys = [];
  let cursor = "";
  do {
    const page = await api(`/api/admin/photos${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
    keys.push(...page.keys);
    cursor = page.cursor;
  } while (cursor);
  return keys;
}

const photoKey = (ref, width) => `photos/${createHash("sha256").update(`${ref}@${width}`).digest("hex")}.jpg`;

async function fetchMissingPhotos(places, keys) {
  const since = Date.now() - NEW_PLACE_DAYS * 24 * 60 * 60 * 1000;
  let added = 0;
  for (const place of places) {
    if (!(Date.parse(`${place.created_at?.replace(" ", "T")}Z`) >= since)) continue;
    for (const ref of JSON.parse(place.photos || "[]").slice(0, PHOTOS_PER_PLACE)) {
      if (ref.startsWith("http") || PHOTO_WIDTHS.some((width) => keys.has(photoKey(ref, width)))) continue;
      try {
        const { key } = await api("/api/admin/photos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ref }),
        });
        keys.add(key);
        added++;
      } catch (error) {
        console.warn(`照片抓取失败（${place.name_original}）：${error.message}`);
        if (error.status === 429) return added;
      }
    }
  }
  return added;
}

async function main() {
  if (!ADMIN_SECRET) throw new Error("缺少环境变量 ADMIN_SECRET");

  const restaurants = await exportTable("restaurants");
  const lifePlaces = await exportTable("life_places");
  const reviews = await exportTable("reviews");
  if (restaurants.length < MIN_RESTAURANTS || lifePlaces.length === 0) {
    throw new Error(`导出的数据不完整（餐厅 ${restaurants.length} 家），不发布`);
  }

  const keys = new Set(await listPhotoKeys());
  const added = await fetchMissingPhotos([...restaurants, ...lifePlaces], keys);

  const content = { restaurants, life_places: lifePlaces, reviews, photo_keys: [...keys].sort() };
  const hash = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 16);
  await api("/api/admin/export", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ generated_at: new Date().toISOString(), ...content }),
  });

  writeFileSync(
    "site-version.json",
    `${JSON.stringify({ hash, restaurants: restaurants.length, life_places: lifePlaces.length, reviews: reviews.length }, null, 2)}\n`
  );
  console.log(`已发布：餐厅 ${restaurants.length}，生活门店 ${lifePlaces.length}，评论 ${reviews.length}，新照片 ${added}（${hash}）`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
