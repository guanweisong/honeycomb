// @vitest-environment node

import { describe, expect, it } from "vitest";
import { formatAccountSecurityDate } from "@/app/admin/(dashboard)/account/security/components/account-security-date";

describe("formatAccountSecurityDate", () => {
  it("formats dates and serialized numeric timestamps", () => {
    expect(formatAccountSecurityDate(new Date(2026, 0, 1, 13, 24, 56))).toBe(
      "2026/1/1 13:24:56",
    );
    expect(formatAccountSecurityDate("1786288777627.0")).toBe(
      new Date(1786288777627).toLocaleString("zh-CN", { hour12: false }),
    );
  });

  it("returns the account-security placeholder for missing or invalid values", () => {
    expect(formatAccountSecurityDate(undefined)).toBe("未知时间");
    expect(formatAccountSecurityDate("invalid")).toBe("未知时间");
  });
});
