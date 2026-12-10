/** Build-relative assets that are deliberately excluded from offline install. */
export const pwaGlobIgnores = [
  "**/*.map",
  "public/static/images/desktop.png",
  "public/static/images/mobile.png",
  ".next/server/app/admin/**/*",
  ".next/static/app/admin/**/*",
  ".next/static/chunks/app/admin/**/*",
  ".serwist-build/**/*",
  "public/serwist/**/*",
] as const;

export const offlinePrecacheUrls = {
  en: "/en/offline",
  zh: "/zh/offline",
} as const;

export function offlinePrecacheUrlForPath(pathname: string) {
  return pathname === "/zh" || pathname.startsWith("/zh/")
    ? offlinePrecacheUrls.zh
    : offlinePrecacheUrls.en;
}
