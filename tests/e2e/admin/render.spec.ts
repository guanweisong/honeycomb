import type { Page } from "@playwright/test";
import { test, expect } from "@tests/e2e/admin/render-fixture";

const postId = "000000000000000000000005";
const pageId = "000000000000000000000006";

async function visit(page: Page, path: string, procedures: string[] = []) {
  const reads = procedures.map((procedure) =>
    page.waitForResponse((response) => {
      const pathname = new URL(response.url()).pathname;
      if (procedure.startsWith("/api/auth/")) return pathname === procedure;
      return (
        pathname.startsWith("/api/trpc/") &&
        pathname.slice("/api/trpc/".length).split(",").includes(procedure)
      );
    }),
  );
  await page.goto(path);
  for (const response of await Promise.all(reads)) {
    expect(response.ok(), response.url()).toBe(true);
    const body = await response.json();
    if (new URL(response.url()).pathname.startsWith("/api/auth/")) {
      expect(Array.isArray(body), response.url()).toBe(true);
      continue;
    }
    for (const result of Array.isArray(body) ? body : [body]) {
      expect(result, response.url()).not.toHaveProperty("error");
      expect(result, response.url()).toHaveProperty("result.data");
    }
  }
  await expect(page).toHaveURL(
    new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
  );
}

async function healthyPage(page: Page) {
  await expect(
    page.getByText("后台暂时无法加载。", { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "无权访问" })).toHaveCount(0);
  await expect(
    page.getByText("数据加载失败，请重试", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "登录", exact: true }),
  ).toHaveCount(0);
}

async function expectPageTitle(
  page: Page,
  expected: string,
  source: "fallback" | "portal" = "fallback",
) {
  const header = page.getByTestId("admin-page-title");
  const portal = header.locator('[data-slot="admin-header-title"]');
  const fallback = header.locator('[data-slot="admin-header-title-fallback"]');
  const [visible, hidden] =
    source === "portal" ? [portal, fallback] : [fallback, portal];

  await expect(visible).toBeVisible();
  // Check computed display separately so a broken Tailwind fallback rule is
  // reported as a visibility failure, not mistaken for a text oracle mismatch.
  await expect(hidden).toHaveCSS("display", "none");
  // textContent also includes the deliberately hidden route fallback.
  await expect(header).toHaveText(expected, { useInnerText: true });
}

test.describe("@smoke admin page rendering with real local reads", () => {
  // Keep one password sign-in for this read-only group even when the suite is
  // fully parallel; production auth intentionally rate-limits sign-in bursts.
  test.describe.configure({ mode: "default" });
  test.afterEach(async ({ page }) => healthyPage(page));

  test("dashboard", async ({ page }) => {
    await visit(page, "/admin/dashboard", ["statistic.index"]);
    await expectPageTitle(page, "控制台");
    await expect(page.getByText("贡献", { exact: true })).toBeVisible();
    await expect(page.getByTestId("custom-pie-loading-skeleton")).toHaveCount(
      0,
    );
    // Legend icons also use recharts-surface; only direct children are charts.
    const charts = page.locator(".recharts-wrapper > svg.recharts-surface");
    await expect(charts).toHaveCount(4);
    for (const chart of await charts.all()) await expect(chart).toBeVisible();
  });

  test("@regression admin navigation uses CSS motion and respects reduced motion", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await visit(page, "/admin/dashboard", ["statistic.index"]);
    const sidebar = page.getByTestId("admin-sidebar");
    const trigger = sidebar.getByRole("button", { name: "文章", exact: true });
    await trigger.click();
    const content = trigger
      .locator('xpath=ancestor::*[@data-slot="collapsible"]')
      .locator('[data-slot="collapsible-content"]')
      .first();
    await expect(content).toHaveCSS("animation-name", "none");
    await expect(content.getByRole("link", { name: "文章列表" })).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(content.getByRole("link", { name: "文章列表" })).toHaveCount(
      0,
    );

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await trigger.click();
    await expect(content).not.toHaveCSS("animation-name", "none");
    await expect(content.getByRole("link", { name: "文章列表" })).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(content.getByRole("link", { name: "文章列表" })).toHaveCount(
      0,
    );
  });

  const lists = [
    {
      path: "post/list",
      title: "文章列表",
      column: "引用内容",
      procedure: "post.adminIndex",
    },
    {
      path: "post/category",
      title: "分类目录",
      column: "分类名称",
      procedure: "category.adminTree",
    },
    {
      path: "page/list",
      title: "页面列表",
      column: "模板",
      procedure: "page.adminIndex",
    },
    {
      path: "comment",
      title: "评论",
      column: "评论内容",
      procedure: "comment.index",
    },
    { path: "tag", title: "标签", column: "标签名称", procedure: "tag.index" },
    {
      path: "user",
      title: "用户",
      column: "用户邮箱",
      procedure: "user.index",
    },
    {
      path: "link",
      title: "友情链接",
      column: "链接名称",
      procedure: "link.adminIndex",
    },
  ];
  for (const { path, title, column, procedure } of lists) {
    test(path, async ({ page }) => {
      await visit(page, `/admin/${path}`, [procedure]);
      await expectPageTitle(page, title);
      await expect(
        page.getByRole("columnheader", { name: column, exact: true }),
      ).toBeVisible();
      // A real row OR the legitimate empty-state row is valid. A loading-only
      // table, failed read, missing table, or missing route-specific column isn't.
      await expect(page.getByRole("table").locator("tbody")).not.toHaveText("");
      await expect(
        page.getByText("正在加载中...", { exact: true }),
      ).toHaveCount(0);
    });
  }

  test("@regression table keeps selection and actions fixed during horizontal scroll", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 480, height: 800 });
    await visit(page, "/admin/post/list", ["post.adminIndex"]);
    const container = page.locator('[data-slot="table-container"]');
    await expect(container).toBeVisible();
    await expect(
      container.getByRole("checkbox", { name: "选择当前页全部可选行" }),
    ).toBeEnabled();
    const geometry = () =>
      container.evaluate((element) => {
        const row = element.querySelector("tbody tr");
        const head = element.querySelector("thead tr");
        if (!row || !head) throw new Error("Expected a real table row");
        const box = element.getBoundingClientRect();
        const rect = (parent: Element, index: number) =>
          parent.children.item(index)?.getBoundingClientRect();
        return {
          scrollLeft: element.scrollLeft,
          maxScrollLeft: element.scrollWidth - element.clientWidth,
          left: box.left + element.clientLeft,
          right: box.left + element.clientLeft + element.clientWidth,
          headLeft: rect(head, 0)?.left ?? NaN,
          rowLeft: rect(row, 0)?.left ?? NaN,
          headRight: rect(head, head.children.length - 1)?.right ?? NaN,
          rowRight: rect(row, row.children.length - 1)?.right ?? NaN,
          unpinnedLeft: rect(head, 1)?.left ?? NaN,
          scrollHeight: element.clientHeight,
          scrollTopEdge: box.top + element.clientTop,
          selectionRight: rect(head, 0)?.right ?? NaN,
          actionLeft: rect(head, head.children.length - 1)?.left ?? NaN,
          shadows: Array.from(
            element.parentElement?.querySelectorAll(
              ':scope > span[aria-hidden="true"]',
            ) ?? [],
            (shadow) => {
              const edge = shadow.getBoundingClientRect();
              return {
                left: edge.left,
                right: edge.right,
                top: edge.top,
                height: edge.height,
              };
            },
          ).sort((a, b) => a.left - b.left),
        };
      });
    await expect
      .poll(async () => (await geometry()).maxScrollLeft)
      .toBeGreaterThan(30);
    const initial = await geometry();
    for (const target of [
      initial.maxScrollLeft / 2,
      initial.maxScrollLeft,
      0,
    ]) {
      await container.evaluate((element, left) => {
        element.scrollLeft = left;
      }, target);
      await expect
        .poll(async () => {
          const g = await geometry();
          const expectedEdges = [
            ...(target > 0.5
              ? [{ key: "left" as const, position: g.selectionRight }]
              : []),
            ...(target < g.maxScrollLeft - 0.5
              ? [{ key: "right" as const, position: g.actionLeft }]
              : []),
          ];
          if (g.shadows.length !== expectedEdges.length) return Infinity;
          const shadowDifferences = expectedEdges.flatMap(
            ({ key, position }, index) => {
              const shadow = g.shadows[index];
              if (!shadow) return [Infinity];
              return [
                Math.abs(shadow[key] - position),
                Math.abs(shadow.top - g.scrollTopEdge),
                Math.abs(shadow.height - g.scrollHeight),
              ];
            },
          );
          return Math.max(
            ...shadowDifferences,
            Math.abs(g.scrollLeft - target),
            Math.abs(g.headLeft - g.left),
            Math.abs(g.rowLeft - g.left),
            Math.abs(g.headRight - g.right),
            Math.abs(g.rowRight - g.right),
            Math.abs(g.unpinnedLeft - (initial.unpinnedLeft - g.scrollLeft)),
          );
        })
        .toBeLessThan(3);
    }
  });

  test("@regression tag form dialog restores focus when cancelled", async ({
    page,
  }) => {
    await visit(page, "/admin/tag", ["tag.index"]);
    for (const { opener, title } of [
      {
        opener: page.getByRole("button", { name: "添加新标签" }),
        title: "新增标签",
      },
      {
        opener: page.getByRole("button", { name: "编辑标签" }).first(),
        title: "修改标签",
      },
    ]) {
      await opener.click();
      const dialog = page.getByRole("dialog", { name: title });
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
    }
  });

  for (const kind of ["post", "page"] as const) {
    for (const editing of [false, true]) {
      test(`${kind} ${editing ? "edit" : "create"}`, async ({ page }) => {
        const id = kind === "post" ? postId : pageId;
        const noun = kind === "post" ? "文章" : "页面";
        const procedures = kind === "post" ? ["category.adminTree"] : [];
        if (editing) procedures.push(`${kind}.adminDetail`);
        await visit(
          page,
          `/admin/${kind}/edit${editing ? `?id=${id}` : ""}`,
          procedures,
        );
        await expectPageTitle(
          page,
          `${editing ? "修改" : "添加新"}${noun}`,
          "portal",
        );
        const title = page.getByPlaceholder(`在此输入${noun}标题`);
        await expect(title).toBeEditable();
        await expect(
          page.locator(".prose-editor [contenteditable=true]"),
        ).toBeVisible();
        if (editing) {
          await expect(title).toHaveValue(
            kind === "post" ? "可靠浏览器门禁" : "关于",
          );
          await expect(
            page.locator(".prose-editor [contenteditable=true]"),
          ).toContainText(
            kind === "post" ? "确定性浏览器测试内容。" : "关于 E2E 站点。",
          );
        } else {
          await expect(title).toHaveValue("");
          await expect(
            page.getByRole("button", { name: "保存草稿", exact: true }),
          ).toBeEnabled();
        }
      });
    }
  }

  test("@regression mobile media picker fits and keeps selection controls reachable", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await visit(page, `/admin/post/edit?id=${postId}`, [
      "category.adminTree",
      "post.adminDetail",
    ]);
    await expect(page.getByPlaceholder("在此输入文章标题")).toHaveValue(
      "可靠浏览器门禁",
    );
    // The toolbar has an icon-only image action; exercise the visible cover control.
    const coverPickerButton = page
      .getByRole("button", { name: "选择图片", exact: true })
      .filter({ hasText: /^选择图片$/ });
    await expect(coverPickerButton).toHaveCount(1);
    await coverPickerButton.click();
    const picker = page.getByRole("dialog", { name: "选择图片", exact: true });
    await expect(picker).toBeInViewport({ ratio: 1 });
    const media = picker.getByRole("button", {
      name: "选择 Search cover fixture",
      exact: true,
    });
    await expect(media).toBeVisible();
    await media.focus();
    await expect(media).toBeFocused();
    await expect(media).toBeInViewport({ ratio: 1 });
    await media.press("Enter");
    await expect(media).toHaveAttribute("aria-pressed", "true");
    await picker.getByRole("button", { name: "取消", exact: true }).click();
    await expect(picker).toHaveCount(0);
    // Cancel the local selection; do not submit or mutate the seeded post.
    await expect(coverPickerButton).toBeVisible();
  });

  test("media (seeded cover renders)", async ({ page }) => {
    await visit(page, "/admin/media", ["media.index"]);
    await expect(
      page.getByRole("button", { name: "点击上传文件" }),
    ).toBeVisible();
    await expect(
      page.getByRole("img", { name: "Search cover fixture", exact: true }),
    ).toBeVisible();
  });

  test("menu", async ({ page }) => {
    await visit(page, "/admin/menu", [
      "category.adminTree",
      "page.menuOptions",
      "menu.adminIndex",
    ]);
    await expect(page.getByText("可选菜单项", { exact: true })).toBeVisible();
    await expect(page.getByText("菜单结构", { exact: true })).toBeVisible();
    await expect(page.locator(".menu-tree")).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "分类", exact: true }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "页面", exact: true }).click();
    await expect(page.getByRole("tabpanel")).toContainText("关于");
  });

  test("site settings", async ({ page }) => {
    await visit(page, "/admin/setting");
    await expect(page.getByPlaceholder("请填写站点名称")).toHaveValue(
      "蜂巢 E2E",
    );
    await expect(page.getByPlaceholder("请填写副标题")).toHaveValue(
      "可靠浏览器门禁",
    );
    await expect(page.getByPlaceholder("请填写备案号")).toBeEditable();
  });

  const securityTabs = [
    {
      tab: "passkey",
      name: "Passkey",
      reads: ["/api/auth/passkey/list-user-passkeys"],
    },
    { tab: "password", name: "修改密码", reads: [] },
    { tab: "sessions", name: "登录会话", reads: ["/api/auth/list-sessions"] },
    {
      tab: "linked-accounts",
      name: "关联账号",
      reads: ["/api/auth/list-accounts"],
    },
    {
      tab: "login-history",
      name: "登录历史",
      reads: ["accountSecurity.loginHistory"],
    },
  ];
  for (const { tab, name, reads } of securityTabs) {
    test(`account security ${tab}`, async ({ page }) => {
      await visit(
        page,
        `/admin/account/security${tab === "passkey" ? "" : `?tab=${tab}`}`,
        reads,
      );
      await expect(
        page.getByRole("tab", { name, exact: true }),
      ).toHaveAttribute("aria-selected", "true");
      const panel = page.getByRole("tabpanel");
      if (tab === "passkey")
        await expect(panel.getByTestId("passkey-name-input")).toBeVisible();
      if (tab === "password") {
        await expect(panel.getByTestId("current-password-input")).toBeVisible();
        await expect(panel.getByTestId("new-password-input")).toBeVisible();
        await expect(panel.getByTestId("confirm-password-input")).toBeVisible();
      }
      if (tab === "sessions") {
        await expect(
          panel.getByTestId("revoke-other-sessions-button"),
        ).toBeVisible();
        await expect(panel.locator("li").first()).toBeVisible();
      }
      if (tab === "linked-accounts")
        await expect(
          panel.getByText("管理用于登录当前账号的第三方账号。", {
            exact: true,
          }),
        ).toBeVisible();
      if (tab === "login-history")
        await expect(
          panel.getByText("登录成功", { exact: true }).first(),
        ).toBeVisible();
    });
  }

  for (const [entry, target, title] of [
    ["/admin", "/admin/dashboard", "控制台"],
    ["/admin/post", "/admin/post/list", "文章列表"],
    ["/admin/page", "/admin/page/list", "页面列表"],
  ] as const) {
    test(`redirect ${entry}`, async ({ page }) => {
      await page.goto(entry);
      await expect(page).toHaveURL(new RegExp(`${target}$`));
      await expectPageTitle(page, title);
    });
  }
});

test.describe("@smoke admin public pages", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("login", async ({ page }) => {
    await visit(page, "/admin/login");
    await expect(
      page.getByPlaceholder("用户名", { exact: true }),
    ).toBeVisible();
    await expect(page.getByPlaceholder("密码", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "登录", exact: true }),
    ).toBeVisible();
  });
  test("@regression narrow and short login viewports retain the original video background", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    // The fixture has no external media. Verify the actual video element and
    // usable login controls independently of a remote media response.
    await page.route("**/common/rainAndBird.mp4", (route) => route.abort());
    await page.goto("/admin/login", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/admin\/login$/);
    const video = page.locator("video");
    await expect(video).toHaveCount(1);
    await expect(video).toHaveAttribute("src", /\/common\/rainAndBird\.mp4$/);
    await expect(video).toHaveJSProperty("autoplay", true);
    await expect(video).toHaveJSProperty("muted", true);
    await expect(video).toHaveJSProperty("loop", true);
    await expect(video).toHaveJSProperty("playsInline", true);
    await expect(video).toHaveAttribute("aria-hidden", "true");
    await expect(video).toHaveCSS("object-fit", "cover");
    const original = await video.elementHandle();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(video).toHaveCount(1);
    expect(
      await video.evaluate(
        (element, previous) => element === previous,
        original,
      ),
    ).toBe(true);
    await expect(
      page.getByRole("button", { name: /(?:暂停|播放)背景动画/ }),
    ).toHaveCount(0);

    for (const viewport of [
      { width: 320, height: 568 },
      { width: 390, height: 320 },
    ]) {
      await page.setViewportSize(viewport);
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document.documentElement.scrollWidth <=
              document.documentElement.clientWidth + 1,
          ),
        )
        .toBe(true);
      for (const name of ["用户名", "密码"]) {
        const field = page.getByLabel(name, { exact: true });
        await field.click();
        await expect(field).toBeFocused();
        await expect(field).toBeInViewport({ ratio: 1 });
      }
      const login = page.getByRole("button", { name: "登录", exact: true });
      await login.scrollIntoViewIfNeeded();
      await expect(login).toBeInViewport({ ratio: 1 });
    }
  });

  test("forbidden", async ({ page }) => {
    await visit(page, "/admin/forbidden");
    await expect(page.getByRole("heading", { name: "无权访问" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "返回后台首页" }),
    ).toHaveAttribute("href", "/admin/dashboard");
  });
});
