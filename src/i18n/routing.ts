import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["zh", "ja"],
  defaultLocale: "zh",
  localePrefix: "always",
  // 不根据浏览器 Accept-Language 自动跳转语言版本，网站默认就是中文
  localeDetection: false,
  // 不自动识别语言时 next-intl 不会读这个 cookie，但仍会在每个响应里 Set-Cookie: NEXT_LOCALE，
  // 带 Set-Cookie 的页面不能放进边缘缓存（worker.ts），所以关掉
  localeCookie: false,
});
