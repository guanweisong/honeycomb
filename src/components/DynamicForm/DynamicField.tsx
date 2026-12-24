"use client";

import React from "react";
import {
  Controller,
  useFormContext,
  type ControllerFieldState,
  type ControllerRenderProps,
} from "react-hook-form";
import { Field, FieldLabel, FieldError } from "@/components/ui/field";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { FieldControl } from "@/components/DynamicForm/FieldControl";
import type { FieldConfig } from "@/components/DynamicForm/types";

import { supportedLanguages as supportedLangs } from "@/lib/i18n/i18n";

export type { FieldConfig } from "@/components/DynamicForm/types";

/** 动态表单字段容器，负责表单绑定、多语言字段和错误展示。 */
export function DynamicField(field: FieldConfig) {
  const labelId = React.useId();
  const form = useFormContext<Record<string, unknown>>();

  const renderField = (
    name: string,
    controllerField: ControllerRenderProps<Record<string, unknown>, string>,
    fieldState: ControllerFieldState,
    showLabel: boolean,
  ) => {
    const controlId = `${labelId}-${name}`;
    const errorId = `${controlId}-error`;
    const message = fieldState.error?.message;
    return (
      <Field
        className="gap-2"
        data-invalid={fieldState.invalid}
        data-disabled={field.disabled}
      >
        {showLabel && field.label && (
          <FieldLabel
            id={labelId}
            htmlFor={controlId}
            className={field.labelHidden ? "sr-only" : undefined}
          >
            {field.label}
          </FieldLabel>
        )}
        <FieldControl
          field={field}
          name={name}
          controllerField={controllerField}
          id={controlId}
          aria-invalid={fieldState.invalid}
          aria-describedby={message ? errorId : undefined}
          aria-labelledby={field.label ? labelId : undefined}
        />
        <FieldError id={errorId}>{message}</FieldError>
      </Field>
    );
  };

  if (field.multiLang) {
    return (
      <Field className="gap-2" key={field.name}>
        <Tabs defaultValue="zh">
          <div className="flex justify-between">
            <Label
              id={labelId}
              className={field.labelHidden ? "sr-only" : undefined}
            >
              {field.label}
            </Label>
            <TabsList>
              {supportedLangs.map((lang) => {
                const { error } = form.getFieldState(
                  `${field.name}.${lang}`,
                  form.formState,
                );
                return (
                  <TabsTrigger
                    key={lang}
                    value={lang}
                    className={error ? "text-red-600" : ""}
                  >
                    {lang}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>
          {supportedLangs.map((lang) => (
            <TabsContent key={lang} value={lang}>
              <Controller
                control={form.control}
                name={`${field.name}.${lang}`}
                render={({ field: controllerField, fieldState }) =>
                  renderField(
                    `${field.name}.${lang}`,
                    controllerField,
                    fieldState,
                    false,
                  )
                }
              />
            </TabsContent>
          ))}
        </Tabs>
      </Field>
    );
  }

  return (
    <Controller
      control={form.control}
      name={field.name}
      render={({ field: controllerField, fieldState }) =>
        renderField(field.name, controllerField, fieldState, true)
      }
    />
  );
}
