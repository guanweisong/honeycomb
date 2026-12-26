# TS 7 and Oxc tooling migration

- `bun run check-types` and local PR verification generate Next route types
  and use `bun check --incremental`. Next's default build CLI still uses the official
  TypeScript 7.1.2 package, with its build-time checks enabled. Architecture
  tests use its native asynchronous compiler API and syntax tree utilities;
  the separate TypeScript 6 package is no longer required.
- `bun run lint` runs Oxlint with the TSRS type-aware backend, retaining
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
- `bun run format` uses native `bun fmt` with the Oxfmt-compatible style,
  80-column output, no package.json sorting, and the TS/TSX/Markdown/CSS
  scope. `bunfig.toml` retains the previous generated-file exclusions. Only
  touched files are formatted; no whole-repository sweep is part of the PR.
- ESLint, eslint-config-next, Prettier and their configurations are removed.
  The security follow-up below also removes React Email and its transitive
  Prettier dependency; administrator mail uses the existing Resend HTML
  transport.
- Pin local and CI Bun to 1.5.0; keep Vercel Functions at its supported
  1.4.x runtime. Keep Vitest, unit coverage thresholds and browser tests
  unchanged. The CI and local hook use the same package lint entry point.
  Routine build checks are not disabled.

## Bun native tooling follow-up (2026-12-25)

On the PR #67 baseline (`3ac38de`), Bun 1.5.0, Oxfmt 0.84.0 and TSRS 7.1.0,
seven alternating full-check runs on the same Linux host gave median format
check times of 118 vs 49 ms, and full type-check times of 1.296 vs 1.156 s.
Unchanged incremental runs were 260 vs 31 ms; one-file changes were 619 vs
135 ms. Both tools reported the same 11 injected errors, including route
types and `.mts` config. All 1,864 selected files were formatted on disposable
copies; 1,862 outputs matched byte for byte and the other two differed only
in wrapping negated conditions. This excludes Next build type checking and
is not a claim of improved site response time. The lockfile-only comparison
could remove 30 cross-platform package entries in isolation. Oxlint actually
requires the installed TSRS executable for type-aware linting, so TSRS stays
in devDependencies. Bun lint 1.5.0 reports 27 React globals errors on existing
test harnesses under the same config ([Bun issue #49620](https://github.com/oven-sh/bun/issues/49620)). Do not change or weaken the lint gate.
The final lockfile removes Oxfmt and YAML-only entries (22 total), with other
versions unchanged.

The YAML and glob calls in tooling tests now use native Bun YAML and
`node:fs/promises` glob. The glob check explicitly includes public route-group
files and excludes the service worker. Keep the npm semver implementation for
production audit: Bun accepts some malformed ranges that node-semver rejects.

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

## Security follow-up (2026-12-24)

The previously reported audit blockers were remediated without new exceptions:

- Align Better Auth, Passkey and Drizzle adapter at 1.7.32, and align the
  test-only Better Fetch package with the auth family's required 1.3.3. This
  avoids two incompatible copies of the client fetch types.
- Resolve `domutils` 4.1.2 under htmlparser2 and `es-toolkit` 1.54.0 under
  Recharts, within their existing semver ranges. The latest published React
  Email render chain still includes unpatched domutils 3.x. Instead of a
  cross-major override, replace its sole administrator notification template
  with escaped HTML and send it through the existing Resend HTML transport.
  The recipient, subject, target links, multiline content, deadline and
  observability contracts are unchanged. No React Email or Prettier package
  remains in the resolved lock graph; Resend's optional React rendering peer
  is intentionally not installed.
- Align Next.js and `@next/third-parties` at 16.5.3, which includes the December
  security release. Update sanitize-html to 2.18.2, semver to 7.8.6 and Sentry
  Next.js to 11.11.0 so its own compatible glob/minimatch dependencies resolve
  to patched lines. No package was moved to an unsupported major version.
- Frozen install and `bun run audit:production` now report **0 findings, 0
  exceptions**. Focused mail tests passed, including the real SDK HTTP
  transport with a synthetic fetch. Further CI verification is required before
  production release. Build-worker tuning remains separate from this fix.

Security follow-up local checks: TS 7 type check, type-aware lint, migration
checks, 55 targeted security/auth/content/observability test files (284/284),
and the Next.js 16.5.3 production build (69/69 prerendered pages) passed.

## Static generation follow-up (2026-12-24)

All Vercel experiments used Next 16.5.3, Bun 1.4.4, iad1 (2 cores,
8 GB), two workers and 643/643 generated pages. The first preview
after the tooling and dependency changes had a cold compilation cache;
the baseline below reused the security-preview cache. Subsequent
experiments inherited the preceding branch cache except the first
isolated experiment, which restored the old production cache.

| Cumulative change                                       | Static generation | Deployment log span | Recorded SELECTs |
| ------------------------------------------------------- | ----------------: | ------------------: | ---------------: |
| Two workers, default concurrency 8                      |            39.6 s |            75.535 s |             1783 |
| Category recommendation candidate pools                 |            37.9 s |           110.554 s |             1567 |
| Single-query tag projection                             |            34.1 s |            74.295 s |             1111 |
| Share bilingual list data, settings and menu            |            37.6 s |            75.971 s |              528 |
| Increase per-worker concurrency to 12 (experiment only) |            36.2 s |            79.186 s |              528 |

SELECT counts are the recorded `database.operations.total` select
metrics between static generation start and completion, obtained by
subdividing the log windows until no responses were truncated. They
are not database-driver counts for uninstrumented queries. The
recommendation metrics changed from 228 errors to 12 successes;
the underlying original error cause is not established. The settings
query changed from 494 to 2, and menu reads from 31 to 1. The total
recorded SELECT count fell 70.4%; the static wall time did not decline
monotonically. The separate 12-concurrency experiment did not warrant
retention: its total deployment time was longer and it issued the
same number of recorded queries. Keep two workers and default concurrency.

Recommendation candidates retain the published-only single-snapshot
projection and full-link prefetch; post writes invalidate the shared
list tag. Tag details use one relational query, preserve missing-tag
404 and localize both names. List data is keyed by slug, with language
titles and redirects derived after the cached bilingual projection.
During these experiments no generated URLs or browser prefetch coverage
were reduced.

## Minimal detail prerendering and TSRS follow-up (2026-12-24)

Detail routes now prerender only the most recently updated published post
and standalone page in both languages (invalid placeholder parameters when
empty). Other published IDs are generated on demand using Cache Components;
list routes prerender the home/menu categories and one sample each of tags
and authors when present. The existing link prefetch contract remains intact.
Keep two static generation workers and default concurrency.

PR [#65](https://github.com/guanweisong/honeycomb/pull/65) replaces the
explicit type checker and type-aware lint backend with TSRS, migrates
architecture tests to TypeScript 7 asynchronous AST APIs, and upgrades local
and CI Bun to 1.5.0. The official TypeScript 7 package still checks Next builds.
Vitest remains in place: native Bun coverage must reach the existing
source inventory, branch and per-file gates before replacement.

Same isolated host, Bun 1.4.4, TSRS-only comparison:

| Phase                                             | Before |  After |
| ------------------------------------------------- | -----: | -----: |
| Uncached type check                               | 5.02 s | 1.29 s |
| Type-aware lint                                   | 3.55 s | 1.13 s |
| Incremental type check including route generation | 2.09 s | 0.75 s |

Identical lint diagnostics across 1,170 baseline files and 87 rules; three
injected type errors were rejected by both checkers. With the combined Bun
1.5 + TSRS + AST changes, single cold/warm builds were 30.37/8.36 s before
and 29.88/8.13 s after (47/47 fixture pages on both); this does not establish
a significant build speedup.

At commit `50bb27cc`, both Bun versions installed the frozen lockfile.
Typecheck, lint, targeted formatting, strict OpenSpec (95/95), six serial
process suites (99/99) and full Vitest coverage (504 files, 3,614 tests,
93.85% statements, 88.55% branches, 93.58% functions, 95% lines) passed.
The original coverage gates were retained. [CI run 51544442886](https://github.com/guanweisong/honeycomb/actions/runs/51544442886)
and Vercel preview passed on that commit. This is historical exact-head
evidence, not a claim that a subsequent commit is green or deployed.
