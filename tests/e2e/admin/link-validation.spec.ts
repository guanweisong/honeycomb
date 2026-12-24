import { test, expect } from "@tests/e2e/admin/render-fixture";

test("@regression link dialog explains missing and invalid URLs in Chinese", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && /\/api\/trpc\//.test(request.url()))
      writes.push(request.url());
  });
  await page.goto("/admin/link");
  await page.getByRole("button", { name: "添加链接" }).click();
  const dialog = page.getByRole("dialog", { name: "新增链接" });
  const submit = dialog.getByRole("button", { name: "提交" });
  const name = dialog.getByLabel("链接名称", { exact: true });
  const url = dialog.getByLabel("链接URL", { exact: true });
  const logo = dialog.getByLabel("logo网址", { exact: true });

  await submit.click();
  await expect(dialog.getByText("链接名称不能为空")).toBeVisible();
  await expect(dialog.getByText("网址不能为空", { exact: true })).toHaveCount(
    2,
  );
  await expect(url).toHaveAttribute("aria-invalid", "true");
  await expect(logo).toHaveAttribute("aria-invalid", "true");
  await expect(dialog.getByText("Invalid input", { exact: false })).toHaveCount(
    0,
  );

  await name.fill("Example");
  await url.fill("https://example.test");
  await logo.fill("ftp://example.test");
  await submit.click();
  await expect(dialog.getByText("网址不能为空", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    dialog.getByText("网址必须使用有效的 http 或 https 地址"),
  ).toBeVisible();
  await expect(url).toHaveAttribute("aria-invalid", "false");
  await expect(logo).toHaveAttribute("aria-invalid", "true");
  await expect(dialog).toBeVisible();
  expect(writes).toEqual([]);
});
