export const processHeavyTests = [
  "tests/tooling/coverage-governance.test.ts",
  "tests/tooling/coverage-sharding.test.ts",
  "tests/architecture/server-only-boundaries.test.ts",
  // Oxlint starts a type-aware checker: isolate these tooling contracts
  // from parallel coverage workers; each assertion keeps its own deadline.
  "tests/tooling/oxlint-console-boundaries.test.ts",
  "tests/tooling/type-aware-lint.test.ts",
  "tests/tooling/react-lint-policy.test.ts",
];
