// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Field, FieldError } from "@/components/ui/field";

it("renders only explicitly supplied field errors without a form context", () => {
  expect(
    renderToStaticMarkup(
      <Field>
        <FieldError />
      </Field>,
    ),
  ).not.toContain('role="alert"');
  const html = renderToStaticMarkup(
    <Field data-invalid>
      <FieldError id="field-error" errors={[{ message: "Required" }]} />
    </Field>,
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain('id="field-error"');
  expect(html).toContain("Required");
});
