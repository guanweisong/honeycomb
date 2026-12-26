import { PageTemplateName } from "@/features/page/types/page.template-name";
import { PageTemplate } from "@/features/page/types/page.template";

/** 用于 UI 展示的页面模板选项。 */
export const pageTemplateOptions = [
  {
    label: PageTemplateName.DEFAULT,
    value: PageTemplate.DEFAULT,
  },
  {
    label: PageTemplateName.FRIENDLY_LINKS,
    value: PageTemplate.FRIENDLY_LINKS,
  },
];
