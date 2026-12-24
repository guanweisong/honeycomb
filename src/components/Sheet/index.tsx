import * as React from "react";
import {
  Sheet as BaseSheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetClose,
} from "@/components/ui/sheet";

import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/LoadingButton";
import { useDialogReturnFocus } from "@/lib/hooks/use-dialog-return-focus";

interface SheetProps extends Pick<
  React.ComponentProps<typeof SheetContent>,
  "side"
> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  showFooter?: boolean;
  confirmText?: string;
  cancelText?: string;
  loading?: boolean;
  onConfirm?: () => void;
  className?: string;
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  side = "right",
  showFooter = false,
  confirmText = "确定",
  cancelText = "取消",
  loading = false,
  onConfirm,
  className = "",
}: SheetProps) {
  const returnFocus = useDialogReturnFocus();
  return (
    <BaseSheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={side}
        className={className}
        {...returnFocus}
        {...(!description ? { "aria-describedby": undefined } : {})}
      >
        {(title || description) && (
          <SheetHeader>
            {title && <SheetTitle>{title}</SheetTitle>}
            {description && <SheetDescription>{description}</SheetDescription>}
          </SheetHeader>
        )}

        <div className="flex-1 overflow-auto px-4">{children}</div>

        {showFooter && (
          <SheetFooter>
            <SheetClose asChild>
              <Button variant="outline">{cancelText}</Button>
            </SheetClose>
            <LoadingButton
              onClick={onConfirm}
              loading={loading}
              loadingLabel="处理中…"
            >
              {confirmText}
            </LoadingButton>
          </SheetFooter>
        )}
      </SheetContent>
    </BaseSheet>
  );
}
