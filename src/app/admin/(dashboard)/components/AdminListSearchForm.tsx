"use client";

import type { z, ZodObject, ZodRawShape } from "zod";
import { DynamicForm } from "@/components/DynamicForm";

type AdminListSearchFormProps<TShape extends ZodRawShape> = {
  schema: ZodObject<TShape>;
  name: Extract<keyof z.output<ZodObject<TShape>>, string>;
  label: string;
  placeholder: string;
  onSearch: (value: unknown) => void;
};

export function AdminListSearchForm<TShape extends ZodRawShape>({
  schema,
  name,
  label,
  placeholder,
  onSearch,
}: AdminListSearchFormProps<TShape>) {
  return (
    <DynamicForm
      schema={schema}
      fields={[{ name, type: "text", label, labelHidden: true, placeholder }]}
      onSubmit={(values) => onSearch(values[name])}
      inline
      submitProps={{ children: "查询", variant: "outline" }}
    />
  );
}
