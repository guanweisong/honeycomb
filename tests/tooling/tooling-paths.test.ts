// @vitest-environment node

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { typeScriptAPI } from "@tests/helpers/typescript-source";
import { describe, expect, it } from "vitest";

describe("tooling paths after feature ownership migration", () => {
  it("uses the cn package without a redundant local wrapper or direct legacy dependencies", () => {
    const manifest = JSON.parse(readFileSync("package.json", "utf8"));
    expect(existsSync("src/lib/ui/utils.ts")).toBe(false);
    expect(manifest.dependencies.cn).toBeDefined();
    expect(manifest.dependencies.clsx).toBeUndefined();
    expect(manifest.dependencies["tailwind-merge"]).toBeUndefined();
  });
  it("keeps shadcn aliases on existing shared component and library owners", () => {
    const config = JSON.parse(readFileSync("components.json", "utf8")) as {
      aliases: Record<string, string>;
    };
    expect(config.aliases).toMatchObject({
      components: "@/components",
      ui: "@/components/ui",
      hooks: "@/lib/hooks",
      lib: "@/lib",
      utils: "@/lib/utils",
    });
    for (const [name, target] of Object.entries(config.aliases)) {
      expect(target).not.toContain("src/packages/");
      expect(target).toMatch(/^@\//);
      // Legacy shadcn generation destination, not a runtime utility module.
      if (name === "utils") continue;
      const directory = target.replace(/^@\//, "src/");
      expect(
        existsSync(directory) || existsSync(`${directory}.ts`),
        target,
      ).toBe(true);
    }
  });

  it("generates import specifiers resolvable by the project TypeScript config", async () => {
    const config = JSON.parse(readFileSync("components.json", "utf8"));
    const api = typeScriptAPI();
    const parsed = await api.parseConfigFile("tsconfig.json");
    const resolver = await api.createModuleResolver(parsed.options);
    for (const specifier of [`${config.aliases.ui}/button`, "cn"]) {
      const result = await resolver.resolveModuleName(
        specifier,
        resolve("src"),
      );
      expect(result.resolvedModule, specifier).toBeDefined();
    }
    await resolver.dispose();
  });

  it("keeps explicit Tailwind sources real and legacy configuration opt-in", () => {
    const path = "src/app/styles/globals.css";
    const css = readFileSync(path, "utf8");
    for (const match of css.matchAll(/@source\s+["']([^"']+)["']/g)) {
      const source = match[1]!;
      const directory = source.split("*")[0]!;
      expect(existsSync(resolve(dirname(path), directory)), source).toBe(true);
    }
    // Tailwind 4 uses CSS configuration; an unreferenced legacy JS/TS file is inert.
    if (existsSync("tailwind.config.ts") || existsSync("tailwind.config.js")) {
      expect(css).toMatch(/@config\s+["'][^"']*tailwind\.config\./);
    }
  });
});
