import { Permission } from "@/lib/auth/permissions";
import type { ActionGuardFile } from "@tests/helpers/admin-action-guard-types";

export const tagActionGuardMatrix: readonly ActionGuardFile[] = [
  {
    sourcePath: "src/app/admin/(dashboard)/tag/page.tsx",
    actions: [
      {
        id: "tag.create",
        permission: Permission.tagCreate,
        control: {
          tag: "Button",
          attribute: "onClick",
          reference: "handleAddNew",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "tag.update",
        permission: Permission.tagUpdate,
        control: {
          tag: "Button",
          attribute: "onClick",
          call: { callee: "handleEditItem" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "tag.delete",
        permission: Permission.tagDelete,
        control: {
          tag: "DeleteConfirmation",
          attribute: "onOK",
          call: { callee: "handleDeleteItem" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "tag.delete-batch",
        permission: Permission.tagDelete,
        control: {
          tag: "DeleteConfirmation",
          attribute: "onOK",
          reference: "handleDeleteBatch",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "tag.selection",
        permission: Permission.tagDelete,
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
