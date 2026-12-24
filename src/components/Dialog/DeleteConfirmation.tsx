"use client";

import { Trash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/Dialog";

type DeleteConfirmationProps = {
  onOK: () => void | boolean | Promise<void | boolean>;
  disabled?: boolean;
  description?: string;
  size?: "sm" | "default";
} & ({ batch: true; ariaLabel?: never } | { batch?: false; ariaLabel: string });

/** Common delete UI; the caller owns permission, target snapshot and write result. */
export function DeleteConfirmation({
  batch,
  ariaLabel,
  disabled,
  onOK,
  description,
  size,
}: DeleteConfirmationProps) {
  return (
    <Dialog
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
      description={description}
      onOK={onOK}
    />
  );
}
