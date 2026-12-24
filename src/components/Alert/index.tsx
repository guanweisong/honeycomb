import type { ReactNode } from "react";
import { Alert as BaseAlert, AlertDescription } from "@/components/ui/alert";
import { LoadingButton } from "@/components/LoadingButton";

/** Shared props-driven error feedback; callers own the retry and its pending state. */
export function RetryAlert({
  description,
  onRetry,
  retrying,
  retryLabel = "重新加载",
  className,
}: {
  description: ReactNode;
  onRetry: () => void | PromiseLike<unknown>;
  retrying?: boolean;
  retryLabel?: string;
  className?: string;
}) {
  return (
    <BaseAlert variant="destructive" className={className}>
      <AlertDescription>{description}</AlertDescription>
      <LoadingButton
        type="button"
        variant="outline"
        className="mt-2 justify-self-start"
        loading={retrying}
        onClick={() => onRetry()}
      >
        {retryLabel}
      </LoadingButton>
    </BaseAlert>
  );
}
