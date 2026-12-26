// 构建前从 R2 下载数据快照到 .site-data/snapshot.json。
// Cloudflare Workers Builds 自带有 R2 权限的 token；本地需要先 `npx wrangler login`。
// 本地已有文件时直接使用，想重新下载就先删掉 .site-data/。
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";

const OBJECT = "gachi-chukanavi-images/site-data/snapshot.json";
const FILE = ".site-data/snapshot.json";
// 正常有近 400 家。明显偏少说明数据有问题，宁可构建失败、保留线上旧版本
const MIN_RESTAURANTS = 200;

if (existsSync(FILE)) {
  console.log(`[snapshot] 使用已有的 ${FILE}`);
} else {
  mkdirSync(".site-data", { recursive: true });
  execFileSync("npx", ["wrangler", "r2", "object", "get", OBJECT, "--remote", "--file", FILE], { stdio: "inherit" });
}

try {
  const data = JSON.parse(readFileSync(FILE, "utf8"));
  if (!(data.restaurants?.length >= MIN_RESTAURANTS) || !data.life_places?.length || !data.photo_keys?.length) {
    throw new Error(`数据不完整：餐厅 ${data.restaurants?.length ?? 0} 家`);
  }
  console.log(
    `[snapshot] ${data.generated_at}：餐厅 ${data.restaurants.length}，生活门店 ${data.life_places.length}，` +
      `评论 ${data.reviews.length}，照片 ${data.photo_keys.length}`
  );
} catch (error) {
  rmSync(FILE, { force: true });
  throw error;
}
