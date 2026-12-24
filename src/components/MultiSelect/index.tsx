import {
  Command,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { ComponentProps, ReactNode } from "react";

export interface MultiSelectOption {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface MultiSelectProps
  extends
    Omit<ComponentProps<typeof Popover>, "children">,
    Pick<
      ComponentProps<typeof PopoverContent>,
      "align" | "sideOffset" | "className"
    > {
  trigger: ReactNode;
  options?: MultiSelectOption[];
  value?: string[];
  onChange?: (values: string[]) => void;
}

export function MultiSelect(props: MultiSelectProps) {
  const {
    options = [],
    value = [],
    onChange,
    trigger,
    align,
    sideOffset,
    className,
    ...rest
  } = props;

  const handleChange = (data: string) => {
    onChange?.(
      value.includes(data) ? value.filter((v) => v !== data) : [...value, data],
    );
  };

  return (
    <Popover {...rest}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent
        align={align}
        sideOffset={sideOffset}
        className={className}
      >
        <Command>
          <CommandInput placeholder="搜索" />
          <CommandList className="mt-2">
            {options.map((option) => (
              <CommandItem
                key={option.value}
                value={option.value}
                keywords={[option.label]}
                disabled={option.disabled}
                data-checked={value.includes(option.value)}
                aria-label={`${option.label}（${value.includes(option.value) ? "已选中" : "未选中"}）`}
                onSelect={() => handleChange(option.value)}
                className="flex items-center gap-2"
              >
                {option.label}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
