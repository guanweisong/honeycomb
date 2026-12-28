import { MenuType } from "@/features/menu/types/menu.type";
import React, { act, type CSSProperties } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import { getByRole } from "@testing-library/dom";
import type {
  MenuEntityTree,
  SortableMenuNode,
} from "@/app/admin/(dashboard)/menu/components/menu-transforms";

let canUpdateMenu = false;
const queryMocks = vi.hoisted(
  (): {
    data: { list: MenuEntityTree[]; version?: number };
    menuUnavailable: boolean;
    menuError: boolean;
    categoryError: boolean;
    pageError: boolean;
    retryCategory: ReturnType<typeof vi.fn>;
    retryPage: ReturnType<typeof vi.fn>;
    menuFetching: boolean;
    refetch: ReturnType<typeof vi.fn>;
    mutateAsync: ReturnType<typeof vi.fn>;
  } => ({
    data: { list: [], version: 0 },
    menuUnavailable: false,
    menuError: false,
    categoryError: false,
    pageError: false,
    retryCategory: vi.fn(),
    retryPage: vi.fn(),
    menuFetching: false,
    refetch: vi.fn(),
    mutateAsync: vi.fn(),
  }),
);

vi.mock("@/app/admin/(dashboard)/providers/use-current-user", () => ({
  useCan: () => canUpdateMenu,
  useCurrentUser: () => ({ user: { id: "actor" } }),
}));

vi.mock("@/lib/trpc/client/trpc", () => ({
  trpc: {
    useQueries: () => [],
    page: {
      menuOptions: {
        useQuery: () => ({
          data: queryMocks.data,
          isError: queryMocks.pageError,
          refetch: queryMocks.retryPage,
        }),
      },
    },
    category: {
      adminTree: {
        useQuery: () => ({
          data: queryMocks.data,
          isError: queryMocks.categoryError,
          refetch: queryMocks.retryCategory,
        }),
      },
    },
    menu: {
      adminIndex: {
        useQuery: () => ({
          data: queryMocks.menuUnavailable ? undefined : queryMocks.data,
          isError: queryMocks.menuError,
          isFetching: queryMocks.menuFetching,
          refetch: queryMocks.refetch,
        }),
      },
      saveAll: {
        useMutation: () => ({ mutateAsync: queryMocks.mutateAsync }),
      },
    },
  },
}));

vi.mock("@nosferatu500/react-sortable-tree", async () => {
  const actual = await vi.importActual<
    typeof import("@nosferatu500/react-sortable-tree")
  >("@nosferatu500/react-sortable-tree");
  return {
    ...actual,
    default: () => null,
    SortableTree: ({
      "aria-label": ariaLabel,
      className,
      style,
      treeData,
      generateNodeProps,
      canDrag,
    }: {
      "aria-label"?: string;
      className?: string;
      style?: CSSProperties;
      treeData: SortableMenuNode[];
      canDrag?: boolean;
      generateNodeProps?: (input: { node: SortableMenuNode }) => {
        buttons: React.ReactNode[];
      };
    }) =>
      React.createElement(
        "div",
        {
          "aria-label": ariaLabel,
          className,
          role: "tree",
          "data-draggable": String(canDrag),
          style,
        },
        treeData.map((node) =>
          React.createElement(
            "div",
            { key: node.id },
            generateNodeProps?.({ node }).buttons,
          ),
        ),
      ),
  };
});

import { MenuPageShell } from "@/app/admin/(dashboard)/menu/components/MenuPageShell/index";

describe("MenuPageShell", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    canUpdateMenu = false;
    queryMocks.data = { list: [], version: 0 };
    queryMocks.menuUnavailable = false;
    queryMocks.menuError = false;
    queryMocks.categoryError = false;
    queryMocks.pageError = false;
    queryMocks.retryCategory.mockReset();
    queryMocks.retryPage.mockReset();
    queryMocks.menuFetching = false;
    queryMocks.refetch.mockReset();
    queryMocks.mutateAsync.mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("offers independent option retries without replacing dirty menu edits", async () => {
    canUpdateMenu = true;
    queryMocks.data = {
      version: 4,
      list: [
        {
          id: "choice",
          type: MenuType.CATEGORY,
          parent: null,
          power: 0,
          title: { zh: "分类" },
          createdAt: null,
          updatedAt: null,
        },
      ],
    };
    await act(async () => root.render(<MenuPageShell />));
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[aria-label^="移除此菜单及子项"]')
        ?.click(),
    );
    expect(container.querySelector('[role="tree"]')?.textContent).toBe("");
    queryMocks.categoryError = true;
    queryMocks.pageError = true;
    await act(async () => root.render(<MenuPageShell />));
    const categoryRetry = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "重试加载分类",
    );
    expect(categoryRetry).toBeDefined();
    expect(
      categoryRetry?.closest('[role="alert"]')?.getAttribute("data-slot"),
    ).toBe("alert");
    await act(async () => categoryRetry?.click());
    expect(queryMocks.retryCategory).toHaveBeenCalledOnce();
    const pageTab = Array.from(container.querySelectorAll('[role="tab"]')).find(
      (tab) => tab.textContent === "页面",
    );
    await act(async () =>
      pageTab?.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, button: 0 }),
      ),
    );
    expect(container.textContent).toContain("部分页面未加载");
    const pageRetry = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "重试加载页面",
    );
    expect(
      pageRetry?.closest('[role="alert"]')?.getAttribute("data-slot"),
    ).toBe("alert");
    await act(async () => pageRetry?.click());
    expect(queryMocks.retryPage).toHaveBeenCalledOnce();
    expect(queryMocks.refetch).not.toHaveBeenCalled();
    expect(container.querySelector('[role="tree"]')?.textContent).toBe("");
    expect(
      Array.from(container.querySelectorAll("button")).find(
        (button) => button.textContent?.trim() === "保存",
      )?.disabled,
    ).toBe(false);
  });

  it("keeps the native labelled checkbox interactive in both source tabs", async () => {
    queryMocks.data = {
      version: 0,
      list: [
        {
          id: "choice",
          type: MenuType.CATEGORY,
          parent: null,
          power: 0,
          title: { zh: "可选项" },
          createdAt: null,
          updatedAt: null,
        },
      ],
    };
    await act(async () => root.render(<MenuPageShell />));
    const category = getByRole(container, "checkbox", { name: "可选项" });
    expect(category.getAttribute("aria-checked")).toBe("true");
    await act(async () => category.closest("label")?.click());
    expect(category.getAttribute("aria-checked")).toBe("false");
    const tab = getByRole(container, "tab", { name: "页面" });
    await act(async () =>
      tab.dispatchEvent(
        new MouseEvent("mousedown", { bubbles: true, button: 0 }),
      ),
    );
    const page = getByRole(container, "checkbox", { name: "可选项" });
    expect(page.getAttribute("aria-checked")).toBe("false");
    await act(async () => page.closest("label")?.click());
    expect(page.getAttribute("aria-checked")).toBe("true");
  });

  it("blocks initial edits and offers a retry until a menu version is loaded", async () => {
    canUpdateMenu = true;
    queryMocks.menuUnavailable = true;
    queryMocks.menuError = true;
    queryMocks.data = {
      version: 0,
      list: [
        {
          id: "choice",
          type: MenuType.CATEGORY,
          parent: null,
          power: 0,
          title: { zh: "可选分类" },
          createdAt: null,
          updatedAt: null,
        },
      ],
    };
    await act(async () => root.render(<MenuPageShell />));
    expect(
      container.querySelector<HTMLButtonElement>('[role="checkbox"]')?.disabled,
    ).toBe(true);
    expect(
      container.querySelector('[role="tree"]')?.getAttribute("data-draggable"),
    ).toBe("false");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "菜单读取失败",
    );
    const retry = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent === "重试加载菜单");
    expect(retry).toBeDefined();
    expect(retry?.closest('[role="alert"]')?.getAttribute("data-slot")).toBe(
      "alert",
    );
    await act(async () => retry?.click());
    expect(queryMocks.refetch).toHaveBeenCalledOnce();
    queryMocks.menuFetching = true;
    await act(async () => root.render(<MenuPageShell />));
    expect(retry?.disabled).toBe(true);

    queryMocks.menuUnavailable = false;
    queryMocks.menuError = false;
    queryMocks.menuFetching = false;
    await act(async () => root.render(<MenuPageShell />));
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(
      container.querySelector('[role="tree"]')?.getAttribute("data-draggable"),
    ).toBe("true");
    expect(
      container.querySelector('button[aria-label^="移除此菜单及子项"]'),
    ).not.toBeNull();
  });

  it("hides passive sync copy while keeping removal and dirty save gating", async () => {
    canUpdateMenu = true;
    queryMocks.data = {
      version: 0,
      list: [
        {
          id: "row",
          type: MenuType.CUSTOM,
          parent: null,
          power: 0,
          title: null,
          createdAt: null,
          updatedAt: null,
        },
      ],
    };
    await act(async () => root.render(<MenuPageShell />));
    const save = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent?.includes("保存"));
    expect(save?.disabled).toBe(true);
    expect(container.textContent).not.toMatch(/已与服务器同步|有未保存的更改/);
    await act(async () =>
      container
        .querySelector<HTMLButtonElement>(
          'button[aria-label^="移除此菜单及子项"]',
        )
        ?.click(),
    );
    expect(save?.disabled).toBe(false);
    expect(container.textContent).not.toMatch(/已与服务器同步|有未保存的更改/);
  });

  it.each(["keep", "discard"] as const)(
    "requires a successful latest-menu read before the user can %s local edits",
    async (choice) => {
      canUpdateMenu = true;
      const first = {
        id: "111111111111111111111111",
        type: MenuType.CATEGORY,
        parent: null,
        power: 0,
        title: { zh: "分类一" },
        createdAt: null,
        updatedAt: null,
      };
      const second = {
        ...first,
        id: "222222222222222222222222",
        power: 1,
        title: { zh: "分类二" },
      };
      queryMocks.data = { version: 3, list: [first, second] };
      queryMocks.mutateAsync.mockRejectedValueOnce({
        data: { code: "CONFLICT" },
      });
      await act(async () => root.render(<MenuPageShell />));
      const save = getByRole<HTMLButtonElement>(container, "button", {
        name: "保存",
      });
      await act(async () =>
        getByRole(container, "button", {
          name: /移除此菜单及子项：分类二/,
        }).click(),
      );
      expect(save.disabled).toBe(false);
      await act(async () => save.click());
      expect(queryMocks.mutateAsync).toHaveBeenCalledExactlyOnceWith({
        expectedVersion: 3,
        items: [{ id: first.id, type: first.type, power: 0 }],
      });
      expect(save.disabled).toBe(true);
      const review = () =>
        getByRole(container, "button", { name: "读取最新菜单供核对" });
      queryMocks.refetch.mockResolvedValueOnce({ isSuccess: false });
      await act(async () => review().click());
      expect(container.textContent).not.toContain("服务器版本 4");
      expect(save.disabled).toBe(true);
      expect(
        getByRole(container, "tree").querySelectorAll("button"),
      ).toHaveLength(1);
      const latest = { version: 4, list: [second] };
      queryMocks.refetch.mockImplementationOnce(async () => {
        queryMocks.data = latest;
        return { isSuccess: true, data: latest };
      });
      await act(async () => review().click());
      expect(container.textContent).toContain("服务器版本 4");
      await act(async () =>
        getByRole(container, "button", {
          name:
            choice === "keep"
              ? "已核对，保留本地并使用此版本"
              : "放弃本地，加载服务器菜单",
        }).click(),
      );
      expect(container.textContent).not.toContain("服务器版本 4");
      if (choice === "keep") {
        expect(save.disabled).toBe(false);
        expect(
          getByRole(container, "button", { name: /移除此菜单及子项：分类一/ }),
        ).toBeDefined();
        queryMocks.mutateAsync.mockResolvedValueOnce({ count: 1, version: 5 });
        queryMocks.refetch.mockResolvedValueOnce({
          isSuccess: true,
          data: { version: 5, list: [first] },
        });
        await act(async () => save.click());
        expect(queryMocks.mutateAsync).toHaveBeenLastCalledWith({
          expectedVersion: 4,
          items: [{ id: first.id, type: first.type, power: 0 }],
        });
      } else {
        expect(save.disabled).toBe(true);
        expect(
          getByRole(container, "button", { name: /移除此菜单及子项：分类二/ }),
        ).toBeDefined();
        expect(queryMocks.mutateAsync).toHaveBeenCalledOnce();
      }
    },
  );

  it("offers explicit removal for a category whose target was deleted", async () => {
    canUpdateMenu = true;
    queryMocks.data = {
      version: 0,
      list: [
        {
          id: "orphan-row-uuid",
          type: MenuType.CATEGORY,
          parent: null,
          power: 0,
          title: null,
          createdAt: null,
          updatedAt: null,
        },
      ],
    };
    await act(async () => root.render(React.createElement(MenuPageShell)));
    const remove = container.querySelector<HTMLButtonElement>(
      'button[aria-label^="移除此菜单及子项"]',
    );
    expect(remove).not.toBeNull();
    await act(async () => remove?.click());
    expect(
      container.querySelector('button[aria-label^="移除此菜单及子项"]'),
    ).toBeNull();
    expect(container.textContent).toContain("请先从左侧选择菜单");
  });

  it("keeps the menu copy and hides save without update permission", async () => {
    await act(async () => root.render(React.createElement(MenuPageShell)));

    expect(container.textContent).toContain("可选菜单项");
    expect(container.textContent).toContain("勾选菜单项添加到右侧");
    expect(container.textContent).toContain("菜单结构");
    expect(container.textContent).toContain("请先从左侧选择菜单");
    expect(container.querySelector("button")?.textContent).not.toBe("保存");
  });

  it("shows save when update permission is granted", async () => {
    canUpdateMenu = true;
    await act(async () => root.render(React.createElement(MenuPageShell)));

    expect(container.textContent).toContain("保存");
  });

  it("gives the virtualized menu tree a visible height and accessible name", async () => {
    queryMocks.data = {
      version: 0,
      list: [
        {
          id: "parent",
          parent: null,
          power: 0,
          type: MenuType.CATEGORY,
          createdAt: null,
          updatedAt: null,
          title: { zh: "父菜单" },
        },
        {
          id: "child",
          parent: "parent",
          power: 1,
          type: MenuType.PAGE,
          createdAt: null,
          updatedAt: null,
          title: { zh: "子菜单" },
        },
      ],
    };

    await act(async () => root.render(React.createElement(MenuPageShell)));

    const tree = container.querySelector<HTMLElement>('[role="tree"]');
    expect(tree?.getAttribute("aria-label")).toBe("菜单结构");
    expect(tree?.classList.contains("menu-tree")).toBe(true);
    expect(tree?.style.height).toBe("100px");
  });
});
