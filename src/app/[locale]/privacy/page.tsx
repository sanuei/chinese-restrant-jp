import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import Link from "next/link";
import { ChartNoAxesColumn, Heart, Lock } from "lucide-react";

type Props = { params: Promise<{ locale: string }> };

const contactEmail = "sanuei.yann@gmail.com";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === "zh" ? "隐私政策" : "プライバシーポリシー",
    description:
      locale === "zh"
        ? "真味中华如何保存收藏、使用哪些统计和第三方服务。"
        : "お気に入りの保存方法、アクセス解析、利用している第三者サービスについて説明します。",
    alternates: {
      canonical: `/${locale}/privacy`,
      languages: { zh: "/zh/privacy", ja: "/ja/privacy", "x-default": "/zh/privacy" },
    },
    robots: { index: true, follow: true },
  };
}

export default async function PrivacyPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const isZh = locale === "zh";

  const copy = isZh
    ? {
        eyebrow: "隐私政策",
        title: "我们收集什么，不收集什么",
        lead: "简单说：网站不需要登录，我们自己不保存你的个人信息。下面是详细说明。",
        updated: "最后更新：2026 年 12 月",
        sections: [
          {
            icon: Heart,
            title: "收藏",
            body: "网站没有账号和登录。你收藏的餐厅只保存在你这台设备的浏览器里，不会上传给我们。清除浏览器数据后收藏也会消失。",
          },
          {
            icon: ChartNoAxesColumn,
            title: "访问统计和 Cookie",
            body: "网站使用 Google Tag Manager 和 Google Analytics 统计访问情况，它们可能会在你的浏览器里写入 Cookie。你可以用浏览器设置或广告拦截工具阻止，不影响使用。",
          },
          {
            icon: Lock,
            title: "第三方服务",
            body: "站点托管在 Cloudflare（会产生标准的服务器访问日志）。餐厅基础信息、评论和照片来自 Google Maps Platform。评论可信度分析和摘要由 DeepSeek 的 AI 接口生成——发送给它的只有餐厅名、地址和公开的 Google 评论内容，不包含任何用户个人信息。",
          },
        ],
        neverTitle: "我们明确不做的事",
        never: [
          "不出售、不出租你的任何数据",
          "不投放广告，不接入广告网络",
          "不做用户画像或跨站追踪",
          "不接受付费提升餐厅排名",
        ],
        contactNote: "对这份政策有疑问，或者想知道我们保存了你的哪些数据，直接写信给我：",
        back: "返回首页",
      }
    : {
        eyebrow: "プライバシーポリシー",
        title: "取得する情報と、取得しない情報",
        lead: "ログインは不要で、当サイトが個人情報を保存することはありません。以下が詳細です。",
        updated: "最終更新：2026年12月",
        sections: [
          {
            icon: Heart,
            title: "お気に入り",
            body: "アカウントやログインはありません。お気に入りはお使いの端末のブラウザにのみ保存され、当サイトには送信されません。ブラウザのデータを消去すると、お気に入りも消えます。",
          },
          {
            icon: ChartNoAxesColumn,
            title: "アクセス解析とCookie",
            body: "アクセス状況の把握に Google Tag Manager と Google Analytics を使用しており、ブラウザにCookieが保存されることがあります。ブラウザの設定や広告ブロッカーで拒否しても、サイトはそのまま利用できます。",
          },
          {
            icon: Lock,
            title: "第三者サービス",
            body: "サイトはCloudflare上でホストされています（標準的なアクセスログが生成されます）。店舗情報・レビュー・写真は Google Maps Platform から取得しています。レビューの信頼度分析と要約は DeepSeek のAI APIで生成しており、送信するのは店名・住所・公開されているGoogleレビューの本文のみで、利用者の個人情報は含みません。",
          },
        ],
        neverTitle: "行わないこと",
        never: [
          "データの販売・貸与は行いません",
          "広告の配信、広告ネットワークへの接続は行いません",
          "ユーザープロファイリングやクロスサイト追跡は行いません",
          "有料での掲載順位の引き上げは行いません",
        ],
        contactNote: "本ポリシーに関するご質問、保存されているデータの確認は、こちらまでご連絡ください：",
        back: "ホームへ戻る",
      };

  return (
    <main className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-vermilion-50 px-3 py-1 text-xs font-bold tracking-[0.14em] text-vermilion-700">
        <Lock size={14} />
        {copy.eyebrow}
      </div>
      <h1 className="font-serif text-4xl font-black leading-tight text-ink-900 md:text-5xl">{copy.title}</h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-ink-500">{copy.lead}</p>
      <p className="mt-2 text-xs text-ink-400">{copy.updated}</p>

      <div className="divider-chinese" />

      <div className="space-y-6">
        {copy.sections.map(({ icon: Icon, title, body }) => (
          <section key={title} className="rounded-xl border border-warm-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-bold text-ink-900">
              <Icon size={17} className="shrink-0 text-vermilion-700" />
              {title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-ink-500">{body}</p>
          </section>
        ))}
      </div>

      <div className="divider-chinese" />

      <h2 className="font-serif text-2xl font-bold text-ink-900">{copy.neverTitle}</h2>
      <ul className="mt-4 space-y-3">
        {copy.never.map((item) => (
          <li key={item} className="flex gap-3 text-sm leading-6 text-ink-500">
            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />
            {item}
          </li>
        ))}
      </ul>

      <div className="mt-10 border-t border-warm-100 pt-8">
        <p className="text-sm leading-6 text-ink-500">{copy.contactNote}</p>
        <a
          href={`mailto:${contactEmail}`}
          className="mt-1 inline-block text-sm font-semibold text-vermilion-700 hover:underline"
        >
          {contactEmail}
        </a>
        <div className="mt-6">
          <Link href={`/${locale}`} className="text-sm font-semibold text-ink-700 hover:underline">
            {copy.back}
          </Link>
        </div>
      </div>
    </main>
  );
}
