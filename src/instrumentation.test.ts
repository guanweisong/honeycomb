// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";

import { createMemoryObservability } from "@tests/helpers/memory-observability";
import {
  configureObservability,
  getMetrics,
} from "@/lib/observability/server/registry";
import { MetricName } from "@/lib/observability/core/names";
import { onRequestError, register } from "@/instrumentation";

const sentry = vi.hoisted(() => ({ configureSentryLogs: vi.fn() }));
vi.mock("@/lib/observability/server/sentry", () => sentry);

const productionCoreEnv = {
  NEXT_PUBLIC_SITE_URL: "https://honeycomb.example.com",
  TURSO_URL: "libsql://honeycomb.turso.io",
  TURSO_TOKEN: "turso-token",
  AUTH_SECRET: "uW7fB4qZ9kLm2Rx5Nv8Cd1Yp6Hs3Ta0E",
  AUTH_URL: "https://honeycomb.example.com",
};

describe("instrumentation register", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    configureObservability();
  });

  it("prefers the public DSN for server logging during migration", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://new@example.invalid/2");
    vi.stubEnv("SENTRY_DSN", "https://legacy@example.invalid/1");
    await register();
    expect(sentry.configureSentryLogs).toHaveBeenLastCalledWith(
      "https://new@example.invalid/2",
    );
    sentry.configureSentryLogs.mockClear();
  });

  it("initializes only configured Node runtime logging", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    vi.stubEnv("SENTRY_DSN", "https://public@example.invalid/1");
    await register();
    expect(sentry.configureSentryLogs).toHaveBeenCalledWith(
      "https://public@example.invalid/1",
    );
    sentry.configureSentryLogs.mockClear();
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await register();
    expect(sentry.configureSentryLogs).not.toHaveBeenCalled();
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("NEXT_RUNTIME", "edge");
    await register();
    expect(sentry.configureSentryLogs).not.toHaveBeenCalled();
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SENTRY_DSN", "");
    await register();
    expect(sentry.configureSentryLogs).not.toHaveBeenCalled();
  });
  it("does not fail startup when the SDK fails", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SENTRY_DSN", "https://public@example.invalid/1");
    sentry.configureSentryLogs.mockImplementationOnce(() => {
      throw new Error("SDK failure");
    });
    await expect(register()).resolves.toBeUndefined();
  });

  it("rejects an invalid production environment before the server handles requests", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://honeycomb.example.com");
    vi.stubEnv("TURSO_URL", "invalid-turso-url");
    vi.stubEnv("TURSO_TOKEN", "turso-token");
    vi.stubEnv("AUTH_SECRET", productionCoreEnv.AUTH_SECRET);
    vi.stubEnv("AUTH_URL", "https://honeycomb.example.com");

    expect(() => register()).toThrow(/TURSO_URL/);
  });

  it("skips production validation during the build phase", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("TURSO_URL", "invalid-turso-url");

    expect(() => register()).not.toThrow();
  });

  it.each(["nodejs", "edge"])(
    "allows a valid production environment in %s runtime",
    async (runtime) => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_RUNTIME", runtime);
      vi.stubEnv("NEXT_PHASE", "");
      vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
      vi.stubEnv("SENTRY_DSN", "");
      for (const [key, value] of Object.entries(productionCoreEnv)) {
        vi.stubEnv(key, value);
      }

      await register();
    },
  );

  it("does not block development startup on production-only validation", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("TURSO_URL", "invalid-turso-url");

    expect(() => register()).not.toThrow();
  });

  it("register 后默认指标写入结构化标准输出", () => {
    vi.stubEnv("NODE_ENV", "development");
    const output = vi.spyOn(console, "log").mockImplementation(() => undefined);

    register();
    getMetrics().increment(MetricName.apiRequestsTotal, { method: "query" });

    expect(JSON.parse(output.mock.calls[0]?.[0] ?? "{}")).toMatchObject({
      type: "metric",
      name: MetricName.apiRequestsTotal,
      labels: { method: "query" },
    });
  });

  it("records only safe request error fields from Next.js", async () => {
    const memory = createMemoryObservability();
    configureObservability({ logger: memory.logger });
    const error = new Error("token=secret-value");

    await onRequestError(
      error,
      {
        path: "/api/posts?author=123",
        method: "POST",
        headers: { "x-request-id": "req-next-error" },
      },
      {
        routerKind: "App Router",
        routePath: "/api/posts",
        routeType: "route",
        revalidateReason: undefined,
      },
    );

    expect(memory.logEvents).toEqual([
      {
        level: "error",
        event: "server.error",
        context: {
          route: "/api/posts",
          method: "POST",
          requestId: "req-next-error",
          error: expect.objectContaining({
            name: "Error",
            message: "[REDACTED]",
          }),
        },
      },
    ]);
    expect(JSON.stringify(memory.logEvents)).not.toContain("author=123");
    expect(JSON.stringify(memory.logEvents)).not.toContain("secret-value");
  });

  it("generates an error request ID when Next.js has none", async () => {
    const memory = createMemoryObservability();
    configureObservability({ logger: memory.logger });

    await onRequestError(
      new Error("failure"),
      { path: "/api/posts", method: "GET", headers: {} },
      {
        routerKind: "App Router",
        routePath: "/api/posts",
        routeType: "route",
        revalidateReason: undefined,
      },
    );

    expect(memory.logEvents[0]?.context.requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it("reads an incoming request ID without assuming header casing", async () => {
    const memory = createMemoryObservability();
    configureObservability({ logger: memory.logger });

    await onRequestError(
      new Error("failure"),
      {
        path: "/api/posts",
        method: "GET",
        headers: { "X-ReQuEsT-Id": "req-mixed-case" },
      },
      {
        routerKind: "App Router",
        routePath: "/api/posts",
        routeType: "route",
        revalidateReason: undefined,
      },
    );

    expect(memory.logEvents[0]?.context.requestId).toBe("req-mixed-case");
  });
});
