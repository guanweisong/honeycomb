import { Permission } from "@/lib/auth/permissions";
import type { ActionGuardFile } from "@tests/helpers/admin-action-guard-types";

export const postActionGuardMatrix: readonly ActionGuardFile[] = [
  {
    sourcePath:
      "src/app/admin/(dashboard)/post/edit/components/MultiTag/index.tsx",
    actions: [
      {
        id: "post-tags.manage",
        permission: Permission.postManageTags,
        control: {
          tag: "Button",
          attribute: "onClick",
          call: { callee: "removeTag" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-tags.add",
        permission: Permission.postManageTags,
        control: {
          tag: "CommandItem",
          attribute: "onSelect",
          call: { callee: "addTag" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-tags.create-tag",
        permission: Permission.tagCreate,
        control: {
          tag: "LoadingButton",
          attribute: "onClick",
          call: { callee: "createNewTag" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
    ],
  },
  {
    sourcePath:
      "src/app/admin/(dashboard)/post/edit/components/PostEditorActions/index.tsx",
    actions: [
      {
        id: "post-editor.create",
        permission: Permission.postCreate,
        control: {
          tag: "LoadingButton",
          attribute: "onClick",
          call: { callee: "submit", argument: "PostStatus.DRAFT" },
          label: "保存草稿",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-editor.create-publish",
        when: { name: "isEdit", value: false },
        permission: Permission.postCreate,
        control: {
          tag: "LoadingButton",
          attribute: "onClick",
          call: { callee: "submit", argument: "PostStatus.PUBLISHED" },
          label: "发布",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-editor.update",
        permission: Permission.postUpdate,
        control: {
          tag: "LoadingButton",
          attribute: "onClick",
          call: { callee: "submit", argument: "PostStatus.TO_AUDIT" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-editor.update-published",
        permission: Permission.postUpdate,
        control: {
          tag: "LoadingButton",
          attribute: "onClick",
          call: { callee: "submit", argument: "PostStatus.PUBLISHED" },
          label: "更新",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-editor.update-publish",
        when: { name: "isEdit", value: true },
        permission: Permission.postUpdate,
        control: {
          tag: "LoadingButton",
          attribute: "onClick",
          call: { callee: "submit", argument: "PostStatus.PUBLISHED" },
          label: "发布",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-editor.update-withdraw",
        permission: Permission.postUpdate,
        control: {
          tag: "Dialog",
          attribute: "onOK",
          call: { callee: "submit", argument: "PostStatus.DRAFT" },
          label: "撤回为草稿",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
    ],
  },
  {
    sourcePath:
      "src/app/admin/(dashboard)/post/edit/components/PostSidebarFields/index.tsx",
    actions: [
      {
        id: "post-sidebar.create-category",
        permission: Permission.categoryCreate,
        control: {
          tag: "Button",
          attribute: "onClick",
          reference: "onCreateCategory",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
    ],
  },
  {
    sourcePath:
      "src/app/admin/(dashboard)/post/list/components/PostListClient/index.tsx",
    actions: [
      {
        id: "post-list.create",
        permission: Permission.postCreate,
        control: {
          tag: "Link",
          attribute: "href",
          expression: '"/admin/post/edit"',
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-list.update",
        permission: Permission.postUpdate,
        control: {
          tag: "Link",
          attribute: "href",
          expression: "`/admin/post/edit?id=${row.id}`",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-list.delete",
        permission: Permission.postDelete,
        control: {
          tag: "DeleteConfirmation",
          attribute: "onOK",
          call: { callee: "handleConfirmDelete", argument: "row.id" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-list.delete-batch",
        permission: Permission.postDelete,
        control: {
          tag: "DeleteConfirmation",
          attribute: "onOK",
          call: { callee: "handleConfirmDelete", argument: "selectedRows" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "post-list.selection",
        permission: Permission.postDelete,
        control: {
          tag: "DataTable",
          attribute: "onSelectedRowIdsChange",
          expression: "tableState.setSelectedRowIds",
        },
        guard: {
          kind: "attribute",
          attribute: "selectableRows",
          polarity: "positive",
        },
      },
    ],
  },
];
