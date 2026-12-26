// @vitest-environment node

import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as ts from "typescript/ast";
import { createValidFileMatcher } from "next/dist/server/lib/find-page-file";
import { moduleDependencies } from "@tests/helpers/architecture-imports";
import { filesInDirectory, sourceFile } from "@tests/helpers/source-files";

async function directives(path: string) {
  return (await sourceFile(path)).statements.flatMap((node) =>
    ts.isExpressionStatement(node) && ts.isStringLiteral(node.expression)
      ? [node.expression.text]
      : [],
  );
}

describe("component ownership", () => {
  it("keeps route-local, shared and business UI at their owned paths", () => {
    const moves = [
      ["src/app/(blog)/_components", "src/app/(blog)/components"],
      [
        "src/app/admin/_components",
        "src/app/admin/(dashboard)/components/AdminLayout/AdminSidebar.tsx",
      ],
      [
        "src/app/admin/components",
        "src/app/admin/(dashboard)/components/AdminLayout/AdminSidebar.tsx",
      ],
      [
        "src/app/admin/constants/menu-data.tsx",
        "src/app/admin/(dashboard)/config/menu-data.tsx",
      ],
      [
        "src/app/admin/constants/menu-data.test.ts",
        "src/app/admin/(dashboard)/config/menu-data.test.ts",
      ],
      [
        "src/app/admin/(dashboard)/_components",
        "src/app/admin/(dashboard)/components",
      ],
      ["src/app/admin/login/_components", "src/app/admin/login/components"],
      [
        "src/app/(blog)/components/NoData",
        "src/components/EmptyState/index.tsx",
      ],
      [
        "src/app/(blog)/[locale]/list/[...slug]/components/NoData",
        "src/components/EmptyState/index.tsx",
      ],
      [
        "src/app/(blog)/[locale]/list/[...slug]/_components",
        "src/components/EmptyState/index.tsx",
      ],
      ["src/app/_auth", "src/app/auth"],
      ["src/app/_trpc", "src/app/trpc"],
      ["src/app/pwa", "src/app/(blog)/pwa"],
      ["src/components/blog/Card", "src/components/SectionCard/index.tsx"],
      [
        "src/components/blog/TextDivider",
        "src/app/(blog)/components/features/post/public/components/PostList/TextDivider.tsx",
      ],
      [
        "src/components/admin/MultiLangText",
        "src/components/MultiLangText/index.tsx",
      ],
      ["src/components/admin/date-time.ts", "src/lib/ui/admin-date-time.ts"],
      [
        "src/features/media/components",
        "src/app/admin/(dashboard)/components/EditorMediaProvider/index.tsx",
      ],
      [
        "src/features/media/shared",
        "src/app/admin/(dashboard)/media/components/media-query.ts",
      ],
    ] as const;
    for (const [previous, current] of moves) {
      expect(existsSync(previous), previous).toBe(false);
      expect(existsSync(current), current).toBe(true);
    }
  });

  it.each([
    "src/app/(blog)/components",
    "src/app/admin/(dashboard)/components",
    "src/app/admin/(dashboard)/account/security/components",
    "src/app/admin/(dashboard)/comment/components",
    "src/app/admin/(dashboard)/dashboard/components",
    "src/app/admin/(dashboard)/link/components",
    "src/app/admin/(dashboard)/media/components",
    "src/app/admin/(dashboard)/menu/components",
    "src/app/admin/(dashboard)/page/edit/components",
    "src/app/admin/(dashboard)/page/list/components",
    "src/app/admin/(dashboard)/post/category/components",
    "src/app/admin/(dashboard)/post/edit/components",
    "src/app/admin/(dashboard)/post/list/components",
    "src/app/admin/(dashboard)/setting/components",
    "src/app/admin/(dashboard)/tag/components",
    "src/app/admin/(dashboard)/user/components",
    "src/app/admin/login/components",
    "src/app/auth",
    "src/app/trpc",
    "src/app/(blog)/pwa",
  ])("keeps %s non-routable without a private-folder prefix", (directory) => {
    expect(existsSync(directory), directory).toBe(true);
    const { isAppRouterPage } = createValidFileMatcher(
      ["tsx", "ts", "jsx", "js"],
      "src/app",
    );
    expect(filesInDirectory(directory).filter(isAppRouterPage)).toEqual([]);
  });

  it("keeps shared admin component directories present", () => {
    for (const name of [
      "AdminLayout",
      "AdminNavigation",
      "CategoryFormDialog",
      "EditorMediaProvider",
      "MediaPageShell",
      "PhotoPicker",
    ]) {
      expect(
        existsSync(`src/app/admin/(dashboard)/components/${name}`),
        name,
      ).toBe(true);
    }
  });

  it("shares the standard EmptyState across public and admin consumers without a client boundary", async () => {
    expect(
      await directives("src/components/EmptyState/index.tsx"),
    ).not.toContain("use client");
    for (const path of [
      "src/app/(blog)/[locale]/list/[...slug]/page.tsx",
      "src/app/admin/(dashboard)/account/security/components/LoginHistorySettings/index.tsx",
      "src/components/DataTable/Body.tsx",
    ]) {
      expect(
        await moduleDependencies(readFileSync(path, "utf8"), path),
      ).toContainEqual({
        specifier: "@/components/EmptyState",
        typeOnly: false,
      });
    }
  });

  it("preserves server-compatible cards and the explicit interactive entry", async () => {
    expect(
      await directives("src/components/SectionCard/index.tsx"),
    ).not.toContain("use client");
    expect(
      await directives("src/components/MultiLangText/index.tsx"),
    ).toContain("use client");
    expect(existsSync("src/app/admin/(dashboard)/components/features")).toBe(
      false,
    );
    for (const owner of ["category", "media", "page", "post"])
      expect(existsSync(`src/app/admin/(dashboard)/components/${owner}`)).toBe(
        false,
      );
    const provider =
      "src/app/admin/(dashboard)/components/EditorMediaProvider/index.tsx";
    expect(
      await moduleDependencies(readFileSync(provider, "utf8"), provider),
    ).toContainEqual({
      specifier: "@/components/Editor/media-picker",
      typeOnly: false,
    });
  });

  it.each(["post", "page"])(
    "keeps %s publication display in app and tied to both state contracts",
    async (feature) => {
      const path = "src/app/admin/(dashboard)/lib/publication-status-tone.ts";
      const dependencies = await moduleDependencies(
        readFileSync(path, "utf8"),
        path,
      );
      for (const owner of ["page", "post"]) {
        expect(dependencies).toContainEqual({
          specifier: `@/features/${owner}/types/${owner}.status`,
          typeOnly: true,
        });
      }
      const consumer = `src/app/admin/(dashboard)/${feature}/list/components/constants/${feature}-list-table-columns.tsx`;
      expect(
        await moduleDependencies(readFileSync(consumer, "utf8"), consumer),
      ).toContainEqual({
        specifier: "@/app/admin/(dashboard)/lib/publication-status-tone",
        typeOnly: false,
      });
      expect(
        existsSync(
          `src/app/admin/(dashboard)/${feature}/list/components/publication-status-tone.ts`,
        ),
      ).toBe(false);
      expect(
        dependencies.filter(({ specifier }) =>
          specifier.startsWith("@/features/"),
        ),
      ).toHaveLength(2);
      expect(
        existsSync("src/components/admin/publication-status-tone.ts"),
      ).toBe(false);
    },
  );
});
