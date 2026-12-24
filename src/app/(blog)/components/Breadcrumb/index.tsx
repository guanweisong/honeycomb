"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import React from "react";
import {
  Breadcrumb as BaseBreadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Link } from "@/app/(blog)/lib/blog-navigation";
import { useLocale } from "next-intl";
import { normalizeMultiLangLocale } from "@/lib/i18n/multi-lang";
import type { MenuNavigationItem } from "@/app/(blog)/types/menu-navigation-item";
import {
  findCategoryRouteItem,
  getCategoryHref,
} from "@/app/(blog)/lib/category-route";

/**
 * 面包屑组件的属性接口。
 */
export interface BreadCrumbProps {
  /**
   * 菜单数据，用于构建面包屑路径。
   */
  menu: MenuNavigationItem[];
}

/**
 * 单个面包屑项的数据结构。
 */
export interface BreadData {
  /**
   * 面包屑项的显示文本。
   */
  label: React.ReactNode;
  /**
   * 面包屑项的链接地址。
   */
  link?: string;
}

/**
 * 面包屑导航组件。
 * 根据当前路由和菜单数据生成面包屑路径，方便用户了解当前位置。
 * @param {BreadCrumbProps} props - 组件属性。
 * @returns {JSX.Element | null} 面包屑导航或 null。
 */
const Breadcrumb = (props: BreadCrumbProps) => {
  const menu = props.menu;
  const segments = useSelectedLayoutSegments();
  const segmentType = segments[0];
  const segmentTypePath = segments[1]?.split("/") ?? [];
  const locale = normalizeMultiLangLocale(useLocale());

  /**
   * 首页菜单项。
   */
  const HomeItem = menu.find((item) => item.id === "home");

  /**
   * 面包屑数据数组。
   */
  const breadData: BreadData[] = [
    {
      label: HomeItem?.title?.[locale],
      link: "/list/category",
    },
  ];

  if (segmentType === "list" && segmentTypePath[0] === "category") {
    const paths = segmentTypePath.slice(1).map(decodeURIComponent);
    for (const index of paths.keys()) {
      const item = findCategoryRouteItem(menu, paths.slice(0, index + 1));
      // Do not invent a current page for a partially resolved route.
      if (!item) return null;
      breadData.push({
        label: item.title?.[locale],
        link:
          index < paths.length - 1
            ? getCategoryHref(paths.slice(0, index + 1))
            : undefined,
      });
    }
  }

  if (breadData.length === 1) {
    breadData.pop();
  }

  if (breadData.length === 0) {
    return null;
  }

  return (
    <BaseBreadcrumb
      aria-label="Breadcrumb"
      className="mb-2 lg:mb-4 container box-border px-2 text-auto-front-gray/50"
    >
      <BreadcrumbList className="gap-0 text-base text-inherit sm:gap-0">
        {breadData.map((item, index) => (
          <React.Fragment key={`${item.link}_${index}`}>
            <BreadcrumbItem className="gap-0">
              {item.link ? (
                <BreadcrumbLink asChild className="hover:text-inherit">
                  <Link href={item.link}>{item.label}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage className="text-inherit">
                  {item.label}
                </BreadcrumbPage>
              )}
            </BreadcrumbItem>
            {index !== breadData.length - 1 && (
              <BreadcrumbSeparator className="whitespace-pre">
                {" / "}
              </BreadcrumbSeparator>
            )}
          </React.Fragment>
        ))}
      </BreadcrumbList>
    </BaseBreadcrumb>
  );
};

export default Breadcrumb;
