import { createAdminListCache } from "@tests/helpers/admin-list-cache";
import React, { act, useState, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requireDefined } from "@tests/helpers/require-defined";
import { PageStatus } from "@/features/page/types/page.status";
import { PageTemplate } from "@/features/page/types/page.template";
import type { PageWithRelations as PageViewModel } from "@/features/page/types/page.read-model";
import type { PageEditorForm } from "@/app/admin/(dashboard)/page/edit/components/PageEditorForm";
import type { PageEditorActionButtons } from "@/app/admin/(dashboard)/page/edit/components/PageEditorActionButtons";
import { AdminLayoutHeaderContext } from "@/app/admin/(dashboard)/components/AdminLayout/layout-context";
import {
  readPageCreationAttempt,
  writePageCreationAttempt,
} from "@/app/admin/(dashboard)/page/edit/components/page-draft";

type EditorDetail = Pick<
  PageViewModel,
  "id" | "title" | "content" | "status" | "template" | "version"
>;

const mocks = vi.hoisted(() => ({
  realActions: false,
  actorId: "draft-user",
  warning: vi.fn(),
  confirmedCreation: null as { id: string; version: number } | null,
  creationCheck: vi.fn(),
  searchId: null as string | null,
  queryError: null as { data?: { code: string } } | null,
  detail: undefined as EditorDetail | null | undefined,
  form: undefined as ComponentProps<typeof PageEditorForm>["form"] | undefined,
  refetch: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  push: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  logger: vi.fn(),
}));

vi.mock("@/app/admin/(dashboard)/providers/use-current-user", () => ({
  useCurrentUser: () => ({ user: { id: mocks.actorId, level: "ADMIN" } }),
  useCan: () => true,
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () =>
    new URLSearchParams(mocks.searchId ? `id=${mocks.searchId}` : ""),
  useRouter: () => ({ push: mocks.push }),
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.success, error: mocks.error, warning: mocks.warning },
}));

vi.mock("@/lib/observability/client", () => ({
  clientLogger: { error: mocks.logger },
}));

vi.mock("@/lib/trpc/client/trpc", () => ({
  trpc: {
    useUtils: () => cache.utils,
    page: {
      creationResult: {
        useQuery: () => ({
          data: mocks.confirmedCreation,
          isSuccess: Boolean(mocks.confirmedCreation),
          refetch: mocks.creationCheck,
        }),
      },
      adminDetail: {
        useQuery: () => ({
          data: mocks.detail,
          refetch: mocks.refetch,
          error: mocks.queryError,
        }),
      },
      create: { useMutation: () => ({ mutateAsync: mocks.create }) },
      update: { useMutation: () => ({ mutateAsync: mocks.update }) },
    },
  },
}));

vi.mock("@/app/admin/(dashboard)/page/edit/components/PageEditorForm", () => ({
  PageEditorForm: ({ form }: ComponentProps<typeof PageEditorForm>) => {
    mocks.form = form;
    return <output>{form.formState.isDirty ? "dirty" : "pristine"}</output>;
  },
}));

vi.mock(
  "@/app/admin/(dashboard)/page/edit/components/PageEditorActionButtons",
  async () => {
    const actual = await vi.importActual<
      typeof import("@/app/admin/(dashboard)/page/edit/components/PageEditorActionButtons")
    >("@/app/admin/(dashboard)/page/edit/components/PageEditorActionButtons");
    return {
      PageEditorActionButtons: (
        props: ComponentProps<typeof PageEditorActionButtons>,
      ) =>
        mocks.realActions ? (
          <actual.PageEditorActionButtons {...props} />
        ) : (
          <button
            disabled={props.loading}
            onClick={() => props.onSubmit(PageStatus.PUBLISHED)}
          >
            save
          </button>
        ),
    };
  },
);

import { PageEditorPage } from ".";

function LayoutHarness() {
  const [actions, setActions] = useState<HTMLElement | null>(null);
  const [title, setTitle] = useState<HTMLElement | null>(null);
  return (
    <AdminLayoutHeaderContext.Provider value={{ actions, title }}>
      <header>
        <span data-testid="page-title" ref={setTitle} />
        <div ref={setActions} />
      </header>
      <PageEditorPage />
    </AdminLayoutHeaderContext.Provider>
  );
}

const pageId = "123456789012345678901234";
const originalDetail = {
  id: pageId,
  version: 0,
  title: { zh: "原标题", en: "Original title" },
  content: { zh: "原内容", en: "Original content" },
  status: PageStatus.DRAFT,
  template: PageTemplate.DEFAULT,
} satisfies EditorDetail;

let cache: ReturnType<typeof createAdminListCache>;

describe("PageEditorPage", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.resetAllMocks();
    cache = createAdminListCache("page");
    localStorage.clear();
    sessionStorage.clear();
    mocks.confirmedCreation = null;
    mocks.searchId = null;
    mocks.queryError = null;
    mocks.detail = undefined;
    mocks.form = undefined;
    mocks.actorId = "draft-user";
    mocks.realActions = false;
    mocks.create.mockResolvedValue({ id: pageId, version: 0 });
    mocks.update.mockResolvedValue({ id: pageId, version: 1 });
    mocks.refetch.mockResolvedValue({ isSuccess: false });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  async function render(id: string | null = pageId) {
    mocks.searchId = id;
    await act(async () => root.render(<LayoutHarness />));
  }

  async function editTitle(zh = "未保存标题") {
    await act(async () => {
      requireDefined(mocks.form).setValue(
        "title",
        { zh, en: "Edited title" },
        { shouldDirty: true },
      );
    });
  }

  async function save() {
    await act(async () => container.querySelector("button")?.click());
  }

  it("does not submit incomplete create input", async () => {
    await render(null);
    await save();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(readPageCreationAttempt(mocks.actorId)).toBeNull();
    expect(container.querySelector("button")?.disabled).toBe(false);
  });

  it("rejects a locally invalid create command before storing or sending it", async () => {
    await render(null);
    await act(async () => {
      requireDefined(mocks.form).setValue("title", originalDetail.title);
      requireDefined(mocks.form).setValue("content", originalDetail.content);
    });
    const uuid = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValue("invalid-token");
    try {
      await save();
    } finally {
      uuid.mockRestore();
    }
    expect(mocks.create).not.toHaveBeenCalled();
    expect(readPageCreationAttempt(mocks.actorId)).toBeNull();
    expect(mocks.error).toHaveBeenCalledWith("提交失败，请检查表单内容");
  });

  it.each(["create", "update"])(
    "invalidates every fresh page list after %s",
    async (action) => {
      if (action === "update") mocks.detail = originalDetail;
      await render(action === "update" ? pageId : null);
      await act(async () => {
        requireDefined(mocks.form).setValue("title", originalDetail.title);
        requireDefined(mocks.form).setValue("content", originalDetail.content);
      });
      await save();
      expect(
        mocks[action === "update" ? "update" : "create"],
      ).toHaveBeenCalledTimes(1);
      expect(await cache.readLists()).toEqual([
        { title: "Saved title" },
        { title: "Saved title" },
      ]);
      expect(cache.reads).toBe(2);
    },
  );

  it.each(["create", "update"] as const)(
    "does not reinterpret a confirmed page %s when list refresh fails",
    async (action) => {
      if (action === "update") mocks.detail = originalDetail;
      await render(action === "update" ? pageId : null);
      await act(async () => {
        requireDefined(mocks.form).setValue("title", originalDetail.title);
        requireDefined(mocks.form).setValue("content", originalDetail.content);
      });
      vi.spyOn(cache.queryClient, "invalidateQueries").mockRejectedValueOnce(
        new Error("refresh unavailable"),
      );
      await save();
      expect(mocks[action]).toHaveBeenCalledTimes(1);
      expect(mocks.error).not.toHaveBeenCalled();
      if (action === "create")
        expect(mocks.push).toHaveBeenCalledWith(
          `/admin/page/edit?id=${pageId}`,
        );
    },
  );

  it("keeps fresh page lists untouched after a rejected write", async () => {
    mocks.detail = originalDetail;
    await render(pageId);
    mocks.update.mockRejectedValue({ data: { code: "FORBIDDEN" } });
    await save();
    expect(await cache.readLists()).toEqual([
      { title: "Old title" },
      { title: "Old title" },
    ]);
    expect(cache.reads).toBe(0);
  });

  it.each([
    [PageStatus.DRAFT, PageStatus.PUBLISHED, "发布", "更新"],
    [PageStatus.PUBLISHED, PageStatus.DRAFT, "撤回为草稿", "保存"],
  ] as const)(
    "keeps confirmed %s -> %s status for the next real action after failed refresh",
    async (initial, expected, transition, nextAction) => {
      mocks.realActions = true;
      mocks.detail = { ...originalDetail, status: initial };
      mocks.refetch.mockRejectedValue(new Error("refresh unavailable"));
      await render();
      const clickHeader = async (label: string) => {
        const button = Array.from(
          container.querySelectorAll<HTMLButtonElement>("header button"),
        ).find((item) => item.textContent === label);
        expect(button, label).toBeDefined();
        await act(async () => button?.click());
      };
      await clickHeader(transition);
      if (initial === PageStatus.PUBLISHED) {
        const confirm = document.querySelector<HTMLButtonElement>(
          '[role="alertdialog"] button[data-slot="alert-dialog-action"]',
        );
        expect(confirm).not.toBeNull();
        await act(async () => confirm?.click());
      }
      expect(mocks.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: expected, expectedVersion: 0 }),
      );
      await editTitle("next edit");
      await clickHeader(nextAction);
      expect(mocks.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: expected, expectedVersion: 1 }),
      );
    },
  );

  it.each([
    ["INTERNAL_SERVER_ERROR", "页面加载失败"],
    ["NOT_FOUND", "页面不存在或已被删除"],
  ])(
    "renders %s with working retry and list navigation",
    async (code, message) => {
      mocks.queryError = { data: { code } };
      await render();
      expect(container.querySelector('[role="alert"]')?.textContent).toContain(
        message,
      );
      expect(container.querySelector('[aria-busy="true"]')).toBeNull();
      expect(container.querySelector("header button")).toBeNull();
      expect(container.querySelector('a[href="/admin/page"]')).not.toBeNull();
      await act(async () => container.querySelector("button")?.click());
      expect(mocks.refetch).toHaveBeenCalledTimes(1);
      mocks.queryError = null;
      mocks.detail = originalDetail;
      await render();
      expect(container.querySelector('[role="alert"]')).toBeNull();
      expect(requireDefined(mocks.form).getValues("title")).toEqual(
        originalDetail.title,
      );
    },
  );

  it("shows not found when the page query succeeds with null", async () => {
    mocks.detail = null;
    await render(pageId);
    expect(container.textContent).toContain("页面不存在或已被删除");
    expect(container.querySelector("[inert]")).toBeNull();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("restores a local draft only after explicit choice", async () => {
    mocks.detail = originalDetail;
    await render();
    await editTitle("本地草稿");
    await act(async () => window.dispatchEvent(new Event("pagehide")));
    await act(async () => root.unmount());
    root = createRoot(container);
    await render();
    expect(requireDefined(mocks.form).getValues("title.zh")).toBe("原标题");
    const restore = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "恢复草稿",
    );
    expect(restore).toBeDefined();
    await act(async () => restore?.click());
    expect(requireDefined(mocks.form).getValues("title.zh")).toBe("本地草稿");
    expect(requireDefined(mocks.form).formState.isDirty).toBe(true);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("configures the new-page title and initializes default values", async () => {
    await render(null);

    expect(
      container.querySelector('[data-testid="page-title"]')?.textContent,
    ).toBe("添加新页面");
    expect(requireDefined(mocks.form).getValues()).toEqual({
      template: PageTemplate.DEFAULT,
      title: { zh: "", en: "" },
      content: { zh: "", en: "" },
    });
    expect(container.querySelector("output")?.textContent).toBe("pristine");
  });

  it("keeps the new-page form editable during creation and preserves it on failure", async () => {
    const create = Promise.withResolvers<{ id: string }>();
    mocks.create.mockReturnValue(create.promise);
    await render(null);
    await act(async () => {
      requireDefined(mocks.form).setValue("title", originalDetail.title);
      requireDefined(mocks.form).setValue("content", originalDetail.content);
    });
    expect(container.querySelector("[inert]")).toBeNull();

    await save();

    const pendingForm = container.querySelector("[inert][aria-busy='true']");
    expect(pendingForm).toBeNull();
    await act(async () => create.reject(new Error("create unavailable")));

    expect(container.querySelector("[inert]")).toBeNull();
    expect(container.querySelector("[aria-busy='true']")).toBeNull();
    expect(requireDefined(mocks.form).getValues("title")).toEqual(
      originalDetail.title,
    );
  });

  it("keeps existing-page forms interactive while an update is pending", async () => {
    mocks.detail = originalDetail;
    const update = Promise.withResolvers<{ id: string }>();
    mocks.update.mockReturnValue(update.promise);
    await render();
    await save();

    expect(container.querySelector("[inert]")).toBeNull();
    expect(container.querySelector("[aria-busy='true']")).toBeNull();
    await editTitle("保存期间继续编辑");
    await act(async () => update.resolve({ id: pageId }));

    expect(requireDefined(mocks.form).getValues("title")?.zh).toBe(
      "保存期间继续编辑",
    );
    expect(requireDefined(mocks.form).formState.isDirty).toBe(true);
  });

  it("hydrates detail when the initial request finishes", async () => {
    await render();
    expect(container.querySelector("[inert][aria-busy='true']")).not.toBeNull();
    const action = requireDefined(container.querySelector("header button"));
    expect(action.closest("[inert]")).toBeNull();
    expect(action.hasAttribute("disabled")).toBe(true);
    await save();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    mocks.detail = originalDetail;
    await render();

    expect(container.querySelector("[inert]")).toBeNull();
    expect(
      container.querySelector("header button")?.hasAttribute("disabled"),
    ).toBe(false);
    expect(
      container.querySelector('[data-testid="page-title"]')?.textContent,
    ).toBe("修改页面");
    expect(requireDefined(mocks.form).getValues()).toEqual({
      title: originalDetail.title,
      content: originalDetail.content,
      status: PageStatus.DRAFT,
      template: PageTemplate.DEFAULT,
    });
    expect(requireDefined(mocks.form).formState.isDirty).toBe(false);
  });

  it("preserves dirty title, content, and template during same-page refetch", async () => {
    mocks.detail = originalDetail;
    await render();
    await editTitle();
    await act(async () => {
      const form = requireDefined(mocks.form);
      form.setValue(
        "content",
        { zh: "未保存内容", en: "Edited content" },
        { shouldDirty: true },
      );
      form.setValue("template", PageTemplate.FRIENDLY_LINKS, {
        shouldDirty: true,
      });
    });
    mocks.detail = {
      ...originalDetail,
      title: { zh: "后台标题", en: "Server" },
    };
    await render();

    const form = requireDefined(mocks.form);
    expect(form.getValues("title")).toEqual({
      zh: "未保存标题",
      en: "Edited title",
    });
    expect(form.getValues("content")).toEqual({
      zh: "未保存内容",
      en: "Edited content",
    });
    expect(form.getValues("template")).toBe(PageTemplate.FRIENDLY_LINKS);
    expect(form.formState.isDirty).toBe(true);
  });

  it("refreshes a pristine form from newer detail", async () => {
    mocks.detail = originalDetail;
    await render();
    mocks.detail = { ...originalDetail, title: { zh: "新标题", en: "New" } };
    await render();

    const form = requireDefined(mocks.form);
    expect(form.getValues("title")).toEqual(mocks.detail.title);
    expect(form.formState.isDirty).toBe(false);
  });

  it.each([null, "234567890123456789012345"])(
    "clears an old draft when navigating to %s before its detail arrives",
    async (nextId) => {
      mocks.detail = originalDetail;
      await render();
      await editTitle();
      // The old query snapshot may remain visible during the route transition.
      await render(nextId);

      expect(requireDefined(mocks.form).getValues()).toEqual({
        template: PageTemplate.DEFAULT,
        title: { zh: "", en: "" },
        content: { zh: "", en: "" },
      });
      expect(requireDefined(mocks.form).formState.isDirty).toBe(false);

      if (nextId) {
        mocks.detail = {
          ...originalDetail,
          id: nextId,
          title: { zh: "新页面", en: "Next page" },
        };
        await render(nextId);
        expect(requireDefined(mocks.form).getValues("title")).toEqual(
          mocks.detail.title,
        );
      }
    },
  );

  it("replaces the old draft when navigating to an already-loaded page", async () => {
    mocks.detail = originalDetail;
    await render();
    await editTitle();
    const nextId = "234567890123456789012345";
    mocks.detail = { ...originalDetail, id: nextId };
    await render(nextId);

    expect(requireDefined(mocks.form).getValues("title")).toEqual(
      originalDetail.title,
    );
    expect(requireDefined(mocks.form).formState.isDirty).toBe(false);
  });

  it.each([
    { publicSync: "completed", refresh: "success" },
    { publicSync: "degraded", refresh: "success" },
    { publicSync: "completed", refresh: "cached error" },
    { publicSync: "degraded", refresh: "cached error" },
    { publicSync: "completed", refresh: "rejection" },
    { publicSync: "degraded", refresh: "rejection" },
  ])(
    "marks committed $publicSync values pristine (refresh: $refresh)",
    async ({ publicSync, refresh }) => {
      mocks.detail = originalDetail;
      mocks.update.mockResolvedValue({ id: pageId, version: 1, publicSync });
      await render();
      await editTitle("保存标题");
      if (refresh === "rejection") {
        mocks.refetch.mockRejectedValue(new Error("refetch unavailable"));
      } else if (refresh === "cached error") {
        mocks.refetch.mockResolvedValue({
          data: originalDetail,
          isSuccess: false,
          isError: true,
        });
      } else {
        mocks.refetch.mockResolvedValue({ isSuccess: true });
      }
      await save();
      await render();

      const form = requireDefined(mocks.form);
      expect(form.getValues("title")).toEqual({
        zh: "保存标题",
        en: "Edited title",
      });
      expect(form.getValues("status")).toBe(PageStatus.PUBLISHED);
      expect(form.formState.isDirty).toBe(false);
      const warnings = [
        ...(refresh !== "success" ? ["已保存，列表待刷新，请勿重复提交"] : []),
        ...(publicSync === "degraded"
          ? ["已保存，公开内容同步未完成，请稍后检查公开页面"]
          : []),
      ];
      expect(mocks.warning).toHaveBeenCalledTimes(warnings.length);
      for (const warning of warnings)
        expect(mocks.warning).toHaveBeenCalledWith(warning);
      if (warnings.length) expect(mocks.success).not.toHaveBeenCalled();
      else expect(mocks.success).toHaveBeenCalledExactlyOnceWith("更新成功");
      expect(mocks.update).toHaveBeenCalledOnce();
      expect(mocks.refetch).toHaveBeenCalledOnce();
      expect(mocks.error).not.toHaveBeenCalled();
      expect(mocks.push).not.toHaveBeenCalled();
    },
  );

  it("keeps edits made while saving and compares them against the saved baseline", async () => {
    mocks.detail = originalDetail;
    const update = Promise.withResolvers<{ id: string }>();
    mocks.update.mockReturnValue(update.promise);
    await render();
    await editTitle("提交标题");
    await save();
    await editTitle("保存期间继续编辑");
    const savedDetail = {
      ...originalDetail,
      title: { zh: "提交标题", en: "Edited title" },
      status: PageStatus.PUBLISHED,
    };
    mocks.refetch.mockImplementation(async () => {
      mocks.detail = savedDetail;
      return { data: savedDetail, isSuccess: true };
    });
    await act(async () => update.resolve({ id: pageId }));
    await render();

    const form = requireDefined(mocks.form);
    expect(form.getValues("title")).toEqual({
      zh: "保存期间继续编辑",
      en: "Edited title",
    });
    expect(form.formState.isDirty).toBe(true);
    expect(form.formState.defaultValues?.title).toEqual(savedDetail.title);

    await editTitle("提交标题");
    expect(requireDefined(mocks.form).formState.isDirty).toBe(false);
  });

  it("keeps the draft dirty when saving fails", async () => {
    mocks.detail = originalDetail;
    mocks.update.mockRejectedValue(new Error("save unavailable"));
    await render();
    await editTitle();
    await save();

    expect(requireDefined(mocks.form).getValues("title")?.zh).toBe(
      "未保存标题",
    );
    expect(requireDefined(mocks.form).formState.isDirty).toBe(true);
    expect(mocks.refetch).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith(
      "保存结果暂时无法确认，本地内容已保留，请先核对",
    );
  });

  it("does not reset the next page when an earlier save finishes", async () => {
    mocks.detail = originalDetail;
    const update = Promise.withResolvers<{ id: string }>();
    mocks.update.mockReturnValue(update.promise);
    await render();
    await editTitle();
    await save();
    const nextId = "234567890123456789012345";
    mocks.detail = { ...originalDetail, id: nextId };
    await render(nextId);
    await editTitle("下一页未保存标题");
    await act(async () => update.resolve({ id: pageId }));

    expect(requireDefined(mocks.form).getValues("title")?.zh).toBe(
      "下一页未保存标题",
    );
    expect(requireDefined(mocks.form).formState.isDirty).toBe(true);
    expect(mocks.refetch).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.warning).not.toHaveBeenCalled();
    expect(await cache.readLists()).toEqual([
      { title: "Saved title" },
      { title: "Saved title" },
    ]);
  });
  it("keeps StrictMode A → B → A edits when the first visit finishes saving", async () => {
    const pending = Promise.withResolvers<{ id: string; version: number }>();
    const next = Promise.withResolvers<{ id: string; version: number }>();
    mocks.update
      .mockReturnValueOnce(pending.promise)
      .mockReturnValueOnce(next.promise);
    mocks.refetch.mockResolvedValue({ isSuccess: true });
    const renderStrict = async (id: string) => {
      mocks.searchId = id;
      mocks.detail = { ...originalDetail, id };
      await act(async () =>
        root.render(
          <React.StrictMode>
            <LayoutHarness />
          </React.StrictMode>,
        ),
      );
    };
    await renderStrict(pageId);
    await editTitle("first visit");
    await save();
    await renderStrict("234567890123456789012345");
    await renderStrict(pageId);
    await editTitle("return visit");
    expect(container.querySelector("button")?.disabled).toBe(false);
    await save();
    await act(async () => pending.resolve({ id: pageId, version: 1 }));
    expect(requireDefined(mocks.form).getValues("title.zh")).toBe(
      "return visit",
    );
    expect(requireDefined(mocks.form).formState.isDirty).toBe(true);
    expect(mocks.refetch).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
    expect(container.querySelector("button")?.disabled).toBe(true);
    expect(mocks.update).toHaveBeenCalledTimes(2);
    expect(mocks.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ expectedVersion: 0 }),
    );
    await act(async () => next.resolve({ id: pageId, version: 2 }));
    expect(mocks.refetch).toHaveBeenCalledOnce();
    expect(mocks.success).toHaveBeenCalledOnce();
    expect(container.querySelector("button")?.disabled).toBe(false);
  });

  it("suppresses save feedback after unmounting during the detail refresh", async () => {
    mocks.detail = originalDetail;
    const refresh = Promise.withResolvers<{ isSuccess: boolean }>();
    mocks.refetch.mockReturnValue(refresh.promise);
    await render();
    await save();
    expect(mocks.refetch).toHaveBeenCalledOnce();
    await act(async () => root.unmount());
    root = createRoot(container);
    await act(async () => refresh.resolve({ isSuccess: true }));
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("releases the old save when a cached editor is hidden and revealed", async () => {
    mocks.detail = originalDetail;
    mocks.searchId = pageId;
    const pending = Promise.withResolvers<{ id: string; version: number }>();
    mocks.update.mockReturnValueOnce(pending.promise);
    const show = (mode: "visible" | "hidden") =>
      act(async () =>
        root.render(
          <React.Activity mode={mode}>
            <LayoutHarness />
          </React.Activity>,
        ),
      );
    await show("visible");
    await save();
    expect(container.querySelector("button")?.disabled).toBe(true);
    await show("hidden");
    await show("visible");
    expect(container.querySelector("button")?.disabled).toBe(false);
    await save();
    await act(async () => pending.resolve({ id: pageId, version: 1 }));
    expect(mocks.update).toHaveBeenCalledTimes(2);
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });

  it("keeps the independent version after a dirty refetch and refreshes header closures after save", async () => {
    mocks.detail = originalDetail;
    await render();
    await editTitle("local");
    mocks.detail = { ...originalDetail, version: 7 };
    await render();
    await save();
    expect(mocks.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ expectedVersion: 0 }),
    );
    await editTitle("later");
    await save();
    expect(mocks.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ expectedVersion: 1 }),
    );
  });
  it("suppresses all old-account effects before refresh", async () => {
    mocks.detail = originalDetail;
    const pending = Promise.withResolvers<{ id: string; version: number }>();
    mocks.update.mockReturnValue(pending.promise);
    await render();
    await save();
    mocks.actorId = "next-user";
    await render();
    await act(async () => pending.resolve({ id: pageId, version: 1 }));
    expect(mocks.refetch).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("recovers its frozen input after another tab starts a separate creation", async () => {
    await render(null);
    await act(async () => {
      requireDefined(mocks.form).setValue("title", originalDetail.title, {
        shouldDirty: true,
      });
      requireDefined(mocks.form).setValue("content", originalDetail.content, {
        shouldDirty: true,
      });
    });
    mocks.create.mockRejectedValueOnce(new Error("response lost"));
    await save();
    const frozen = requireDefined(readPageCreationAttempt(mocks.actorId));
    await editTitle("later input");
    await act(async () => root.unmount());
    const otherTab = { ...frozen, creationToken: crypto.randomUUID() };
    const selectionKey = "honeycomb:draft:page:draft-user:creation-attempt";
    sessionStorage.removeItem(selectionKey);
    expect(writePageCreationAttempt(mocks.actorId, otherTab)).toBe(true);
    sessionStorage.setItem(selectionKey, frozen.creationToken);
    root = createRoot(container);
    await render(null);
    expect(mocks.create).toHaveBeenCalledTimes(1);
    mocks.creationCheck.mockResolvedValue({ isSuccess: true, data: null });
    mocks.create.mockResolvedValue({ id: pageId, version: 0 });
    const retry = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "已核对，重试原始创建",
    );
    await act(async () => retry?.click());
    expect(mocks.create).toHaveBeenLastCalledWith(frozen);
    expect(mocks.push).toHaveBeenCalledWith(`/admin/page/edit?id=${pageId}`);
    expect(
      readPageCreationAttempt(mocks.actorId, otherTab.creationToken),
    ).toEqual(otherTab);
  });
  it.each([true, false])(
    "keeps new typing during creation (backup succeeds=%s)",
    async (backupSucceeds) => {
      await render(null);
      await act(async () => {
        requireDefined(mocks.form).setValue("title", originalDetail.title);
        requireDefined(mocks.form).setValue("content", originalDetail.content);
      });
      const pending = Promise.withResolvers<{ id: string; version: number }>();
      mocks.create.mockReturnValue(pending.promise);
      await save();
      await editTitle("later creation edit");
      const key = `honeycomb:draft:page:draft-user:${pageId}`;
      const setItem = Storage.prototype.setItem;
      const storage = vi
        .spyOn(Storage.prototype, "setItem")
        .mockImplementation(function (this: Storage, k, v) {
          if (!backupSucceeds && k === key)
            throw new DOMException("quota", "QuotaExceededError");
          setItem.call(this, k, v);
        });
      try {
        await act(async () => pending.resolve({ id: pageId, version: 0 }));
        expect(mocks.create).toHaveBeenCalledOnce();
        if (backupSucceeds) {
          const saved = JSON.parse(localStorage.getItem(key) ?? "null");
          expect(saved.values.title.zh).toBe("later creation edit");
          expect(saved.values.baseVersion).toBe(0);
          expect(mocks.push).toHaveBeenCalledTimes(1);
        } else {
          expect(localStorage.getItem(key)).toBeNull();
          expect(requireDefined(mocks.form).getValues("title.zh")).toBe(
            "later creation edit",
          );
          expect(mocks.push).not.toHaveBeenCalled();
          expect(mocks.warning).toHaveBeenCalledWith(
            expect.stringContaining("后续编辑无法备份"),
          );
          expect(readPageCreationAttempt(mocks.actorId)).not.toBeNull();
          expect(container.textContent).toContain("恢复本地内容以核对");
        }
      } finally {
        storage.mockRestore();
      }
    },
  );
  it("blocks creation when frozen input cannot be persisted, without clearing input", async () => {
    await render(null);
    await act(async () => {
      requireDefined(mocks.form).setValue("title", originalDetail.title);
      requireDefined(mocks.form).setValue("content", originalDetail.content);
    });
    const storage = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });
    try {
      await save();
      expect(mocks.create).not.toHaveBeenCalled();
      expect(requireDefined(mocks.form).getValues("title")).toEqual(
        originalDetail.title,
      );
      expect(mocks.error).toHaveBeenCalledWith(
        "无法保存创建凭据，请允许浏览器本地存储后重试",
      );
    } finally {
      storage.mockRestore();
    }
  });
  it.each(["unsuccessful", "rejected"] as const)(
    "retains a conflicted page and its backup when latest-version read is %s",
    async (failure) => {
      mocks.detail = originalDetail;
      mocks.update.mockRejectedValue({ data: { code: "CONFLICT" } });
      await render();
      await editTitle("local conflict");
      await save();
      if (failure === "unsuccessful")
        mocks.refetch.mockResolvedValueOnce({
          isSuccess: false,
          data: { ...originalDetail, version: 7 },
        });
      else mocks.refetch.mockRejectedValueOnce(new Error("read unavailable"));
      const reload = requireDefined(
        Array.from(container.querySelectorAll("button")).find(
          (button) => button.textContent === "保留本地内容并加载最新版本",
        ),
      );
      await act(async () => reload.click());
      expect(mocks.refetch).toHaveBeenCalledOnce();
      expect(mocks.error).toHaveBeenCalledWith(
        "加载最新版本失败，本地内容已保留",
      );
      expect(requireDefined(mocks.form).getValues("title.zh")).toBe(
        "local conflict",
      );
      expect(container.textContent).toContain(
        "服务器版本已改变，本地编辑仍保留",
      );
      expect(
        JSON.parse(
          localStorage.getItem(`honeycomb:draft:page:draft-user:${pageId}`) ??
            "null",
        )?.values.title.zh,
      ).toBe("local conflict");
      expect(mocks.update).toHaveBeenCalledOnce();
    },
  );

  it("does not apply the previous page's latest version after navigating to another page", async () => {
    mocks.detail = originalDetail;
    mocks.update.mockRejectedValue({ data: { code: "CONFLICT" } });
    await render();
    await editTitle("old local edit");
    await save();
    const pending = Promise.withResolvers<{
      isSuccess: boolean;
      data: EditorDetail;
    }>();
    mocks.refetch.mockReturnValueOnce(pending.promise);
    const reload = requireDefined(
      Array.from(container.querySelectorAll("button")).find(
        (button) => button.textContent === "保留本地内容并加载最新版本",
      ),
    );
    await act(async () => reload.click());
    expect(mocks.refetch).toHaveBeenCalledOnce();
    const nextId = "234567890123456789012345";
    mocks.detail = { ...originalDetail, id: nextId };
    await render(nextId);
    await editTitle("next page local edit");
    await act(async () =>
      pending.resolve({
        isSuccess: true,
        data: { ...originalDetail, version: 7 },
      }),
    );
    expect(requireDefined(mocks.form).getValues("title.zh")).toBe(
      "next page local edit",
    );
    expect(requireDefined(mocks.form).formState.isDirty).toBe(true);
    expect(
      JSON.parse(
        localStorage.getItem(`honeycomb:draft:page:draft-user:${pageId}`) ??
          "null",
      )?.values.title.zh,
    ).toBe("old local edit");
    expect(mocks.update).toHaveBeenCalledOnce();
  });

  it("does not recreate a known page when a later lookup cannot find it", async () => {
    await render(null);
    await act(async () => {
      requireDefined(mocks.form).setValue("title", originalDetail.title);
      requireDefined(mocks.form).setValue("content", originalDetail.content);
    });
    mocks.create.mockRejectedValueOnce(new Error("lost response"));
    await save();
    const frozen = requireDefined(readPageCreationAttempt(mocks.actorId));
    await editTitle("later local edit");
    mocks.creationCheck.mockResolvedValueOnce({
      isSuccess: true,
      data: { id: pageId, version: 3 },
    });
    const key = `honeycomb:draft:page:draft-user:${pageId}`;
    const setItem = Storage.prototype.setItem;
    const storage = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, k, v) {
        if (k === key) throw new DOMException("quota", "QuotaExceededError");
        setItem.call(this, k, v);
      });
    try {
      const check = requireDefined(
        Array.from(container.querySelectorAll("button")).find(
          (button) => button.textContent === "核对上次结果并打开",
        ),
      );
      await act(async () => check.click());
      expect(mocks.creationCheck).toHaveBeenCalledOnce();
      expect(mocks.warning).toHaveBeenCalledWith(
        expect.stringContaining("后续编辑无法备份"),
      );
      expect(mocks.push).not.toHaveBeenCalled();
      expect(readPageCreationAttempt(mocks.actorId)).toEqual(frozen);
      mocks.creationCheck.mockResolvedValueOnce({
        isSuccess: true,
        data: null,
      });
      const retry = requireDefined(
        Array.from(container.querySelectorAll("button")).find(
          (button) => button.textContent === "已核对，重试原始创建",
        ),
      );
      await act(async () => retry.click());
      expect(mocks.creationCheck).toHaveBeenCalledTimes(2);
      expect(mocks.error).toHaveBeenCalledWith(
        "此前页面已无法确认，不能重试原始创建，请先核对页面列表",
      );
      expect(mocks.create).toHaveBeenCalledOnce();
      expect(mocks.push).not.toHaveBeenCalled();
      expect(readPageCreationAttempt(mocks.actorId)).toEqual(frozen);
      expect(requireDefined(mocks.form).getValues("title.zh")).toBe(
        "later local edit",
      );
    } finally {
      storage.mockRestore();
    }
  });

  it("keeps typing during explicit latest-version review instead of replacing it", async () => {
    mocks.detail = originalDetail;
    mocks.update.mockRejectedValue({ data: { code: "CONFLICT" } });
    await render();
    await editTitle("conflicted");
    await save();
    const pending = Promise.withResolvers<{
      isSuccess: boolean;
      data: EditorDetail;
    }>();
    mocks.refetch.mockReturnValue(pending.promise);
    const reload = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "保留本地内容并加载最新版本",
    );
    expect(reload?.closest('[role="status"]')?.getAttribute("data-slot")).toBe(
      "alert",
    );
    await act(async () => reload?.click());
    await editTitle("typed while reviewing");
    await act(async () =>
      pending.resolve({
        isSuccess: true,
        data: { ...originalDetail, version: 6 },
      }),
    );
    expect(requireDefined(mocks.form).getValues("title.zh")).toBe(
      "typed while reviewing",
    );
    expect(mocks.warning).toHaveBeenCalledWith(
      "加载期间有新的本地编辑，未替换表单，请核对后再次加载",
    );
  });
  it("retains the submitted snapshot when an update result is unknown and typing continued", async () => {
    mocks.detail = originalDetail;
    const pending = Promise.withResolvers<{ id: string; version: number }>();
    mocks.update.mockReturnValue(pending.promise);
    await render();
    await editTitle("submitted snapshot");
    await save();
    await editTitle("later unsaved typing");
    await act(async () => pending.reject(new Error("lost response")));
    expect(requireDefined(mocks.form).getValues("title.zh")).toBe(
      "later unsaved typing",
    );
    const restore = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "恢复本地内容以核对",
    );
    expect(restore?.closest('[role="status"]')?.getAttribute("data-slot")).toBe(
      "alert",
    );
    await act(async () => restore?.click());
    expect(requireDefined(mocks.form).getValues("title.zh")).toBe(
      "submitted snapshot",
    );
    expect(mocks.update).toHaveBeenCalledTimes(1);
  });

  it("requires confirmation before abandoning an unknown intent and never automatically creates", async () => {
    await render(null);
    await act(async () => {
      requireDefined(mocks.form).setValue("title", originalDetail.title);
      requireDefined(mocks.form).setValue("content", originalDetail.content);
    });
    mocks.create.mockRejectedValueOnce(new Error("lost response"));
    await save();
    const restart = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "已核对列表，开始新的创建",
    );
    expect(restart).toBeDefined();
    await act(async () => restart?.click());
    const dialog = requireDefined(
      document.querySelector<HTMLElement>('[role="alertdialog"]'),
    );
    const cancel = Array.from(dialog.querySelectorAll("button")).find(
      (button) => button.textContent === "取消",
    );
    expect(document.activeElement).toBe(cancel);
    const confirm = Array.from(dialog.querySelectorAll("button")).find(
      (button) => button.textContent === "确定",
    );
    await act(async () => confirm?.click());
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(
      localStorage.getItem("honeycomb:draft:page:draft-user:creation-attempt"),
    ).toBeNull();
    expect(requireDefined(mocks.form).getValues("title")).toEqual(
      originalDetail.title,
    );
  });
});

vi.mock("@/app/admin/(dashboard)/draft/use-creation-result", async () => {
  const { trpc } = await import("@/lib/trpc/client/trpc");
  return {
    useCreationResult: (
      kind: "post" | "page",
      creationToken: string | undefined,
      actorId: string | undefined,
    ) =>
      trpc[kind].creationResult.useQuery(
        { creationToken: creationToken ?? "" },
        { enabled: Boolean(actorId && creationToken), retry: false },
      ),
  };
});
