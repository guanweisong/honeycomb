import { test, expect } from "@tests/e2e/admin/render-fixture";
import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

const locales = ["zh", "en"] as const;

async function fillLocalizedContent(
  page: Page,
  placeholder: string,
  value: string,
) {
  for (const locale of locales) {
    await page.getByRole("tab", { name: locale, exact: true }).first().click();
    await page.getByPlaceholder(placeholder).fill(`${locale} ${value}`);
    await page.getByRole("tab", { name: locale, exact: true }).nth(1).click();
    await page
      .locator(".prose-editor [contenteditable=true]")
      .filter({ visible: true })
      .fill(`${locale} body ${value}`);
  }
}

for (const kind of ["post", "page"] as const) {
  test(`@production ${kind} editor publishes, updates and withdraws real public content`, async ({
    page,
    browser,
    baseURL,
  }) => {
    // Three real writes and anonymous bilingual origin reads are one lifecycle.
    test.setTimeout(60_000);
    const reader = await browser.newContext({ baseURL });
    const publicPage = await reader.newPage();
    const marker = `cache-lifecycle-${randomUUID()}`;
    const placeholder =
      kind === "post" ? "在此输入文章标题" : "在此输入页面标题";
    const list = "/zh/list/category";
    const sitemap = async () => {
      const response = await reader.request.get("/sitemaps/0.xml");
      await expect(response).toBeOK();
      return response.text();
    };
    let id: string | null = null;
    try {
      // Prime the actual public origin caches before any write.
      await sitemap();
      if (kind === "post") await publicPage.goto(list);
      await page.goto(`/admin/${kind}/edit`);
      if (kind === "post") {
        await page.getByRole("combobox", { name: "分类目录" }).click();
        await page.getByRole("option", { name: "工程", exact: true }).click();
        await page
          .getByRole("button", { name: "选择图片", exact: true })
          .filter({ hasText: /^选择图片$/ })
          .click();
        const picker = page.getByRole("dialog", {
          name: "选择图片",
          exact: true,
        });
        await picker
          .getByRole("button", {
            name: "选择 Search cover fixture",
            exact: true,
          })
          .click();
        await picker.getByRole("button", { name: "确定", exact: true }).click();
        await expect(picker).toHaveCount(0);
      }
      await fillLocalizedContent(page, placeholder, marker);
      await page.getByRole("button", { name: "发布", exact: true }).click();
      await expect(page).toHaveURL(
        new RegExp(`/admin/${kind}/edit\\?id=[a-f0-9]{24}$`),
      );
      id = new URL(page.url()).searchParams.get("id");
      expect(id).not.toBeNull();
      const publicPath = (locale: string) =>
        `/${locale}/${kind === "post" ? "archives" : "pages"}/${id}`;
      const read = async (value: string) => {
        for (const locale of locales) {
          await publicPage.goto(publicPath(locale));
          await expect(
            publicPage.getByText(`${locale} body ${value}`, { exact: true }),
          ).toBeVisible();
          expect(await sitemap()).toContain(publicPath(locale));
        }
        if (kind === "post") {
          await publicPage.goto(list);
          await expect(
            publicPage
              .locator(`main a[href="${publicPath("zh")}"]`)
              .filter({ hasText: `zh ${value}` })
              .first(),
          ).toBeVisible();
        }
      };
      await read(marker);
      const revised = `${marker}-updated`;
      await page.getByRole("button", { name: "更新", exact: true }).waitFor();
      await fillLocalizedContent(page, placeholder, revised);
      await page.getByRole("button", { name: "更新", exact: true }).click();
      await expect(page.getByText("更新成功", { exact: true })).toBeVisible();
      await read(revised);

      await page
        .getByRole("button", { name: "撤回为草稿", exact: true })
        .click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "确定", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "发布", exact: true }),
      ).toBeVisible();
      for (const locale of locales) {
        await publicPage.goto(publicPath(locale));
        await expect(
          publicPage.getByRole("heading", {
            name: locale === "zh" ? "页面未找到" : "Page not found",
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          publicPage.getByText(`${locale} body ${revised}`, { exact: true }),
        ).toHaveCount(0);
        expect(await sitemap()).not.toContain(publicPath(locale));
      }
      if (kind === "post") {
        await publicPage.goto(list);
        await expect(
          publicPage.locator(`main a[href="${publicPath("zh")}"]`),
        ).toHaveCount(0);
      }
    } finally {
      await reader.close();
      // Every retry gets a new ID. Remove only the record created by this
      // isolated test, using its current version, never a seeded record.
      if (id) {
        const detail = await page.request.get(`/api/trpc/${kind}.adminDetail`, {
          params: { input: JSON.stringify({ id }) },
        });
        await expect(detail).toBeOK();
        const result = await detail.json();
        const version: unknown = result.result.data.version;
        expect(typeof version).toBe("number");
        const removed = await page.request.post(`/api/trpc/${kind}.destroy`, {
          data: { items: [{ id, expectedVersion: version }] },
        });
        await expect(removed).toBeOK();
      }
    }
  });
}
