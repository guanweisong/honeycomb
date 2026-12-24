// @vitest-environment node

import { filterAsync } from "@tests/helpers/typescript-source";
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import * as ts from "typescript/ast";
import { parseSourceFile } from "@tests/helpers/typescript-source";
import { sourceFiles } from "@tests/helpers/source-files";
import { isDisplayContract } from "@tests/helpers/feature-inventory";
import {
  isContractForbidden,
  localModulePath,
  moduleDependencies,
  runtimeDependencyViolations,
  resolveSourceModule,
} from "@tests/helpers/architecture-imports";

async function libraryImportViolations(path: string, source: string) {
  return (await moduleDependencies(source, path)).flatMap(
    ({ specifier, typeOnly }) => {
      const target = localModulePath(path, specifier);
      if (!target) return [];
      if (target.startsWith("src/app/")) {
        return typeOnly &&
          path.startsWith("src/lib/trpc/") &&
          target === "src/app/trpc/router"
          ? []
          : [`${path} -> ${specifier}`];
      }
      if (target.startsWith("src/components/"))
        return [`${path} -> ${specifier}`];
      if (!target.startsWith("src/features/")) return [];
      // Only technical identity/persistence bindings need feature-owned data.
      const dataConsumer = /^src\/lib\/(?:auth|db|trpc)\//.test(path);
      const implementation =
        /\/(?:server|admin|public|components|notifications|presentation)(?:\/|$)|(?:\/|\.)router$/.test(
          target,
        );
      return dataConsumer && !implementation && !isDisplayContract(target)
        ? []
        : [`${path} -> ${specifier}`];
    },
  );
}

async function rawObservabilitySinkImports(path: string, source: string) {
  if (path.startsWith("src/lib/observability/")) return [];
  return (await moduleDependencies(source, path)).flatMap(
    ({ specifier, typeOnly }) => {
      const target = localModulePath(path, specifier);
      return !typeOnly && target?.startsWith("src/lib/observability/adapters/")
        ? [`${path} -> ${specifier}`]
        : [];
    },
  );
}

/** Comments are trivia; only top-level directive-prologue strings define clients. */
async function isClientEntry(source: string) {
  const file = await parseSourceFile("entry.tsx", source, ts.ScriptKind.TSX);
  for (const statement of file.statements) {
    if (
      !ts.isExpressionStatement(statement) ||
      !ts.isStringLiteral(statement.expression)
    )
      return false;
    if (statement.expression.text === "use client") return true;
  }
  return false;
}

async function isBrowserEntry(path: string, source: string) {
  return (
    path === "src/instrumentation-client.ts" || (await isClientEntry(source))
  );
}

async function isBrowserForbidden(path: string, source: string) {
  return (
    /import\s*["']server-only["']/.test(source) ||
    /^src\/lib\/(?:db|storage|rate-limit)\//.test(path) ||
    /^src\/app\/trpc\//.test(path) ||
    /\/(?:server|notifications)(?:\/|\.tsx?$)/.test(path) ||
    (await moduleDependencies(source, path)).some(
      ({ specifier, typeOnly }) =>
        !typeOnly &&
        (/^(?:node:|bun:|@libsql\/|@aws-sdk\/|@sentry\/node|next\/(?:headers|cache|server)$|resend$|better-auth$)/.test(
          specifier,
        ) ||
          builtinModules.includes(specifier)),
    )
  );
}

describe("technical library and browser dependency boundaries", () => {
  it("keeps raw telemetry sinks internal to the public sanitized facades", async () => {
    const unsafe =
      'export { createConsoleLogSink } from "@/lib/observability/adapters/console";';
    expect(
      await rawObservabilitySinkImports(
        "src/features/example/server/log.ts",
        unsafe,
      ),
    ).toHaveLength(1);
    expect(
      await rawObservabilitySinkImports(
        "src/lib/observability/server/registry.ts",
        unsafe,
      ),
    ).toEqual([]);
    expect(
      await rawObservabilitySinkImports(
        "src/features/example/server/log.ts",
        'import { getLogger } from "@/lib/observability/server";',
      ),
    ).toEqual([]);
    expect(
      (
        await Promise.all(
          sourceFiles("src").map(
            async (path) =>
              await rawObservabilitySinkImports(
                path,
                readFileSync(path, "utf8"),
              ),
          ),
        )
      ).flat(),
    ).toEqual([]);
  });

  it.each([
    ['"use client"; export const View = () => null;', true],
    ['// License header\n"use client"; export const View = () => null;', true],
    [
      '/* License header */\n"use client"; export const View = () => null;',
      true,
    ],
    [
      '"use strict"; /* comment */ "use client"; export const View = () => null;',
      true,
    ],
    ['const value = 1; "use client";', false],
    ['import "./dependency"; "use client";', false],
    ['function nested() { "use client"; }', false],
    ['// "use client"\nexport const View = () => null;', false],
    ['"use client" + " suffix";', false],
  ])("recognizes client directive prologues: %s", async (source, expected) => {
    expect(await isClientEntry(source)).toBe(expected);
  });

  it("discovers framework browser instrumentation without a client directive", async () => {
    const source = 'import "node:fs";';
    const entries = await filterAsync(
      [
        "src/instrumentation-client.ts",
        "src/instrumentation.ts",
        "src/features/example/instrumentation-client.ts",
      ],
      async (path) => await isBrowserEntry(path, source),
    );
    expect(entries).toEqual(["src/instrumentation-client.ts"]);
    expect(
      await filterAsync(
        entries,
        async (path) => await isBrowserForbidden(path, source),
      ),
    ).toEqual(["src/instrumentation-client.ts"]);
  });

  it("recognizes static, type-only, re-export, dynamic and require dependencies", async () => {
    expect(
      await moduleDependencies(
        [
          'import type { Router } from "@/app/trpc/router";',
          'import { type User } from "@/features/user/types/user.current";',
          'import { type User, save } from "./mixed";',
          'export type { Input } from "./types";',
          'export { execute } from "./server";',
          'const lazy = import("./lazy");',
          'const native = require("node:fs");',
          'import sqlite = require("@libsql/client");',
          "const templated = import(`./templated`);",
        ].join("\n"),
      ),
    ).toEqual([
      { specifier: "@/app/trpc/router", typeOnly: true },
      { specifier: "@/features/user/types/user.current", typeOnly: true },
      { specifier: "./mixed", typeOnly: false },
      { specifier: "./types", typeOnly: true },
      { specifier: "./server", typeOnly: false },
      { specifier: "./lazy", typeOnly: false },
      { specifier: "node:fs", typeOnly: false },
      { specifier: "@libsql/client", typeOnly: false },
      { specifier: "./templated", typeOnly: false },
    ]);
  });

  it("detects business runtime imports even when hidden behind relative paths or re-exports", async () => {
    expect(
      await libraryImportViolations(
        "src/lib/auth/hooks.ts",
        [
          'export { recordLogin } from "../../features/user/server/history";',
          'const operation = import("@/features/user/server/operation");',
          'import type { Operation } from "@/features/user/server/operation";',
        ].join("\n"),
      ),
    ).toHaveLength(3);
    expect(
      await libraryImportViolations(
        "src/lib/auth/hooks.ts",
        'export { save } from "@/features/user/server";',
      ),
    ).toHaveLength(1);
    expect(
      await libraryImportViolations(
        "src/lib/trpc/client/trpc.ts",
        'export { appRouter } from "../../../app/trpc/router";',
      ),
    ).toHaveLength(1);
    expect(
      await libraryImportViolations(
        "src/lib/trpc/client/trpc.ts",
        'import { appRouter } from "@/app/trpc/router";',
      ),
    ).toHaveLength(1);
    expect(
      await libraryImportViolations(
        "src/lib/trpc/client/trpc.ts",
        'import type { AppRouter } from "@/app/trpc/router";',
      ),
    ).toEqual([]);
    expect(
      await libraryImportViolations(
        "src/lib/db/schema/auth.ts",
        'import { UserStatus } from "@/features/user/types/user.status";',
      ),
    ).toEqual([]);
  });

  it("rejects display enums in persistence and identity bindings", async () => {
    for (const path of [
      "src/lib/db/schema/post.ts",
      "src/lib/auth/hooks.ts",
      "src/lib/trpc/context.ts",
    ])
      expect(
        await libraryImportViolations(
          path,
          'import { PostStatusName } from "@/features/post/types/post.status-name";',
        ),
      ).toHaveLength(1);
    expect(
      await libraryImportViolations(
        "src/lib/db/schema/post.ts",
        'export { Align } from "../../../features/post/types/post-info.align";',
      ),
    ).toHaveLength(1);
  });

  it.each(["fs", "path", "drizzle-orm"])(
    "rejects %s in ordinary feature helpers admitted by the library import rule",
    async (specifier) => {
      expect(
        await libraryImportViolations(
          "src/lib/auth/hooks.ts",
          'import { value } from "@/features/example/helper";',
        ),
      ).toEqual([]);
      expect(
        await isContractForbidden(
          "src/features/example/helper.ts",
          `import "${specifier}";`,
        ),
      ).toBe(true);
      expect(
        await isContractForbidden(
          "src/features/example/helper.ts",
          `import type { Value } from "${specifier}";`,
        ),
      ).toBe(false);
    },
  );

  it("keeps lib technical and prevents runtime app/feature orchestration", async () => {
    expect(
      (
        await Promise.all(
          sourceFiles("src/lib").map(
            async (path) =>
              await libraryImportViolations(path, readFileSync(path, "utf8")),
          ),
        )
      ).flat(),
    ).toEqual([]);
  });

  it("keeps feature-owned data consumed by lib transitively pure", async () => {
    const contracts = new Set(
      (
        await Promise.all(
          sourceFiles("src/lib").map(async (path) =>
            (
              await moduleDependencies(readFileSync(path, "utf8"), path)
            ).flatMap(({ specifier, typeOnly }) => {
              if (typeOnly) return [];
              const target = resolveSourceModule(path, specifier);
              return target?.startsWith("src/features/") ? [target] : [];
            }),
          ),
        )
      ).flat(),
    );
    expect(contracts.size).toBeGreaterThan(5);
    const violations = (
      await Promise.all(
        [...contracts].map(async (path) => [
          ...((await isContractForbidden(path, readFileSync(path, "utf8")))
            ? [path]
            : []),
          ...(await runtimeDependencyViolations(path, isContractForbidden)),
        ]),
      )
    ).flat();
    expect(violations).toEqual([]);
  });

  it("puts root tRPC composition and server callers in app, not lib", () => {
    for (const path of ["src/app/trpc/router.ts", "src/app/trpc/server.ts"])
      expect(existsSync(path), path).toBe(true);
    for (const path of [
      "src/lib/trpc/router.ts",
      "src/lib/trpc/server.ts",
      "src/lib/trpc/api",
      "src/lib/trpc/schemas",
      "src/packages",
    ])
      expect(existsSync(path), path).toBe(false);
  });

  it("keeps generic components free of business ownership and app composition", async () => {
    const violations = (
      await Promise.all(
        sourceFiles("src/components").map(async (path) =>
          (await moduleDependencies(readFileSync(path, "utf8"), path)).flatMap(
            ({ specifier }) => {
              const target = localModulePath(path, specifier);
              return target && /^src\/(?:features|app)\//.test(target)
                ? [`${path} -> ${specifier}`]
                : [];
            },
          ),
        ),
      )
    ).flat();
    expect(violations).toEqual([]);
    expect(existsSync("src/app/admin/(dashboard)/post/category")).toBe(true);
    expect(existsSync("src/app/admin/(dashboard)/components/PhotoPicker")).toBe(
      true,
    );
    expect(
      existsSync("src/app/admin/(dashboard)/components/EditorMediaProvider"),
    ).toBe(true);
  });

  it("protects every client entry from transitive server, database, SDK and Node imports", async () => {
    const clients = await filterAsync(
      sourceFiles("src"),
      async (path) => await isBrowserEntry(path, readFileSync(path, "utf8")),
    );
    expect(clients.length).toBeGreaterThan(50);
    expect(clients).toContain("src/instrumentation-client.ts");
    expect(clients).toContain("src/lib/auth/client.ts");
    const violations = (
      await Promise.all(
        clients.map(async (path) => {
          const source = readFileSync(path, "utf8");
          return [
            ...((await isBrowserForbidden(path, source)) ? [path] : []),
            ...(await runtimeDependencyViolations(path, isBrowserForbidden)),
          ];
        }),
      )
    ).flat();
    expect(violations).toEqual([]);
    // Traverses every client entry and its full runtime graph. The complete V8
    // coverage run takes ~5.6s with concurrent workers, so allow instrumentation
    // overhead without excluding modules or weakening the dependency assertions.
  }, 15_000);

  it("keeps the browser auth singleton in lib without a legacy root outlet", async () => {
    expect(existsSync("src/lib/auth/client.ts")).toBe(true);
    expect(existsSync("src/auth-client.ts")).toBe(false);
    expect(
      await isClientEntry(readFileSync("src/lib/auth/client.ts", "utf8")),
    ).toBe(true);
  });

  it("keeps shared admin tools, configuration, drafts and individual UI enums in app", async () => {
    for (const path of [
      "src/app/admin/(dashboard)/lib/action-state.ts",
      "src/app/admin/(dashboard)/config/query-options.ts",
      "src/app/admin/(dashboard)/config/enable-status-options.ts",
      "src/app/admin/(dashboard)/draft/use-local-draft.ts",
      "src/app/admin/(dashboard)/components/LocalDraftPrompt.tsx",
      "src/app/admin/(dashboard)/types/modal-type.ts",
      "src/app/admin/(dashboard)/types/modal-type-name.ts",
      "src/app/admin/(dashboard)/types/enable-status-name.ts",
    ])
      expect(existsSync(path)).toBe(true);
    for (const path of [
      "action-state.ts",
      "query-options.ts",
      "enable-status-options.ts",
      "modal-type.ts",
      "local-draft.tsx",
    ])
      expect(existsSync(`src/components/admin/${path}`)).toBe(false);
    for (const path of sourceFiles("src/app/admin/(dashboard)/types")) {
      const file = await parseSourceFile(path, readFileSync(path, "utf8"));
      const enums = file.statements.filter(ts.isEnumDeclaration);
      if (enums.length) {
        expect(path.startsWith("src/app/admin/(dashboard)/types/")).toBe(true);
        expect(enums).toHaveLength(1);
      }
    }
  });

  it("keeps the shared observability request context transitively Edge-safe", async () => {
    const path = "src/lib/observability/server/request-context.ts";
    const hasNodeDependency = async (_path: string, source: string) =>
      (await moduleDependencies(source, _path)).some(
        ({ specifier, typeOnly }) =>
          !typeOnly &&
          (specifier.startsWith("node:") ||
            builtinModules.includes(specifier) ||
            /node-request-context|@libsql\/|@aws-sdk\//.test(specifier)),
      );
    expect(await hasNodeDependency(path, readFileSync(path, "utf8"))).toBe(
      false,
    );
    expect(await runtimeDependencyViolations(path, hasNodeDependency)).toEqual(
      [],
    );
  });

  it("keeps client IP parsing free of environment and rate-limit dependencies", () => {
    expect(readFileSync("src/lib/http/client-ip.ts", "utf8")).not.toMatch(
      /@\/env|upstash|rate-limit|server-only/,
    );
  });
});
