// @vitest-environment node

import { describe, expect, it } from "vitest";
import {
  I18nSchema as InputI18n,
  hasUpdateFields,
} from "@/lib/validation/validation";

describe("共享契约的真实消费者", () => {
  it("边界定制完整语言输入错误文案", () => {
    const invalid = InputI18n.safeParse({ en: "", zh: "中文" });
    expect(invalid.error?.issues[0]?.message).toBe("英文不能为空");
  });
});

it("does not treat record identity or expected version as a changed business field", () => {
  const versionOnly = { id: "record", expectedVersion: 3 };
  const missing = { ...versionOnly, title: undefined };
  expect(hasUpdateFields(versionOnly)).toBe(false);
  expect(hasUpdateFields(missing)).toBe(false);
  for (const changed of [null, false, "", [], 0]) {
    const patch = { ...versionOnly, changed };
    expect(hasUpdateFields(patch)).toBe(true);
  }
});
