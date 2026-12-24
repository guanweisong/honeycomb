// @vitest-environment node
import { lintFixtures } from "@tests/helpers/oxlint-fixtures";
import { describe, expect, it } from "vitest";

const forbidden = [
  "src/auth.ts",
  "src/instrumentation.ts",
  "src/env/server.ts",
  "src/app/api/trpc/[trpc]/route.ts",
  "src/lib/trpc/context.ts",
];
const allowed = [
  "src/lib/observability/adapters/console.ts",
  "src/lib/observability/adapters/console-metrics.ts",
];

describe("console lint boundary", () => {
  it("forbids direct console outside the two observability adapters", () => {
    const diagnostics = lintFixtures(
      Object.fromEntries(
        [...forbidden, ...allowed].map((file) => [
          file,
          "console.log('test');\n",
        ]),
      ),
    );
    const consoleErrors = diagnostics.filter(
      (message) => message.code === "eslint(no-console)",
    );
    expect(consoleErrors.map((message) => message.filename).sort()).toEqual(
      [...forbidden].sort(),
    );
    expect(consoleErrors.every((message) => message.severity === "error")).toBe(
      true,
    );
  }, 30_000);
});
