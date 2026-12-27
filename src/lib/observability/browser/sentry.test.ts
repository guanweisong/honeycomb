// @vitest-environment node

import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { sanitizeBrowserError } from "@/lib/observability/browser/sentry";

describe("browser error privacy", () => {
  it("retains error locations but no arbitrary user, request, message or scope data", () => {
    const result = sanitizeBrowserError({
      type: undefined,
      event_id: "123",
      timestamp: 123,
      platform: "javascript",
      environment: "preview",
      level: "error",
      message: "private-message",
      user: { id: "private-user" },
      request: { url: "https://private.invalid/admin?token=private-token" },
      breadcrumbs: [{ message: "private-console" }],
      extra: { password: "private-password" },
      tags: { id: "private-id" },
      exception: {
        values: [
          {
            type: "TypeError",
            value: "private-error",
            mechanism: {
              type: "onerror",
              handled: false,
              data: { private: "private-value" },
            },
            stacktrace: {
              frames: [
                {
                  filename:
                    "https://app.invalid/_next/static/chunks/abc.js?token=private-token#private-fragment",
                  lineno: 12,
                  colno: 4,
                  function: "private-function",
                  vars: { value: "private-var" },
                },
                {
                  filename: "https://app.invalid/admin/private-user",
                  lineno: 9,
                },
              ],
            },
          },
        ],
      },
    });
    expect(result?.exception?.values?.[0]).toMatchObject({
      type: "TypeError",
      value: "[REDACTED]",
      stacktrace: {
        frames: [
          { filename: "/_next/static/chunks/abc.js", lineno: 12, colno: 4 },
          { filename: "[REDACTED]", lineno: 9 },
        ],
      },
    });
    expect(result?.environment).toBe("preview");
    expect(JSON.stringify(result)).not.toContain("private");
  });
  it("ignores Next.js redirects but retains ordinary errors", () => {
    const event = {
      type: undefined,
      exception: { values: [{ type: "Error", value: "ordinary error" }] },
    };
    const redirect = Object.assign(new Error("navigation"), {
      digest: "NEXT_REDIRECT;replace;/zh;307;",
    });
    expect(
      sanitizeBrowserError(event, { originalException: redirect }),
    ).toBeNull();
    expect(
      sanitizeBrowserError(event, {
        originalException: new Error("wrapped", { cause: redirect }),
      }),
    ).toBeNull();
    expect(
      sanitizeBrowserError({
        ...event,
        exception: { values: [{ value: "NEXT_REDIRECT" }] },
      }),
    ).toBeNull();
    expect(
      sanitizeBrowserError(event, { originalException: new Error("ordinary") }),
    ).not.toBeNull();
  });
  it("ignores cross-realm redirects without suppressing ordinary errors or plain objects", () => {
    const event = {
      type: undefined,
      exception: { values: [{ type: "Error" }] },
    };
    const redirect: unknown = runInNewContext(
      'Object.assign(new Error("navigation"), { digest: "NEXT_REDIRECT;replace;/zh;307;" })',
    );
    const ordinary: unknown = runInNewContext('new Error("ordinary")');
    const wrongDigest: unknown = runInNewContext(
      'Object.assign(new Error("ordinary"), { digest: "NEXT_REDIRECT_OTHER" })',
    );

    expect(redirect).not.toBeInstanceOf(Error);
    expect(Object.prototype.toString.call(redirect)).toBe("[object Error]");
    expect(ordinary).not.toBeInstanceOf(Error);
    expect(Object.prototype.toString.call(ordinary)).toBe("[object Error]");
    expect(
      sanitizeBrowserError(event, { originalException: redirect }),
    ).toBeNull();
    expect(
      sanitizeBrowserError(event, {
        originalException: new Error("wrapped", { cause: redirect }),
      }),
    ).toBeNull();
    for (const originalException of [
      ordinary,
      wrongDigest,
      { digest: "NEXT_REDIRECT;replace;/zh;307;" },
    ]) {
      expect(sanitizeBrowserError(event, { originalException })).not.toBeNull();
    }
  });

  it("searches only through five nested error causes for a redirect", () => {
    const event = {
      type: undefined,
      exception: { values: [{ type: "Error" }] },
    };
    let cause: Error = Object.assign(new Error("navigation"), {
      digest: "NEXT_REDIRECT;replace;/zh;307;",
    });
    for (let depth = 0; depth < 5; depth++) {
      cause = new Error("wrapped", { cause });
    }

    expect(
      sanitizeBrowserError(event, { originalException: cause }),
    ).toBeNull();
    expect(
      sanitizeBrowserError(event, {
        originalException: new Error("too deep", { cause }),
      }),
    ).not.toBeNull();
  });

  it("drops non-exception messages and redacts custom error names", () => {
    expect(
      sanitizeBrowserError({ type: undefined, message: "private" }),
    ).toBeNull();
    expect(
      sanitizeBrowserError({
        type: undefined,
        exception: { values: [{ type: "private-user" }] },
      })?.exception?.values?.[0]?.type,
    ).toBe("Error");
  });
});
