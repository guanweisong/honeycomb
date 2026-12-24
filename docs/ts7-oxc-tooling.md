# TS 7 and Oxc tooling migration

- `bun run check-types` and Next's default local CLI use TypeScript 7.1.2.
  The separate official `@typescript/typescript6` package is dev-only and
  supplies the JavaScript AST API used by existing architecture tests; it
  is not used to check or build the application.
- `bun run lint` runs Oxlint with its native type-aware backend, retaining
  the five explicit `no-unsafe-*` rules, React effect and mutation rules,
  production console boundary, exact exceptions, and the migrated Next.js,
  React, accessibility and TypeScript preset rules. The actual CLI tests
  use isolated synthetic fixtures with the repository's real configuration.
- The migration tool reports two non-identical areas: Next's relative
  `location.assign`/`href` warning is not native (direct static destinations
  are now covered by the architecture test, alongside existing navigation
  E2E); React's legacy deprecation rule is not native. The native `react/no-unsafe`
  rule checks the legacy lifecycle aliases, and TS 7 rejects removed React APIs; the broad `typescript/no-deprecated` rule also reports unrelated
  dependencies and is not promoted to a new error policy in this migration.
  React JSX variable tracking is built in, and the React Compiler config and
  gating rules have no corresponding configurable Oxlint setting. These are
  not claims of byte-for-byte parity with ESLint's diagnostics.
- `bun run format` uses Oxfmt with 80-column output, no package.json sorting,
  and the existing TS/TSX/Markdown/CSS/SCSS scope. Only touched files are
  migrated; no whole-repository formatting sweep is part of the PR.
- The direct ESLint, eslint-config-next and Prettier dependencies and their
  configuration files are removed. React Email's rendering dependency still
  declares Prettier transitively; removing that would require changing the
  production mail renderer and is out of scope.
- Keep Bun 1.4.4, Next.js, runtime behavior, production configuration, unit
  coverage thresholds and browser tests unchanged. The CI and local hook use
  the same package lint entry point. Routine build checks are not disabled.

## Local benchmark (single comparison, 2026-12-24 UTC)

Both checkouts use the same base commit `67d733d`, Bun 1.4.4, Next 16.5.0,
normal Turbopack production build and identical isolated seeded databases
(69 prerendered pages); both start without a production build cache.

| Phase                                        |    Before |    After |
| -------------------------------------------- | --------: | -------: |
| Type-aware lint (with generated route types) | 141.878 s | 12.743 s |
| Next build TypeScript phase                  |      78 s |   16.1 s |
| Complete `bun run build`                     | 169.872 s | 93.679 s |
| Static generation                            |    10.0 s |    9.9 s |
| Lockfile package entries                     |      1462 |     1271 |

The measured complete build fell by 44.9%. The old lint measurement overlapped
some candidate preparation and checks, and the build phases are single
observations on a shared cloud host; they are directional, not a guaranteed
Vercel or visitor latency improvement. Neither build skipped type checking.

Production dependency auditing reports the same six pre-existing High paths on
both the untouched baseline and the candidate (domutils, es-toolkit and
better-auth). The migration does not add audit exceptions or modify runtime
versions to mask those findings. Resolve the runtime advisories separately
before merging.

Verification: frozen install, TypeScript 7 CLI, type-aware lint, targeted
format check, strict OpenSpec (95/95), whitespace checks and both production
builds succeeded. The full unit run had 501/502 files and 3599/3601 tests pass.
The first MultiSelect accessibility case exceeded its existing 5-second
limit; the second saw a dialog containing the first case's disabled option.
An isolated rerun of the unchanged test file passed 2/2 on both the baseline
and candidate. No timeout or product behavior was changed. The full test
lane is not reported green; exact-head CI remains required.

Serial process tests passed: 6 files, 99 tests, including the real Oxlint
negative fixtures and the toolchain/CI contracts.
