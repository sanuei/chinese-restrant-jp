import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/session";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import MobileTabBar from "@/components/MobileTabBar";
import { isAdminEmail } from "@/lib/admin-auth";
import { GoogleTagManager } from "@/components/GoogleTagManager";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const isZh = locale === "zh";
  const siteName = isZh ? "真味中华" : "ガチ中華ナビ";
  const title = isZh
    ? "真味中华 - 东京ガチ中華与中国餐厅评鉴"
    : "ガチ中華ナビ - 東京の本格中華ガイド";
  const description = isZh
    ? "按菜系、地区、可信评分寻找东京和关东的ガチ中華。支持 Google Maps 链接 AI 鉴定餐厅。"
    : "東京・関東のガチ中華を料理ジャンル、エリア、信頼スコアで探せるAIレストランガイド。";

  return {
    title: {
      default: title,
      template: `%s | ${siteName}`,
    },
    description,
    alternates: {
      canonical: `/${locale}`,
      languages: {
        zh: "/zh",
        ja: "/ja",
        "x-default": "/zh",
      },
    },
    openGraph: {
      title,
      description,
      url: `/${locale}`,
      siteName: "ガチ中華ナビ | 真味中华",
      locale: isZh ? "zh_CN" : "ja_JP",
      alternateLocale: isZh ? "ja_JP" : "zh_CN",
      type: "website",
      // 静态分享图（public/og/）。原先的 opengraph-image.tsx 每次请求都用 resvg 实时画图，CPU 开销很大
      images: [{ url: `/og/${locale}.png`, width: 1200, height: 630, alt: "真味中华 / ガチ中華ナビ" }],
    },
  };
}

export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as "zh" | "ja")) {
    notFound();
  }

  const messages = await getMessages();
  const currentUser = await getCurrentUser();
  const user = currentUser
    ? { name: currentUser.name, image: currentUser.image, isAdmin: isAdminEmail(currentUser.email) }
    : null;

  return (
    <NextIntlClientProvider messages={messages}>
      <GoogleTagManager />
      <div className="obsidian-site min-h-screen">
        <Navbar locale={locale} user={user} />
        <main className="min-h-screen">{children}</main>
        <Footer locale={locale} />
        <MobileTabBar locale={locale} />
      </div>
    </NextIntlClientProvider>
  );
}
