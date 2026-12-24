import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import * as ts from "typescript/ast";
import { parseSourceFile } from "@tests/helpers/typescript-source";

export interface SourceFileOptions {
  exclude?: (path: string) => boolean;
  includeTests?: boolean;
}

/** Parses a TypeScript source file from disk for structural assertions. */
export async function sourceFile(path: string): Promise<ts.SourceFile> {
  return await parseSourceFile(path, readFileSync(path, "utf8"));
}

/** Stable filesystem enumeration; do not follow directory symlinks. */
export function filesInDirectory(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? filesInDirectory(path) : [path];
    })
    .sort();
}

/** Recursively returns TypeScript source files in a stable order. */
export function sourceFiles(
  directory: string,
  { exclude = () => false, includeTests = false }: SourceFileOptions = {},
): string[] {
  return filesInDirectory(directory).filter(
    (path) =>
      /\.tsx?$/.test(path) &&
      (includeTests || !/\.test\.(ts|tsx)$/.test(path)) &&
      !exclude(path),
  );
}
