import { Permission } from "@/lib/auth/permissions";
import type { ActionGuardFile } from "@tests/helpers/admin-action-guard-types";

export const menuActionGuardMatrix: readonly ActionGuardFile[] = [
  {
    sourcePath:
      "src/app/admin/(dashboard)/menu/components/MenuPageShell/index.tsx",
    actions: [
      {
        id: "menu.update",
        permission: Permission.menuUpdate,
        control: {
          tag: "LoadingButton",
          attribute: "onClick",
          reference: "submit",
        },
        guard: { kind: "ancestor", polarity: "positive" },
      },
    ],
  },
];
