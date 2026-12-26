"use client";

import { ModalType } from "@/app/admin/(dashboard)/types/modal-type";
import { ModalTypeName } from "@/app/admin/(dashboard)/types/modal-type-name";
import { DynamicForm } from "@/components/DynamicForm";
import { TagInsertSchema } from "@/features/tag/schemas/tag.insert.schema";
import { TagUpdateSchema } from "@/features/tag/schemas/tag.update.schema";
import { Dialog } from "@/components/Dialog";
import type { TagRecord as TagEntity } from "@/features/tag/types/tag.record";
import type { FieldConfig } from "@/components/DynamicForm/types";
import type { AdminDialogState } from "@/app/admin/(dashboard)/lib/action-state";
import type { TagInsertInput } from "@/features/tag/types/tag.insert";
import type { TagUpdate } from "@/features/tag/types/tag.update";

const tagFields: FieldConfig[] = [
  {
    label: "标签名称",
    name: "name",
    type: "text",
    placeholder: "请输入标签名称",
    multiLang: true,
  },
];

export type TagFormDialogProps = {
  state: AdminDialogState<TagEntity>;
  onOpenChange: (open: boolean) => void;
  onCreate: (values: TagInsertInput) => void | Promise<void>;
  onUpdate: (values: TagUpdate) => void | Promise<void>;
};

export default function TagFormDialog({
  state,
  onOpenChange,
  onCreate,
  onUpdate,
}: TagFormDialogProps) {
  const { type = ModalType.ADD, open, record } = state;

  return (
    <Dialog
      title={`${type === ModalType.EDIT ? ModalTypeName.EDIT : ModalTypeName.ADD}标签`}
      open={open}
      onOpenChange={onOpenChange}
    >
      {type === ModalType.EDIT ? (
        <DynamicForm
          key={`edit:${record?.id}:${open}`}
          defaultValues={
            record
              ? {
                  id: record.id,
                  name: record.name ?? undefined,
                }
              : undefined
          }
          schema={TagUpdateSchema}
          fields={tagFields}
          onSubmit={onUpdate}
        />
      ) : (
        <DynamicForm
          key={`add:${open}`}
          defaultValues={
            record ? { name: record.name ?? undefined } : undefined
          }
          schema={TagInsertSchema}
          fields={tagFields}
          onSubmit={onCreate}
        />
      )}
    </Dialog>
  );
}
