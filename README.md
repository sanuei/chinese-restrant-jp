# 真味中华 / ガチ中華ナビ

https://gachi.soniclab.cc

## 结构

- **页面**：Next.js 静态导出，访客看到的全部是提前生成的文件，不查数据库，也不消耗 Worker CPU。筛选、排序和收藏都在浏览器里完成，收藏存在 localStorage。
- **`worker/`**：只处理两类请求：从 R2 读照片（`/photos/*`），以及采集和后台编辑（`/api/admin/*`，需要 `ADMIN_SECRET`）。
- **D1 `gachi-chukanavi-db`**：店铺数据，只有采集和后台会读写。
- **R2 `gachi-chukanavi-images`**：照片，以及构建用的数据快照 `site-data/snapshot.json`。

## 更新流程

GitHub Actions「每周更新网站」每周一 04:00（日本时间）运行：搜索新店并写入 D1，导出快照到 R2，然后提交 `site-version.json`。这次提交会触发 Cloudflare 重新生成网站。

在 `/admin` 改了数据、想马上更新网站时，到 GitHub Actions 手动运行这个任务，并勾选「只发布」。

合并到 `main` 也会自动部署。数据明显不完整时构建会失败，线上保留旧版本。

## 本地开发

```bash
npm ci
npx wrangler login   # 第一次下载数据快照时需要
npm run build
npm run preview
```

下载过快照之后可以用 `npm run dev` 改页面。
