# CSS 类名组合

项目直接从官方 `cn` 包导入 `cn`，组合条件类名并解决 Tailwind 冲突；只需条件拼接、不应改变已有冲突语义时使用该包的 `clsx` 导出。无需本地转导出壳。`cn` 0.5.0 对应官方仓库 https://github.com/shadcn-ui/cn ，目前使用 Tailwind CSS 4.3.3。

迁移已删除旧 helper，移除 `clsx` 与 `tailwind-merge` 的直接依赖；第三方库自身的间接 `clsx` 依赖由包管理器正常保留。契约测试位于 `tests/integration/css-class-contract.test.ts`，覆盖条件输入、覆盖顺序、变体、自定义主题类与任意值，不以依赖微基准宣称工程性能提升。

## shadcn 生成配置

当前 shadcn 4.24.1 的 radix-vega registry 仍直接导入 `cn`；不需要为组件生成恢复本地工具包装。`components.json` 的 `aliases.utils` 仍是 CLI schema 必填的本地生成目标，因此保留默认 `@/lib/utils` 槽位，但不创建该文件，也不把此字段指向 npm 包或 node_modules。此字段不是运行时导入或启用 `cn` 的开关。

新增官方组件可先运行 `bun run --bun shadcn add button --dry-run --view` 检查生成结果直接导入 `cn`。旧第三方 registry 若依赖 `utils` item，可能重新生成 helper，必须审查其输出并迁移导入，不把旧 registry 的生成结果误当已兼容。当前源码没有本地 `cn` wrapper；工具路径门禁区分真实模块解析和保留生成目标。

## UI 组件的两层职责

- `src/components/ui`：保留 radix-vega 官方基础组件的组合接口与实际采用的子组件；更新前先比较 registry 输出，不批量覆盖本地可访问性、键盘焦点、主题及业务兼容修复。
- `src/components`：共享的 props 式组合，如 DynamicForm/DynamicField、Dialog、Item、RetryAlert 所在的 Alert、LoadingState；业务只传数据、权限和回调。路由专有组合仍在所属 app。避免为单一简单元素增设无价值包装。
- 表单用 React Hook Form 原生 FormProvider/Controller 与 Field/FieldLabel/FieldError，不继续维护旧的 FormField/FormItem 上下文。错误提示仅引用实际存在的 ID，多语言字段保留独立订阅。危险确认使用 Alert Dialog，业务失败保持打开，成功关闭；普通编辑、公开搜索继续使用 Dialog。重复的行内及批量删除按钮使用 `DeleteConfirmation`，调用方仍拥有权限、选择、版本及实际写入；打开确认时冻结目标和批量数量，后台刷新不能改变用户已确认的删除意图。后台导航使用 Radix Collapsible 状态与原生 CSS 动画，不依赖 Motion。非换行且可排序的日期列由后台 `adminDateColumn` 共用，各列表保留自己的字段和文案。
