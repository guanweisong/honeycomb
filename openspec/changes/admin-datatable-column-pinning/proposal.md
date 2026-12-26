## Why

后台列表横向滚动时需要持续核对记录选择和执行行操作。此前设计支持任意数据列固定，但全部实际列表仅使用左侧选择列、右侧操作列。收敛到真实业务需求，删掉未使用的多列偏移接口。

## What Changes

- 启用选择框时固定在左侧，提供行操作时固定在右侧。
- 普通数据列保持原始顺序、自动宽度及横向滚动。
- 保留随遮挡情况显示的连续边界阴影。
- 删除没有业务调用方的任意数据列固定配置及动态偏移计算。

## Capabilities

### New Capabilities
- `admin-datatable-column-pinning`: 后台表格固定选择列和操作列，保留滚动阴影。

### Modified Capabilities

## Impact

- 影响 `src/components/DataTable` 的列类型、表头和表体呈现。
- 不增加依赖；保持受控接口、筛选元数据及业务操作契约。
