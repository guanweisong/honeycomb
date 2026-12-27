// @vitest-environment node

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { runTestProcess } from "@tests/helpers/run-test-process";
import { parse } from "@tests/helpers/parse-yaml";
import { z } from "zod";

import { describe, expect, it } from "vitest";

const workflow = readFileSync(
  resolve(process.cwd(), ".github/workflows/quality.yml"),
  "utf8",
);
const fullWorkflow = readFileSync(
  resolve(process.cwd(), ".github/workflows/quality-full.yml"),
  "utf8",
);
const setupAction = readFileSync(
  ".github/actions/setup-honeycomb/action.yml",
  "utf8",
);
const fixtureHelper = readFileSync("scripts/ci-fixture-lifecycle.sh", "utf8");
const localTmpDirHelper = readFileSync(
  "scripts/configure-local-tmpdir.sh",
  "utf8",
);
const preCommitHook = readFileSync(".husky/pre-commit", "utf8");
const verifyPrScript = readFileSync("scripts/verify-pr.sh", "utf8");
const packageJson = JSON.parse(
  readFileSync(resolve(process.cwd(), "package.json"), "utf8"),
) as {
  packageManager: string;
  scripts: Record<string, string>;
  devDependencies: Record<string, string>;
};
const vercelJson = JSON.parse(
  readFileSync(resolve(process.cwd(), "vercel.json"), "utf8"),
) as { bunVersion?: string; installCommand: string };

const jobSchema = z.object({
  "runs-on": z.string(),
  needs: z.array(z.string()).optional(),
  if: z.string().optional(),
  "continue-on-error": z.boolean().optional(),
  env: z.record(z.string(), z.string()).optional(),
  steps: z.array(
    z.object({
      run: z.string().optional(),
      uses: z.string().optional(),
      if: z.string().optional(),
      "continue-on-error": z.boolean().optional(),
      env: z.record(z.string(), z.string()).optional(),
    }),
  ),
});
const ci = z
  .object({ jobs: z.record(z.string(), jobSchema) })
  .parse(parse(workflow));
const fullCi = z
  .object({ jobs: z.record(z.string(), jobSchema) })
  .parse(parse(fullWorkflow));
const commandsFor = (job: z.infer<typeof jobSchema>) =>
  job.steps.flatMap((step) =>
    step.run
      ? step.run
          .trim()
          .split("\n")
          .map((line) =>
            line
              .trim()
              .replace(/^phase "[^"]+" (?:env )?/, "")
              .replace(/\s+\|\|\s+exit \$\?$/, ""),
          )
      : [],
  );

describe("quality workflow", () => {
  it("classifies dependency, environment, stylesheet and test configuration changes by actual Git path", () => {
    const directory = mkdtempSync(join(tmpdir(), "honeycomb-risk-classifier-"));
    const classifier = resolve("scripts/classify-quality-changes.sh");
    const output = join(directory, "classification");
    const git = (...args: string[]) =>
      execFileSync(
        "git",
        ["-c", "user.name=Test", "-c", "user.email=test@example.test", ...args],
        {
          cwd: directory,
          encoding: "utf8",
        },
      ).trim();
    const classify = (base: string) => {
      writeFileSync(output, "");
      execFileSync("bash", [classifier, base, "HEAD"], {
        cwd: directory,
        env: { ...process.env, GITHUB_OUTPUT: output },
      });
      return readFileSync(output, "utf8").trim();
    };
    try {
      git("init", "-q");
      git("config", "diff.renames", "true");
      git("commit", "-q", "--allow-empty", "-m", "baseline");
      const cases = [
        ["src/env/schema.ts", true, true],
        ["src/app/(blog)/app.css", true, true],
        ["src/app/styles/globals.css", true, true],
        ["src/app/admin/globals.css", true, true],
        ["src/lib/http/client-ip.server.ts", true, true],
        ["scripts/build-serwist.ts", true, true],
        ["package.json", true, true],
        ["bun.lock", true, true],
        ["bunfig.toml", true, true],
        ["postcss.config.js", true, true],
        ["vitest-test-groups.mts", true, true],
        ["tsconfig.json", true, true],
        ["src/components/DataTable/index.tsx", false, true],
        ["docs/example.md", false, false],
        ["src/app/api/route.ts", true, true],
      ] as const;
      const actual = cases.map(([file]) => {
        const base = git("rev-parse", "HEAD");
        const target = join(directory, file);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, file);
        git("add", file);
        git("commit", "-q", "-m", file);
        return [file, classify(base)];
      });
      const base = git("rev-parse", "HEAD");
      git("mv", "src/app/api/route.ts", "docs/route.ts");
      git("commit", "-q", "-m", "move high-risk file to documentation");
      expect(git("diff", "--name-status", "-M", base, "HEAD")).toBe(
        "R100\tsrc/app/api/route.ts\tdocs/route.ts",
      );
      actual.push(["rename to docs", classify(base)]);
      expect(actual).toEqual([
        ...cases.map(([file, highRisk, hasTestTargets]) => [
          file,
          `high_risk=${highRisk}\nhas_test_targets=${hasTestTargets}`,
        ]),
        ["rename to docs", "high_risk=true\nhas_test_targets=true"],
      ]);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("uses the repository Bun version and lockfile installation", () => {
    expect(packageJson.packageManager).toMatch(/^bun@\d+\.\d+\.\d+$/);
    expect(workflow).toContain("bun-version-file: package.json");
    expect(setupAction).toContain("bun-version-file: package.json");
    expect(setupAction).toContain("${{ steps.bun.outputs.bun-version }}");
    expect(setupAction).toContain("bun install --frozen-lockfile");
    for (const job of [
      ...Object.values(ci.jobs),
      ...Object.values(fullCi.jobs),
    ]) {
      if (
        job.steps.some((step) => step.uses?.startsWith("actions/checkout@")) &&
        !commandsFor(job).some((command) => command.includes("quality:spec"))
      ) {
        expect(
          job.steps.some(
            (step) => step.uses === "./.github/actions/setup-honeycomb",
          ),
        ).toBe(true);
      }
    }
  });

  it("restores only the exact Bun dependency cache and installs only the CI browser", () => {
    const action = z
      .object({
        runs: z.object({
          steps: z.array(
            z.object({
              with: z.record(z.string(), z.string()).optional(),
            }),
          ),
        }),
      })
      .parse(parse(setupAction));
    const bunCache = action.runs.steps
      .map((step) => step.with)
      .find((inputs) => inputs?.path === "~/.bun/install/cache");
    expect(bunCache?.key).toBe(
      "bun-v2-${{ runner.os }}-${{ runner.arch }}-${{ steps.bun.outputs.bun-version }}-${{ hashFiles('bun.lock') }}",
    );
    expect(bunCache).not.toHaveProperty("restore-keys");

    for (const job of [
      jobSchema.parse(ci.jobs.high_risk_production_e2e),
      jobSchema.parse(fullCi.jobs.production_e2e),
    ]) {
      expect(
        commandsFor(job).filter((command) =>
          command.startsWith("bunx --bun playwright install"),
        ),
      ).toEqual([
        "bunx --bun playwright install --with-deps --only-shell chromium",
      ]);
    }
  });

  it("exposes the local PR verification command", () => {
    expect(packageJson.scripts["verify:pr"]).toBe("bash scripts/verify-pr.sh");
  });

  it("shares canonical temporary-directory setup across local checks", () => {
    expect(preCommitHook).toContain(". scripts/configure-local-tmpdir.sh");
    expect(verifyPrScript).toContain(
      "source scripts/configure-local-tmpdir.sh",
    );
    expect(localTmpDirHelper).toContain(
      'if [ "$(uname -s)" = "Darwin" ] && [ -d /private/tmp ]; then',
    );
    expect(localTmpDirHelper).toContain("export TMPDIR=/private/tmp");
  });

  it("pins each external action to a full commit SHA", () => {
    const references = [workflow, fullWorkflow, setupAction].flatMap((source) =>
      [...source.matchAll(/uses: (?!\.\/)(\S+)/g)].map((match) => match[1]),
    );
    expect(references.length).toBeGreaterThan(0);
    for (const reference of references)
      expect(reference).toMatch(/@[a-f0-9]{40}$/);
  });

  it("uses Vercel's Bun runtime and frozen lockfile installer", () => {
    expect(vercelJson.installCommand).toBe("bun install --frozen-lockfile");
    expect(vercelJson.bunVersion).toBe("1.4.x");
  });

  it("runs project CLIs with Bun and does not install Node.js", () => {
    expect(packageJson).not.toHaveProperty("engines.node");
    expect(packageJson.scripts.dev).toContain("bun run --bun next dev");
    expect(packageJson.scripts.build).toContain("bun run --bun next build");
    expect(packageJson.scripts.start).toBe("bun run --bun next start");
    expect(packageJson.scripts.lint).toBe(
      "bun run --bun oxlint --type-aware .",
    );
    expect(packageJson.scripts["test:unit:run"]).toBe(
      "bun run --bun vitest run",
    );
    expect(`${workflow}\n${fullWorkflow}`).not.toContain("actions/setup-node");
    expect(`${workflow}\n${fullWorkflow}`).not.toMatch(/node-version:/);
  });

  it("uses Bun native checking and formatting with TS 7 and type-aware Oxlint", () => {
    expect(packageJson.devDependencies.typescript).toMatch(/^7\./);
    expect(packageJson.devDependencies.oxlint).toBeDefined();
    // Oxlint starts the installed TSRS binary for type-aware rules.
    expect(packageJson.devDependencies.tsrs).toMatch(/^7\./);
    expect(packageJson.devDependencies["oxlint-tsgolint"]).toBeUndefined();
    expect(
      packageJson.devDependencies["@typescript/typescript6"],
    ).toBeUndefined();
    expect(packageJson.scripts["check-types"]).toBe(
      "bun run --bun next typegen && bun check --incremental",
    );
    expect(verifyPrScript).toContain("bun --no-env-file check --incremental");
    expect(packageJson.devDependencies.oxfmt).toBeUndefined();
    for (const dependency of [
      "eslint",
      "eslint-config-next",
      "prettier",
      "yaml",
      "tinyglobby",
    ]) {
      expect(packageJson.devDependencies[dependency]).toBeUndefined();
    }
    expect(packageJson.scripts.format).toBe('bun fmt "**/*.{ts,tsx,md,css}"');
    expect(readFileSync("bunfig.toml", "utf8")).toContain("[fmt]");
    expect(verifyPrScript).toContain('phase "Lint" bun --no-env-file run lint');
  });

  it("native incremental checking rejects new source and generated-route errors", async () => {
    const directory = mkdtempSync(join(tmpdir(), "honeycomb-bun-check-"));
    const check = async () =>
      await runTestProcess("bun", ["--no-env-file", "check", "--incremental"], {
        cwd: directory,
        timeout: 10_000,
      });
    try {
      mkdirSync(join(directory, ".next/types"), { recursive: true });
      writeFileSync(
        join(directory, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: { strict: true, noEmit: true },
          include: ["source.ts", ".next/types/**/*.ts"],
        }),
      );
      const valid = 'export const value: string = "ok";\n';
      const invalid = "export const value: string = 42;\n";
      const source = join(directory, "source.ts");
      const route = join(directory, ".next/types/validator.ts");
      writeFileSync(source, valid);
      writeFileSync(route, valid);
      expect((await check()).status).toBe(0);
      writeFileSync(source, invalid);
      writeFileSync(route, invalid);
      const rejected = await check();
      expect(rejected.status).toBe(1);
      expect(rejected.stdout + rejected.stderr).toContain("source.ts");
      expect(rejected.stdout + rejected.stderr).toContain(
        ".next/types/validator.ts",
      );
      expect(rejected.stdout + rejected.stderr).toContain("TS2322");
      writeFileSync(source, valid);
      writeFileSync(route, valid);
      expect((await check()).status).toBe(0);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("native formatting retains generated-file exclusions", async () => {
    const directory = mkdtempSync(join(tmpdir(), "honeycomb-bun-fmt-"));
    try {
      writeFileSync(
        join(directory, "bunfig.toml"),
        readFileSync("bunfig.toml"),
      );
      mkdirSync(join(directory, "public/serwist"), { recursive: true });
      const source = join(directory, "source.ts");
      const generated = join(directory, "public/serwist/sw.ts");
      const unformatted = "export const value= 42;\n";
      writeFileSync(source, unformatted);
      writeFileSync(generated, unformatted);
      const fmt = async (...args: string[]) =>
        await runTestProcess(
          "bun",
          ["--no-env-file", "fmt", ...args, "**/*.ts"],
          {
            cwd: directory,
            timeout: 10_000,
          },
        );
      expect((await fmt("--check")).status).toBe(1);
      expect((await fmt()).status).toBe(0);
      expect(readFileSync(source, "utf8")).toBe("export const value = 42;\n");
      expect(readFileSync(generated, "utf8")).toBe(unformatted);
      expect((await fmt("--check")).status).toBe(0);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("keeps Turbopack analysis finite and writes static diagnostics", () => {
    expect(workflow).toContain("bun run build");
    expect(fullWorkflow).toContain("timeout 10m bun run analyze");
    expect(fullWorkflow).toContain("path: .next/diagnostics/analyze/");
    expect(packageJson.scripts.analyze).toBe(
      "bun run --bun next experimental-analyze --output",
    );
    expect(`${workflow}\n${fullWorkflow}`).not.toMatch(/webpack/i);
  });

  it("keeps all blocking quality and security checks", () => {
    for (const command of [
      "bun run check-types",
      "bun run lint",
      "bun run test:unit:run tests/tooling/quality-workflow.test.ts",
      "bun run test:unit:coverage",
      "bun run test:unit:process",
      "bun run audit:production",
      "bun --no-env-file scripts/seed-e2e.ts",
      "bun run test:e2e:production",
    ]) {
      expect([workflow, fullWorkflow, fixtureHelper].join("\n")).toContain(
        command,
      );
    }
    expect(fixtureHelper).toContain(
      "bun --no-env-file scripts/migrate-database.ts",
    );
    expect(fixtureHelper).not.toContain("bun run db:invariants:audit");
    expect(workflow).not.toContain("bun audit --audit-level=critical");
    expect(`${workflow}\n${fullWorkflow}`).not.toMatch(
      /playwright test\s+tests\/e2e\//,
    );
    expect(fullWorkflow).toContain('cron: "0 18 * * *"');
    expect(fullWorkflow).toContain("workflow_dispatch:");
    expect(workflow).not.toContain("test:unit:coverage");
    expect(workflow).not.toContain("bun run analyze");
    const classifier = readFileSync(
      resolve(process.cwd(), "scripts/classify-quality-changes.sh"),
      "utf8",
    );
    for (const path of [
      "scripts/classify-quality-changes.sh",
      ".github/workflows/quality*.yml",
      "src/app/admin/*",
      "src/features/*/*router.ts",
      "src/proxy.ts",
      "src/lib/http/client-ip.ts",
      "next.config.ts",
      "src/lib/auth/*",
      "src/lib/security/*",
      "src/lib/db/*",
      "src/lib/rate-limit/*",
      "src/features/*/server/*",
      "src/features/media/*",
      "src/lib/storage/*",
      "src/app/*/pwa/*",
      "tests/e2e/*",
    ]) {
      expect(classifier).toContain(path);
    }
    expect(workflow).toContain("needs.specs.outputs.high_risk == 'true'");
    expect(workflow).not.toContain("requires_production_e2e");
  });

  it("retains the complete dependency audit report even on a failing gate", () => {
    expect(workflow).toContain(
      "bun run audit:production --output dependency-audit-report.json",
    );
    const parsed = z
      .object({
        jobs: z.object({
          unit_checks: z.object({
            steps: z.array(
              z.object({
                uses: z.string().optional(),
                if: z.string().optional(),
                with: z
                  .object({
                    name: z.string().optional(),
                    path: z.string().optional(),
                  })
                  .optional(),
              }),
            ),
          }),
        }),
      })
      .parse(parse(workflow));
    expect(parsed.jobs.unit_checks.steps).toContainEqual(
      expect.objectContaining({
        uses: expect.stringMatching(/^actions\/upload-artifact@[a-f0-9]{40}$/),
        if: "always()",
        with: expect.objectContaining({
          name: "production-dependency-audit",
          path: "dependency-audit-report.json",
        }),
      }),
    );
  });

  it("runs the full unit inventory once with coverage and retains process tests", () => {
    const commands = [
      ...Object.values(ci.jobs),
      ...Object.values(fullCi.jobs),
    ].flatMap(commandsFor);

    expect(packageJson.scripts["test:unit:coverage"]).toBe(
      "bun run --bun vitest run --coverage",
    );
    expect(packageJson.scripts["test:unit:process"]).toBe(
      "bun run --bun vitest run --config vitest.process.config.mts",
    );
    expect(
      commands.filter((command) =>
        command.startsWith("bun run test:unit:coverage --shard="),
      ),
    ).toHaveLength(1);
    expect(
      commands.filter((command) => command === "bun run test:unit:process"),
    ).toHaveLength(1);
    expect(commands.join("\n")).toMatch(/bun run test:unit:run\b/);
    expect(commands.join("\n")).not.toMatch(/test:unit:coverage.*--changed/);
  });

  it("runs PR test lanes with isolated databases and keeps production build independent", () => {
    for (const name of [
      "unit_checks",
      "feature_tests",
      "high_risk_unit_tests",
      "high_risk_production_e2e",
      "production_build",
    ]) {
      const job = jobSchema.parse(ci.jobs[name]);
      expect(job, name).toBeDefined();
      expect(job["runs-on"]).toBe("ubuntu-latest");
      if (name === "unit_checks" || name === "production_build") {
        expect(job.needs).toBeUndefined();
        expect(job.if).toBeUndefined();
      } else {
        expect(job.needs).toContain("specs");
        expect(job.if).toBeDefined();
      }
      expect(job["continue-on-error"]).toBeUndefined();
      expect(job.env?.TURSO_URL).toBeUndefined();
      const script = commandsFor(job).join("\n");
      expect(script).toContain("mktemp -d");
      expect(script).toContain("source scripts/ci-fixture-lifecycle.sh");
      expect(script).toMatch(
        /mktemp -d[^\n]*\nsource scripts\/ci-fixture-lifecycle.sh\n(?:initialize_fixture|prepare_fixture)/,
      );
      expect(script).not.toContain("honeycomb-ci.db");
      for (const step of job.steps.filter((step) => step.run)) {
        expect(step.if).toBeUndefined();
        expect(step["continue-on-error"]).toBeUndefined();
      }
    }
    const productionBuild = jobSchema.parse(ci.jobs.production_build);
    expect(commandsFor(productionBuild)).toContain("bun run build");
    expect(commandsFor(productionBuild).join("\n")).not.toMatch(
      /analyze|test:e2e/,
    );
    expect(commandsFor(jobSchema.parse(ci.jobs.unit_checks))).toEqual(
      expect.arrayContaining([
        "bun run check-types",
        "bun run lint",
        "bun run db:migrations:check",
        "seed_fixture",
        "bun run test:unit:process",
        "bun run audit:production --output dependency-audit-report.json",
      ]),
    );
    const withoutWorkflowContract =
      "bun run test:unit:run --exclude=tests/tooling/quality-workflow.test.ts";
    const relatedCommands = commandsFor(jobSchema.parse(ci.jobs.feature_tests));
    expect(relatedCommands).toContain(withoutWorkflowContract);
    expect(relatedCommands).toContain(
      withoutWorkflowContract + ' --changed="$QUALITY_DIFF_BASE_SHA"',
    );
    expect(
      commandsFor(jobSchema.parse(ci.jobs.high_risk_unit_tests)),
    ).toContain(withoutWorkflowContract);
    expect(
      commandsFor(jobSchema.parse(ci.jobs.high_risk_production_e2e)),
    ).toContain("PLAYWRIGHT_PORT=3101 bun run test:e2e:production");
    for (const name of ["unit_coverage", "production_e2e", "bundle_analysis"]) {
      const job = jobSchema.parse(fullCi.jobs[name]);
      const script = commandsFor(job).join("\n");
      expect(job.env?.TURSO_URL).toBeUndefined();
      expect(script).toContain("mktemp -d");
      expect(script).toContain("source scripts/ci-fixture-lifecycle.sh");
      expect(script).toMatch(
        /mktemp -d[^\n]*\nsource scripts\/ci-fixture-lifecycle.sh\nprepare_fixture/,
      );
    }
  });

  it("shards coverage without dropping tests or weakening the merged gate", () => {
    const raw = parse(fullWorkflow) as {
      jobs: Record<string, { strategy?: unknown; steps: unknown[] }>;
    };
    expect(raw.jobs.unit_coverage?.strategy).toEqual({
      "fail-fast": false,
      matrix: { shard: [1, 2] },
    });
    const shard = commandsFor(jobSchema.parse(fullCi.jobs.unit_coverage)).join(
      "\n",
    );
    expect(shard).toContain(
      "bun run test:unit:coverage --shard=${{ matrix.shard }}/2 --reporter=default --reporter=blob",
    );
    expect(shard).not.toMatch(
      /thresholds|coverage\.exclude|no-coverage|passWithNoTests/,
    );
    const merge = jobSchema.parse(fullCi.jobs.coverage_gate);
    expect(merge.needs).toEqual(["unit_coverage"]);
    expect(merge["continue-on-error"]).toBeUndefined();
    const commands = commandsFor(merge).join("\n");
    expect(commands).toContain("test -s .vitest/blob/blob-1-2.json");
    expect(commands).toContain("test -s .vitest/blob/blob-2-2.json");
    expect(commands).toContain(
      "bun run test:unit:coverage --merge-reports=.vitest/blob",
    );
    expect(commands).not.toMatch(/thresholds|no-coverage/);
    expect(fullWorkflow).toContain("include-hidden-files: true");
    expect(fullWorkflow).toContain("if-no-files-found: error");
    expect(workflow).not.toContain("bun run test:unit:coverage");
    expect(workflow).not.toContain("timeout 10m bun run analyze");
  });

  it("starts the complete production E2E lane independently for every high-risk change", () => {
    const job = jobSchema.parse(ci.jobs.high_risk_production_e2e);
    expect(job.needs).toEqual(["specs"]);
    expect(job.if).toBe("${{ needs.specs.outputs.high_risk == 'true' }}");
    expect(commandsFor(job)).toContain(
      "PLAYWRIGHT_PORT=3101 bun run test:e2e:production",
    );
    expect(commandsFor(job).join("\n")).not.toMatch(
      /bun run (?:build|analyze)/,
    );
    expect(setupAction).toContain("path: .next/cache/turbopack");
    expect(ci.jobs).not.toHaveProperty("high_risk_development_e2e");
    expect(fullCi.jobs).not.toHaveProperty("development_e2e");
    expect(commandsFor(jobSchema.parse(fullCi.jobs.production_e2e))).toContain(
      "PLAYWRIGHT_PORT=3101 bun run test:e2e:production",
    );
  });

  it("times individual phases without swallowing failures", () => {
    const script = readFileSync(
      resolve("scripts/ci-fixture-lifecycle.sh"),
      "utf8",
    );
    const timer = script.match(/phase\(\) \{[\s\S]*?\n\}/)?.[0];
    expect(timer).toBeDefined();
    const result = spawnSync(
      "bash",
      [
        "-e",
        "-o",
        "pipefail",
        "-c",
        `${timer}\nphase "Expected failure" bash -c 'exit 7'\nprintf SHOULD_NOT_RUN`,
      ],
      {
        env: { ...process.env, GITHUB_STEP_SUMMARY: "" },
        encoding: "utf8",
        timeout: 5_000,
        killSignal: "SIGKILL",
      },
    );
    expect(result.status).toBe(7);
    expect(result.stdout).toContain("Expected failure");
    expect(result.stdout).toContain("exit=7");
    expect(result.stdout).not.toContain("SHOULD_NOT_RUN");
    expect(script).toContain("Fixture cleanup:");
  });

  it("keeps verify fail-closed for failed, skipped, and cancelled dependencies", () => {
    const gate = jobSchema.parse(ci.jobs.verify);
    expect(gate.needs?.slice().sort()).toEqual([
      "feature_tests",
      "high_risk_production_e2e",
      "high_risk_unit_tests",
      "production_build",
      "specs",
      "unit_checks",
    ]);
    expect(gate.if).toBe("${{ always() }}");
    expect(gate["continue-on-error"]).toBeUndefined();
    expect(gate.steps).toHaveLength(1);
    const step = jobSchema.shape.steps.element.parse(gate.steps[0]);
    expect(step.if).toBeUndefined();
    expect(step["continue-on-error"]).toBeUndefined();
    expect(step.run).toBeDefined();
    expect(step.env).toEqual({
      SPECS_RESULT: "${{ needs.specs.result }}",
      HAS_TEST_TARGETS: "${{ needs.specs.outputs.has_test_targets }}",
      HIGH_RISK: "${{ needs.specs.outputs.high_risk }}",
      UNIT_CHECKS_RESULT: "${{ needs.unit_checks.result }}",
      FEATURE_TESTS_RESULT: "${{ needs.feature_tests.result }}",
      HIGH_RISK_UNIT_RESULT: "${{ needs.high_risk_unit_tests.result }}",
      HIGH_RISK_PRODUCTION_E2E_RESULT:
        "${{ needs.high_risk_production_e2e.result }}",
      PRODUCTION_BUILD_RESULT: "${{ needs.production_build.result }}",
    });
    const ordinaryChange = {
      SPECS_RESULT: "success",
      HAS_TEST_TARGETS: "true",
      HIGH_RISK: "false",
      UNIT_CHECKS_RESULT: "success",
      FEATURE_TESTS_RESULT: "success",
      HIGH_RISK_UNIT_RESULT: "skipped",
      HIGH_RISK_PRODUCTION_E2E_RESULT: "skipped",
      PRODUCTION_BUILD_RESULT: "success",
    };
    const documentationChange = {
      SPECS_RESULT: "success",
      HAS_TEST_TARGETS: "false",
      HIGH_RISK: "false",
      UNIT_CHECKS_RESULT: "success",
      FEATURE_TESTS_RESULT: "skipped",
      HIGH_RISK_UNIT_RESULT: "skipped",
      HIGH_RISK_PRODUCTION_E2E_RESULT: "skipped",
      PRODUCTION_BUILD_RESULT: "success",
    };
    const highRiskChange = {
      SPECS_RESULT: "success",
      HAS_TEST_TARGETS: "true",
      HIGH_RISK: "true",
      UNIT_CHECKS_RESULT: "success",
      FEATURE_TESTS_RESULT: "skipped",
      HIGH_RISK_UNIT_RESULT: "success",
      HIGH_RISK_PRODUCTION_E2E_RESULT: "success",
      PRODUCTION_BUILD_RESULT: "success",
    };
    const scenarios = [ordinaryChange, documentationChange, highRiskChange];
    for (const scenario of scenarios) {
      const result = spawnSync(
        "bash",
        ["-e", "-c", z.string().parse(step.run)],
        {
          env: { ...process.env, ...scenario },
          encoding: "utf8",
          timeout: 1_000,
          killSignal: "SIGKILL",
        },
      );
      if (result.error) throw result.error;
      expect(result.status, JSON.stringify(scenario)).toBe(0);
    }
    for (const scenario of [ordinaryChange, highRiskChange]) {
      const required = [
        "SPECS_RESULT",
        "UNIT_CHECKS_RESULT",
        "PRODUCTION_BUILD_RESULT",
        ...(scenario.HIGH_RISK === "true"
          ? ["HIGH_RISK_UNIT_RESULT", "HIGH_RISK_PRODUCTION_E2E_RESULT"]
          : ["FEATURE_TESTS_RESULT"]),
      ];
      for (const name of required) {
        for (const status of ["failure", "skipped", "cancelled"]) {
          const result = spawnSync(
            "bash",
            ["-e", "-c", z.string().parse(step.run)],
            {
              env: { ...process.env, ...scenario, [name]: status },
              encoding: "utf8",
              timeout: 1_000,
              killSignal: "SIGKILL",
            },
          );
          if (result.error) throw result.error;
          expect(result.status, `${name}=${status}`).not.toBe(0);
        }
      }
    }
    const fullGate = jobSchema.parse(fullCi.jobs.verify);
    expect(fullGate.needs?.slice().sort()).toEqual([
      "bundle_analysis",
      "coverage_gate",
      "production_e2e",
      "unit_coverage",
    ]);
    expect(fullGate.if).toBe("${{ always() }}");
    const fullCommands = Object.values(fullCi.jobs)
      .flatMap(commandsFor)
      .join("\n");
    expect(fullCommands).toContain(
      "PLAYWRIGHT_PORT=3101 bun run test:e2e:production",
    );
    expect(
      commandsFor(jobSchema.parse(fullCi.jobs.production_e2e)).join("\n"),
    ).not.toContain("bun run build");
    expect(commandsFor(jobSchema.parse(fullCi.jobs.bundle_analysis))).toEqual(
      expect.arrayContaining(["bun run build", "timeout 10m bun run analyze"]),
    );
  }, 30_000);

  it("both CI workflows run the complete production Playwright inventory without filtering", async () => {
    const suite = z.object({
      suites: z.array(z.unknown()).default([]),
      specs: z
        .array(
          z.object({
            id: z.string(),
            tests: z.array(z.object({ projectId: z.string() })),
          }),
        )
        .default([]),
    });
    const collect = (value: unknown): string[] => {
      const current = suite.parse(value);
      return [
        ...current.specs.flatMap((spec) =>
          spec.tests.map((test) => `${spec.id}:${test.projectId}`),
        ),
        ...current.suites.flatMap(collect),
      ];
    };
    const inventory = async (
      script: string,
      env: Record<string, string> = {},
    ) => {
      expect(packageJson.scripts[script]).toBeDefined();
      const result = await runTestProcess(
        "bun",
        ["run", script, "--list", "--reporter=json"],
        {
          cwd: process.cwd(),
          env: { ...process.env, ...env },
          timeout: 15_000,
        },
      );
      expect(result.status, result.stdout + result.stderr).toBe(0);
      return collect(JSON.parse(result.stdout));
    };
    const commands = [
      ...commandsFor(jobSchema.parse(ci.jobs.high_risk_production_e2e)),
      ...commandsFor(jobSchema.parse(fullCi.jobs.production_e2e)),
    ];
    expect(commands.filter((command) => command.includes("test:e2e"))).toEqual([
      "PLAYWRIGHT_PORT=3101 bun run test:e2e:production",
      "PLAYWRIGHT_PORT=3101 bun run test:e2e:production",
    ]);
    expect(commands.join("\n")).not.toMatch(
      /PLAYWRIGHT_(?:REUSE_EXISTING_SERVER|USE_DEV_SERVER)=/,
    );
    expect(packageJson.scripts["test:e2e:development"]).toMatch(
      /^PLAYWRIGHT_USE_DEV_SERVER=1 /,
    );
    expect(packageJson.scripts["test:e2e:production"]).toMatch(
      /^PLAYWRIGHT_USE_DEV_SERVER=0 /,
    );
    const full = await inventory("test:e2e");
    const dev = await inventory("test:e2e:development", {
      PLAYWRIGHT_PORT: "3100",
    });
    const production = await inventory("test:e2e:production", {
      PLAYWRIGHT_PORT: "3101",
    });
    expect(dev.length).toBeGreaterThan(0);
    expect(production.length).toBeGreaterThan(0);
    expect(dev.every((id) => production.includes(id))).toBe(true);
    expect(dev.length).toBeLessThan(production.length);
    expect(production.sort()).toEqual(full.sort());
  }, 60_000);

  it("does not conditionally skip deterministic E2E inventory", () => {
    const e2eRoot = resolve(process.cwd(), "tests/e2e");
    const conditionalSkips = readdirSync(e2eRoot, { recursive: true })
      .filter(
        (path): path is string =>
          typeof path === "string" && path.endsWith(".spec.ts"),
      )
      .flatMap((path) => {
        const source = readFileSync(resolve(e2eRoot, path), "utf8");
        return /\btest\s*\.\s*(?:describe\s*\.\s*)?skip\s*\(/.test(source)
          ? [path]
          : [];
      });

    expect(conditionalSkips).toEqual([]);
  });
});
