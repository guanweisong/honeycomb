"use client";

import { useState } from "react";
import { Trash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/Dialog";

type DeleteConfirmationProps = {
  onOK: () => void | boolean | Promise<void | boolean>;
  disabled?: boolean;
  description?: string;
  size?: "sm" | "default";
} & (
  | { batch: true; count: number; ariaLabel?: never }
  | { batch?: false; count?: never; ariaLabel: string }
);

/** Freeze the displayed scope and action closure when the user opens the confirmation. */
export function DeleteConfirmation({
  batch,
  count,
  ariaLabel,
  disabled,
  onOK,
  description,
  size,
}: DeleteConfirmationProps) {
  const message =
    description ??
    (batch
      ? `将删除已选中的 ${count} 条记录，此操作不可撤销。`
      : "此操作不可撤销。");
  const [confirmation, setConfirmation] = useState<{
    onOK: typeof onOK;
    description: string;
  } | null>(null);
  return (
    <Dialog
      open={confirmation !== null}
      onOpenChange={(open) =>
        setConfirmation(open ? { onOK, description: message } : null)
      }
      trigger={
        <Button
          type="button"
          variant={batch ? "outline" : "secondary"}
          size={size ?? (batch ? "default" : "sm")}
          disabled={disabled}
          aria-label={ariaLabel}
        >
          <Trash
            aria-hidden="true"
            data-icon={batch ? "inline-start" : undefined}
          />
          {batch ? "批量删除" : null}
        </Button>
      }
      type="danger"
      title="确定要删除吗？"
      description={confirmation?.description ?? message}
      onOK={confirmation?.onOK ?? onOK}
    />
  );
}
