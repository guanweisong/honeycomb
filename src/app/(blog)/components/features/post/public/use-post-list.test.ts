import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  notifyManager,
} from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPostFixture } from "@tests/helpers/post-fixtures";
import { requireDefined } from "@tests/helpers/require-defined";

const transport = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/trpc/client/trpc", () => ({
  trpcClient: { post: { index: { query: transport.request } } },
}));

import usePostList from "@/app/(blog)/components/features/post/public/use-post-list";

const page = (ids: string[], total: number, more = false) => ({
  list: ids.map((id) => createPostFixture({ id })),
  total,
  nextCursor: more ? { id: ids.at(-1) ?? "", createdAt: null } : null,
});

describe("public post-list pagination", () => {
  let root: Root;
  let client: QueryClient;
  let query: ReturnType<typeof usePostList> | undefined;

  beforeEach(() => {
    transport.request.mockReset();
    notifyManager.setScheduler(queueMicrotask);
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    root = createRoot(document.createElement("div"));
    query = undefined;
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    client.clear();
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
  });

  async function render(ids: string[], total: number, more = false) {
    const queryParams = { limit: 10 };
    function Probe() {
      query = usePostList(queryParams, page(ids, total, more));
      return React.createElement(
        "output",
        null,
        `${query.hasNextPage}:${query.data?.pages.length}`,
      );
    }
    await act(async () =>
      root.render(
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(Probe),
        ),
      ),
    );
  }

  it("seeds fresh prefetched data into the stable list query", async () => {
    const queryParams = { limit: 10 };
    const queryKey = ["posts", queryParams];
    const startedAt = Date.now();
    const initialData = page(["prefetched"], 1);

    function Probe() {
      query = usePostList(queryParams, initialData);
      return React.createElement(
        "output",
        null,
        query.data?.pages[0]?.list[0]?.id,
      );
    }

    await act(async () =>
      root.render(
        React.createElement(
          QueryClientProvider,
          { client },
          React.createElement(Probe),
        ),
      ),
    );

    expect(requireDefined(query).data?.pages[0]?.list[0]?.id).toBe(
      "prefetched",
    );
    expect(client.getQueryData(queryKey)).toEqual({
      pages: [initialData],
      pageParams: [null],
    });
    expect(
      client.getQueryState(queryKey)?.dataUpdatedAt,
    ).toBeGreaterThanOrEqual(startedAt);
    expect(transport.request).not.toHaveBeenCalled();
  });

  it("adopts the prefetched page on enable without fetching the first page again", async () => {
    const queryParams = { limit: 10 };
    const queryKey = ["posts", queryParams];
    const initialData = page(["first"], 2, true);

    function Probe({ enabled }: { enabled: boolean }) {
      query = usePostList(queryParams, initialData, enabled);
      return null;
    }

    async function setEnabled(enabled: boolean) {
      await act(async () =>
        root.render(
          React.createElement(
            QueryClientProvider,
            { client },
            React.createElement(Probe, { enabled }),
          ),
        ),
      );
    }

    await setEnabled(false);
    expect(client.getQueryData(queryKey)).toBeUndefined();
    expect(transport.request).not.toHaveBeenCalled();

    await setEnabled(true);
    expect(client.getQueryData(queryKey)).toEqual({
      pages: [initialData],
      pageParams: [null],
    });
    expect(requireDefined(query).hasNextPage).toBe(true);
    expect(transport.request).not.toHaveBeenCalled();

    transport.request.mockResolvedValueOnce(page(["second"], 2));
    await act(async () => {
      await requireDefined(query).fetchNextPage();
    });
    expect(transport.request).toHaveBeenCalledExactlyOnceWith(
      { ...queryParams, cursor: initialData.nextCursor },
      { signal: expect.any(AbortSignal) },
    );
    expect(requireDefined(query).data?.pages).toHaveLength(2);
  });

  it("stops after an empty initial page even if its total is stale", async () => {
    await render([], 5);
    expect(requireDefined(query).hasNextPage).toBe(false);
    expect(transport.request).not.toHaveBeenCalled();
  });

  it("stops after an empty later page while preserving already loaded posts", async () => {
    await render(["first"], 5, true);
    transport.request.mockResolvedValueOnce(page([], 5));
    await act(async () => {
      await requireDefined(query).fetchNextPage();
    });
    expect(requireDefined(query).hasNextPage).toBe(false);
    expect(
      requireDefined(query).data?.pages.flatMap((value) =>
        value.list.map((item) => item.id),
      ),
    ).toEqual(["first"]);
  });

  it("follows cursor boundaries independently of a changing total", async () => {
    await render(["first"], 3, true);
    expect(requireDefined(query).hasNextPage).toBe(true);
    transport.request.mockResolvedValueOnce(page(["second"], 1, true));
    await act(async () => {
      await requireDefined(query).fetchNextPage();
    });
    expect(requireDefined(query).hasNextPage).toBe(true);
    transport.request.mockResolvedValueOnce(page(["third"], 9));
    await act(async () => {
      await requireDefined(query).fetchNextPage();
    });
    expect(requireDefined(query).hasNextPage).toBe(false);
    expect(transport.request.mock.calls.map(([input]) => input.cursor)).toEqual(
      [
        { id: "first", createdAt: null },
        { id: "second", createdAt: null },
      ],
    );
  });
});
