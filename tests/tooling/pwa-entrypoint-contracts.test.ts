// @vitest-environment node

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("web app manifest", () => {
  it("loads public settings at request time", async () => {
    const source = await readFile(
      join(
        process.cwd(),
        "src/app/(blog)/[locale]/manifest.webmanifest/route.ts",
      ),
      "utf8",
    );

    expect(source).toContain("await connection()");
    expect(source).toContain(
      'import { createServerClient } from "@/app/trpc/server"',
    );
    expect(source).toContain("await trpc.setting.index()");
  });
});

describe("PWA 离线可靠性", () => {
  it("从博客路由组构建唯一 worker，保持公开输出路径", async () => {
    const source = await readFile(
      join(process.cwd(), "scripts/build-serwist.ts"),
      "utf8",
    );
    expect(source).toContain('entrypoints: ["src/app/(blog)/pwa/sw.ts"]');
    expect(source).toContain('resolve("public/serwist/sw.js")');
  });

  it("显式预缓存与导航 fallback 共用离线语言配置", async () => {
    const buildSource = await readFile(
      join(process.cwd(), "scripts/build-serwist.ts"),
      "utf8",
    );
    const workerSource = await readFile(
      join(process.cwd(), "src/app/(blog)/pwa/sw.ts"),
      "utf8",
    );
    const providerSource = await readFile(
      join(process.cwd(), "src/app/(blog)/BlogProviders.tsx"),
      "utf8",
    );

    expect(buildSource).toContain("injectManifest");
    expect(buildSource).toContain("Object.values(offlinePrecacheUrls)");
    expect(workerSource).toContain('from "@/lib/pwa/precache-config"');
    expect(workerSource).toContain("offlinePrecacheUrlForPath");
    expect(providerSource).toContain(
      'register("/serwist/sw.js", { scope: "/" })',
    );
  });

  it("public 不得保留旧 Service Worker 与 Workbox 资产", async () => {
    const legacyAssets = (await readdir(join(process.cwd(), "public"))).filter(
      (entry) =>
        entry === "sw.js" ||
        entry === "sw.js.map" ||
        entry.startsWith("workbox-"),
    );

    expect(legacyAssets).toEqual([]);
  });
});
