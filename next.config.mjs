// @ts-check
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 全站静态导出到 out/，由 Cloudflare 直接提供
  output: "export",
  images: { unoptimized: true },
};

export default withNextIntl(nextConfig);
