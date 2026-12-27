import type { z } from "zod";
import type { CommentListQuerySchema } from "@/features/comment/schemas/comment.list-query.schema";
import type { LinkListQueryInput } from "@/features/link/types/link.list";
import type { UserListQueryInput } from "@/features/user/types/user.list";
import type { DataTableProps } from "@/components/DataTable";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepPreviousData } from "@tanstack/react-query";
import { EnableStatus } from "@/lib/validation/enable-status";
import { UserLevel } from "@/features/user/types/user.level";
import { LinkPageShell } from "@/app/admin/(dashboard)/link/components/LinkPageShell/index";
import { UserPageShell } from "@/app/admin/(dashboard)/user/components/UserPageShell/index";
import { CommentPageShell } from "@/app/admin/(dashboard)/comment/components/CommentPageShell/index";
import { adminListQueryOptions } from "@/app/admin/(dashboard)/config/query-options";

type CommentListQueryInput = z.input<typeof CommentListQuerySchema>;

const mocks = vi.hoisted(() => ({
  linkQuery: vi.fn<(input: unknown, options: unknown) => unknown>(),
  userQuery: vi.fn<(input: unknown, options: unknown) => unknown>(),
  commentQuery: vi.fn<(input: unknown, options: unknown) => unknown>(),
  refetch: vi.fn(),
  table: undefined as DataTableProps<unknown> | undefined,
  submit: undefined as ((input: Record<string, unknown>) => void) | undefined,
}));

vi.mock("@/lib/trpc/client/trpc", () => {
  const useMutation = () => ({ mutateAsync: vi.fn() });
  return {
    trpc: {
      useUtils: () => ({
        link: { adminIndex: { invalidate: vi.fn(async () => undefined) } },
        user: { index: { invalidate: vi.fn(async () => undefined) } },
        comment: { index: { invalidate: vi.fn(async () => undefined) } },
      }),
      link: {
        create: { useMutation },
        update: { useMutation },
        destroy: { useMutation },
        adminIndex: { useQuery: mocks.linkQuery },
      },
      user: {
        create: { useMutation },
        update: { useMutation },
        destroy: { useMutation },
        index: { useQuery: mocks.userQuery },
      },
      comment: {
        update: { useMutation },
        destroy: { useMutation },
        index: { useQuery: mocks.commentQuery },
      },
    },
  };
});

vi.mock("@/app/admin/(dashboard)/providers/use-current-user", () => ({
  useCan: () => false,
}));
vi.mock("@/components/DataTable", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/DataTable")>();
  return {
    DataTable: (props: DataTableProps<unknown>) => {
      mocks.table = props;
      return React.createElement(actual.DataTable, props);
    },
  };
});
vi.mock("@/components/DynamicForm", () => ({
  DynamicForm: (props: {
    onSubmit: (input: Record<string, unknown>) => void;
  }) => {
    mocks.submit = props.onSubmit;
    return null;
  },
}));
vi.mock("@/app/admin/(dashboard)/link/components/LinkFormDialog", () => ({
  LinkFormDialog: () => null,
}));
vi.mock("@/app/admin/(dashboard)/user/components/UserFormDialog", () => ({
  UserFormDialog: () => null,
}));

const emptyData = { list: [], total: 0 };
const defaultQuery = {
  page: 1,
  limit: 20,
  sortField: "updatedAt",
  sortOrder: "desc",
};
const routes = [mocks.linkQuery, mocks.userQuery, mocks.commentQuery];
const cases = [
  {
    feature: "link",
    component: LinkPageShell,
    query: mocks.linkQuery,
    data: emptyData,
    isFetching: false,
    isError: true,
    firstInput: {
      page: 3,
      limit: 25,
      name: "OpenAI",
      status: [EnableStatus.ENABLE],
    } satisfies LinkListQueryInput,
    firstFilter: { name: "OpenAI" },
    secondFilter: { name: "Example" },
  },
  {
    feature: "user",
    component: UserPageShell,
    query: mocks.userQuery,
    data: emptyData,
    isFetching: true,
    isError: false,
    firstInput: {
      page: 2,
      limit: 25,
      name: "alice",
      level: [UserLevel.EDITOR],
    } satisfies UserListQueryInput,
    firstFilter: { name: "alice" },
    secondFilter: { name: "bob" },
  },
  {
    feature: "comment",
    component: CommentPageShell,
    query: mocks.commentQuery,
    data: undefined,
    isFetching: false,
    isError: false,
    firstInput: {
      content: "needs review",
      status: ["TO_AUDIT"],
      page: 2,
      limit: 20,
    } satisfies CommentListQueryInput,
    firstFilter: { content: "needs review" },
    secondFilter: { content: "approved" },
  },
];

describe("admin list query state", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    for (const route of routes) route.mockReset();
    mocks.refetch.mockClear();
    mocks.table = undefined;
    mocks.submit = undefined;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it.each(cases)(
    "$feature forwards query status and owns the search filter",
    async ({
      component,
      query,
      data,
      isFetching,
      isError,
      firstInput,
      firstFilter,
      secondFilter,
    }) => {
      query.mockReturnValue({
        data,
        isFetching,
        isError,
        refetch: mocks.refetch,
      });
      await act(async () => root.render(React.createElement(component)));

      expect(query.mock.lastCall?.[0]).toEqual(defaultQuery);
      expect(mocks.table?.data).toEqual(emptyData);
      expect(mocks.table?.isFetching).toBe(isFetching);
      expect(mocks.table?.error).toBe(isError);
      await act(async () => mocks.table?.onRetry?.());
      expect(mocks.refetch).toHaveBeenCalledTimes(1);

      await act(async () => mocks.submit?.(firstInput));
      expect(query.mock.lastCall?.[0]).toEqual({
        ...defaultQuery,
        ...firstFilter,
      });
      await act(async () => mocks.submit?.(secondFilter));
      expect(query.mock.lastCall?.[0]).toEqual({
        ...defaultQuery,
        ...secondFilter,
      });
      await act(async () => mocks.submit?.({}));
      expect(query.mock.lastCall?.[0]).toEqual(defaultQuery);

      expect(query).toHaveBeenCalled();
      for (const [, options] of query.mock.calls) {
        expect(options).toBe(adminListQueryOptions);
        expect(options).toEqual({
          staleTime: 60_000,
          placeholderData: keepPreviousData,
        });
      }
      for (const route of routes) {
        if (route !== query) expect(route).not.toHaveBeenCalled();
      }
    },
  );
});
