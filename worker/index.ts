/**
 * Cloudflare Worker 入口。
 *
 * 所有页面都是构建时生成的静态文件，由 Cloudflare 直接返回，不经过这里。
 * 这个脚本只处理两类请求（wrangler.toml 的 run_worker_first）：
 *   /photos/*     从 R2 读店铺照片
 *   /api/admin/*  采集和后台编辑，需要 ADMIN_SECRET
 */
import * as collectSearch from "./routes/collect-search";
import * as exportData from "./routes/export";
import * as lifeSearch from "./routes/life-search";
import * as lifeSync from "./routes/life-sync";
import * as restaurant from "./routes/restaurant";
import * as restaurants from "./routes/restaurants";
import * as review from "./routes/review";
import * as sync from "./routes/sync";
import * as photos from "./photos";

type Handler = (req: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
type Route = Partial<Record<string, Handler>>;

const ROUTES: Record<string, Route> = {
  "/api/admin/collect/search": { POST: collectSearch.POST },
  "/api/admin/export": { GET: exportData.GET, PUT: exportData.PUT },
  "/api/admin/life/search": { POST: lifeSearch.POST },
  "/api/admin/life/sync": { POST: lifeSync.POST },
  "/api/admin/photos": { GET: photos.GET, POST: photos.POST },
  "/api/admin/restaurants": { GET: restaurants.GET },
  "/api/admin/sync": { POST: sync.POST },
};

const ID_ROUTES: Record<string, Route> = {
  restaurants: { GET: restaurant.GET, PUT: restaurant.PUT, PATCH: restaurant.PATCH, DELETE: restaurant.DELETE },
  reviews: { PATCH: review.PATCH, DELETE: review.DELETE },
};

const worker = {
  async fetch(req: Request): Promise<Response> {
    const { pathname } = new URL(req.url);

    if (pathname.startsWith("/photos/")) {
      return req.method === "GET" || req.method === "HEAD"
        ? photos.servePhoto(pathname)
        : new Response("Method not allowed", { status: 405 });
    }

    let route: Route | undefined = ROUTES[pathname];
    let id = "";
    if (!route) {
      const match = pathname.match(/^\/api\/admin\/(restaurants|reviews)\/([^/]+)$/);
      if (match) {
        route = ID_ROUTES[match[1]];
        try {
          id = decodeURIComponent(match[2]);
        } catch {
          route = undefined;
        }
      }
    }
    if (!route) return Response.json({ error: "Not found" }, { status: 404 });

    const handler = route[req.method];
    if (!handler) return Response.json({ error: "Method not allowed" }, { status: 405 });
    return handler(req, { params: Promise.resolve({ id }) });
  },
};

export default worker;
