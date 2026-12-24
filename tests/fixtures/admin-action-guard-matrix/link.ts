import { Permission } from "@/lib/auth/permissions";
import type { ActionGuardFile } from "@tests/helpers/admin-action-guard-types";

export const linkActionGuardMatrix: readonly ActionGuardFile[] = [
  {
    sourcePath:
      "src/app/admin/(dashboard)/link/components/LinkPageShell/index.tsx",
    actions: [
      {
        id: "link.create",
        permission: Permission.linkCreate,
        control: {
          tag: "Button",
          attribute: "onClick",
          reference: "handleAddNew",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "link.update",
        permission: Permission.linkUpdate,
        control: {
          tag: "Button",
          attribute: "onClick",
          call: { callee: "handleEditItem" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "link.delete",
        permission: Permission.linkDelete,
        control: {
          tag: "DeleteConfirmation",
          attribute: "onOK",
          call: { callee: "handleDeleteItem" },
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "link.delete-batch",
        permission: Permission.linkDelete,
        control: {
          tag: "DeleteConfirmation",
          attribute: "onOK",
          reference: "handleDeleteBatch",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "link.selection",
        permission: Permission.linkDelete,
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
