"use client";

import React, { useEffect, useRef, useState } from "react";
import { Link } from "@/app/(blog)/lib/blog-navigation";
import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import {
  getCategoryHref,
  getCategoryRouteSegments,
} from "@/app/(blog)/lib/category-route";
import { cn } from "cn";
import { trpc } from "@/lib/trpc/client/trpc";
import { useMounted } from "@/lib/hooks/use-mounted";
import { BlogNavigationLink } from "@/app/(blog)/types/blog-navigation-link";
import type { MenuNavigationItem } from "@/app/(blog)/types/menu-navigation-item";

/**
 * 菜单组件的属性接口。
 */
export interface MenuProps {
  /**
   * 根级、本地化导航链接结构的菜单数据。
   */
  data: BlogNavigationLink[];
  /**
   * 扁平化的菜单数据。
   */
  flatMenuData: MenuNavigationItem[];
}

const getActiveCategories = ({
  segments,
  postCategoryId,
  flatMenuData,
}: {
  segments: string[];
  postCategoryId?: string;
  flatMenuData: MenuNavigationItem[];
}) => {
  const allCategoryPath = `/${segments.join("/")}`;

  if (segments[0] === "archives") {
    if (!postCategoryId) {
      return [allCategoryPath];
    }

    const categorySegments = getCategoryRouteSegments({
      id: postCategoryId,
      menu: flatMenuData,
    });
    if (!categorySegments.length) return [allCategoryPath];
    const categoryPath = getCategoryHref(categorySegments);

    return [categoryPath.split("/").slice(0, 4).join("/"), categoryPath];
  }

  if (segments[0] === "list") {
    return [allCategoryPath.split("/").slice(0, 4).join("/"), allCategoryPath];
  }

  return [allCategoryPath];
};

/**
 * 导航菜单组件。
 * 仅展示根级菜单，支持响应式布局，并根据当前路由高亮显示菜单项。
 * @param {MenuProps} props - 组件属性。
 * @returns {JSX.Element} 导航菜单。
 */
const Menu = (props: MenuProps) => {
  const mounted = useMounted();
  return mounted ? (
    <InteractiveMenu {...props} />
  ) : (
    <MenuFallback data={props.data} />
  );
};

const InteractiveMenu = (props: MenuProps) => {
  const { data, flatMenuData } = props;
  const ref1 = useRef<HTMLUListElement>(null);
  const ref2 = useRef<HTMLButtonElement>(null);

  /**
   * 控制移动端菜单的显示与隐藏。
   */
  const [visible, setVisible] = useState(false);

  const pathname = usePathname();
  const segments = useSelectedLayoutSegments();

  /**
   * 获取文章详情的 tRPC 查询。
   * 用于在文章详情页时，根据文章的分类 ID 来高亮显示菜单。
   */
  const { data: postDetail } = trpc.post.getCategoryId.useQuery(
    { id: segments?.[1] ?? "" },
    { enabled: !!segments?.[1] && segments?.[0] === "archives" }, // 只有有 id 时才请求
  );

  const activeCategories = getActiveCategories({
    segments: segments ?? [],
    postCategoryId: postDetail?.categoryId,
    flatMenuData,
  });

  useEffect(() => {
    setVisible(false);
  }, [pathname]);

  useEffect(() => {
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (
        !ref1.current?.contains(event.target) &&
        !ref2.current?.contains(event.target)
      ) {
        setVisible(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, []);

  /**
   * 渲染根级菜单项；分类层级仅用于路径与高亮，不展示为子菜单。
   * @param {BlogNavigationLink[]} data - 菜单项数据数组。
   * @returns {JSX.Element} 渲染后的菜单列表。
   */
  const renderItem = (data: BlogNavigationLink[]) => {
    return (
      <ul
        id="mobile-menu"
        role="navigation"
        aria-label="Main navigation"
        className={cn(
          "absolute backdrop-blur bg-auto-back-gray/80",
          "lg:static lg:flex py-2 lg:py-0 lg:px-2 lg:rounded-full",
          {
            "inset-x-0 top-full": visible,
            ["hidden"]: !visible,
          },
        )}
        ref={ref1}
      >
        {data.map((item, index) => {
          const active = activeCategories.includes(item.link ?? "");
          return (
            <li
              key={`${item.link}-${index}`}
              className="relative group lg:flex lg:items-center"
            >
              <Link
                href={item.link ?? ""}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "lg:relative leading-10 lg:z-20 px-4 lg:flex lg:items-center",
                  {
                    "text-teal-500": active,
                    "group-hover:lg:text-teal-500": !active,
                  },
                )}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute hidden lg:block inset-x-1 -bottom-px h-px bg-linear-to-r from-teal-500/0 via-teal-500/40 to-teal-500/0 dark:from-teal-400/0 dark:via-teal-400/40 dark:to-teal-400/0"
                    aria-hidden="true"
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    );
  };
  return (
    <div
      className="flex h-full"
      onKeyDown={(event) => {
        if (event.key === "Escape" && visible) {
          setVisible(false);
          ref2.current?.focus();
        }
      }}
    >
      <button
        type="button"
        ref={ref2}
        className="flex h-9 w-9 flex-col justify-center gap-1 px-2 cursor-pointer lg:hidden absolute left-0 top-[50%] -translate-y-1/2 bg-transparent border-0"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? "Close menu" : "Open menu"}
        aria-expanded={visible}
        aria-controls="mobile-menu"
      >
        {Array.from(new Array(3)).map((_item, index) => (
          <div
            key={`menu-trigger-${index}`}
            className={cn("h-0.5 w-full bg-gray-500 transition-all", {
              "first:translate-y-1.5 first:rotate-45 even:opacity-0 last:-translate-y-1.5 last:-rotate-45":
                visible,
            })}
          />
        ))}
      </button>
      {renderItem(data)}
    </div>
  );
};

function MenuFallback({ data }: { data: BlogNavigationLink[] }) {
  return (
    <div className="flex h-full">
      <div
        aria-hidden="true"
        className="flex h-9 w-9 flex-col justify-center gap-1 px-2 lg:hidden absolute left-0 top-[50%] -translate-y-1/2"
      >
        <div className="h-0.5 w-full bg-gray-500" />
        <div className="h-0.5 w-full bg-gray-500" />
        <div className="h-0.5 w-full bg-gray-500" />
      </div>
      <ul
        role="navigation"
        aria-label="Main navigation"
        className="absolute backdrop-blur bg-auto-back-gray/80 hidden lg:static lg:flex py-2 lg:py-0 lg:px-2 lg:rounded-full"
      >
        {data.map((item, index) => (
          <li
            key={`${item.link}-${index}`}
            className="relative group lg:flex lg:items-center"
          >
            <Link
              href={item.link ?? ""}
              className="lg:relative leading-10 lg:z-20 px-4 lg:flex lg:items-center"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Menu;
