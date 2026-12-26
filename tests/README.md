# 测试文档

## 测试结构

本项目采用业务代码就近原则组织测试文件：

### 📁 业务相关测试

测试文件直接放在对应的业务模块旁边，便于维护和理解。服务端测试放在所属 server/ 中，跟随真实实现命名，如 tag-commands.test.ts、menu-queries.test.ts；跨操作的完整事务、并发或持久化场景使用具名 *.integration.test.ts，不为目录整齐拆断场景。禁止保留根 server.test.ts / server.integration.test.ts；单职责只搬迁，只有混合职责才拆分。Schema 测试放在 schemas/ 并跟随具体 schema 命名；纯规则与测试放 rules/ 具名文件，禁止根 schema.test.ts / rules.test.ts。单 schema/规则职责整体移动，跨 feature 的完整契约对照可保留在 tests/integration/，不拆断原测试体。E2E 继续位于 tests/e2e/。

单模块 Router 测试与 feature 根 router.ts 同目录；组件查询测试跟随被测 Shell/编辑器组件。tests/integration/ 中的独立单模块用例应下沉到相邻测试；真正复用同一参数矩阵的跨模块契约、完整持久化场景和共享测试工具保留，不按 integration 标签机械拆分。

逐用例映射及断言、钩子、fixture 基线见[服务端测试迁移记录](../docs/server-test-migration.md)及[规则与 schema 测试迁移记录](../docs/rules-schema-test-migration.md)。

```
src/features/
├── user/
│   └── user.router.test.ts # 用户管理测试
├── post/
│   └── post.router.test.ts # 文章管理测试
└── ...
```

### 📁 通用测试

根目录按被验证职责浅分组，不按文件后缀或是否使用数据库推断测试运行环境。业务与技术模块的相邻测试继续留在 `src/`；测试库存随回归补充，进程分组与覆盖率门槛以当前配置为准。

`tests/` 放置跨 feature 回归、架构与安全门禁、E2E，以及共享测试工具和配置；单一模块的行为测试通常与实现相邻：

```
tests/
├── architecture/            # 职责、类型、安全与运行时依赖门禁
├── integration/             # 跨模块行为、持久化与框架组合回归（部分使用 mock）
├── tooling/                 # 构建、配置、脚本与测试治理
├── e2e/                     # 真实开发/生产浏览器流程
├── fixtures/                # 边界测试夹具
├── setup/                   # 全局测试设置
├── helpers/                 # 共享测试工具及其相邻测试
└── README.md
```

## 运行测试

架构与 tooling 测试使用 TypeScript 7 的 `typescript/async` 和 `typescript/ast`；
共享解析入口为 `tests/helpers/typescript-source.ts`。解析完成后立即释放远程
source lease，并在 suite 的 `afterAll` 关闭 compiler session。不要回退到 TS6
兼容包或未经验证的同步 API；当前 Bun 下同步 API 存在兼容问题。
异步谓词须等待真实结果，不能把 Promise 当作布尔值。测试执行仍使用 Vitest，
原有分片和覆盖率门槛保持不变。

架构边界专项检查：

```bash
bunx vitest run tests/architecture/feature-boundaries.test.ts tests/architecture/capability-entrypoint-boundaries.test.ts
```

它会检查 Feature Router 将业务操作交给所属 Feature 的 server/ 具名模块、纯 schema/types/rules 不依赖持久化或 UI、共享组件不拥有业务，以及 lib 不反向编排业务。权限矩阵、菜单和管理入口继续使用已登记的 capability。

`tests/architecture/library-boundaries.test.ts` 还跟踪 Client Component 的传递依赖，覆盖 import、re-export、动态 import 与 require，阻止数据库、服务端认证、原生 SDK 和 Node 模块进入浏览器。类型导入单独识别；lib/trpc/client 对 app/trpc/router 的纯类型引用不产生运行时依赖。

`tests/architecture/server-only-boundaries.test.ts` 会用 Next.js 构建独立的测试应用，并要求编译器明确拒绝客户端导入服务端模块。保留 [测试应用自己的最小配置](fixtures/server-only-client-import/next.config.mjs)，否则 Next.js 会向上查找并加载仓库根配置，可能在执行模块边界检查前就因配置依赖解析失败而退出。

```bash
# 运行普通单元和集成测试（监听模式）
bun run test:unit

# 运行特定模块测试
bun run test:unit:run src/features/user/user.router.test.ts

# 监听模式
bun run test:unit --watch

# 一次性运行普通单元和集成测试
bun run test:unit:run

# 单独串行运行进程级门禁
bun run test:unit:process

# 运行 Playwright UI 模式
bun run test:e2e:ui
```

## CI 执行与测试环境

### 本地 PR 验证

在仓库根目录运行：

```bash
bun --no-env-file run verify:pr
```

该命令依次执行类型生成与检查、Lint、OpenSpec 和 diff 校验、普通单元与集成测试。需要数据库的测试使用独占临时 SQLite fixture，并在退出时清理；不会使用开发或远程数据库，也不会修改仓库 dotenv 文件。生产构建和生产浏览器 E2E 继续由 PR CI 按改动路径执行，是最终验证门禁。

macOS 上的本地提交钩子和此命令共用规范化的临时目录设置，以避免 `/var/folders` 与 `/private/var/folders` 路径别名影响 fixture 安全检查。提交或 PR 验证遇到环境问题时，按仓库根目录 [AGENTS.md](../AGENTS.md) 的“本地提交与 PR 环境问题固化”规则处理：可由仓库控制的问题要修入共享流程；外部或本机问题要记录恢复步骤和未完成的验证。

手工执行其他数据库 fixture 命令（例如本地生产构建）时，使用 Bash，并在创建临时目录前先加载 `scripts/configure-local-tmpdir.sh`。`scripts/ci-fixture-lifecycle.sh` 依赖 Bash；macOS 的临时路径也需要规范化，否则可能触发 fixture 路径安全检查。

需要数据库的 CI 任务各自创建随机独占 fixture。`scripts/ci-fixture-lifecycle.sh` 提供 fixture 初始化、迁移与 seed 的入口，并处理退出清理、信号和阶段计时。子进程测试使用 `tests/helpers/run-test-process.ts`。历史迁移测试通过 `tests/helpers/local-test-database.ts` 管理独占本地 client 和显式 journal 截止版本，业务 seed、真实 SQL 与回滚断言保留在各 suite。

E2E 的显式临时目录初始化、凭据隔离及清理契约见 [README 的 E2E 说明](../README.md#可用脚本)。包命令的 `scripts/e2e-preflight.ts` 只做参数和报告目的地预检，不替代现有 CI 生命周期或 Playwright 服务管理。普通筛选与诊断参数保持可用；配置、输出、源码更新及自定义 reporter 覆盖被拒绝。`--list` / `--help` 使用 stdout，不初始化数据库或启动服务。

开发态 [404 浏览器测试](e2e/blog/not-found.spec.ts) 自 Next.js 16.5.0 起使用 Escape 关闭已知会拦截点击的浮层：详情路由的 404 即时验证误报、返回列表时的即时验证内部错误，以及本地化布局的主题脚本提示。测试仍会真实点击「返回首页」，检查目标列表、语言和 SEO 元数据；不强制点击、不关闭即时验证，也不改变生产测试。当前 16.5.3 仍保留此处理；尚未以无 workaround 的浏览器回归证实浮层问题已消失。后续在隔离环境移除此处理并运行该测试验证，再决定是否删除。

macOS 本地开发 E2E 若在测试启动前遇到 Turbopack `unable to start FSEvent stream`，该次运行没有验证浏览器用例；保留原有文件监听配置和服务隔离，在交付时注明开发模式 E2E 未验证。PR 的 Linux `high_risk_production_e2e` 是独立的生产模式门禁，不代表开发诊断已通过。

[`quality`](../.github/workflows/quality.yml) 在 PR 和推送到 `master` 时运行。始终执行规格检查、类型检查、Lint、迁移治理、六个串行进程级套件、工作流契约测试、生产依赖审计和生产构建。普通改动有测试目标时运行相关测试，高风险改动由[路径分类脚本](../scripts/classify-quality-changes.sh)判定，运行完整普通单元和集成测试及全部生产模式 E2E（包括原开发模式用例）。测试分组以 [`vitest-test-groups.mts`](../vitest-test-groups.mts) 为准。

[`quality-full`](../.github/workflows/quality-full.yml) 每日定时运行，也可手动触发。它将普通单元和集成测试分到两个独立覆盖率 shard，每个文件执行一次。`vitest.shard.config.mts` 继承完整测试清单、覆盖率分母和隔离配置，将阈值检查延后到合并阶段。`coverage_gate` 必须取得两个指定 blob，合并后执行全部全局和关键文件阈值；缺片、测试失败或合并失败都不能通过 `verify`。分片必须把未导入源码纳入分母。

完整工作流的生产 E2E 和 bundle 分析是独立任务，各自使用随机独占临时数据库。生产 E2E 由 Playwright 一次构建并启动应用，运行完整 Chromium 清单；bundle 分析在自己的任务中构建。开发 E2E 命令仍可用于本地诊断，不作为 CI 门禁。测试登录准备步骤仅在服务端实际返回有界的限流等待时重试一次，不关闭生产限流或复用退出登录的会话。各 CI Playwright 任务使用单 worker 和专属服务，仅安装 Chromium Headless Shell 及 FFmpeg 和所需系统依赖；本地 headed 调试仍可安装完整 Chromium。依赖缓存按操作系统、架构、Bun 版本和锁文件精确匹配，不回退到其他锁文件的缓存；生产构建的缓存仅包含 `.next/cache/turbopack`。

独占数据库是整个验证 step 的安全边界，不代表整个 step 都在建库。每条构建/测试/迁移/种子命令分别输出耗时并写入 Actions step summary；清理单独记录耗时。所有阶段仍在同一 EXIT/signal 清理边界内，任何命令失败都保留非零退出码。

默认环境仍为 `jsdom`，需要 DOM、浏览器 API 或 React 客户端渲染的测试保持不变。已核实只使用 Node API、纯领域逻辑或静态契约检查的文件，在文件顶部显式声明 `// @vitest-environment node`，避免不必要的 DOM 初始化。新增声明前应检查测试及其导入依赖，并在 Node 环境下执行验证，不按 `.ts` / `.tsx` 后缀自动分组。保留 Vitest 默认的文件隔离和现有 worker 上限。

## 覆盖率治理

`bun run test:unit:coverage` 显式统计 `src/**/*.{ts,tsx}`，因此没有被测试导入的生产文件也会以零覆盖进入分母。以下是完整且可审计的排除清单：

| 排除项                                     | 理由                                                                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `**/*.d.ts`                                | TypeScript 声明没有可执行行为                                                                                                            |
| `**/*.test.{ts,tsx}`、`**/*.spec.{ts,tsx}` | 测试是覆盖率证据，不是生产分母                                                                                                           |
| `tests/**`                                 | 跨模块测试、fixture 和测试配置不是生产源码                                                                                               |
| `src/app/(blog)/pwa/sw.ts`                 | Service Worker 薄入口；`/en/offline` 与 `/zh/offline` 由构建脚本显式预缓存，PWA E2E 会真实注册 worker、切换离线并验证未缓存导航 fallback |
| `src/components/ui/**`                     | 既有 shadcn 基础组件目录排除（含已定制的 tabs）；目录外扩展组件和业务 UI 仍纳入统计                                                      |

业务页面、hooks、Feature server/schemas/types/rules、权限、环境变量、sitemap、缓存和观测模块不得加入排除项。`tests/tooling/coverage-governance.test.ts` 会用实际 glob 结果审计这条边界。

全局门槛为 statements/lines 70%、functions 65%、branches 60%。权限、环境变量、脱敏、sitemap、缓存和观测核心采用逐文件 statements/lines 90%、branches 80% 门槛。启用顶层 `perFile: true` 会把全局阈值改为逐文件检查，因此本工程保留全局汇总门槛，并用“一文件一个精确 glob”设置关键门槛；mutation 测试把一个真实关键文件门槛提高到 101%，验证 Vitest 会以失败状态退出。

这套口径必须与 `vitest.config.mts` 同步维护：`include` 固定覆盖 `src/**/*.{ts,tsx}`；`exclude` 只允许上表中的声明、测试、E2E-only 薄入口、上述既有 shadcn 基础组件目录和非生产测试资产。不得通过排除业务页面、feature hooks、server/schemas/rules、权限或其他安全/基础设施核心来满足门槛。新增排除项必须同时给出可审查理由并更新 coverage governance 测试。

### 历史覆盖率快照（2026-09-13）

以下是 2026-09-13 的历史快照，不是当前简单架构迁移的验证结果：307 个测试文件通过、1469 项测试通过。进程级门禁另有 2 个测试文件、52 项测试通过。当前结果必须重新执行完整命令，以本次输出为准。

| 指标       |                基线 | 全局门槛 |
| ---------- | ------------------: | -------: |
| Statements | 85.79%（4350/5070） |      70% |
| Lines      | 87.03%（4088/4697） |      70% |
| Functions  | 84.08%（1426/1696） |      65% |
| Branches   | 77.93%（2427/3114） |      60% |

关键文件仍使用逐文件 statements/lines 90%、branches 80% 门槛；该历史覆盖率命令成功退出，说明全局门槛与关键文件门槛均通过。覆盖率仍存在分布不均：部分 Admin 页面入口、客户端 Shell、邮件组件和数据库 schema 的覆盖率较低，后续新增行为应优先补充这些模块的相邻测试，不得通过扩大 exclude 或降低门槛解决。

## 后台路由与业务模块

管理页面的组件、查询状态、mutation 反馈、表单及展示转换归对应的 `src/app/admin` 路由。业务契约、纯规则和服务端操作归 `src/features`。按实际职责拆分文件，例如页面编辑路由的 `page-editor-actions.ts` 和 `page-editor-transforms.ts`。测试跟随被测实现。

页面专有的展示类型、状态和逻辑放在对应路由。至少两个后台页面已有稳定、语义相同的消费者时，可将共用的后台实现提取到所属路由组。DataTable 保持通用泛型接口，消费者必须提供稳定业务 ID 的 `getRowId`。搜索通过表格列筛选状态更新，查询改变立即清选择，刷新按 ID 对齐当前记录，读取期间禁止改变选择。

### 2026-07-30 重构等价性审计

> 以下结论冻结于当时审计版本；其中 HEAD 指当时审计目标，不指当前分支。旧路径和接口描述是历史证据。本轮结果见[简单架构重构验证](../docs/simple-feature-architecture-results.md)。

审计基线为 `8932908`：它是首个模块化提交 `e4b3767` 的直接父提交；从质量门禁落地点 `12a6009` 到该基线，DataTable 与六个管理 feature 也没有代码差异。静态审计确认路由文件位置不变、`8932908..HEAD` 的 tRPC routers 与权限核心无差异、客户端 procedure/输入构造/输出消费一致，且基线生产代码中的用户文案均保留。focused unit/component tests 再验证抽取后的 query、actions、转换、capability 和呈现行为。Playwright 证据只按下表“实际 Playwright 子集”列记录；它不是每个 feature 全部交互的穷举，未覆盖的流程由静态基线对比与 focused tests 支撑等价性结论。

| 范围      | 静态契约对比                                                                                             | focused unit/component 证据                                                                                        | 实际 Playwright 子集                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| DataTable | 公开 props、泛型及 import 不变；`onChange` 仍输出分页、排序、筛选参数                                    | `index.test.ts` 与 state/selection hook 测试覆盖参数、重置、禁用行、单选/全选、空态和错误重试                      | 无专用 DataTable E2E 声明                                                                                                                         |
| menu      | `/admin/menu`；三个 admin query、`saveAll` 输入/输出消费和 `menuUpdate` guard 不变                       | query/actions/transforms/editor/shell 测试覆盖固定输入、勾选、拖拽转换、保存 payload、反馈文案和 capability        | 仅验证未登录访问重定向 `/admin/login`、登录按钮可见，且菜单编辑器文案未渲染；不覆盖拖拽或保存                                                     |
| user      | `/admin/user`；`index/create/update/destroy` 契约、`userManage` 和高权限目标保护结果不变                 | query/actions/transforms/columns/shell 测试覆盖搜索参数、CRUD action 状态、表单映射、资源保护、列文案和 capability | RBAC spec 仅验证未登录时 shell/用户导航不出现，以及直接调用 `user.index` 返回 401 `UNAUTHORIZED` 且不泄露 email；不覆盖用户 CRUD                  |
| link      | `/admin/link`；`adminIndex/create/update/destroy` 契约和 create/update/delete 三个 capability guard 不变 | query/actions/transforms/columns/shell 测试覆盖搜索参数、CRUD action 状态、表单 payload、列文案和 capability       | 仅验证未登录访问重定向 `/admin/login`、登录按钮可见，且“添加链接”“批量删除”未渲染；不覆盖链接 CRUD                                                |
| media     | `/admin/media`；`index/getPresignedUrl/upload/destroy` 契约和 upload/delete guard 不变                   | query/actions/grid/shell 测试覆盖列表输入、元数据上传、失败状态、选择、删除和 capability                           | 使用 mocked tRPC/storage 的浏览器契约验证预签名输入、PUT body/content-type、upload payload、成功文案和删除 `{ ids }`；不代表真实后端/对象存储集成 |
| page edit | `/admin/page/edit?id=...`；`adminDetail/create/update` 契约和 create/update guard 不变                   | query/actions/transforms/buttons 测试覆盖 id/DTO 映射、创建/更新状态、失败、权限、草稿/发布/撤回按钮               | 使用 mocked tRPC 的浏览器契约仅验证创建 `DRAFT` 后跳转带 id、重新查询 detail，再更新为 `PUBLISHED`；不覆盖撤回                                    |
| comment   | `/admin/comment`；`index/update/destroy` 契约和 `commentModerate` guard 不变                             | query/actions/columns/shell 测试覆盖筛选、状态/删除 action、失败、状态文案和 capability                            | 使用 mocked tRPC 的浏览器契约仅验证 `TO_AUDIT` 通过为 `PUBLISH`、刷新呈现和批量删除；不覆盖驳回、屏蔽、解禁、搜索或单删                           |

## 测试覆盖的模块

当前测试覆盖包括认证与权限、tRPC Router、Feature 服务端查询与写入操作、环境变量、安全头、输入清理、限流、缓存、可观测性、sitemap、Blog 页面、Admin feature 和 共享 UI 扩展组件。具体覆盖率以 `bun run test:unit:coverage` 的终端报告及 `coverage/` 产物为准；不要在此维护容易过期的模块勾选清单。

## 编写测试的注意事项

1. **ID格式**: 使用24位长度的字符串ID，符合 `IdSchema` 验证
2. **权限测试**: 管理员权限和普通用户权限的区分测试
3. **Mock设置**: 使用 `createMockDb()` 和 `createMockContext()` 工具函数
4. **错误处理**: 测试正常流程和异常情况

## 测试示例

参考现有的测试文件：

- `src/features/user/user.router.test.ts` - 用户管理测试

## 保持断言的执行成本控制

- 仅在传递依赖不使用 DOM、浏览器存储或组件生命周期时，为纯规则/schema 测试显式选择 Node 环境；不全局更换默认 jsdom。
- 搜索 debounce 测试推进受控的 timeout 时钟，明确验证 299ms 不请求、300ms 才请求及再次输入重置计时；卸载组件后清除计时器并恢复真实时钟。IME、过期响应、取消、焦点及安全渲染断言仍保留。
- 分类批量操作使用小型多行夹具验证状态与权限，仅完整树/超过旧 100 项上限的边界场景使用 105 行；不得缩小实际边界场景的数据规模。
- schema 在数据库访问前拒绝的命令使用会抛错并记录访问的 typed 数据库探针，同时断言 BAD_REQUEST、零数据库访问和零失效通知；权限复核、事务、回滚及并发仍使用真实独占 SQLite。批量合成造数不得改变行数、关联数或查询边界。
- 架构扫描仅复用按路径和完整源码内容匹配的依赖元数据，限制缓存容量并复制返回值；不缓存可变 AST、目录列表或模块解析结果。改写、删除 fixture 后仍须重新读取真实文件系统。
- 参数表用对象或显式元组包裹数组参数，避免空数组被 Vitest 当作“零参数的一行”；规则测试直接检查真实规则结果，不用测试自身调用的 mock 作为业务覆盖证据。

Feature schemas/types 职责由 `tests/architecture/schema-type-ownership.test.ts` 动态检查：schema 不导出业务类型，types/ 内 DTO 文件只含类型声明及显式 type-only 依赖，schema 可依赖中立枚举/catalog但不得反向依赖派生 DTO。feature-folder-structure 门禁递归检查每个枚举独立文件与旧平铺入口禁用，domain-display 门禁继续隔离展示枚举。`tests/types/schema-output-contracts.ts` 随 `check-types` 编译，覆盖原 CleanZod 八个输出契约、真实 transform/default/partial 语义，以及 Category/Tag 原始输入与内部可选 id、评论 captcha 和登录契约的区别；它不是 Vitest 运行用例。

组件目录迁移同时核对测试体、参数、hooks、SVG 与 RSC/client 边界；component-ownership 门禁覆盖具体归属，既有 library/feature 边界仍追踪真实依赖，不能用文件存在断言替代行为回归。当前映射见[组件迁移记录](../docs/component-ownership-migration.md)。

### 类型派生回归

`tests/types/*-derived-contracts.ts` 是编译时独立预期，不由被测 schema 重新生成 oracle。默认 `bun run check-types` 收集这些文件；本轮同时在 optional 开关两种模式下验证受影响契约与私有签名，后者不代表全工程已经启用 exactOptionalPropertyTypes。测试和边界记录见[类型派生说明](../docs/type-derivation-refactor.md)。真实 E2E 未运行时必须独立披露，不能以编译或 mock 测试替代。

跨 blog/admin/global 的真实 Next retry 恢复测试位于 `tests/integration/framework-error-recovery.test.tsx`；PWA 策略测试随博客实现就近放在 `src/app/(blog)/pwa/`，只有 `sw.ts` 薄入口使用上述精确覆盖率排除。
