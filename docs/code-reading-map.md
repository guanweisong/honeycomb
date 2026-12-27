# 代码阅读地图

先找业务入口，再顺着实际调用走。当前架构为 `app / features / components / lib`；不需要逐层经过 Use Case、Repository 或聚合。

## 常用路径

### 修改文章

1. 编辑交互：`src/app/admin/(dashboard)/post/edit/components/hooks/use-post-editor.tsx`。
2. API 输入、权限和协议适配：`src/features/post/router.ts`。
3. `src/features/post/server/post-commands.ts` 负责写入、事务与缓存失效。文章和页面各自在写入事务内校验发布状态，复用 `src/lib/validation/publication-status.ts` 的规则。
4. 数据库连接与表：`src/lib/db`；输入与输出模型由 post feature 自己拥有。

server 函数直接访问数据库，不额外创建只转发参数的工厂或用例。成功写入后的缓存降级通过 `publicSync` 表达，不能误报成写入失败。 分类与标签更新的完整翻译返回值在同一事务内组装；提交后不再补读数据库来决定成功与否。

文章页头操作使用已确认提交的状态与版本，不直接使用可能过期的详情缓存或未保存表单状态。本地草稿的 CAS 来源版本独立保留，普通详情水合和显式加载均不得用旧版本回退已确认状态。

分类/标签弹窗的提交回调归属当前打开世代；文章编辑还区分账户、记录和访问世代。关闭重开或 A→B→A 后，旧结果不能关闭新弹窗、清空新草稿、刷新新会话或释放新请求的 busy。富文本外部值同步使用 `emitUpdate: false`，不把水合/reset 当作用户编辑。

### 版本化编辑与创建恢复

文章、页面的 `create` 输入必须包含 `creationToken`；`update` 必须包含 `expectedVersion`，`destroy` 使用 `{ items: [{ id, expectedVersion }] }`，不再接受只有 ID 的删除批次。具体字段以各 feature 的 `schemas/` 具名文件为准，不把表单类型当作持久化输入。

`post.creationResult` / `page.creationResult` 在当前账户与创建权限下按 token 查询，返回 `{ id, version }` 或 `null`，不是完整编辑快照或永久幂等回执。确认已有资源后重新读取详情；资源删除后查询不到不能证明请求从未成功，也不能据此自动重放未知结果。

菜单后台读取 `menu.adminIndex` 的 `{ version, list, total }` 快照，`menu.saveAll` 提交 `{ expectedVersion, items }`；公开 `menu.index` 仍是公开菜单列表。设置从 `setting.index` 读取版本，`setting.update` 提交完整后台快照及 `expectedVersion`。实现入口为各 feature 的 `router.ts`、`schemas/` 和 `server/` 具名实现；上线顺序见[迁移手册](database-migration-runbook.md)。

### 普通媒体上传与人工核对

`src/features/media/router.ts` 提供 `prepareUpload` → 浏览器临时 PUT → `registerUpload`。准备阶段不建行；注册时验证意图和完整图片字节，单次写入新的最终对象，再登记普通记录。没有 READY/status/reconcile 或持久化生命周期状态；未知结果不自动重试或清理。

最终字节校验在 `server/image-validation.ts`，事务授权及引用保护在 `server/media-repository.ts` / `server/media-references.ts`。普通记录删除、未知引用确认、缓存同步降级和运行时限制见[媒体运行手册](media-storage-runbook.md)。

### 读取公开内容

1. 页面组合：`src/app/(blog)/[locale]` 对应路由。
2. 各路由/组件通过 `src/app/trpc/server.ts` 直接调用 tRPC server caller；列表首屏在 `[locale]/list/[...slug]/page.data.ts` 按 slug 缓存双语投影，`(blog)/lib/metadata-settings.ts` 与 `public-menu.ts` 共享双语布局数据。文章索引仍由 post feature 的 Upstash 缓存负责，sitemap 缓存单独位于 `(blog)/lib/server/sitemap-data.ts`。
3. 业务路由在各 feature 的 `router.ts`，读取实现由其 `server/` 具名实现提供。
4. UI 位于 `src/app`，使用 feature 拥有的纯模型；服务端读取由相应 feature 的具名 server 实现提供。不要求 public barrel 或中央 contracts 转发。

详情的最小构建参数在 `(blog)/lib/server/detail-static-params.ts`，文章和独立页面路由各自使用带标签的详情缓存。未在构建时选中的详情按需生成；推荐候选池按分类缓存。完整失效链路见[公开缓存与离线验收](public-cache-verification.md)。

文章元信息和标签展示位于 `src/app/(blog)/components/features/post/public/PostInfo` 与 `Tags`。文章和页面共用 `src/app/(blog)/components/ContentViewTracker.tsx`，按内容种类调用对应的浏览量接口。媒体富文本在 `src/app/(blog)/components/features/media/public/RichText`，通用图片使用 `next/image`，公开正文图片尺寸声明集中在 `src/app/(blog)/lib/content-image-sizes.ts`，灯箱在 `src/components/PhotoSwipe`。这些 app 组件调用 feature 提供的业务契约。

博客多语言导航包装及链接默认预取策略位于 `src/app/(blog)/lib/blog-navigation.ts`；底层 locale 与 routing 配置仍属于 `src/lib/i18n`。跨 post/page 且通过注入 mutation 复用的 `useTrackedViews` 留在 `src/lib/hooks`。

文章查询与缓存解码共用 `src/features/post/schemas/post.read-model.schema.ts` 的运行时 schema；读取版本不能用默认值补造，旧缓存校验失败回源。媒体读取模型在 `src/features/media/types/media.record.ts`；普通记录不承载上传/删除恢复状态，上传意图和临时能力不透传给公开消费者。

文章和页面详情先确认公开状态，再通过 `src/app/(blog)/components/features/comment/public/PublicCommentSection.tsx` 加载评论。评论读取失败或读取期间评论被关闭时，评论区域显示不可用提示，正文仍可显示。Next.js 控制流异常继续传播，页面详情会立即处理提前启动的评论 Promise 的拒绝。`comment-query-repository.ts` 在读取评论的同一条 SQL 中复查目标发布状态，以及文章和自定义目标的评论启用状态。

评论公开 DTO 显式挑选允许字段。服务端评论区域组合查询与降级展示，`CommentClient` 接收查询结果。GUEST 后台读取同样受服务端数据范围限制。

### 后台当前用户与权限

后台专属的状态辅助、查询/启用选项、UI 枚举和草稿逻辑分别位于 `src/app/admin/(dashboard)/lib`、`config`、`types` 和 `draft`。文章与页面编辑器共用的 `LocalDraftPrompt`、`EditorLoadError` 直接位于 dashboard 根 `components`；`AdminLayout`、`AdminNavigation` 与 header context 位于 dashboard 根 `components`，仅供 shell 使用的菜单数据位于 `config`。这些模块由后台 app 拥有，不属于全站通用 UI。

浏览器 Better Auth 单例在 `src/lib/auth/client.ts`，登录、账户安全和后台退出共用；服务端技术绑定仍为 `src/auth.ts`，认证 hook 组合仍在 `src/app/auth`。前者保留 use client，不经根目录兼容转出口。

后台专属 query client 在 `src/app/admin/lib/admin-query-client.ts`，认证路径到审计事件的适配在 `src/app/auth/authentication-events.ts`。评论 5/min、专属 prefix 与 fallbackLimit=5 由 comment/router 组合；Redis 工厂、超时和生产 fail-closed 仍由 lib 提供。通知字段直接采用 Drizzle getTableColumns。请求 IP 的可信代理策略在 `src/lib/http/client-ip.server.ts`，地址解析在 `src/lib/http/client-ip.ts`。

1. `src/app/admin/lib/admin-auth.ts` 等待实际请求，调用 `src/features/user/server/admin-user.ts` 读取会话和用户状态。
2. 页面提供初始用户：`src/app/admin/(dashboard)/providers/AdminProviders.tsx`。
3. 客户端当前用户与刷新：`src/app/admin/(dashboard)/providers/use-current-user.ts`。
4. `src/lib/auth/permissions.ts` 提供角色与 capability 映射，`src/lib/trpc/core.ts` 执行受保护接口的入口检查，写入事务由 `src/features/user/server/require-active-actor.ts` 复查。

后台邮箱规范化与碰撞检查位于 `src/features/user/schemas/user.write.schema.ts` 和 `server/user-repository.ts`，审计归属位于 `account-security/server/login-history.repository.ts`；未来写入与历史原样值的边界见 [README 登录说明](../README.md)。

认证框架绑定在 `src/auth.ts`，登录 hook 与请求审计组合在 `src/app/auth`。`lib/trpc/context.ts` 仅为会话读取延迟加载认证绑定。

`useCan` 只控制界面呈现。认证技术实现可引用 feature 纯角色目录，但不能反向加载用户业务写入。

后台文章、页面、标签、评论、用户和友情链接列表共用 `AdminListSearchForm`，每个页面仍提供自己的 query schema 和筛选列。标签、用户及友情链接的记录操作共用 `useAdminRecordActions`，各 feature 保留自身更新目标和字段语义。

### 后台统计与路由

1. 统计页面组合：`src/app/admin/(dashboard)/dashboard/page.tsx`；统计 UI 在 `src/app/admin/(dashboard)/dashboard/components/DashboardPageClient/index.tsx`。
2. 统计入口与读取：`src/features/dashboard/router.ts` → `server/dashboard-queries.ts`；结果类型从实现经 tRPC 推断，不保留仅供测试引用的平行模型。
3. `src/app/trpc/router.ts` 仍挂载 `statistic`，保留 `Permission.statisticsRead` 对应的 `statistics:read` 权限。站点设置及翻译仍归 setting，不把统计放回该 feature。

`src/app/admin/(dashboard)/layout.tsx` 与 `template.tsx` 是认证和页面边界；login、forbidden 直接位于 admin 下，不再套无职责的 `(root)`。post/page 根路由只是客户端导航，直接在 app 保留 `useLayoutEffect` / `router.replace`，不需要 feature 壳或改成服务端 redirect。

### 具名纯工具与直接入口

- 分类批量删除没有 100 项数量上限；其他资源仍遵循各自 schema 的有界批量合同。分类 URL 保留完整祖先链，博客菜单呈现仍为扁平结构。
- 分类树：`src/features/category/tree.ts`；Drizzle 查询构造：`src/lib/db/query/query-builders.ts`。
- UTC 展示格式：`src/lib/ui/utc-format.ts`；HTML 图片提取：`src/lib/content/image-links.ts`。
- 文章分页 hook：`src/app/(blog)/components/features/post/public/use-post-list.ts`；菜单项：`src/app/admin/(dashboard)/components/AdminNavigation/NavigationItem.tsx`。

这些路径按语义归属，不是全工程统一压平模板；职责明确的子目录仍可保留。

## 改动放哪里

| 要改什么                           | 先去哪里                                       |
| ---------------------------------- | ---------------------------------------------- |
| 输入校验与稳定业务类型             | 所属 feature 的 `schemas/` / `types/` 具名文件 |
| 查询、事务、写入和副作用顺序       | 所属 feature 的 `server/` 具名实现             |
| 可独立测试的状态不变量             | 所属 feature 的 `rules/` 具名纯规则            |
| 业务枚举与类型                     | 所属 feature 的 `types/`                       |
| 展示选项、专用组件                 | 对应 app 路由的 `components/`                  |
| 通用 UI 与编辑器                   | `src/components`                               |
| 数据库、认证、缓存、存储、可观测性 | `src/lib` 对应技术目录                         |
| 路由、HTTP、根 tRPC 和框架组合     | `src/app`                                      |

## 如何防止边界退化

不要重新引入 `src/packages`、中央 contracts、人工分层或无职责 wrapper。架构测试应阻止 feature 反向依赖 app、lib 运行时加载业务操作及浏览器/Edge 越界；同时继续覆盖权限、公开输出、持久化校验、缓存失败语义和类型唯一事实源。文档描述职责，最终验证结论以本轮实际命令输出为准。

## 组件归属

路由局部与路由组共享组件位于 app 的 `components`；浏览器业务 UI 由 app 路由组拥有，通用 SectionCard、MultiLangText 位于 `src/components`。媒体后台选择、动作与查询位于 app/admin；本地后台日期工具在 lib/ui/admin-date-time.ts。历史组件映射见[组件归属迁移记录](component-ownership-migration.md)，当前路径以 app 路由为准。

## 博客站点运行时

根 metadata 请求由 `src/app/robots.ts`、`(blog)/sitemap.xml/route.ts` 和 `(blog)/sitemaps/[id]/route.ts` 处理。Next 的 robots 文件约定要求入口位于 App 根目录；sitemap 查询与序列化位于 `(blog)/lib/server/sitemap-data.ts`。Serwist 由 `scripts/build-serwist.ts` 显式从 `(blog)/pwa/sw.ts` 构建到 `/serwist/sw.js`，博客 Provider 在根 scope 注册它。
