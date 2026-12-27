# 依赖维护约定

当前采用 Next.js 16.5、React 19、TypeScript 7、Bun check、Oxlint、Bun fmt、Table 8 与稳定 Drizzle 线。本地和 CI 使用 Bun 1.5.0，Vercel Functions 保留其支持的 Bun 1.4.x；保留 Node 兼容 API，不要求独立 Node.js 运行时。升级以 manifest、锁文件和实际验证为准，不通过预发布包、跨主版本 override 或新增安全豁免消除告警。

- 管理员评论通知由模板直接生成转义后的 HTML，通过现有 Resend HTML transport 发送。保留转义、正文/链接、内联样式、请求中止与失败传播；不再安装 React Email、其可选渲染 peer 或 Prettier。
- 编辑器只注册一次 StarterKit 自带 Link，将原配置放在 `StarterKit.configure({ link: ... })`。Color 使用 text-style 导出，任务列表使用 extension-list；不改变持久化 HTML 和编辑命令。
- 生产直接导入的 `@tiptap/core` 显式声明。测试实际调用的 `@better-fetch/fetch`、`nanostores`、`esbuild` 放在 devDependencies，不依赖偶然提升的传递依赖。
- 路由公共样式直接使用原生 CSS 与 Tailwind CSS 的嵌套处理，不再安装 Sass；排序树的 DnD 运行时由 react-sortable-tree 自身依赖提供，不重复声明。已无消费者的 engine.io、socket.io-adapter override 已移除。`src/` 下的 CSS 或 PostCSS 配置单独变更时复用现有全量单元与生产 E2E 检查，确保真实编译样式回归测试不会因文件选择而遗漏。
- 统一使用 `tw-animate-css`；Sheet 保留固定 2.5rem 滑动距离，动画时长兼容旧级联值，不复制 enter/exit keyframes。减少动态效果与过渡时长由编译契约和浏览器回归验证。
- Cravatar 邮箱标识由服务端 `node:crypto` 生成 MD5；保留 trim/lowercase、UTF-8 和 hex 输出，不把该标识哈希描述为密码安全机制。
- Better Auth 使用独立 Drizzle adapter 和外部迁移，因此采用 `better-auth/minimal`，不引入内置数据库连接或迁移。包体积探针不等于线上性能收益；认证、passkey、权限及实际构建仍须验证。
- TypeScript 7 保留给 Next 构建和 AST 测试，独立类型检查使用 Bun check；Oxlint 继续使用独立安装的 TSRS 类型感知后端。格式化使用 bunfig.toml，测试工具使用 Bun YAML 与原生文件 glob；保留 npm semver 进行安全审计，因其无效范围语义与 Bun 不一致。
- Bun 固定版本由 packageManager、README 和 CI 同步；Vercel runtime 独立声明。AWS S3 SDK 两包按兼容版本维护。工具链与安全升级证据见 [TS 7 与 Oxc 迁移记录](ts7-oxc-tooling.md)，不能用直接依赖数量下降宣称安装或部署体积下降。
- UTC 展示格式统一使用 date-fns 原生 token（如 `yyyy-MM-dd`），不再转换旧 Day.js 格式；UTC 时区和无效日期行为保持不变。电影列表、详情和元数据共享年份拼接逻辑，无效年份不显示空括号。
- Bun 通过 `package.json` 和 `bun.lock` 的 `patchedDependencies` 应用 `patches/@date-fns%2Futc@2.1.1.patch`。补丁将 ESM 和 CommonJS 的 `UTCDateMini` 基类初始化改为 `super(0)`，避免固定时间输入在 Next 预渲染期间隐式读取当前时间。保留显式输入的 UTC 格式化及无参构造通过 `Date.now()` 读取当前时间的行为。升级时复核上游两个入口，并在隔离环境用未打补丁的候选版本运行 `bun run test:unit:run src/lib/ui/utc-format.test.ts`。确认上游已消除固定输入的时钟读取且回归通过后，再同步移除补丁及两处声明。

实时安全结论和开发链限制见[生产依赖审计例外](dependency-audit-exceptions.md)。验证范围和未验证项以本轮实际执行记录为准，历史 CI 不能代表当前修改树。
