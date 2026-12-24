// @vitest-environment node

import { moduleDependencies } from "@tests/helpers/architecture-imports";
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { sourceFiles } from "@tests/helpers/source-files";

const sourceRoot = join(process.cwd(), "src");

async function imports(source: string, path = "module.ts"): Promise<string[]> {
  return [
    ...new Set(
      (await moduleDependencies(source, path)).map(
        ({ specifier }) => specifier,
      ),
    ),
  ];
}

describe("架构复杂度治理", () => {
  it("scans actual module syntax without treating comments or text as dependencies", async () => {
    expect(
      await imports(`
      // import "@radix-ui/react-fake-comment";
      const example = 'from "@radix-ui/react-fake-string"';
      import type { T } from "@radix-ui/react-types";
      export { A } from "@radix-ui/react-export";
      import Legacy = require("@radix-ui/react-legacy");
      const lazy = import("@radix-ui/react-dynamic");
      require("@radix-ui/react-runtime");
    `),
    ).toEqual([
      "@radix-ui/react-types",
      "@radix-ui/react-export",
      "@radix-ui/react-legacy",
      "@radix-ui/react-dynamic",
      "@radix-ui/react-runtime",
    ]);
  });
  it("不保留无消费者 barrel 和测试专用源码", () => {
    const obsoleteFiles = [
      "src/app/(blog)/i18n/middleware.ts",
      "src/app/api/trpc/[trpc]/config.ts",
      "src/features/post/post-filters.ts",
      "src/lib/auth/migration.ts",
      "src/lib/content/parser/get-relation-tags.ts",
      "src/lib/db/array-field.ts",
      "src/lib/observability/adapters/memory.ts",
      "src/lib/observability/adapters/noop.ts",
      "src/lib/trpc/capability-authorization-sources.ts",
      "src/lib/trpc/capability-authorization-static.ts",
      "src/lib/trpc/capability-procedure-matrix-data.ts",
      "src/lib/trpc/capability-procedure-matrix-fixtures.ts",
      "src/lib/trpc/capability-procedure-matrix-test-helpers.ts",
      "src/app/admin/constants/admin-action-guard-matrix.ts",
      "src/features/comment/domain/index.ts",
      "src/features/page/domain/index.ts",
      "src/features/post/domain/index.ts",
      "src/features/user/domain/index.ts",
      "src/lib/db/index.ts",
      "src/lib/db/query/select-all-columns.ts",
      "src/lib/trpc/client/admin-query-client.ts",
      "src/lib/auth/authentication-events.ts",
      "src/packages/trpc/typings.d.ts",
      ...[
        "comment",
        "link",
        "media",
        "menu",
        "page",
        "post",
        "setting",
        "tag",
        "user",
      ].map(
        (feature) =>
          `src/features/${feature}/admin/constants/admin-action-guard.ts`,
      ),
      "src/lib/auth/admin-action-guard-types.ts",
      "src/lib/validation/i18n.schema.ts",
    ].filter((path) => existsSync(join(process.cwd(), path)));

    expect(obsoleteFiles).toEqual([]);
    // schemas/ now owns real definitions. The feature-folder-structure gate
    // rejects forwarding exports structurally instead of blacklisting these paths.
  });

  it("重新引入的官方 Card 必须有真实生产消费者", async () => {
    const consumers = (
      await Promise.all(
        sourceFiles(sourceRoot).map(async (path) =>
          (await imports(readFileSync(path, "utf8"), path)).includes(
            "@/components/ui/card",
          ),
        ),
      )
    ).filter(Boolean);
    expect(consumers.length).toBeGreaterThan(0);
  });

  it("依赖清单只声明真实直接消费者并显式列出测试工具", () => {
    const manifest = JSON.parse(
      readFileSync(join(process.cwd(), "package.json"), "utf8"),
    ) as {
      main?: string;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const redundantDependencies = [
      "@radix-ui/react-checkbox",
      "@radix-ui/react-label",
      "@radix-ui/react-select",
      "@radix-ui/react-slot",
      "@radix-ui/react-avatar",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-popover",
      "@radix-ui/react-radio-group",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
      "drizzle-zod",
      "list-to-tree-lite",
      "autoprefixer",
      "bcryptjs",
    ].filter(
      (dependency) =>
        manifest.dependencies?.[dependency] !== undefined ||
        manifest.devDependencies?.[dependency] !== undefined,
    );

    expect(redundantDependencies).toEqual([]);
    expect(manifest.devDependencies).toMatchObject({
      "@serwist/build": expect.any(String),
      tinyglobby: expect.any(String),
      "@better-fetch/fetch": expect.any(String),
      nanostores: expect.any(String),
      esbuild: expect.any(String),
    });
    expect(manifest.dependencies).toMatchObject({
      "@tiptap/core": expect.any(String),
    });
    expect(manifest.main).toBeUndefined();
  });

  it("Radix primitives 统一通过 radix-ui 聚合包导入", async () => {
    const violations = (
      await Promise.all(
        sourceFiles(sourceRoot).map(async (path) =>
          (await imports(readFileSync(path, "utf8"), path))
            .filter((specifier) => /^@radix-ui\/react-/.test(specifier))
            .map(
              (specifier) => `${relative(process.cwd(), path)} -> ${specifier}`,
            ),
        ),
      )
    ).flat();

    expect(violations).toEqual([]);
  });

  it("生产代码中的单文件行数不超过治理上限", () => {
    const oversized = sourceFiles(sourceRoot)
      .map((path) => ({
        path,
        lines: readFileSync(path, "utf8").split("\n").length,
      }))
      .filter(({ lines }) => lines > 600)
      .map(({ path, lines }) => `${relative(process.cwd(), path)} (${lines})`);

    expect(oversized).toEqual([]);
  });
});
