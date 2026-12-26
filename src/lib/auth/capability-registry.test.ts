// @vitest-environment node

import { describe, expect, it } from "vitest";

import { capabilityRegistry } from "@tests/helpers/capability-consumers";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";

describe("能力注册表", () => {
  it("完整覆盖权限定义且没有重复键", () => {
    const registeredCapabilities = Object.keys(capabilityRegistry);
    expect(registeredCapabilities).toHaveLength(ALL_PERMISSIONS.length);
    expect(new Set(registeredCapabilities)).toEqual(new Set(ALL_PERMISSIONS));
    expect(Object.keys(capabilityRegistry)).toHaveLength(
      new Set(Object.keys(capabilityRegistry)).size,
    );
  });

  it("为每项能力声明至少一个生产入口类型", () => {
    for (const permission of ALL_PERMISSIONS) {
      expect(capabilityRegistry[permission].consumers.length).toBeGreaterThan(
        0,
      );
    }
  });
});
