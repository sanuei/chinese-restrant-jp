import { getImagesBucket } from "@/lib/cloudflare";
import { consumeQuota } from "@/lib/google-quota";
import { isAdminRequest } from "@/lib/admin-auth";

/**
 * 店铺照片。
 *
 * Google Places 照片按次计费，所以每张只在采集后抓取一次并存进 R2，
 * 访客只会读 R2，不会触发 Google 调用。文件名是 sha256(photo_reference@宽度)，
 * 与 src/lib/site-data.ts 的 photoSrc 保持一致。
 */
const PHOTO_WIDTH = 800;

async function photoKey(ref: string, width: number): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${ref}@${width}`));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return `photos/${hex}.jpg`;
}

/** GET /photos/<sha256>.jpg */
export async function servePhoto(pathname: string): Promise<Response> {
  if (!/^\/photos\/[0-9a-f]{64}\.jpg$/.test(pathname)) return new Response("Not found", { status: 404 });

  const bucket = await getImagesBucket();
  const object = await bucket.get(pathname.slice(1));
  if (!object) return new Response("Not found", { status: 404 });

  return new Response(object.body, {
    headers: {
      "Content-Type": object.httpMetadata?.contentType || "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

/** GET /api/admin/photos：列出 R2 里已有的照片 */
export async function GET(req: Request): Promise<Response> {
  if (!(await isAdminRequest(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const bucket = await getImagesBucket();
  const cursor = new URL(req.url).searchParams.get("cursor") || undefined;
  const page = await bucket.list({ prefix: "photos/", cursor, limit: 1000 });
  return Response.json({
    keys: page.objects.map((object) => object.key),
    cursor: page.truncated ? page.cursor : null,
  });
}

/** POST /api/admin/photos {ref}：从 Google 抓取一张照片存进 R2 */
export async function POST(req: Request): Promise<Response> {
  if (!(await isAdminRequest(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const { ref } = (await req.json()) as { ref?: string };
  if (!ref) return Response.json({ error: "ref is required" }, { status: 400 });

  // 照片是计费最高的接口，本月免费额度用完就停
  if (!(await consumeQuota("photo"))) {
    return Response.json({ error: "Google 照片本月免费额度已用完" }, { status: 429 });
  }

  const url = new URL("https://maps.googleapis.com/maps/api/place/photo");
  url.searchParams.set("maxwidth", String(PHOTO_WIDTH));
  url.searchParams.set("photo_reference", ref);
  url.searchParams.set("key", process.env.GOOGLE_MAPS_API_KEY);

  const upstream = await fetch(url.toString());
  if (!upstream.ok) return Response.json({ error: `Google HTTP ${upstream.status}` }, { status: 502 });

  const key = await photoKey(ref, PHOTO_WIDTH);
  const bucket = await getImagesBucket();
  await bucket.put(key, await upstream.arrayBuffer(), {
    httpMetadata: { contentType: upstream.headers.get("content-type") || "image/jpeg" },
  });
  return Response.json({ key });
}
