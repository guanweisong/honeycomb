import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import ErrorBoundary from "@/app/(blog)/error";
import AdminError from "@/app/admin/error";
import GlobalError from "@/app/global-error";
const sentry = vi.hoisted(() => ({ captureException: vi.fn() }));
vi.mock("@sentry/browser", () => sentry);

describe("error boundary reporting", () => {
  it.each([ErrorBoundary, AdminError, GlobalError])(
    "captures a boundary error once per error change",
    async (Boundary) => {
      const container = document.createElement("div");
      const root = createRoot(container);
      sentry.captureException.mockClear();
      const error = new Error("synthetic private boundary error sentinel");
      const retry = vi.fn();
      await act(async () =>
        root.render(<Boundary error={error} retry={retry} />),
      );
      expect(sentry.captureException).toHaveBeenCalledExactlyOnceWith(error);
      expect(container.textContent).not.toContain(error.message);
      const button = container.querySelector("button");
      expect(button?.textContent).toMatch(/重试|Try again/);
      await act(async () => button?.click());
      expect(retry).toHaveBeenCalledTimes(1);
      sentry.captureException.mockClear();
      await act(async () =>
        root.render(<Boundary error={error} retry={retry} />),
      );
      expect(sentry.captureException).not.toHaveBeenCalled();
      const changedError = new Error("second synthetic private error sentinel");
      await act(async () =>
        root.render(<Boundary error={changedError} retry={retry} />),
      );
      expect(sentry.captureException).toHaveBeenCalledExactlyOnceWith(
        changedError,
      );
      expect(container.textContent).not.toContain(changedError.message);
      await act(async () => root.unmount());
    },
  );
});
