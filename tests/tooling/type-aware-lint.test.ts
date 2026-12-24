// @vitest-environment node
import { lintFixtures } from "@tests/helpers/oxlint-fixtures";
import { expect, it } from "vitest";

it("类型感知Lint拒绝隐式any跨越赋值、调用、属性、参数和返回边界，测试替身保留原有例外", () => {
  const source = `
    declare const external: any;
    declare function accept(value: string): void;
    export const assigned: string = external;
    export const member: string = external.name;
    external();
    accept(external);
    export function returned(): string { return external; }
  `;
  const production = "src/lib/errors/application-error.ts";
  const test = "src/lib/errors/application-error.test.ts";
  const diagnostics = lintFixtures({ [production]: source, [test]: source });
  for (const rule of [
    "assignment",
    "return",
    "call",
    "member-access",
    "argument",
  ]) {
    const code = `typescript(no-unsafe-${rule})`;
    expect(diagnostics).toContainEqual(
      expect.objectContaining({
        filename: production,
        code,
        severity: "error",
      }),
    );
    expect(diagnostics).not.toContainEqual(
      expect.objectContaining({ filename: test, code }),
    );
  }
  expect(diagnostics).toContainEqual(
    expect.objectContaining({
      filename: test,
      code: "typescript(no-explicit-any)",
      severity: "error",
    }),
  );
}, 30_000);
