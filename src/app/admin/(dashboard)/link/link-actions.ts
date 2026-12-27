"use client";

import type { LinkInsert } from "@/features/link/types/link.insert";
import type { LinkUpdate } from "@/features/link/types/link.update";
import type { LinkRecord as LinkEntity } from "@/features/link/types/link.record";
import { useAdminRecordActions } from "@/app/admin/(dashboard)/lib/use-admin-record-actions";
import { trpc } from "@/lib/trpc/client/trpc";
import {
  submitAdminRecordUpdate,
  type AdminDialogState,
  type AdminListActionOptions,
  type AdminRecordUpdateOptions,
} from "@/app/admin/(dashboard)/lib/action-state";

export type LinkDialogState = AdminDialogState<LinkEntity>;

type SubmitLinkUpdateOptions = AdminRecordUpdateOptions<LinkEntity, LinkUpdate>;

export function submitLinkUpdate(options: SubmitLinkUpdateOptions) {
  return submitAdminRecordUpdate(options, "缺少记录ID");
}

export function useLinkActions(options: AdminListActionOptions<LinkEntity>) {
  const utils = trpc.useUtils();
  const refetch = async () => {
    await utils.link.adminIndex
      .invalidate(undefined, { refetchType: "none" })
      .catch(() => {});
    return options.refetch();
  };
  const create = trpc.link.create.useMutation();
  const update = trpc.link.update.useMutation();
  const destroy = trpc.link.destroy.useMutation();
  return useAdminRecordActions<LinkEntity, LinkInsert, LinkUpdate>(
    { ...options, refetch },
    {
      create: create.mutateAsync,
      update: (record, values, feedback) =>
        submitLinkUpdate({
          ...feedback,
          record,
          values,
          update: update.mutateAsync,
        }),
      destroy: destroy.mutateAsync,
    },
  );
}
