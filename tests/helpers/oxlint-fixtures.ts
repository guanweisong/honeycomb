import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

/** Run the actual repository lint policy against disposable files at their real relative paths. */
export function lintFixtures(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "honeycomb-oxlint-"));
  try {
    copyFileSync(".oxlintrc.json", join(root, ".oxlintrc.json"));
    copyFileSync("tsconfig.json", join(root, "tsconfig.json"));
    symlinkSync(
      resolve("node_modules"),
      join(root, "node_modules"),
      "junction",
    );
    for (const [path, source] of Object.entries(files)) {
      const target = join(root, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, source);
    }
    const result = spawnSync(
      "bun",
      [
        "run",
        "--bun",
        resolve("node_modules/oxlint/bin/oxlint"),
        "--type-aware",
        "-f",
        "json",
        ...Object.keys(files),
      ],
      {
        cwd: root,
        encoding: "utf8",
        timeout: 25_000,
      },
    );
    if (result.error || (result.status !== 0 && result.status !== 1)) {
      throw new Error(
        `Oxlint fixture failed: ${result.error ?? result.stderr}`,
      );
    }
    const output = JSON.parse(result.stdout) as {
      diagnostics: { filename: string; code: string; severity: string }[];
      number_of_files: number;
    };
    if (output.number_of_files !== Object.keys(files).length) {
      throw new Error("Oxlint skipped a required policy fixture");
    }
    return output.diagnostics;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
