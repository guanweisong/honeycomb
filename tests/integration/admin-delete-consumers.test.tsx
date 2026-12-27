import React, { act } from "react";
import { within } from "@testing-library/dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkRecord } from "@/features/link/types/link.record";
import type { UserRecord } from "@/features/user/types/user.record";
import type { CommentListItem } from "@/features/comment/types/comment.read-model";
import { UserLevel } from "@/features/user/types/user.level";
import { UserStatus } from "@/features/user/types/user.status";
import { CommentStatus } from "@/features/comment/types/comment.status";
import type { PageWithRelations } from "@/features/page/types/page.read-model";
import type { TagRecord } from "@/features/tag/types/tag.record";
import type { PostWithRelations } from "@/features/post/types/post.read-model";
import { PageTemplate } from "@/features/page/types/page.template";
import { PageStatus } from "@/features/page/types/page.status";
import { PostStatus } from "@/features/post/types/post.status";
import { PostType } from "@/features/post/types/post.type";
import { EnableStatus } from "@/lib/validation/enable-status";
import { Permission } from "@/lib/auth/permissions";
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => <span>{alt}</span>,
}));
const mocks = vi.hoisted(() => ({
  destroy: {
    page: vi.fn(),
    tag: vi.fn(),
    post: vi.fn(),
    link: vi.fn(),
    user: vi.fn(),
    comment: vi.fn(),
  },
  refetch: vi.fn(),
  invalidate: {
    tag: vi.fn(),
    link: vi.fn(),
    user: vi.fn(),
    comment: vi.fn(),
  },
}));
let allowedPermission: Permission;
const tag: TagRecord = {
  id: "tag-1",
  name: { zh: "标签", en: "Tag" },
  createdAt: null,
  updatedAt: null,
};
const page: PageWithRelations = {
  id: "507f1f77bcf86cd799439011",
  version: 3,
  authorId: "author-1",
  title: { zh: "页面", en: "Page" },
  content: null,
  status: PageStatus.DRAFT,
  template: PageTemplate.DEFAULT,
  views: 0,
  author: null,
  imagesInContent: [],
  createdAt: null,
  updatedAt: null,
};
const post: PostWithRelations = {
  id: "post-1",
  version: 3,
  authorId: "author-1",
  categoryId: "category-1",
  title: { zh: "文章" },
  content: null,
  excerpt: null,
  status: PostStatus.DRAFT,
  type: PostType.ARTICLE,
  commentStatus: EnableStatus.ENABLE,
  coverId: null,
  quoteAuthor: null,
  quoteContent: null,
  movieTime: null,
  galleryLocation: null,
  galleryTime: null,
  views: 0,
  createdAt: null,
  updatedAt: null,
  movieActors: [],
  movieDirectors: [],
  movieStyles: [],
  galleryStyles: [],
};
const link: LinkRecord = {
  id: "link-1",
  name: "OpenAI",
  url: "https://openai.com",
  logo: "https://openai.com/logo.png",
  description: null,
  status: EnableStatus.ENABLE,
  createdAt: "2026-01-02T03:04:05.000Z",
  updatedAt: null,
};
const user: UserRecord = {
  id: "user-1",
  name: "Editor",
  email: "editor@example.test",
  level: UserLevel.EDITOR,
  status: UserStatus.ENABLE,
  createdAt: null,
  updatedAt: null,
};
const comment: CommentListItem = {
  id: "comment-1",
  content: "需要审核的评论",
  postId: "post-1",
  author: "评论者",
  email: "commenter@example.com",
  site: null,
  ip: "127.0.0.1",
  status: CommentStatus.TO_AUDIT,
  parentId: null,
  pageId: null,
  customId: null,
  userAgent: null,
  post: null,
  page: null,
  custom: null,
  createdAt: "2026-01-02T03:04:05.000Z",
  updatedAt: "2026-01-02T03:04:05.000Z",
};
const query = <Record,>(record: Record) => ({
  useQuery: () => ({
    data: { list: [record], total: 1 },
    refetch: mocks.refetch,
    isFetching: false,
    isError: false,
  }),
});
vi.mock("@/app/admin/(dashboard)/providers/use-current-user", () => ({
  useCan: (permission: Permission) => permission === allowedPermission,
}));
vi.mock("@/lib/trpc/client/trpc", () => ({
  trpc: {
    useUtils: () => ({
      tag: { index: { invalidate: mocks.invalidate.tag } },
      link: { adminIndex: { invalidate: mocks.invalidate.link } },
      user: { index: { invalidate: mocks.invalidate.user } },
      comment: { index: { invalidate: mocks.invalidate.comment } },
      post: {
        adminDetail: { prefetch: vi.fn().mockResolvedValue(undefined) },
        adminIndex: { invalidate: vi.fn().mockResolvedValue(undefined) },
      },
      page: {
        adminDetail: { prefetch: vi.fn().mockResolvedValue(undefined) },
        adminIndex: { invalidate: vi.fn().mockResolvedValue(undefined) },
      },
    }),
    page: {
      adminIndex: { useQuery: () => query(page).useQuery() },
      destroy: { useMutation: () => ({ mutateAsync: mocks.destroy.page }) },
    },
    post: {
      adminIndex: { useQuery: () => query(post).useQuery() },
      destroy: { useMutation: () => ({ mutateAsync: mocks.destroy.post }) },
    },
    tag: {
      index: { useQuery: () => query(tag).useQuery() },
      destroy: { useMutation: () => ({ mutateAsync: mocks.destroy.tag }) },
      create: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      update: { useMutation: () => ({ mutateAsync: vi.fn() }) },
    },
    link: {
      adminIndex: { useQuery: () => query(link).useQuery() },
      destroy: { useMutation: () => ({ mutateAsync: mocks.destroy.link }) },
      create: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      update: { useMutation: () => ({ mutateAsync: vi.fn() }) },
    },
    user: {
      index: { useQuery: () => query(user).useQuery() },
      destroy: { useMutation: () => ({ mutateAsync: mocks.destroy.user }) },
      create: { useMutation: () => ({ mutateAsync: vi.fn() }) },
      update: { useMutation: () => ({ mutateAsync: vi.fn() }) },
    },
    comment: {
      index: { useQuery: () => query(comment).useQuery() },
      destroy: { useMutation: () => ({ mutateAsync: mocks.destroy.comment }) },
      update: { useMutation: () => ({ mutateAsync: vi.fn() }) },
    },
  },
}));
import Page from "@/app/admin/(dashboard)/page/list/page";
import Tag from "@/app/admin/(dashboard)/tag/page";
import PostListClient from "@/app/admin/(dashboard)/post/list/components/PostListClient";

import { LinkPageShell } from "@/app/admin/(dashboard)/link/components/LinkPageShell";
import { UserPageShell } from "@/app/admin/(dashboard)/user/components/UserPageShell";
import { CommentPageShell } from "@/app/admin/(dashboard)/comment/components/CommentPageShell";

describe.each([
  {
    name: "page",
    permission: Permission.pageDelete,
    Component: Page,
    id: "507f1f77bcf86cd799439011",
    deleteLabel: "删除页面",
  },
  {
    name: "tag",
    permission: Permission.tagDelete,
    Component: Tag,
    id: "tag-1",
    deleteLabel: "删除标签",
  },
  {
    name: "post",
    permission: Permission.postDelete,
    Component: PostListClient,
    id: "post-1",
    deleteLabel: "删除文章",
  },
  {
    name: "link",
    permission: Permission.linkDelete,
    Component: LinkPageShell,
    id: "link-1",
    deleteLabel: "删除链接",
  },
  {
    name: "user",
    permission: Permission.userManage,
    Component: UserPageShell,
    id: "user-1",
    deleteLabel: "删除用户",
  },
  {
    name: "comment",
    permission: Permission.commentModerate,
    Component: CommentPageShell,
    id: "comment-1",
    deleteLabel: "删除评论",
  },
] as const)(
  "$name actual delete consumer",
  ({ name, Component, id, deleteLabel, permission }) => {
    let container: HTMLDivElement;
    let root: Root;
    beforeEach(() => {
      vi.stubGlobal(
        "ResizeObserver",
        class {
          observe() {}
          unobserve() {}
          disconnect() {}
        },
      );
      allowedPermission = permission;
      for (const destroy of Object.values(mocks.destroy)) destroy.mockReset();
      for (const invalidate of Object.values(mocks.invalidate))
        invalidate.mockReset().mockResolvedValue(undefined);
      mocks.destroy[name]
        .mockRejectedValueOnce({ data: { code: "BAD_REQUEST" } })
        .mockResolvedValueOnce({ success: true, publicSync: "degraded" });
      mocks.refetch.mockReset().mockRejectedValue(new Error("refresh failed"));
      container = document.createElement("div");
      document.body.append(container);
      root = createRoot(container);
    });
    afterEach(async () => {
      await act(async () => root.unmount());
      container.remove();
      vi.unstubAllGlobals();
    });
    it.each(["batch", "single"])(
      "retains %s confirmation and selected IDs on failure, closes after committed retry",
      async (mode) => {
        await act(async () => root.render(<Component />));
        await act(async () =>
          within(container)
            .getByRole("checkbox", { name: `选择记录 ${id}` })
            .click(),
        );
        const batch = within(container).getByRole<HTMLButtonElement>("button", {
          name: "批量删除",
        });
        const trigger =
          mode === "batch"
            ? batch
            : within(container).getByRole("button", { name: deleteLabel });
        await act(async () => trigger.click());
        const confirm = () =>
          within(within(document.body).getByRole("alertdialog")).getByRole(
            "button",
            {
              name: "确定",
            },
          );
        await act(async () => confirm().click());
        expect(
          document.body.querySelector('[role="alertdialog"]'),
        ).not.toBeNull();
        expect(batch.disabled).toBe(false);
        for (const invalidate of Object.values(mocks.invalidate))
          expect(invalidate).not.toHaveBeenCalled();
        await act(async () => confirm().click());
        const input =
          name === "post" || name === "page"
            ? { items: [{ id, expectedVersion: 3 }] }
            : { ids: [id] };
        expect(mocks.destroy[name].mock.calls).toEqual([[input], [input]]);
        for (const [route, destroy] of Object.entries(mocks.destroy)) {
          if (route !== name) expect(destroy).not.toHaveBeenCalled();
        }
        for (const [route, invalidate] of Object.entries(mocks.invalidate)) {
          if (route === name)
            expect(invalidate).toHaveBeenCalledExactlyOnceWith(undefined, {
              refetchType: "none",
            });
          else expect(invalidate).not.toHaveBeenCalled();
        }
        expect(mocks.refetch).toHaveBeenCalledOnce();
        expect(document.body.querySelector('[role="alertdialog"]')).toBeNull();
        if (mode === "batch") expect(batch.disabled).toBe(true);
      },
    );
  },
);
