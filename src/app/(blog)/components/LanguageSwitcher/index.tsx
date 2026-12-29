"use client";

import { useLocale } from "next-intl";
import { ViewTransition } from "react";
import Image from "next/image";
import { Link, usePathname } from "@/app/(blog)/lib/blog-navigation";
import { useTheme } from "next-themes";
import type { StaticImageData } from "next/image";
import { Theme } from "@/app/(blog)/types/Theme";
import { MultiLangEnum, normalizeMultiLangLocale } from "@/lib/i18n/multi-lang";
import { useMounted } from "@/lib/hooks/use-mounted";

/**
 * 语言切换组件。
 * 允许用户在不同的语言之间切换，并根据当前主题显示不同的语言图标。
 * @returns {JSX.Element | null} 语言切换按钮或 null。
 */
type Props = {
  icons: Record<
    "light" | "dark",
    Record<MultiLangEnum, string | StaticImageData>
  >;
};

const LanguageSwitcher = ({ icons }: Props) => {
  const mounted = useMounted();
  return mounted ? <MountedLanguageSwitcher icons={icons} /> : null;
};

function MountedLanguageSwitcher({ icons }: Props) {
  const locale = normalizeMultiLangLocale(useLocale());
  const pathname = usePathname();
  const { resolvedTheme } = useTheme();

  /**
   * 另一个语言环境。
   */
  const otherLocale =
    locale === MultiLangEnum.En ? MultiLangEnum.Zh : MultiLangEnum.En;

  /**
   * 根据当前主题和语言环境选择对应的语言图标。
   */
  const localeIcon = icons[resolvedTheme === Theme.Dark ? "dark" : "light"];

  return (
    <ViewTransition name="siteLanguageSwitcher">
      <Link
        href={pathname}
        locale={otherLocale}
        hrefLang={otherLocale}
        replace
        aria-label={`Switch to ${otherLocale === "en" ? "English" : "中文"}`}
      >
        <Image
          src={localeIcon[locale]}
          alt={`Current language: ${locale === "en" ? "English" : "中文"}`}
          className="w-5 cursor-pointer"
        />
      </Link>
    </ViewTransition>
  );
}

export default LanguageSwitcher;
