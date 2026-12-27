"use client";

import type { UserInsert } from "@/features/user/types/user.insert";
import type { UserUpdate } from "@/features/user/types/user.update";
import type { UserRecord as UserEntity } from "@/features/user/types/user.record";
import { useAdminRecordActions } from "@/app/admin/(dashboard)/lib/use-admin-record-actions";
import { trpc } from "@/lib/trpc/client/trpc";
import {
  submitAdminRecordUpdate,
  type AdminDialogState,
  type AdminListActionOptions,
  type AdminRecordUpdateOptions,
} from "@/app/admin/(dashboard)/lib/action-state";

export type UserDialogState = AdminDialogState<UserEntity>;

type SubmitUserUpdateOptions = AdminRecordUpdateOptions<UserEntity, UserUpdate>;

export function submitUserUpdate(options: SubmitUserUpdateOptions) {
  return submitAdminRecordUpdate(options, "缺少用户ID", (record, values) => {
    const { name, ...remainingValues } = values;
    // The form resolver trims names; legacy stored display names may not be trimmed.
    return name === undefined || name.trim() === record.name?.trim()
      ? remainingValues
      : values;
  });
}

export function useUserActions(options: AdminListActionOptions<UserEntity>) {
  const utils = trpc.useUtils();
  const refetch = async () => {
    await utils.user.index
      .invalidate(undefined, { refetchType: "none" })
      .catch(() => {});
    return options.refetch();
  };
  const create = trpc.user.create.useMutation();
  const update = trpc.user.update.useMutation();
  const destroy = trpc.user.destroy.useMutation();
  return useAdminRecordActions<UserEntity, UserInsert, UserUpdate>(
    { ...options, refetch },
    {
      create: create.mutateAsync,
      update: (record, values, feedback) =>
        submitUserUpdate({
          ...feedback,
          record,
          values,
          update: update.mutateAsync,
        }),
      destroy: destroy.mutateAsync,
    },
  );
}
