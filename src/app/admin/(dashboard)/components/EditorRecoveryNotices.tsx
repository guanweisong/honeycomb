"use client";

import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  LoadingButton,
  type LoadingButtonProps,
} from "@/components/LoadingButton";

/** A shared status notice; editors retain their own messages and recovery flows. */
export function EditorRecoveryNotice({
  message,
  children,
  className = "mb-4 rounded-md border-amber-300 p-3",
}: {
  message: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Alert role="status" className={className}>
      <AlertDescription className="text-inherit">{message}</AlertDescription>
      {children && <div className="mt-2 flex flex-wrap gap-3">{children}</div>}
    </Alert>
  );
}

export function RecoveryAction(props: LoadingButtonProps) {
  return (
    <LoadingButton
      variant="link"
      size="xs"
      type="button"
      className="h-auto p-0 text-inherit font-normal underline"
      {...props}
    />
  );
}
