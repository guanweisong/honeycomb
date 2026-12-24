// @vitest-environment node

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import * as ts from "typescript/ast";
import { parseSourceFile } from "@tests/helpers/typescript-source";
import { describe, expect, it, vi } from "vitest";
import { requireDefined } from "@tests/helpers/require-defined";
import {
  moduleDependencies,
  runtimeDependencyViolations,
} from "@tests/helpers/architecture-imports";

vi.mock("@tests/helpers/typescript-source", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@tests/helpers/typescript-source")>();
  return { ...actual, parseSourceFile: vi.fn(actual.parseSourceFile) };
});

describe("dependency scan reuse", () => {
  it("parses unchanged source once without sharing mutable results", async () => {
    const source = 'import { value } from "./shared";';
    const parses = vi.mocked(parseSourceFile);
    parses.mockClear();
    const first = await moduleDependencies(source, "reuse.ts");
    expect(first).toEqual([{ specifier: "./shared", typeOnly: false }]);
    requireDefined(first[0]).specifier = "./mutated";
    first.push({ specifier: "./extra", typeOnly: true });
    expect(await moduleDependencies(source, "reuse.ts")).toEqual([
      { specifier: "./shared", typeOnly: false },
    ]);
    expect(parses).toHaveBeenCalledTimes(1);
  });

  it("reparses changes at the same path and retains import order and kinds", async () => {
    expect(
      await moduleDependencies('import "./before";', "changed.ts"),
    ).toEqual([{ specifier: "./before", typeOnly: false }]);
    expect(
      await moduleDependencies(
        [
          'import type { T } from "./types";',
          'export { value } from "./after";',
          'const lazy = import("./dynamic");',
          'const native = require("node:fs");',
        ].join("\n"),
        "changed.ts",
      ),
    ).toEqual([
      { specifier: "./types", typeOnly: true },
      { specifier: "./after", typeOnly: false },
      { specifier: "./dynamic", typeOnly: false },
      { specifier: "node:fs", typeOnly: false },
    ]);
  });

  it("does not reuse a parse across different file kinds", async () => {
    const source = "const view = <View />;";
    const parses = vi.mocked(parseSourceFile);
    parses.mockClear();
    await moduleDependencies(source, "kind.ts");
    await moduleDependencies(source, "kind.tsx");
    expect(parses).toHaveBeenCalledTimes(2);
    expect(parses.mock.calls.map((call) => call[2])).toEqual([
      ts.ScriptKind.TS,
      ts.ScriptKind.TSX,
    ]);
  });

  it("evicts old parses rather than retaining every fixture forever", async () => {
    const source = 'import "./bounded";';
    await moduleDependencies(source, "evicted.ts");
    for (let index = 0; index < 1024; index++)
      await moduleDependencies(source, `bounded-${index}.ts`);
    const parses = vi.mocked(parseSourceFile);
    parses.mockClear();
    expect(await moduleDependencies(source, "evicted.ts")).toEqual([
      { specifier: "./bounded", typeOnly: false },
    ]);
    expect(parses).toHaveBeenCalledTimes(1);
  });

  it("observes dependency edits and deleted files between graph scans", async () => {
    const directory = mkdtempSync(join(tmpdir(), "honeycomb-dependency-scan-"));
    try {
      const entry = join(directory, "entry.ts");
      const dependency = join(directory, "dependency.ts");
      writeFileSync(entry, 'import "./dependency";');
      writeFileSync(dependency, 'import "safe:ok";');
      const forbidden = async (path: string, source: string) =>
        (await moduleDependencies(source, path)).some(
          ({ specifier }) => specifier === "node:fs",
        );
      expect(await runtimeDependencyViolations(entry, forbidden)).toEqual([]);
      // Same-size edits must invalidate even when timestamp precision is coarse.
      writeFileSync(dependency, 'import "node:fs";');
      expect(await runtimeDependencyViolations(entry, forbidden)).toEqual([
        `${entry} -> ${relative(process.cwd(), dependency)}`,
      ]);
      rmSync(dependency);
      expect(await runtimeDependencyViolations(entry, forbidden)).toEqual([]);
    } finally {
      rmSync(directory, { recursive: true });
    }
  });
});
