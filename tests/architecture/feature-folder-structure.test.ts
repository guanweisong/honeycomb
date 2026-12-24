// @vitest-environment node

import * as ts from "typescript/ast";
import { parseSourceFile } from "@tests/helpers/typescript-source";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sourceFile } from "@tests/helpers/source-files";
import { featureInventory } from "@tests/helpers/feature-inventory";

function enumNames(file: ts.SourceFile) {
  const names: string[] = [];
  function visit(node: ts.Node) {
    if (ts.isEnumDeclaration(node)) names.push(node.name.text);
    node.forEachChild(visit);
  }
  visit(file);
  return names;
}

function enumViolations(path: string, file: ts.SourceFile) {
  const names = enumNames(file);
  if (!names.length) return [];
  return names.length !== 1 ||
    !/^src\/features\/[^/]+\/types\/[^/]+\.ts$/.test(path)
    ? [`${path}: ${names.join(", ")}`]
    : [];
}

describe("feature responsibility folders", () => {
  const features = featureInventory("src/features");
  const files = features.flatMap(({ files }) => files);

  it("does not restore flat contract/server entries or compatibility barrels", async () => {
    expect(features.length).toBeGreaterThan(0);
    for (const { name } of features)
      for (const entry of [
        "types.ts",
        "schema.ts",
        "server.ts",
        "schema",
        "server.test.ts",
        "server.integration.test.ts",
        "rules.ts",
        "rules.test.ts",
        "schema.test.ts",
      ])
        expect(existsSync(`src/features/${name}/${entry}`)).toBe(false);
    const contracts = files.filter((path) =>
      /\/(?:types|schemas|rules)\/[^/]+\.ts$/.test(path),
    );
    expect(contracts.length).toBeGreaterThan(0);
    expect(
      contracts.filter((path) => path.includes("/schemas/")).length,
    ).toBeGreaterThan(0);
    expect(
      contracts.filter((path) => path.includes("/rules/")).length,
    ).toBeGreaterThan(0);
    expect(contracts.filter((path) => path.endsWith("/index.ts"))).toEqual([]);
    expect(
      (
        await Promise.all(
          contracts.map(async (path) =>
            (await sourceFile(path)).statements
              .filter(
                (node) => ts.isExportDeclaration(node) && node.moduleSpecifier,
              )
              .map(() => path),
          ),
        )
      ).flat(),
    ).toEqual([]);

    const featureUi = files.filter((path) => {
      if (path.startsWith("src/features/comment/notifications/")) return false;
      if (
        /\/[^/]+\/(?:admin|public)\//.test(path) ||
        (path.endsWith(".tsx") && !path.includes("/notifications/"))
      )
        return true;
      return (
        /^\s*["']use client["']/m.test(readFileSync(path, "utf8")) ||
        /from\s+["'](?:react|next\/navigation|@tanstack\/react-query|@trpc\/react-query|@\/lib\/trpc\/client(?:\/trpc)?)["']/.test(
          readFileSync(path, "utf8"),
        )
      );
    });
    expect(featureUi).toEqual([]);
  });

  it("keeps every feature enum in its own types file", async () => {
    expect(
      (
        await Promise.all(
          files.map(async (path) => enumNames(await sourceFile(path))),
        )
      ).flat().length,
    ).toBeGreaterThan(0);
    expect(
      (
        await Promise.all(
          files.map(async (path) =>
            enumViolations(path, await sourceFile(path)),
          ),
        )
      ).flat(),
    ).toEqual([]);
  });

  it("rejects enums hidden in UI files or combined in one types file", async () => {
    const parse = async (text: string) =>
      await parseSourceFile("fixture.ts", text);
    const one = await parse('export enum State { READY = "READY" }');
    expect(
      enumViolations("src/features/future/types/future.state.ts", one),
    ).toEqual([]);
    expect(
      enumViolations("src/features/future/admin/options.ts", one),
    ).toHaveLength(1);
    expect(
      enumViolations(
        "src/features/future/types/enums.ts",
        await parse("enum A { X } enum B { Y }"),
      ),
    ).toHaveLength(1);
  });
});
