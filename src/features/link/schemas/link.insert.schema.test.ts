// @vitest-environment node

import { describe, expect, it } from "vitest";
import { LinkInsertSchema } from "@/features/link/schemas/link.insert.schema";
import { EnableStatus } from "@/lib/validation/enable-status";

describe("唯一写入契约及边界行为", () => {
  it.each([undefined, "", "   "])(
    "空白 URL 和 Logo 显示中文必填提示：%s",
    (value) => {
      const result = LinkInsertSchema.safeParse({
        name: "Example",
        url: value,
        logo: value,
      });
      expect(result.success).toBe(false);
      if (result.success) throw new Error("Expected invalid URLs");
      expect(
        result.error.issues.map(({ path, message }) => [path[0], message]),
      ).toEqual([
        ["url", "网址不能为空"],
        ["logo", "网址不能为空"],
      ]);
    },
  );

  it("拒绝错误协议及格式，而不是提示为空", () => {
    const result = LinkInsertSchema.safeParse({
      name: "Example",
      url: "ftp://example.test",
      logo: "not-a-url",
    });
    expect(result.success).toBe(false);
    if (result.success) throw new Error("Expected invalid URLs");
    expect(
      result.error.issues.map(({ path, message }) => [path[0], message]),
    ).toEqual([
      ["url", "网址必须使用有效的 http 或 https 地址"],
      ["logo", "网址必须使用有效的 http 或 https 地址"],
    ]);
  });

  it("状态写入契约保留 EnableStatus 字面量", () => {
    expect(
      LinkInsertSchema.parse({
        url: "https://example.test",
        name: "Example",
        logo: "https://example.test/logo.png",
        status: EnableStatus.ENABLE,
      }).status,
    ).toBe(EnableStatus.ENABLE);
  });
});
