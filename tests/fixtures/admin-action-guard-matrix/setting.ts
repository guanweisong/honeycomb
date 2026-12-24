import { Permission } from "@/lib/auth/permissions";
import type { ActionGuardFile } from "@tests/helpers/admin-action-guard-types";

export const settingActionGuardMatrix: readonly ActionGuardFile[] = [
  {
    sourcePath:
      "src/app/admin/(dashboard)/setting/components/SettingClient/index.tsx",
    actions: [
      {
        id: "setting.update",
        permission: Permission.settingUpdate,
        control: {
          tag: "LoadingButton",
          attribute: "disabled",
        },
        guard: {
          kind: "ancestor",
          polarity: "positive",
        },
      },
    ],
  },
];
