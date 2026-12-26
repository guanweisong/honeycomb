/** Tooling runs under Bun; parsed configuration remains unknown until validated. */
export const { parse } = (
  globalThis as typeof globalThis & {
    Bun: { YAML: { parse(text: string): unknown } };
  }
).Bun.YAML;
