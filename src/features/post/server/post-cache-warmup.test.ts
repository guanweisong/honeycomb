// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { after, warn } = vi.hoisted(() => ({ after: vi.fn(), warn: vi.fn() }));
vi.mock("next/server", () => ({ after }));
vi.mock("@/env/client", () => ({
  clientEnv: { NEXT_PUBLIC_SITE_URL: "https://blog.example.test" },
}));
vi.mock("@/lib/observability/server", () => ({ getLogger: () => ({ warn }) }));

import { schedulePostDetailWarmup } from "./post-cache-warmup";

const id = "507f1f77bcf86cd799439011";

describe("post detail cache warmup", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    after.mockReset();
    warn.mockReset();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("VERCEL_ENV", "production");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function runScheduled() {
    const callback = after.mock.calls[0]?.[0] as
      | (() => Promise<void>)
      | undefined;
    if (!callback) throw new Error("Expected a warmup callback");
    return callback();
  }

  it("only reads the two canonical public HTML URLs after the response", async () => {
    fetchMock.mockImplementation(
      () =>
        new Response("<main>new post</main>", {
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
    );
    schedulePostDetailWarmup(id);
    expect(after).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();

    await runScheduled();

    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      `https://blog.example.test/zh/archives/${id}`,
      `https://blog.example.test/en/archives/${id}`,
    ]);
    for (const [, options] of fetchMock.mock.calls) {
      expect(options).toMatchObject({
        redirect: "error",
        signal: expect.any(AbortSignal),
      });
      expect(options.cache).toBeUndefined();
      expect(options.headers).toBeUndefined();
    }
    expect(warn).not.toHaveBeenCalled();
  });

  it("does not contact the canonical production site from a preview", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    schedulePostDetailWarmup(id);
    expect(after).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unsafe IDs before scheduling any requests", () => {
    schedulePostDetailWarmup("../admin?canary=1");
    expect(after).not.toHaveBeenCalled();
  });

  it("does not follow a redirect or treat an error response as warmed", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("request failed"))
      .mockResolvedValueOnce(new Response("Not found", { status: 404 }));
    schedulePostDetailWarmup(id);
    await expect(runScheduled()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("does not let an unavailable after context fail a completed save", () => {
    after.mockImplementationOnce(() => {
      throw new Error("no worker context");
    });
    expect(() => schedulePostDetailWarmup(id)).not.toThrow();
    expect(warn).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
