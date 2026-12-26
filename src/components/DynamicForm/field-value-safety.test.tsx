// @vitest-environment node

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { FieldControl } from "@/components/DynamicForm/FieldControl";

it("does not display an object as a text field value", () => {
  const html = renderToStaticMarkup(
    <FieldControl
      field={{ name: "name", type: "text" }}
      name="name"
      controllerField={{
        name: "name",
        value: { broken: true },
        onChange: () => {},
        onBlur: () => {},
        ref: () => {},
      }}
    />,
  );
  expect(html).toContain('value=""');
  expect(html).not.toContain("[object Object]");
});

it("renders an invalid calendar value as a visible empty-state prompt", () => {
  const html = renderToStaticMarkup(
    <FieldControl
      field={{ name: "date", type: "calendar" }}
      name="date"
      controllerField={{
        name: "date",
        value: "not-a-date",
        onChange: () => {},
        onBlur: () => {},
        ref: () => {},
      }}
    />,
  );
  expect(html).toContain('data-empty="true"');
  expect(html).toContain(">请选择时间</button>");
  expect(html).not.toContain("not-a-date");
});
