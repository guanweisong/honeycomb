"use client";

import * as React from "react";
import {
  Dialog as BaseDialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { ButtonLoadingContent } from "@/components/LoadingButton";
import { useDialogReturnFocus } from "@/lib/hooks/use-dialog-return-focus";

import { AlertTriangle, XCircle } from "lucide-react";

type DialogType = "danger" | "warning";

interface CustomDialogProps extends React.ComponentPropsWithoutRef<
  typeof BaseDialog
> {
  trigger?: React.ReactNode;
  title?: React.ReactNode;
  description?: React.ReactNode;
  type?: DialogType;
  children?: React.ReactNode;
  className?: string;
  onOK?: () => void | boolean | Promise<void | boolean>;
  OKProps?: Pick<
    React.ComponentProps<typeof Button>,
    "children" | "disabled" | "id"
  >;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function Dialog({
  trigger,
  title,
  description,
  type,
  children,
  className,
  onOK,
  OKProps,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  ...props
}: CustomDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = isControlled
    ? (controlledOnOpenChange ?? (() => undefined))
    : setUncontrolledOpen;

  const [loading, setLoading] = React.useState(false);
  const confirmationInFlight = React.useRef(false);
  const returnFocus = useDialogReturnFocus();

  const handleOK = async () => {
    if (!onOK || confirmationInFlight.current) return;
    confirmationInFlight.current = true;
    setLoading(true);
    try {
      const shouldClose = await onOK();
      if (shouldClose !== false) setOpen(false);
    } finally {
      confirmationInFlight.current = false;
      setLoading(false);
    }
  };

  const Icon =
    type === "danger" ? XCircle : type === "warning" ? AlertTriangle : null;
  // Destructive confirmations use the standard alert semantics and explicit cancel;
  // form/editor dialogs keep ordinary Dialog semantics.
  const confirmation = Boolean(onOK && type);
  const Root = confirmation ? AlertDialog : BaseDialog;
  const Trigger = confirmation ? AlertDialogTrigger : DialogTrigger;
  const Content = confirmation ? AlertDialogContent : DialogContent;
  const Header = confirmation ? AlertDialogHeader : DialogHeader;
  const Title = confirmation ? AlertDialogTitle : DialogTitle;
  const Description = confirmation ? AlertDialogDescription : DialogDescription;
  const Footer = confirmation ? AlertDialogFooter : DialogFooter;
  const Action = confirmation ? AlertDialogAction : Button;
  const onConfirmClick: React.MouseEventHandler<HTMLButtonElement> = (
    event,
  ) => {
    // Radix AlertDialogAction closes by default. Wait for the business result.
    if (confirmation) event.preventDefault();
    void handleOK();
  };

  return (
    <Root
      open={open}
      onOpenChange={(next) => {
        if (!confirmation || !confirmationInFlight.current || next)
          setOpen(next);
      }}
      {...props}
    >
      {trigger && <Trigger asChild>{trigger}</Trigger>}
      <Content
        className={className}
        {...(!trigger ? returnFocus : {})}
        {...(!description && !confirmation
          ? { "aria-describedby": undefined }
          : {})}
      >
        {(title || description) && (
          <Header>
            <div className="flex items-start gap-3">
              {Icon && (
                <Icon
                  className={cn("w-5 h-5 mt-0.5 shrink-0", {
                    "text-destructive": type === "danger",
                    "text-yellow-500": type === "warning",
                  })}
                />
              )}
              <div className="pr-5">
                {title && (
                  <Title className="mt-0.5 leading-normal">{title}</Title>
                )}
                {description ? (
                  <Description className="!mt-3">{description}</Description>
                ) : confirmation ? (
                  <Description className="sr-only">
                    请确认或取消此操作。
                  </Description>
                ) : null}
              </div>
            </div>
          </Header>
        )}
        {children}
        {onOK && (
          <Footer>
            {confirmation && (
              <AlertDialogCancel disabled={loading}>取消</AlertDialogCancel>
            )}
            <Action
              variant={type === "danger" ? "destructive" : "default"}
              {...OKProps}
              onClick={onConfirmClick}
              disabled={loading || OKProps?.disabled}
              aria-busy={loading || undefined}
            >
              {loading ? (
                <ButtonLoadingContent>处理中…</ButtonLoadingContent>
              ) : (
                OKProps?.children || "确定"
              )}
            </Action>
          </Footer>
        )}
      </Content>
    </Root>
  );
}
