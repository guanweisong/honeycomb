import { test, expect } from "@playwright/test";
import { BLOG_HOME_PATH, FAKE_ID, openBlogHome } from "@tests/e2e/blog/helpers";

test.describe("blog pwa", () => {
  test("@regression manifest link exists", async ({ page }) => {
    await openBlogHome(page);
    const manifests = page.locator('link[rel="manifest"]');
    await expect(manifests.first()).toHaveAttribute(
      "href",
      "/en/manifest.webmanifest",
    );
    await expect(manifests).toHaveCount(1);
  });

  // Serwist injects additionalPrecacheEntries only in production builds.
  test("@regression @production service worker serves the offline fallback for a failed navigation", async ({
    context,
    page,
  }) => {
    await openBlogHome(page);

    const activeWorkerUrl = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return registration.active?.scriptURL ?? "";
    });
    expect(activeWorkerUrl).toContain("/serwist/sw.js");
    const workerSource = await page.request.get(activeWorkerUrl);
    await expect(workerSource.text()).resolves.not.toMatch(
      /static\/images\/(desktop|mobile)\.png/,
    );
    await expect
      .poll(() =>
        page.evaluate(
          () => navigator.serviceWorker.controller?.scriptURL ?? "",
        ),
      )
      .toContain("/serwist/sw.js");

    await page.goto(`${BLOG_HOME_PATH}?pwa-cache-seed=1`, {
      waitUntil: "networkidle",
    });
    await expect(page.locator("main")).toBeVisible();

    const offlineTarget = `/en/list/tags/${FAKE_ID}?offline-fallback=e2e`;
    try {
      await context.setOffline(true);
      await page.goto(offlineTarget, { waitUntil: "domcontentloaded" });

      await expect(page).toHaveURL(new RegExp(`/en/list/tags/${FAKE_ID}`));
      const fallback = page
        .getByRole("alert")
        .filter({ hasText: "You're offline" });
      await expect(fallback).toBeVisible();
      await expect(fallback).toContainText("You're offline");
      await expect(fallback).toContainText(
        "Please check your internet connection and try again",
      );
      await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    } finally {
      await context.setOffline(false);
    }

    const manifestResponse = await page.goto("/en/manifest.webmanifest");
    expect(manifestResponse?.ok()).toBe(true);
  });
  test("@regression @production Chinese offline navigation retries the original article", async ({
    context,
    page,
  }) => {
    await page.goto("/zh/list/category");
    await expect
      .poll(() =>
        page.evaluate(() => navigator.serviceWorker.controller?.scriptURL),
      )
      .toContain("/serwist/sw.js");

    const articlePath = "/zh/archives/000000000000000000000005";
    try {
      await context.setOffline(true);
      await page.goto(articlePath + "?offline-retry=e2e", {
        waitUntil: "domcontentloaded",
      });
      await expect(page.locator("html")).toHaveAttribute("lang", "zh");
      await expect(
        page.getByRole("heading", { name: "你已离线" }),
      ).toBeVisible();
    } finally {
      await context.setOffline(false);
    }

    await page.getByRole("button", { name: "重试" }).click();
    await expect(page).toHaveURL(new RegExp(articlePath + "$"));
    await expect(
      page.getByRole("heading", { name: "可靠浏览器门禁" }),
    ).toBeVisible();
  });
});
