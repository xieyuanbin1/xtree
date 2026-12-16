# 多画布（多项目）功能设计

> 日期：2026-12-16
> 状态：已确认，待实施
> 基于：`docs/requirements.md`（人物关系图需求 v1.0）

## 1. 目标

在保持单用户、无登录的前提下，将原单一人际关系图扩展为**平级多画布**：

- 每个画布等价于一个独立项目，拥有自己的人物、关系与坐标。
- 可在工具栏切换画布，支持新建、重命名、删除。
- 现有数据自动迁移为一个默认画布「我的画布」，不丢失人物、关系、头像与坐标。
- 切换画布时只加载该画布数据，按画布拆分规模，避免单图过大。

## 2. 数据模型

### 2.1 canvases 表

| 列 | 类型 | 说明 |
| --- | --- | --- |
| id | TEXT PRIMARY KEY | UUID |
| name | TEXT NOT NULL | 1–50 字符，去首尾空白后非空 |
| created_at | TEXT NOT NULL | RFC3339 UTC |
| updated_at | TEXT NOT NULL | RFC3339 UTC |

### 2.2 persons / relationships 归属

- `persons` 增加 `canvas_id TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE`。
- `relationships` 增加 `canvas_id TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE`。
- 增加 `idx_persons_canvas(canvas_id)`、`idx_rel_canvas(canvas_id)` 索引。
- 人物、关系 ID 保持全局唯一 UUID；所有查询/更新/删除都带画布作用域。
- 创建关系时校验双方人物属于同一画布；角色唯一与环检测仅在该画布关系内进行。
- 删除画布通过外键级联删除其人物与关系。

### 2.3 默认画布与旧库迁移

- 新空库：初始化时自动创建默认画布「我的画布」。
- 旧库（persons 表缺少 `canvas_id` 列）：启动迁移时创建默认画布，并把旧有人物、关系全部归入该画布，保留原有字段、头像 URL、坐标与关系。
- 已存在多画布数据库再次启动不重复创建默认画布。
- 迁移需幂等；测试覆盖旧结构数据库升级及重复打开。

### 2.4 业务约束

- 画布名称去首尾空白后 1–50 个 Unicode 字符，错误信息「请输入画布名称（1-50个字符）」。
- 至少保留一个画布：删除最后一个画布返回 400「至少保留一个画布」。
- 不存在的画布返回 404「画布不存在」。
- 删除画布二次确认，提示将同时删除该画布全部人物与关系且不可恢复。

## 3. API 设计

统一响应包络 `{code, message, data}` 不变。移除旧的全局 `/graph`、`/persons`、`/relationships` 路由，改为画布作用域（本应用无外部调用方）。

### 3.1 画布管理

| 方法 | 路径 | 请求 | 响应 data |
| --- | --- | --- | --- |
| GET | `/api/v1/canvases` | - | `Canvas[]`（按 created_at ASC, id ASC） |
| POST | `/api/v1/canvases` | `{"name": "..."}` | `Canvas` |
| PATCH | `/api/v1/canvases/:canvasId` | `{"name": "..."}` | `Canvas` |
| DELETE | `/api/v1/canvases/:canvasId` | - | `{"id": "..."}` |

### 3.2 画布作用域接口

| 方法 | 路径 |
| --- | --- |
| GET | `/api/v1/canvases/:canvasId/graph` |
| POST | `/api/v1/canvases/:canvasId/persons` |
| GET | `/api/v1/canvases/:canvasId/persons/:id` |
| PUT | `/api/v1/canvases/:canvasId/persons/:id` |
| PATCH | `/api/v1/canvases/:canvasId/persons/:id/position` |
| DELETE | `/api/v1/canvases/:canvasId/persons/:id` |
| POST | `/api/v1/canvases/:canvasId/relationships` |
| GET | `/api/v1/canvases/:canvasId/relationships` |
| PATCH | `/api/v1/canvases/:canvasId/relationships/:id` |
| DELETE | `/api/v1/canvases/:canvasId/relationships/:id` |

- 所有路径参数统一命名为 `:canvasId`，避免 Gin 路由通配符冲突。
- 头像上传 `POST /api/v1/uploads/avatar` 与静态 `/uploads` 保持全局，不归属画布。
- `Person`、`Relationship` JSON 增加 `canvasId` 字段。

## 4. 前端设计

### 4.1 类型与 API Client

- 新增 `Canvas`、`CanvasInput` 类型；`Person`、`Relationship` 增加 `canvasId`。
- `api` 增加画布 CRUD；人物、关系、graph 方法首参统一为 `canvasId`；`uploadAvatar` 不变。

### 4.2 Store 状态与动作

新增状态：

- `canvases: Canvas[]`
- `currentCanvasId: string | null`

动作：

- `init()`：加载画布列表，读取 localStorage 记住的上次画布（不存在则回退第一个），加载该画布 graph；失败写入 `loadError`，重试调用 `init()`。
- `switchCanvas(id)`：同画布忽略；关闭抽屉、清空选中、清空旧图数据、写入 localStorage、加载目标画布。
- `loadGraph(canvasId?)`：带加载序号防并发竞态；只有最新请求且仍为当前画布时才落地 state；失败设置 `loadError`。
- `createCanvas(name)`：创建成功后刷新列表并自动切换到新画布。
- `renameCanvas(id, name)`：更新列表与当前画布名称。
- `deleteCanvas(id)`：删除后更新列表；若删的是当前画布，切到剩余第一个并加载图数据。
- 人物/关系/坐标写操作捕获当前 `canvasId` 并传给 API；响应落地前校验 `currentCanvasId` 未变化，避免切换画布后旧请求污染新画布。位置保存旧画布的回调不得更新新画布状态或弹出误导 toast。
- 画布切换后重置位置序号/基线映射。

### 4.3 界面

- `Toolbar` 左侧标题「人物关系图」旁增加画布切换区：
  - 原生 `<select aria-label="切换画布">` 列出所有画布，切换即调用 `switchCanvas`。
  - 按钮「新建」「重命名」「删除」（带完整 `aria-label`）；仅剩一个画布时禁用删除并给 title 提示。
- 新增 `CanvasNameDialog`：复用 `Modal`，用于新建/重命名；校验 1–50 字符；提交中显示「保存中...」并禁用；错误内联展示后端 message。
- 删除画布复用 `ConfirmDialog`（danger），确认中显示「删除中…」并禁用。
- 切换画布时 `App` 关闭新建人物/关系弹窗状态；`Canvas` 以 `currentCanvasId` 作为 `key` 重新挂载，自动 `fitView` 到新画布；空画布显示空状态。
- 画布操作失败使用 toast/内联错误展示后端 message。
- 样式：新增画布选择器/按钮组样式并在 1024px 宽度下不破版。

### 4.4 持久化

- localStorage key：`xtree.currentCanvasId`，读写需 try/catch 兼容隐私模式与 Node 测试环境。
- 画布本身就是后端数据，刷新/重启后列表与内容保留；无效的已保存 id 自动回退第一个画布。

## 5. 验收标准

1. 首次打开新库存在默认画布「我的画布」；旧库升级后原人物/关系/坐标/头像归属「我的画布」。
2. 可新建、切换、重命名画布；各画布人物、关系完全隔离，互不显示。
3. 删除当前画布二次确认后级联删除其数据并切到剩余画布；不能删除最后一个画布。
4. 刷新页面与重启后端后画布列表、上次选中画布及各自数据保留。
5. 跨画布访问/修改人物或关系返回 404/400，不泄漏其他画布数据。
6. 快速连续切换画布时只显示最后选择画布的数据。
7. 原有单画布功能（人物、头像、日期、关系、连线、删除、错误态）全部回归通过。
8. 后端 `go test ./...`、前端 `npm test && npm run build && npm run lint` 通过，并完成真实浏览器验收。
