"use client";

import type { TagInsertInput } from "@/features/tag/types/tag.insert";
import type { TagRecord } from "@/features/tag/types/tag.record";
import type { TagUpdate } from "@/features/tag/types/tag.update";
import { trpc } from "@/lib/trpc/client/trpc";
import { useAdminRecordActions } from "@/app/admin/(dashboard)/lib/use-admin-record-actions";
import {
  submitAdminRecordUpdate,
  type AdminListActionOptions,
  type AdminRecordUpdateOptions,
} from "@/app/admin/(dashboard)/lib/action-state";

type SubmitTagUpdateOptions = AdminRecordUpdateOptions<TagRecord, TagUpdate>;

export function submitTagUpdate(options: SubmitTagUpdateOptions) {
  return submitAdminRecordUpdate(options, "标签不存在，无法更新");
}

export function useTagActions(options: AdminListActionOptions<TagRecord>) {
  const utils = trpc.useUtils();
  const refetch = async () => {
    await utils.tag.index
      .invalidate(undefined, { refetchType: "none" })
      .catch(() => {});
    return options.refetch();
  };
  const create = trpc.tag.create.useMutation();
  const update = trpc.tag.update.useMutation();
  const destroy = trpc.tag.destroy.useMutation();
  return useAdminRecordActions<TagRecord, TagInsertInput, TagUpdate>(
    { ...options, refetch },
    {
      create: create.mutateAsync,
      update: (record, values, feedback) =>
        submitTagUpdate({
          ...feedback,
          record,
          values,
          update: update.mutateAsync,
        }),
      destroy: destroy.mutateAsync,
    },
  );
}
