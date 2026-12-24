import { Permission } from "@/lib/auth/permissions";
import type { ActionGuardFile } from "@tests/helpers/admin-action-guard-types";

export const commentActionGuardMatrix: readonly ActionGuardFile[] = [
  {
    sourcePath:
      "src/app/admin/(dashboard)/comment/components/CommentPageShell/index.tsx",
    actions: [
      {
        id: "comment.moderate",
        permission: Permission.commentModerate,
        control: {
          tag: "DataTable",
          attribute: "rowActions",
          call: { callee: "renderOpt" },
        },
        guard: {
          kind: "attribute",
          attribute: "rowActions",
          polarity: "positive",
        },
      },
      {
        id: "comment.delete-batch",
        permission: Permission.commentModerate,
        control: {
          tag: "DeleteConfirmation",
          attribute: "onOK",
          reference: "handleDeleteBatch",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
      {
        id: "comment.selection",
        permission: Permission.commentModerate,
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
