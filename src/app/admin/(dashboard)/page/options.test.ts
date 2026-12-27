// @vitest-environment node

import { describe, expect, it } from "vitest";
import { PageTemplateName } from "@/features/page/types/page.template-name";
import { pageTemplateOptions } from "@/app/admin/(dashboard)/page/options";

describe("page display options", () => {
  it("preserves page template labels and option order", () => {
    expect(PageTemplateName).toEqual({
      DEFAULT: "默认",
      FRIENDLY_LINKS: "友情链接",
    });
    expect(pageTemplateOptions).toEqual([
      { label: "默认", value: "default" },
      { label: "友情链接", value: "friendly-links" },
    ]);
  });
});
