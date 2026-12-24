import type { ComponentProps, ReactNode } from "react";
import {
  Item as BaseItem,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@/components/ui/item";
import { cn } from "cn";

/** Props-based list row using shadcn Item; keep native list semantics. */
export function Item({
  title,
  description,
  actions,
  className,
  ...props
}: Omit<ComponentProps<"li">, "title" | "children"> & {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <BaseItem
      asChild
      variant="outline"
      size="sm"
      className={cn("gap-3 p-3 items-start", className)}
    >
      <li {...props}>
        <ItemContent className="min-w-0">
          <ItemTitle className="line-clamp-none w-auto break-words">
            {title}
          </ItemTitle>
          {description && (
            <ItemDescription className="line-clamp-none break-words">
              {description}
            </ItemDescription>
          )}
        </ItemContent>
        {actions && (
          <ItemActions className="shrink-0 self-center">{actions}</ItemActions>
        )}
      </li>
    </BaseItem>
  );
}
