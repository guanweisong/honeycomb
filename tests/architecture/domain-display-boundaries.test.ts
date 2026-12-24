// @vitest-environment node

import * as ts from "typescript/ast";
import { parseSourceFile } from "@tests/helpers/typescript-source";
import { describe, expect, it } from "vitest";
import { sourceFile, sourceFiles } from "@tests/helpers/source-files";
import {
  isAuthoritativeContract,
  isDisplayContract,
} from "@tests/helpers/feature-inventory";
import {
  localModulePath,
  moduleDependencies,
} from "@tests/helpers/architecture-imports";

function displayExports(source: ts.SourceFile): string[] {
  return source.statements.flatMap((statement) => {
    if (ts.isExportDeclaration(statement)) {
      return statement.exportClause && ts.isNamedExports(statement.exportClause)
        ? statement.exportClause.elements
            .map((element) => element.name.text)
            .filter((name) => /(?:Name|Options)$/.test(name))
        : [];
    }
    if (
      !ts.canHaveModifiers(statement) ||
      !statement
        .getModifiers()
        ?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    )
      return [];
    const names = ts.isEnumDeclaration(statement)
      ? [statement.name.text]
      : ts.isVariableStatement(statement)
        ? statement.declarationList.declarations.flatMap((declaration) =>
            ts.isIdentifier(declaration.name) ? [declaration.name.text] : [],
          )
        : [];
    return names.filter((name) => /(?:Name|Options)$/.test(name));
  });
}

const featureCatalogs = () =>
  sourceFiles("src/features").filter(
    (path) =>
      (isAuthoritativeContract(path) && !isDisplayContract(path)) ||
      /\/rules\/[^/]+\.ts$/.test(path),
  );

async function presentationImports(path: string, source: string) {
  return (await moduleDependencies(source, path)).flatMap(({ specifier }) => {
    const target = localModulePath(path, specifier);
    return target &&
      (/^src\/components\//.test(target) ||
        /\/(?:admin|public|presentation)\//.test(target) ||
        isDisplayContract(target))
      ? [`${path} -> ${specifier}`]
      : [];
  });
}

describe("feature catalog and display boundaries", () => {
  it("recognizes display declarations and named re-exports", async () => {
    const source = await parseSourceFile(
      "catalog.ts",
      [
        'export enum PostStatusName { DRAFT = "草稿" }',
        "export const postStatusOptions = [];",
        'export { MenuTypeName } from "./menu";',
        'export enum PostStatus { DRAFT = "DRAFT" }',
      ].join("\n"),
    );
    expect(displayExports(source)).toEqual([
      "PostStatusName",
      "postStatusOptions",
      "MenuTypeName",
    ]);
  });

  it("keeps display options out of reusable business catalogs and rules", async () => {
    const files = featureCatalogs();
    expect(files.length).toBeGreaterThan(10);
    expect(
      files.filter((path) => path.includes("/rules/")).length,
    ).toBeGreaterThan(0);
    expect(
      (
        await Promise.all(
          files.map(async (path) =>
            displayExports(await sourceFile(path)).map(
              (name) => `${path}: ${name}`,
            ),
          ),
        )
      ).flat(),
    ).toEqual([]);
  });

  it("prevents business contracts and operations from depending on presentation", async () => {
    const catalogs = featureCatalogs();
    const files = sourceFiles("src/features").filter(
      (path) =>
        catalogs.includes(path) ||
        /\/(?:server|notifications)\//.test(path) ||
        /^src\/features\/[^/]+\/[^/]+\.ts$/.test(path),
    );
    expect(files.length).toBeGreaterThan(catalogs.length);
    expect(
      (
        await Promise.all(
          files.map(
            async (path) =>
              await presentationImports(path, (await sourceFile(path)).text),
          ),
        )
      ).flat(),
    ).toEqual([]);
  });

  it("rejects display enum dependencies from concrete server paths and re-exports", async () => {
    const path = "src/features/post/server/post-commands.ts";
    expect(
      await presentationImports(
        path,
        'import { PostStatusName } from "../types/post.status-name";',
      ),
    ).toHaveLength(1);
    expect(
      await presentationImports(
        path,
        'export { Align } from "../types/post-info.align.ts";',
      ),
    ).toHaveLength(1);
    expect(
      await presentationImports(
        path,
        'import { PageStatusName } from "@/features/page/types/page.status-name.ts";',
      ),
    ).toHaveLength(1);
    expect(
      await presentationImports(
        path,
        'import { PostStatus } from "../types/post.status";',
      ),
    ).toEqual([]);
  });
});
