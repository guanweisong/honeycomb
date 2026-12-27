# 风险分层 CI 门禁

## Purpose

按变更风险选择阻塞的 PR 检查，明确夜间与手动保障的覆盖率、Chromium 库存和隔离测试边界。

## Requirements

### Requirement: 普通变更运行快速且阻塞的 PR 基础门禁

质量工作流 MUST 在每个 PR 上阻塞执行规格校验、类型检查、lint、适用的单元与集成测试和生产构建。全量覆盖率、完整生产 E2E 及 bundle 分析 MUST NOT 成为普通 PR 的必跑任务。生产依赖审计、迁移审查、数据库不变量检查及 process 测试 MUST 保留在常规 PR 门禁。
工作流分类器契约测试 MUST 在每个 PR 上独立于风险分类结果执行，以防分类器改动跳过自身校验。

#### Scenario: 普通 TypeScript 改动

- **WHEN** PR 改动未命中高风险路径且 Vitest 能确定受影响用例
- **THEN** PR 执行规格、类型、lint、相关用例和生产构建，并不启动全量覆盖率或完整 E2E

#### Scenario: 无代码测试目标的改动

- **WHEN** PR 仅改文档或其他无 TS/TSX 测试目标的文件
- **THEN** 规格校验、类型、lint、既有 process/治理检查和生产构建仍阻塞，变更相关测试 lane 可跳过

#### Scenario: 风险分类器或 workflow 改动

- **WHEN** PR 改动风险分类器或质量 workflow
- **THEN** 无条件执行 workflow 契约测试，验证高风险路径与 lane 条件

### Requirement: 高风险改动升级到完整集成与浏览器检查

质量工作流 MUST 将认证/授权、安全响应头配置、数据库 schema/迁移、feature 服务端写入、媒体存储及 E2E 数据库生命周期相关改动分类为高风险。高风险 PR MUST 阻塞执行完整非覆盖率单元/集成测试和隔离数据库的完整生产 E2E；不得以变更相关测试替代这些检查。

#### Scenario: 认证、响应头或数据库高风险改动

- **WHEN** PR 改动认证/授权、安全响应头配置、数据库/迁移、feature server、媒体/存储或 E2E 生命周期路径
- **THEN** 完整单元/集成测试与完整生产 E2E 成功后，汇总门禁才成功

#### Scenario: 构建样式或全局测试配置变化及高风险文件移动

- **WHEN** PR 改动 src 下的 CSS、PostCSS 配置、TypeScript 配置、Vitest 分组清单，或将高风险路径中的文件移动到普通路径
- **THEN** 仍执行完整单元/集成及生产 E2E；分类覆盖移动前后的路径，不能因重命名而跳过原路径对应的门禁

#### Scenario: 高风险数据库测试

- **WHEN** 高风险 PR 的完整单元/集成或 E2E lane 执行数据库测试
- **THEN** 每个 lane 使用该次运行独占、可丢弃的本地 `file:` 数据库并执行原有 seed 安全策略

#### Scenario: 生产 E2E 边界变化

- **WHEN** PR 改动 PWA、Playwright 配置、E2E 测试或 E2E 生命周期
- **THEN** 同一完整生产 E2E 必须全部成功后，汇总门禁才成功

### Requirement: 完整质量保障在夜间和手动门禁中保留

工程 MUST 提供夜间及手动触发的完整保障 workflow，执行分片覆盖率及合并阈值、完整生产 E2E 和 bundle 静态分析。生产 E2E MUST 使用一次生产构建及启动，在不按 `@production` 标签筛选的情况下运行全部 Chromium 用例；开发模式保留为本地诊断入口，不替代生产门禁。各数据库测试 lane MUST 使用独立的隔离数据库。

#### Scenario: 夜间完整保障

- **WHEN** 每日计划 workflow 启动
- **THEN** 两个覆盖率 shard、合并覆盖率门禁、完整生产 E2E 和 bundle 分析均运行，最终汇总检查要求各 lane 成功

#### Scenario: 手动完整保障

- **WHEN** 维护者手动触发完整保障 workflow
- **THEN** 执行与夜间相同的覆盖率、完整生产 E2E、bundle 分析和汇总门禁

#### Scenario: 新增 Chromium 用例

- **WHEN** E2E 目录新增被 Chromium 项目匹配的用例
- **THEN** 所有用例自动进入生产门禁，无需维护 workflow 文件清单。工作流契约测试验证生产命令清单与项目完整清单相等。

### Requirement: 安全与数据保护门禁不得因 CI 分层而削弱

质量门禁 MUST 保留权限/授权、事务与版本保护、迁移审查、E2E 数据库隔离、seed 安全检查和日志脱敏相关测试及实现；分层只改变检查的触发范围和时机，不得删除这些机制或降低覆盖阈值。

#### Scenario: 调整工作流成本

- **WHEN** 普通 PR 不运行全量覆盖率或完整生产 E2E
- **THEN** 这些检查仍由夜间/手动完整保障执行，高风险改动仍运行完整单元/集成与完整生产 E2E，现有安全测试和覆盖阈值保持不变

### Requirement: 浏览器测试入口确定服务模式

开发与生产浏览器测试命令 SHALL 各自选择对应服务模式，并继续使用独占本地测试数据库。

#### Scenario: 运行已命名的浏览器测试命令

- **WHEN** 开发者或 CI 调用开发或生产浏览器测试命令
- **THEN** 服务模式与该命令匹配，生产命令运行全部 Chromium 用例，开发命令仅用于未标记 `@production` 的诊断用例，隔离边界仍有效
