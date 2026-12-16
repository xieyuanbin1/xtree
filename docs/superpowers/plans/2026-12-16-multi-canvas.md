# 多画布（多项目）功能实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为人物关系图增加平级多画布：画布可新建、重命名、删除、切换，人物与关系按画布隔离，旧数据自动迁移到默认画布。

**Architecture:** 后端增加 `canvases` 表与 `persons/relationships.canvas_id`，旧库启动时自动重建迁移；服务与 HTTP 路由全部按 `:canvasId` 作用域。前端 store 管理画布列表/当前画布和带竞态保护的图加载，工具栏提供切换与管理弹窗，Canvas 按画布 key 重挂载。

**Tech Stack:** Go 1.27 + Gin + modernc SQLite；React 19 + TypeScript + Vite + Zustand + React Flow。

**Design Spec:** `docs/superpowers/specs/2026-12-16-multi-canvas-design.md`

---

## 通用约定

- 所有测试/构建命令：后端 `cd backend && go test ./...`；前端 `cd frontend && npm test && npm run build && npm run lint`。
- 后端响应包络 `{code,message,data}`、错误码与 HTTP 状态保持现有 `apperr` 约定。
- 所有画布路由参数统一使用 `:canvasId`。
- 不做画布导入/导出、分享、权限、自动布局；头像文件仍为全局上传。
- 现有 PRD 中人物/关系规则全部不变，只是查询写入范围限定在画布内。

---

### Task 1: 后端存储层——画布表、旧库迁移、作用域查询

**Files:**
- Modify: `backend/internal/model/model.go`
- Modify: `backend/internal/store/schema.go`
- Modify: `backend/internal/store/store.go`
- Modify: `backend/internal/store/persons.go`
- Modify: `backend/internal/store/relationships.go`
- Create: `backend/internal/store/canvases.go`
- Modify: `backend/internal/store/store_test.go`

- [ ] **Step 1: 模型字段**

`model.go` 增加：

```go
type Canvas struct {
    ID        string `json:"id"`
    Name      string `json:"name"`
    CreatedAt string `json:"createdAt"`
    UpdatedAt string `json:"updatedAt"`
}

type CanvasInput struct {
    Name string `json:"name"`
}
```

`Person` 与 `Relationship` 增加 `CanvasID string `json:"canvasId"``。

- [ ] **Step 2: 新 schema**

`schema.go` 定义完整新 schema，表顺序必须为 `canvases` → `persons` → `relationships`，并创建索引：

```sql
CREATE TABLE IF NOT EXISTS canvases (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS persons (
  id TEXT PRIMARY KEY,
  canvas_id TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  avatar_url TEXT,
  gender TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male','female','unknown')),
  birth_date TEXT,
  death_date TEXT,
  is_deceased INTEGER NOT NULL DEFAULT 0,
  address TEXT,
  occupation TEXT,
  pos_x REAL NOT NULL DEFAULT 0,
  pos_y REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
  id TEXT PRIMARY KEY,
  canvas_id TEXT NOT NULL REFERENCES canvases(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('spouse','parent_child')),
  from_person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  to_person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  is_divorced INTEGER NOT NULL DEFAULT 0,
  marriage_date TEXT,
  divorce_date TEXT,
  parent_type TEXT CHECK (parent_type IN ('biological','adoptive')),
  parent_role TEXT CHECK (parent_role IN ('father','mother')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (from_person_id <> to_person_id),
  UNIQUE (type, from_person_id, to_person_id)
);

CREATE INDEX IF NOT EXISTS idx_persons_canvas ON persons(canvas_id);
CREATE INDEX IF NOT EXISTS idx_rel_canvas ON relationships(canvas_id);
CREATE INDEX IF NOT EXISTS idx_rel_from ON relationships(from_person_id);
CREATE INDEX IF NOT EXISTS idx_rel_to ON relationships(to_person_id);
```

- [ ] **Step 3: 旧库迁移与默认画布**

`store.Open` 流程：
1. 打开数据库并执行现有 DSN（foreign_keys/WAL/busy_timeout）与 `SetMaxOpenConns(1)`。
2. 检测旧库：查询 `PRAGMA table_info(persons)`；若 `persons` 表存在且没有 `canvas_id` 列，执行迁移。
3. 迁移在事务中完成（先 `PRAGMA foreign_keys=OFF`，事务结束恢复 `ON`）：
   - `ALTER TABLE relationships RENAME TO relationships_old`
   - `ALTER TABLE persons RENAME TO persons_old`
   - 执行新 schema 中 `canvases/persons/relationships` 的 `CREATE TABLE`（不要先建索引，旧索引名可能仍占用）
   - 生成 UUID 默认画布，`name = '我的画布'`，写入当前 UTC RFC3339 的 created_at/updated_at
   - 将旧 `persons_old` 全部字段 + 默认画布 id 拷入 `persons`
   - 将旧 `relationships_old` 全部字段 + 默认画布 id 拷入 `relationships`
   - `DROP TABLE relationships_old; DROP TABLE persons_old;`
   - 创建所有索引
   - 提交事务并恢复 `PRAGMA foreign_keys=ON`
4. 无论新旧库，执行幂等 schema 创建（新库直接建表/索引；迁移后再次执行无副作用）。
5. 确保默认画布：`SELECT COUNT(*) FROM canvases`；若为 0，插入「我的画布」（UUID，UTC RFC3339）。

注意：`relationships_old` 上旧外键在重命名期间指向 `persons_old`；迁移时关闭 foreign_keys 防止复制/删除顺序报错。新库和迁移库最终都具备 `canvas_id NOT NULL` 及外键级联。

- [ ] **Step 4: 画布 store 方法**

`canvases.go` 提供：

```go
func (s *Store) CreateCanvas(ctx context.Context, c *model.Canvas) error
func (s *Store) GetCanvas(ctx context.Context, id string) (*model.Canvas, error)
func (s *Store) ListCanvases(ctx context.Context) ([]model.Canvas, error) // ORDER BY created_at ASC, id ASC
func (s *Store) UpdateCanvasName(ctx context.Context, id, name, updatedAt string) (*model.Canvas, error)
func (s *Store) DeleteCanvas(ctx context.Context, id string) error // 0 rows -> ErrNotFound
```

- [ ] **Step 5: 人物与关系 store 作用域化**

修改签名与 SQL（全部显式带 `canvas_id`）：
- `CreatePerson` 插入 `canvas_id`。
- `GetPerson(ctx, canvasID, id)`、`ListPersons(ctx, canvasID)`、`UpdatePerson(ctx, p)` 以 `p.CanvasID` + `p.ID` 限定、`UpdatePersonPosition(ctx, canvasID, id, ...)`、`DeletePerson(ctx, canvasID, id)`。
- `CreateRelationship` 插入 `canvas_id`。
- `GetRelationship(ctx, canvasID, id)`、`ListRelationships(ctx, canvasID)`、`UpdateRelationship` 以 `r.CanvasID` + `r.ID` 限定、`DeleteRelationship(ctx, canvasID, id)`、`FindRelationshipBetweenPair(ctx, canvasID, a, b)`。
- 列清单更新为包含 `canvas_id`，scan 时读入 `CanvasID`。

- [ ] **Step 6: 测试**

`store_test.go` 保留并更新现有测试，另加：
1. 新库 `Open` 自动创建且仅创建一个「我的画布」；重复 `Open` 不增加。
2. 画布 CRUD：创建/重命名/列表顺序/删除不存在返回 `ErrNotFound`。
3. 删除画布级联删除其人物与关系，其他画布数据不受影响。
4. 跨画布隔离：`GetPerson/ListPersons/DeletePerson/GetRelationship/ListRelationships/FindRelationshipBetweenPair` 使用错误画布 id 查不到或 `ErrNotFound`。
5. 旧库迁移：手动用 `sql.Open("sqlite", path)` 创建旧版 persons/relationships 表（无 canvas_id），插入 2 个人物 + 1 条关系（含头像、日期、坐标），关闭后调用 `store.Open(path)`；断言自动生成「我的画布」、旧人物/关系/坐标/id 全保留且 `canvas_id` 指向默认画布；再次 `Open` 数据与画布数量不变；删除默认画布可级联清理。
6. 旧库迁移后外键生效（`PRAGMA foreign_keys` 为 1，可验证删除人物级联删除关系）。

Run: `cd backend && go test ./internal/store/...`

Commit: `feat(backend): 增加画布数据模型与旧库迁移`

---

### Task 2: 后端服务层——画布 CRUD 与画布作用域业务

**Files:**
- Modify: `backend/internal/service/service.go`
- Modify: `backend/internal/service/person.go`
- Modify: `backend/internal/service/relationship.go`
- Create: `backend/internal/service/canvas.go`
- Modify: `backend/internal/service/person_test.go`
- Modify: `backend/internal/service/relationship_test.go`
- Create: `backend/internal/service/canvas_test.go`

- [ ] **Step 1: Service 结构**

`Service` 增加 `canvasMu sync.Mutex`（串行化画布新建/重命名/删除与最后画布检查）。

- [ ] **Step 2: 画布服务**

`canvas.go` 提供：

```go
func (s *Service) ListCanvases(ctx context.Context) ([]model.Canvas, error)
func (s *Service) CreateCanvas(ctx context.Context, name string) (*model.Canvas, error)
func (s *Service) RenameCanvas(ctx context.Context, id, name string) (*model.Canvas, error)
func (s *Service) DeleteCanvas(ctx context.Context, id string) error
```

规则：
- `normalizeCanvasName`：`strings.TrimSpace` 后 rune 数 1–50，否则 `apperr.BadRequest("请输入画布名称（1-50个字符）")`。
- Create：UUID、UTC RFC3339 created/updated，写入 store。
- Rename：存在性检查 → 更新名称；不存在返回 `apperr.NotFound("画布不存在")`。
- Delete：持 `canvasMu`；`ListCanvases` 长度 ≤1 返回 `apperr.BadRequest("至少保留一个画布")`；store 删除，`ErrNotFound` 映射 `apperr.NotFound("画布不存在")`。
- 辅助 `requireCanvas(ctx, canvasID) error`：`store.GetCanvas` 不存在返回 `apperr.NotFound("画布不存在")`。

- [ ] **Step 3: 人物/关系服务作用域化**

- 所有人物/图方法增加首参 `canvasID string`：`CreatePerson(ctx, canvasID, in)`、`GetPerson`、`ListPersons`、`UpdatePerson`、`UpdatePersonPosition`、`DeletePerson`、`GetGraph`。
- `CreatePerson` 先 `requireCanvas`，设置 `p.CanvasID = canvasID`；`GetGraph` 先 `requireCanvas`，按画布取人物与关系。
- `GetPerson/UpdatePerson/UpdatePersonPosition/DeletePerson` 调用 store 时使用 `canvasID`；其他画布人物返回 404「人物不存在」。
- 关系方法增加首参 `canvasID`：`CreateRelationship(ctx, canvasID, in)`、`UpdateRelationship(ctx, canvasID, id, in)`、`DeleteRelationship(ctx, canvasID, id)`、`ListRelationships(ctx, canvasID)`。
- `CreateRelationship`：
  - 先 `requireCanvas`；from/to 均用 `s.store.GetPerson(ctx, canvasID, id)` 校验存在且属于该画布，不存在统一返回 400「关联人物不存在」。
  - `FindRelationshipBetweenPair(ctx, canvasID, from, to)` 判重。
  - 角色唯一与 `createsCycle` 只使用 `s.store.ListRelationships(ctx, canvasID)`。
  - 新关系设置 `rel.CanvasID = canvasID`。
- `UpdateRelationship` 用 `GetRelationship(ctx, canvasID, id)`，角色唯一列表只取该画布；`DeleteRelationship` 带画布。
- 保留所有既有校验、错误文案、`relMu` 串行化。

- [ ] **Step 4: 测试**

- 更新现有 `person_test.go` / `relationship_test.go` 全部调用为带画布参数（helper 创建默认画布）。
- `canvas_test.go` 新增：
  1. 默认画布列表；创建/重命名成功与 trim；空名、纯空白、51 字符报错；不存在画布重命名/删除 404。
  2. 仅剩一个画布删除返回 400「至少保留一个画布」；两个画布时可删除。
  3. 删除画布级联删除人物与关系，另一画布不受影响。
  4. 不存在画布调用 GetGraph/ListPersons/CreatePerson/ListRelationships 返回 404「画布不存在」。
  5. 跨画布读取/更新/删除人物返回 404；跨画布创建关系返回 400「关联人物不存在」。
  6. 角色唯一与环检测按画布隔离：画布 A 已有生父关系/父子链，不影响画布 B 创建同角色或反向关系。

Run: `cd backend && go test ./internal/service/...`

Commit: `feat(backend): 按画布作用域提供人物与关系服务`

---

### Task 3: 后端 HTTP API——画布管理与作用域路由

**Files:**
- Modify: `backend/internal/httpapi/router.go`
- Modify: `backend/internal/httpapi/person_handler.go`
- Modify: `backend/internal/httpapi/relationship_handler.go`
- Create: `backend/internal/httpapi/canvas_handler.go`
- Modify: `backend/internal/httpapi/router_test.go`

- [ ] **Step 1: 路由**

```go
api := r.Group("/api/v1")
api.GET("/health", func(c *gin.Context) { ok(c, gin.H{"status": "ok"}) })
api.GET("/canvases", h.listCanvases)
api.POST("/canvases", h.createCanvas)
api.PATCH("/canvases/:canvasId", h.renameCanvas)
api.DELETE("/canvases/:canvasId", h.deleteCanvas)
api.POST("/uploads/avatar", h.uploadAvatar)

cv := api.Group("/canvases/:canvasId")
cv.GET("/graph", h.getGraph)
cv.POST("/persons", h.createPerson)
cv.GET("/persons/:id", h.getPerson)
cv.PUT("/persons/:id", h.updatePerson)
cv.PATCH("/persons/:id/position", h.updatePosition)
cv.DELETE("/persons/:id", h.deletePerson)
cv.POST("/relationships", h.createRelationship)
cv.GET("/relationships", h.listRelationships)
cv.PATCH("/relationships/:id", h.updateRelationship)
cv.DELETE("/relationships/:id", h.deleteRelationship)
```

删除旧全局 `/graph`、`/persons`、`/relationships` 路由。`/uploads/avatar` 和静态 `/uploads` 保持全局。

- [ ] **Step 2: Handlers**

- `canvas_handler.go`：`listCanvases`、`createCanvas`、`renameCanvas`、`deleteCanvas`；请求体绑定 `model.CanvasInput`，格式错误返回 400「请求参数格式错误」；成功返回包络。
- 人物/关系 handlers 将 `c.Param("canvasId")` 传给对应 service 方法。

- [ ] **Step 3: HTTP 测试**

更新 `router_test.go` 所有现有路径为默认画布作用域（helper 先 GET `/api/v1/canvases` 取默认画布，或创建一个测试画布），并新增：
1. 新库 GET `/canvases` 返回一个「我的画布」；POST 创建被 trim；PATCH 重命名；空名 400；不存在 404。
2. 删除最后一个画布 400；创建第二个画布后删除成功，原人物/关系级联消失（另一画布数据下钻查询不到）。
3. 旧路由 `/api/v1/graph`、`/api/v1/persons` 返回 404。
4. 画布 A 创建人物/关系，在画布 B 的 graph/list 中不可见；通过画布 B 路径 GET/PUT/PATCH/DELETE 画布 A 人物返回 404；跨画布创建关系返回 400。
5. 不存在画布路径 GET graph 返回 404「画布不存在」。
6. 原有验证类测试（校验包络、关系环、角色重复、日期、上传、坐标、级联删除等）更新后全部保留。

Run: `cd backend && go test ./...`

Commit: `feat(backend): 提供画布管理及画布作用域 API`

---

### Task 4: 前端 API、类型与 Store 多画布状态

**Files:**
- Modify: `frontend/src/types.ts`
- Modify: `frontend/src/api/client.ts`
- Modify: `frontend/src/store/useGraphStore.ts`
- Modify: `frontend/src/store/useGraphStore.test.ts`
- Modify: `frontend/src/utils/avatar.ts`（无需改动，仅回归）
- Create: `frontend/src/utils/canvasStorage.ts` + `frontend/src/utils/canvasStorage.test.ts`

- [ ] **Step 1: 类型与 API Client**

`types.ts` 增加：

```ts
export interface Canvas {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}
export interface CanvasInput {
  name: string
}
```

`Person`、`Relationship` 增加 `canvasId: string`。

`api/client.ts`：
- `getCanvases: () => request<Canvas[]>('/canvases')`
- `createCanvas: (input: CanvasInput) => request<Canvas>('/canvases', jsonInit('POST', input))`
- `renameCanvas: (id: string, input: CanvasInput) => request<Canvas>(`/canvases/${id}`, jsonInit('PATCH', input))`
- `deleteCanvas: (id: string) => request<{ id: string }>(`/canvases/${id}`, { method: 'DELETE' })`
- 作用域化：`getGraph(canvasId)`、`createPerson(canvasId, input)`、`updatePerson(canvasId, id, input)`、`updatePosition(canvasId, id, x, y)`、`deletePerson(canvasId, id)`、`createRelationship(canvasId, input)`、`updateRelationship(canvasId, id, input)`、`deleteRelationship(canvasId, id)`，路径均加 `/canvases/${canvasId}` 前缀；`uploadAvatar` 不变。

- [ ] **Step 2: Store 状态与加载竞态**

新增 state：`canvases: Canvas[]`、`currentCanvasId: string | null`。

新增/调整动作：
- `init(): Promise<void>`：设 loading/清 loadError；`api.getCanvases()`；读取 localStorage `xtree.currentCanvasId`，命中则选之，否则选第一个；设 `canvases/currentCanvasId`；若存在画布则调用 `loadGraph(chosen)`；任何一步失败设 `loadError` 且 `loading=false`。画布列表为空按加载失败处理（理论上后端至少有一个）。
- `loadGraph(canvasId?: string): Promise<void>`：默认取 `currentCanvasId`；若为空直接返回。模块级 `graphLoadSeq` 自增；请求前若切换目标画布则清空 `persons/relationships/selection/drawer` 并设 loading/清 loadError；响应返回时仅当序号仍最新且 `currentCanvasId === target` 才落地；失败时同样校验后再设错误与 loading=false；重置 position 序号/基线。
- `switchCanvas(id): Promise<void>`：同 id 忽略；设置 currentCanvasId、写入 localStorage、清空选择/抽屉/旧图数据、加载目标画布。若加载失败保留当前画布 id 与错误重试。
- `createCanvas(name)`：调用 API；刷新 canvases 列表；设置当前画布并调用 `switchCanvas(new.id)`（或直接加载）；返回 canvas。
- `renameCanvas(id, name)`：API 后更新 canvases 列表项；若为当前画布同步名称。
- `deleteCanvas(id)`：API 后从 canvases 移除；若删的是当前画布，选剩余第一个并设 currentCanvasId、写 localStorage、加载其 graph；若剩余为空清空状态。
- 所有现有图数据动作捕获 `const canvasId = get().currentCanvasId`，空则抛错「未选择画布」；API 调用传 `canvasId`；异步完成后若 `get().currentCanvasId !== canvasId` 则忽略 state 更新/toast（`savePersonPosition` 同样处理回滚与 toast）。`createPerson/updatePerson` 等返回结果仍返回给调用方，但状态只在画布匹配时落地。
- 新增 `utils/canvasStorage.ts`：`readSavedCanvasId()` / `saveCanvasId(id)`，使用 key `xtree.currentCanvasId`，内部 `try/catch` 且兼容无 `localStorage` 的 Node 测试环境；`canvasStorage.test.ts` 覆盖读写、非法环境容错。

- [ ] **Step 3: Store 测试**

更新现有 24+ 测试：`beforeEach` 设置默认画布与 mock 对应 API 参数；`api` mock 增加画布方法与新签名。
新增测试至少覆盖：
1. `init` 无 localStorage 时选第一个画布并 loadGraph；有有效保存 id 时选保存的画布；保存 id 失效回退第一个。
2. `switchCanvas` 清空旧图数据/选中/抽屉、写 localStorage、加载新画布；同画布不重复请求。
3. 快速切换竞态：先切换 A（请求挂起）再切换 B（先返回），最后 A 返回被忽略，state 为 B 数据。
4. 旧画布写请求（createPerson/updatePerson/deletePerson/createRelationship/savePersonPosition）在切换后完成，不污染新画布 state，不弹旧画布 toast。
5. `createCanvas` 刷新列表并自动切换新画布；`renameCanvas` 更新列表与当前画布名；`deleteCanvas` 删除当前画布后切到剩余第一个并加载数据；删除非当前画布保持当前画布；删除最后一个后空状态处理（后端会拦截，前端仍安全）。
6. 加载失败后 `init` 重试成功清空 loadError。

Run: `cd frontend && npm test`

Commit: `feat(frontend): 增加画布状态管理与 API 适配`

---

### Task 5: 前端界面——画布切换器、管理弹窗与响应式样式

**Files:**
- Modify: `frontend/src/components/Toolbar.tsx`
- Create: `frontend/src/components/CanvasSwitcher.tsx`
- Create: `frontend/src/components/CanvasNameDialog.tsx`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/styles.css`
- Create: `frontend/src/utils/canvasName.ts` + `frontend/src/utils/canvasName.test.ts`（名称校验纯函数）

- [ ] **Step 1: 画布名称校验 helper**

纯函数 `validateCanvasName(raw: string): { ok: true; value: string } | { ok: false; error: string }`：trim 后 rune 长度 1–50，否则「请输入画布名称（1-50个字符）」。`CanvasNameDialog` 与测试使用。

- [ ] **Step 2: CanvasSwitcher 组件**

放在 `Toolbar` 左侧标题后；读取 store `canvases`、`currentCanvasId`、`loading`、`loadError`、`switchCanvas`、`createCanvas`、`renameCanvas`、`deleteCanvas`、`showToast`。
- `<select className="canvas-select" aria-label="切换画布" value={currentCanvasId ?? ''} onChange={(e) => void switchCanvas(e.target.value)} disabled={loading || !!loadError || canvases.length === 0}>` 展示所有画布名称。
- 按钮「新建」`aria-label="新建画布"`；「重命名」`aria-label="重命名当前画布"`（无当前画布禁用）；「删除」`aria-label="删除当前画布"`（仅剩 1 个时禁用，`title="至少保留一个画布"`）。
- 新建/重命名打开 `CanvasNameDialog`（mode create/rename，重命名预填当前画布名）；提交调用 store 方法，失败把 `err.message` 显示在弹窗内，成功后关闭。
- 删除打开 `ConfirmDialog`（danger，`disabled` 提交中）：标题「删除画布」，消息包含当前画布名及「将同时删除该画布内的全部人物与关系，且不可恢复」；确认后调用 `deleteCanvas`，失败 `showToast(message)`。提交中确认按钮「删除中…」。

- [ ] **Step 3: CanvasNameDialog**

复用 `Modal`（自动焦点/焦点陷阱/Esc/焦点恢复），`data-modal-autofocus` 放在名称输入框；`<form onSubmit>`；输入框 maxLength 50；空名/超长前端校验；提交中按钮显示「保存中...」并禁用；错误红色内联展示且 `role="alert"`；`onSubmit(name)` 返回 Promise，保存中防重复。

- [ ] **Step 4: App 与 Canvas 切换**

- `App` `useEffect` 初始化调用 `init()`（store 新增）；加载失败重试按钮调用 `init()`。
- `Canvas` 传 `key={currentCanvasId ?? 'none'}`，切换画布重挂载并触发 fitView。
- `useEffect` 监听 `currentCanvasId`，变化时关闭 `creatingAt` 与 `connectBetween` 弹窗状态。
- 其他弹窗/抽屉行为保持；切换画布时 store 已清空选中与抽屉，DetailDrawer 自动关闭。

- [ ] **Step 5: Toolbar 布局与样式**

- Toolbar 左侧容器包含标题与 `CanvasSwitcher`，右侧原操作按钮组不变。
- CSS 新增 `.toolbar-left`、`.canvas-switcher`、`.canvas-select` 及按钮紧排样式；`@media (max-width: 1100px)` 下压缩间距/选择器最大宽度，确保 1024px 不溢出/不重叠。
- 禁用按钮视觉复用现有 `.btn:disabled`。

- [ ] **Step 6: 测试与验证**

- `canvasName.test.ts` 覆盖 trim、空、纯空白、50 字边界、51 字、中文计数。
- `npm test && npm run build && npm run lint` 全部通过。

Commit: `feat(frontend): 支持多画布切换与管理界面`

---

### Task 6: 文档、全量验证与真实浏览器验收

**Files:**
- Modify: `README.md`
- Modify: `docs/requirements.md`（可选：增加多画布需求变更说明/引用设计文档；不得改动既有决策）
- Any bug fixes discovered during E2E（单独 commit）

- [ ] **Step 1: 更新 README**

- 功能清单增加多画布：切换、新建、重命名、删除、数据隔离、默认画布与旧数据迁移。
- API 概览更新为 `/api/v1/canvases` 管理与 `/api/v1/canvases/:canvasId/...` 作用域路由，注明头像上传仍为 `/api/v1/uploads/avatar`。
- 说明首次启动默认画布、旧数据自动迁移、删除画布级联、至少保留一个画布。

- [ ] **Step 2: 全量检查**

```bash
cd backend && go test ./...
cd ../frontend && npm test && npm run build && npm run lint
```

- [ ] **Step 3: 真实浏览器验收**

使用临时端口/临时数据库（避免污染本地数据），启动后端与前端（可用构建产物或 Vite），验证：
1. 新库首次打开默认显示「我的画布」，可添加人物。
2. 新建画布「测试画布」自动切换为空画布，添加人物/关系，原画布数据不可见；切回「我的画布」原数据完整。
3. 切换画布后视图适配新画布，选中/抽屉已清空；刷新页面记住上次画布。
4. 重命名当前画布，选择器与列表更新；空名/超长被拦截。
5. 删除当前画布弹出二次确认，确认后级联删除其数据并切到剩余画布；仅剩一个画布时删除按钮禁用/后端返回 400。
6. 两个画布各自创建人物、头像、配偶/亲子关系，来回切换数据与连线渲染正确；刷新与重启后端后保留。
7. 快速连续切换画布只展示最后画布数据（可检查无旧数据闪现/污染）。
8. 原有核心功能回归：添加/编辑/删除人物、头像上传移除、三档日期、关系创建双入口、离异虚线、养父母点线、空状态与错误重试。
9. 旧库迁移：用一份旧 schema 数据库（无 canvases/canvas_id）启动后端，确认原人物/关系进入「我的画布」且可正常操作。

发现真实 bug 时修复、补测试并单独提交。

- [ ] **Step 4: 提交文档**

```bash
git add README.md docs/superpowers/specs/2026-12-16-multi-canvas-design.md docs/superpowers/plans/2026-12-16-multi-canvas.md
git commit -m "docs: 添加多画布功能设计与实施文档"
```

（若实施过程中设计/计划文档尚未提交，则与 README 更新分开或合并为清晰提交。）

---

## 需求覆盖对照

| 设计条目 | 实现任务 |
| --- | --- |
| canvases 表、canvas_id、索引、级联 | Task 1 |
| 默认画布与旧库迁移 | Task 1 |
| 画布 CRUD 与最后画布保护 | Task 2 |
| 人物/关系画布作用域与跨画布校验 | Task 2 |
| 画布 API 与作用域路由 | Task 3 |
| 前端画布状态、切换竞态与 localStorage | Task 4 |
| 画布切换器、新建/重命名/删除弹窗、样式 | Task 5 |
| README、回归验收、旧库迁移实测 | Task 6 |
