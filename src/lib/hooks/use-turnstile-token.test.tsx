import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useTurnstileToken } from "@/lib/hooks/use-turnstile-token";

afterEach(cleanup);

it("stores successful tokens and resets both token and widget", () => {
  const reset = vi.fn();
  const { result } = renderHook(() =>
    useTurnstileToken({ current: { reset } }),
  );
  expect(result.current.token).toBeNull();
  act(() => result.current.onSuccess("token"));
  expect(result.current.token).toBe("token");
  act(() => result.current.reset());
  expect(result.current.token).toBeNull();
  expect(reset).toHaveBeenCalledOnce();
});
