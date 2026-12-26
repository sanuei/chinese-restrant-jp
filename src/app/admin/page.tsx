import Link from "next/link";

const PUBLISH_URL = "https://github.com/sanuei/chinese-restrant-jp/actions/workflows/auto-discover.yml";

export default function AdminHomePage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">管理后台</h1>
      <div className="flex flex-wrap gap-3">
        <Link href="/admin/restaurants" className="btn-primary">餐厅列表</Link>
        <Link href="/admin/collect" className="btn-primary">采集工具</Link>
      </div>
      <p className="max-w-2xl text-sm leading-6 text-gray-600">
        网站页面每周自动更新一次。这里的修改会马上存进数据库，但要等下次更新才会出现在网站上。想马上更新，打开{" "}
        <a href={PUBLISH_URL} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">
          GitHub Actions
        </a>
        ，点 Run workflow，并勾选「只发布」。
      </p>
    </div>
  );
}
