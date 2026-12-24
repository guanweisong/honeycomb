import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LinkProps } from "next/link";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({ pathname: "/admin/current" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    prefetch,
    onNavigate,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    prefetch?: LinkProps["prefetch"];
    onNavigate?: () => void;
  }) =>
    React.createElement(
      "a",
      {
        href,
        "data-prefetch": String(prefetch),
        onClick: onNavigate,
        ...props,
      },
      children,
    ),
}));

import { Collapsible } from "@/components/ui/collapsible";
import { NavigationItem } from "@/app/admin/(dashboard)/components/AdminNavigation/NavigationItem";

describe("NavigationItem", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("renders a leaf item as a link and highlights the current path", async () => {
    navigation.pathname = "/admin/current";
    await act(async () => {
      root.render(
        React.createElement(NavigationItem, {
          item: { name: "当前页", path: "/admin/current" },
          openMenus: [],
        }),
      );
    });
    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/admin/current");
    expect(link?.textContent).toContain("当前页");
    expect(link?.className).toContain("!bg-gray-800");
  });

  it("toggles a parent item", async () => {
    const toggleMenu = vi.fn();
    await act(async () => {
      root.render(
        React.createElement(
          Collapsible,
          {
            open: false,
            onOpenChange: (open) => toggleMenu("/admin/content", open),
          },
          React.createElement(NavigationItem, {
            item: { name: "内容", path: "/admin/content", children: [] },
            openMenus: [],
          }),
        ),
      );
    });
    const button = container.querySelector<HTMLButtonElement>("button");
    expect(button?.type).toBe("button");
    expect(button?.getAttribute("aria-expanded")).toBe("false");
    button?.focus();
    expect(document.activeElement).toBe(button);
    await act(async () => button?.click());
    expect(toggleMenu).toHaveBeenCalledWith("/admin/content", true);
  });

  it("uses adaptive prefetch for leaf navigation", async () => {
    await act(async () => {
      root.render(
        React.createElement(NavigationItem, {
          item: { name: "链接导航", path: "/admin/custom" },
          openMenus: [],
        }),
      );
    });

    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/admin/custom");
    expect(link?.getAttribute("data-prefetch")).toBe("auto");
  });
});
