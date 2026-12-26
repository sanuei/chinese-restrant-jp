import { env } from "cloudflare:workers";

// 只给 worker/（后台 API）用。前台页面在构建时生成，数据来自 src/lib/site-data.ts。

export async function getDb() {
  return env.DB;
}

export async function getImagesBucket() {
  return env.IMAGES;
}
