import type { ReactNode } from "react";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { cn } from "cn";

/** Compact, shared shadcn empty-state presentation; callers still own loading and error branches. */
export function EmptyState({
  title,
  className,
}: {
  title: ReactNode;
  className?: string;
}) {
  return (
    <Empty role="status" className={cn("gap-0 rounded-none p-0", className)}>
      <EmptyDescription>{title}</EmptyDescription>
    </Empty>
  );
}
