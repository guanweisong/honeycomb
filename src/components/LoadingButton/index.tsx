"use client";

import {
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export type LoadingButtonProps = Omit<
  ComponentProps<typeof Button>,
  "asChild" | "onClick"
> & {
  loading?: boolean;
  loadingLabel?: ReactNode;
  onClick?: (
    event: MouseEvent<HTMLButtonElement>,
  ) => void | PromiseLike<unknown>;
};

/** shadcn Button's standard Spinner pattern; text and aria-busy convey the state. */
export function ButtonLoadingContent({ children }: { children?: ReactNode }) {
  return (
    <>
      <Spinner
        data-icon="inline-start"
        aria-hidden="true"
        role={undefined}
        aria-label={undefined}
      />
      {children}
    </>
  );
}

/** Controlled loading for form/query state, or per-button pending for promise-returning clicks. */
export function LoadingButton({
  loading,
  loadingLabel,
  disabled,
  children,
  onClick,
  ...props
}: LoadingButtonProps) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const busy = Boolean(loading || pending);
  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled || busy || inFlight.current) return;
    const result = onClick?.(event);
    if (result && typeof result.then === "function") {
      inFlight.current = true;
      if (loading === undefined) setPending(true);
      try {
        await result;
      } finally {
        inFlight.current = false;
        if (loading === undefined) setPending(false);
      }
    }
  };
  return (
    <Button
      {...props}
      disabled={disabled || busy}
      aria-busy={busy || props["aria-busy"]}
      onClick={onClick ? handleClick : undefined}
    >
      {busy ? (
        <ButtonLoadingContent>
          {loadingLabel === undefined ? children : loadingLabel}
        </ButtonLoadingContent>
      ) : (
        children
      )}
    </Button>
  );
}
