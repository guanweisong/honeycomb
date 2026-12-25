"use client";

import type { TagInsertInput } from "@/features/tag/types/tag.insert";
import type { TagRecord } from "@/features/tag/types/tag.record";
import type { TagUpdate } from "@/features/tag/types/tag.update";
import { trpc } from "@/lib/trpc/client/trpc";
import { useAdminRecordActions } from "@/app/admin/(dashboard)/lib/use-admin-record-actions";
import {
  runAdminMutation,
  withAdminRecordId,
  type AdminListActionOptions,
  type AdminMutationFeedback,
  type AdminTargetMutationState,
} from "@/app/admin/(dashboard)/lib/action-state";

type SubmitTagUpdateOptions = AdminMutationFeedback & {
  record?: TagRecord;
  values: TagUpdate;
  update: (input: TagUpdate) => Promise<unknown>;
};

export async function submitTagUpdate({
  record,
  values,
  update,
  ...feedback
}: SubmitTagUpdateOptions): Promise<AdminTargetMutationState> {
  if (!record?.id) {
    feedback.notifyError("标签不存在，无法更新");
    return "missing-target";
  }

  return runAdminMutation({
    ...feedback,
    input: withAdminRecordId(record, values),
    mutate: update,
    successMessage: "更新成功",
    errorMessage: "更新失败",
  });
}

export function useTagActions(options: AdminListActionOptions<TagRecord>) {
  const create = trpc.tag.create.useMutation();
  const update = trpc.tag.update.useMutation();
  const destroy = trpc.tag.destroy.useMutation();
  return useAdminRecordActions<TagRecord, TagInsertInput, TagUpdate>(options, {
    create: create.mutateAsync,
    update: (record, values, feedback) =>
      submitTagUpdate({
        ...feedback,
        record,
        values,
        update: update.mutateAsync,
      }),
    destroy: destroy.mutateAsync,
  });
}
