import { test, expect } from "@tests/e2e/admin/render-fixture";

test.describe("@regression post metadata date selection", () => {
  test.describe.configure({ mode: "default" });

  for (const { type, label, year } of [
    { type: "电影", label: "上映年代", year: "1895" },
    { type: "画廊", label: "拍摄时间", year: "2032" },
  ]) {
    test(`${type}: choose a year and month directly`, async ({ page }) => {
      await page.goto("/admin/post/edit");
      await page.getByRole("combobox", { name: "文章类型" }).click();
      await page.getByRole("option", { name: type, exact: true }).click();

      const trigger = page.getByRole("button", { name: label, exact: true });
      await expect(trigger).toHaveText("请选择时间");
      await trigger.press("Enter");
      const calendar = page.locator('[data-slot="calendar"]');
      const years = calendar.getByRole("combobox", { name: "选择年份" });
      const months = calendar.getByRole("combobox", { name: "选择月份" });
      await expect(years).toBeVisible();
      await years.click({ trial: true, timeout: 5_000 });
      await years.selectOption(year);
      await months.click({ trial: true, timeout: 5_000 });
      await months.selectOption("11");
      await calendar
        .getByRole("button", { name: "Go to the Previous Month" })
        .click();
      await expect(months).toHaveValue("10");
      await calendar
        .getByRole("button", { name: "Go to the Next Month" })
        .click();
      await expect(months).toHaveValue("11");
      await calendar.locator(`td[data-day="${year}-12-28"] button`).click();
      await expect(trigger).toHaveText(`${year}-12-28`);
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
      await trigger.click();
      await expect(years).toHaveValue(year);
      await expect(months).toHaveValue("11");
    });
  }
});
