// @vitest-environment node

import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  moduleDependencies,
  runtimeDependencyViolations,
} from "@tests/helpers/architecture-imports";

const read = (path: string) => readFileSync(path, "utf8");

describe("shared helper ownership", () => {
  it("derives the picker cover from media, not post", async () => {
    const path =
      "src/app/admin/(dashboard)/post/edit/components/PhotoPickerItem/index.tsx";
    const source = read(path);
    expect(await moduleDependencies(source, path)).toContainEqual({
      specifier: "@/features/media/types/media.record",
      typeOnly: true,
    });
    expect(source).not.toContain("@/features/post/types/post.read-model");
  });

  it.each([
    ["src/lib/db/query/tools.ts", "src/lib/db/query/query-builders.ts"],
    ["src/components/blog/utc-format.ts", "src/lib/ui/utc-format.ts"],
    [
      "src/lib/content/parser/get-all-image-link-form-html.ts",
      "src/lib/content/image-links.ts",
    ],
    [
      "src/components/Menu/components/MenuTitle/index.tsx",
      "src/app/admin/(dashboard)/components/AdminNavigation/NavigationItem.tsx",
    ],
  ])("replaces %s with its direct owned path", (previous, current) => {
    expect(existsSync(previous)).toBe(false);
    expect(existsSync(current)).toBe(true);
  });

  it("keeps category tree traversal free of database dependencies", async () => {
    expect(existsSync("src/features/category/tree.ts")).toBe(true);
    const path = "src/features/category/tree.ts";
    const isDatabaseRuntime = async (file: string, source: string) =>
      file.startsWith("src/lib/db/") ||
      (await moduleDependencies(source, file)).some(
        ({ specifier, typeOnly }) =>
          !typeOnly &&
          /^(?:drizzle-orm(?:\/|$)|@libsql\/|server-only$)/.test(specifier),
      );
    expect(await isDatabaseRuntime(path, read(path))).toBe(false);
    expect(await runtimeDependencyViolations(path, isDatabaseRuntime)).toEqual(
      [],
    );
    expect(read("src/lib/db/query/query-builders.ts")).not.toContain(
      "flattenCategoryHierarchy",
    );
  });

  it("uses only a type import for the MenuItem contract", async () => {
    expect(
      existsSync(
        "src/app/admin/(dashboard)/components/AdminNavigation/NavigationItem.tsx",
      ),
    ).toBe(true);
    const path =
      "src/app/admin/(dashboard)/components/AdminNavigation/NavigationItem.tsx";
    expect(await moduleDependencies(read(path), path)).toContainEqual({
      specifier: "@/app/admin/(dashboard)/components/AdminNavigation/index",
      typeOnly: true,
    });
  });
});
