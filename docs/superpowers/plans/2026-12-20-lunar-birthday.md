# 出生日期公历/农历切换实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** 为人物出生日期增加公历/农历切换：保留农历原日期（含闰月）并自动换算公历用于展示与年龄计算，旧数据默认公历。

**Architecture:** 后端 `persons` 增加 `birth_calendar`、`birth_leap_month` 字段（幂等迁移），服务层用 `lunar-go` 校验农历日期并与死亡日期比较。前端用 `lunar-javascript` 做农历校验、换算、格式化和农历周年年龄计算；新增出生日期组件提供公历/农历切换与闰月选择；创建、详情查看/编辑、卡片年龄接入。

**Tech Stack:** Go 1.27 + `github.com/6tail/lunar-go`；React 19 + TypeScript + `lunar-javascript`。

**Design Spec:** `docs/superpowers/specs/2026-12-20-lunar-birthday-design.md`

---

## 通用约定

- 命令：后端 `cd backend && go test ./... && go vet ./...`；前端 `cd frontend && npm test && npm run build && npm run lint`。
- 仅出生日期支持农历；死亡日期、结婚/离婚日期保持公历。
- 前后端农历库 API 以本地安装包源码/类型为准，先用已知日期验证再编码：公历 2020-05-23 = 农历 2020 年闰四月初一；公历 2024-02-10 = 农历 2024 年正月初一。
- `birthDate` 格式不变：`YYYY` / `YYYY-MM` / `YYYY-MM-DD`；农历时分别表示农历年、农历月、农历日。

---

### Task 1: 后端出生历法字段、数据库迁移与农历校验

**Files:**
- Modify: `backend/go.mod`, `backend/go.sum`
- Modify: `backend/internal/model/model.go`
- Modify: `backend/internal/store/schema.go`
- Modify: `backend/internal/store/store.go`
- Modify: `backend/internal/store/persons.go`
- Modify: `backend/internal/store/store_test.go`
- Create: `backend/internal/lunarutil/lunar.go`, `backend/internal/lunarutil/lunar_test.go`
- Modify: `backend/internal/service/person.go`
- Modify: `backend/internal/service/person_test.go`
- Modify: `backend/internal/httpapi/router_test.go`

- [ ] **Step 1: 模型与存储字段**

`model.Person` 增加：

```go
BirthCalendar  string `json:"birthCalendar"`  // "solar" | "lunar"
BirthLeapMonth bool   `json:"birthLeapMonth"` // 农历闰月
```

`model.PersonInput` 增加同名 JSON 字段（字符串/布尔）。

`persons` 新 schema 与 `personColumns` 增加：
- `birth_calendar TEXT NOT NULL DEFAULT 'solar' CHECK (birth_calendar IN ('solar','lunar'))`
- `birth_leap_month INTEGER NOT NULL DEFAULT 0`

更新 `scanPerson`、`CreatePerson`、`UpdatePerson` 读写字段。

- [ ] **Step 2: 旧库幂等迁移**

在 `store.Open` 完成现有 legacy/schema/默认画布流程后，检测 `PRAGMA table_info(persons)`：
- 若缺少 `birth_calendar`：`ALTER TABLE persons ADD COLUMN birth_calendar TEXT NOT NULL DEFAULT 'solar' CHECK (birth_calendar IN ('solar','lunar'))`
- 若缺少 `birth_leap_month`：`ALTER TABLE persons ADD COLUMN birth_leap_month INTEGER NOT NULL DEFAULT 0`
- 两列分别独立检测，重复启动不重复执行；出错关闭 DB 返回错误。
- 旧单画布迁移路径新建表时已包含新列（复制时走默认值即可）；已有单/多画布数据库升级时通过 ALTER 补齐。
- 测试：新库列存在；模拟缺少新列的旧多画布库（persons 无 birth_calendar/birth_leap_month，含人物/关系），Open 后数据保留且默认 `solar/false`；重复 Open 幂等；旧单画布迁移测试仍通过且默认公历。

- [ ] **Step 3: 农历工具包（lunar-go）**

添加依赖 `github.com/6tail/lunar-go`（先查看本地包 API/源码）。`internal/lunarutil` 提供纯函数并充分单测：
- 解析/校验农历三档日期字符串：格式规则同 `YYYY`/`YYYY-MM`/`YYYY-MM-DD`；年/月/日数值合法；范围以库支持为准。
- 闰月校验：`leap=true` 仅允许月/日精度；该农历年必须存在同编号闰月；日精度校验该月实际天数（29/30，含闰月及普通月）。
- 未来日期校验：将今天 solar 转 lunar，按共同已知精度比较，农历日期不能晚于今天对应农历日期。
- 农历日精度 → 公历日期字符串 `YYYY-MM-DD` 转换。
- 公历日期 → 农历（用于比较/测试/校验辅助）。
- 错误信息清晰（如格式、闰月不存在、该月无三十、晚于今天、超出支持范围）。

`lunar_test.go` 覆盖：2020-05-23 ↔ 闰四月初一；2024-02-10 ↔ 正月初一；有/无闰月年份；大小月第 30 天边界；三档精度；未来日期；非法输入/越界；已知日期双端固定值测试（供后续前端对齐）。

- [ ] **Step 4: Service 校验与存取**

`normalizePersonInput`：
- `birthCalendar` 去空白；空值默认 `solar`；非 `solar/lunar` 返回 400「出生历法不合法」。
- `solar` 且 `birthLeapMonth=true` 返回 400「公历生日不能设置闰月」。
- `lunar`：
  - 出生日期为空允许（闰月标志必须 false；否则 400）。
  - 非空时用 `lunarutil` 校验格式/范围/闰月/日/不晚于今天；非法返回对应 400。
  - `birthLeapMonth=true` 仅月/日精度允许（仅年精度返回 400）。
- 结果写入 `Person.BirthCalendar/BirthLeapMonth`。
- 出生与死亡日期先后：公历出生保持 `comparePartialDates` 原逻辑；农历出生且为日精度时，将其换算为公历 `YYYY-MM-DD` 后用现有共同精度比较规则与 `deathDate` 比较，晚于死亡日期返回 400「死亡日期不能早于出生日期」；农历年/月精度不做跨历法先后拒绝。
- `CreatePerson/UpdatePerson/GetPerson/GetGraph` 字段完整往返；数据库旧记录读取默认为 `solar/false`。
- 更新测试：现有创建/更新/迁移用例补充字段；新增农历创建/更新/闰月保存/校验失败/日期先后/HTTP 响应字段与默认值测试。

Run: `cd backend && go test ./... && go vet ./...`

Commit: `feat(backend): 支持出生日期公历农历字段与校验`

---

### Task 2: 前端农历工具、类型与年龄计算

**Files:**
- Modify: `frontend/package.json`, `frontend/package-lock.json`
- Modify: `frontend/src/types.ts`
- Create: `frontend/src/utils/lunar.ts`, `frontend/src/utils/lunar.test.ts`
- Modify: `frontend/src/utils/dates.ts`, `frontend/src/utils/dates.test.ts`
- Modify: `frontend/src/store/useGraphStore.test.ts`, `frontend/src/utils/family.test.ts` 及其他构造 `Person`/`PersonInput` 的测试 fixture

- [ ] **Step 1: 安装 lunar-javascript**

`cd frontend && npm install lunar-javascript`（检查是否需要类型声明；如包无类型，添加最小 `src/types/lunar-javascript.d.ts` 或按库类型使用，确保 tsc 通过）。先用 node 脚本/测试确认库的 Solar/Lunar API、闰月表示（例如负月份或 `getLeapMonth`）及支持年份范围。

- [ ] **Step 2: 类型**

`types.ts` 增加：

```ts
export type BirthCalendar = 'solar' | 'lunar'
```

`Person` 与 `PersonInput` 增加：

```ts
birthCalendar: BirthCalendar
birthLeapMonth: boolean
```

更新所有测试 fixture / 默认 payload（`solar`, `false`）。

- [ ] **Step 3: 农历 utils**

`utils/lunar.ts` 导出纯函数（供组件与测试使用）：
- `LUNAR_MONTH_NAMES`（正月、二月…十一月/冬月、腊月；按设计用 冬月，可含闰月前缀逻辑）、`LUNAR_DAY_NAMES`（初一…三十）。
- `formatLunarMonth(month, leap)` / `formatLunarDay(day)` / `formatBirthDateDisplay(input: { birthDate, birthCalendar, birthLeapMonth })`：公历返回原值；农历显示 `农历 YYYY年 闰五月 初八` / 年精度 `农历 YYYY年` / 月精度 `农历 YYYY年 五月`；日精度若能换算则附 `（公历 YYYY-MM-DD）`，年/月不附。空日期返回 `—`。
- `isValidLunarPartialDate(date, leap, now?)`：格式、范围、闰月、实际天数、不晚于今天（按当前农历日期比较）。
- `lunarToSolar(date, leap): string | null`：仅完整有效日精度农历 → `YYYY-MM-DD`。
- `solarToLunar(date: string): { date: string; leap: boolean } | null`：完整有效公历日精度 → 农历同格式与闰月标志。
- `isValidBirthDate(date, calendar, leap, now?)`：空值合法；公历用 `isValidPartialDate`；农历用对应校验。
- `calcLunarAgeText(birthDate, leap, deathDate, isDeceased, now?)` 或导出内部年龄 helper（见下），保持与 `dates.ts` 协作。
- 对库不支持/非法输入全部安全返回 null/false，不抛异常。

`lunar.test.ts` 覆盖：2020-05-23 ↔ 闰四月初一、2024-02-10 ↔ 正月初一；月/日名称；闰月名称；非法闰月/小月三十/越界/未来；转换往返；年/月精度不伪造换算；展示格式。

- [ ] **Step 4: 年龄计算**

扩展 `utils/dates.ts` 的 `calcAgeText` 保持旧调用兼容，增加可选参数：
`calcAgeText(birthDate, deathDate, isDeceased, now = new Date(), birthCalendar: BirthCalendar = 'solar', birthLeapMonth = false)`（如更清晰可改为末尾 options 参数并同步所有调用/测试，但必须保留公历行为）。
- 公历分支逻辑不变，既有测试保持通过。
- 农历分支：出生需日精度且合法；参考日期：在世=`now`，已故=死亡日期（需公历日精度，否则 `—`）；将参考太阳日转农历；计算农历年差并按以下规则调整：
  - 若参考农历日期早于当年生日（按闰月规则），减 1；
  - 出生闰月：目标农历年存在同编号闰月则生日在闰月同日；否则按普通同月同日；
  - 目标农历月无该日（如三十）按该月最后一天；
  - 结果文案保持 `X岁` / `享年 X 岁`；任何转换失败返回 `—`。
- `dates.test.ts` 新增农历年龄测试（用库读取固定参考日的农历，避免臆测）：生日已过/未过、闰月有/无对应闰月回退、三十回退月末、已故按死亡日期、月/年精度 `—`、非法农历安全 `—`。

Run: `cd frontend && npm test && npm run build && npm run lint`

Commit: `feat(frontend): 增加农历日期换算与年龄计算`

---

### Task 3: 前端出生日期公历/农历切换界面

**Files:**
- Modify: `frontend/src/components/PersonCreateDialog.tsx`
- Modify: `frontend/src/components/DetailDrawer.tsx`
- Modify: `frontend/src/components/PersonCardNode.tsx`
- Create: `frontend/src/components/BirthDateInput.tsx`（可拆分 LunarDateInput，但所有文件聚焦职责）
- Modify: `frontend/src/styles.css`
- Modify: `frontend/src/components/PartialDateInput.tsx`（如需复用/导出辅助）

- [ ] **Step 1: BirthDateInput 组件**

props 设计建议：`value`, `calendar`, `leapMonth`, `onChange(next: { birthDate: string; birthCalendar: BirthCalendar; birthLeapMonth: boolean })`, `label?`（默认「出生日期」）, `id?`。
- 顶部历法切换（两个按钮 segmented 或 select，带 `aria-label="出生历法"`）：公历 / 农历。
- 公历模式复用现有 `PartialDateInput`（三档精度数字输入）；农历模式：
  - 精度 select：未填写 / 年 / 年-月 / 年-月-日；
  - 年份数字输入 4 位；
  - 月份下拉（showMonth 时）：正月…腊月；
  - 日期下拉（showDay 时）：初一…三十（或根据年月动态显示合法天数，至少 1–30 并提供校验）；
  - 「闰月」checkbox 仅在农历月/日精度显示，仅年精度或切回公历自动清除；
  - 完整日精度且合法时实时显示预览「对应公历 YYYY-MM-DD」；
  - 非法闰月/日期内联 `role="alert"` 提示；不静默提交非法日期（保存校验由父组件做，后端兜底）。
- 历法切换转换规则：
  - 当前值为完整有效日精度：自动换算为目标历法日期（公历→农历时同步闰月标志；农历→公历清除闰月）；
  - 当前值为空/未完整/年或月精度：保留数值（切回公历清除闰月），并显示提示「当前精度无法自动换算，请确认日期」；
  - 切换后在用户修改日期时清除提示。
- 无障碍：label/aria-label、键盘可操作、select/checkbox 样式使用现有 CSS 变量；`form-field` 布局。

- [ ] **Step 2: 创建人物接入**

`PersonCreateDialog` 增加可选出生日期字段（默认公历、空值），状态保存 `birthDate/birthCalendar/birthLeapMonth`；提交时包含三个字段；保存校验：非空时按历法校验，非法显示内联错误不阻塞别的字段；`BirthDateInput` 放在性别后/头像前或合理位置。原有姓名/性别/头像行为不变。

- [ ] **Step 3: 详情抽屉查看与编辑**

- `DetailDrawer` 表单状态增加 `birthCalendar/birthLeapMonth`；编辑初始化自 person；提交 payload 带两字段。
- 编辑态出生日期改用 `BirthDateInput`；死亡日期仍用 `PartialDateInput`（公历）。
- 保存校验：出生日期非空需通过 `isValidBirthDate`；现有 `isCompleteValid` 仅用于死亡日期与关系日期。
- 查看态出生日期展示 `formatBirthDateDisplay`（含公历/农历名称与日精度换算附注）；死亡日期显示保持原样。
- 年龄文本 `calcAgeText` 调用传入 birthCalendar/birthLeapMonth。
- 旧数据/HTML 表单自动填充默认 solar/false 正常。

- [ ] **Step 4: 卡片年龄与样式**

`PersonCardNode` 调用 `calcAgeText` 传 `birthCalendar`/`birthLeapMonth`。
`styles.css` 增加 `.birth-date-input`、历法切换按钮组、闰月 checkbox 行、换算预览与提示样式，使用现有 tokens，1024px 不破版。

- [ ] **Step 5: 测试与构建**

更新 `useGraphStore.test.ts` fixtures 与 API 预期 payload（如涉及）；`npm test && npm run build && npm run lint` 全部通过。可加纯函数测试覆盖 BirthDateInput 用到的转换逻辑（组件本身沿用现有项目无组件测试的约定，由 Task 4 浏览器验收）。

Commit: `feat(frontend): 支持出生日期公历农历切换界面`

---

### Task 4: 文档、全量检查与真实浏览器验收

**Files:**
- Modify: `README.md`
- Modify: `docs/requirements.md`（追加 §15 农历生日扩展说明，引用设计文档；不改历史决策原文）
- 发现 bug 时最小修复并单独提交

- [ ] **Step 1: 文档**

README 功能清单补充出生日期公历/农历切换（含闰月、三档精度、自动换算、农历周岁）；说明仅出生日期支持农历，旧数据默认公历。`requirements.md` 追加 §15 说明变更与设计文档引用。

- [ ] **Step 2: 自动化检查**

```bash
cd backend && go test ./... && go vet ./...
cd ../frontend && npm test && npm run build && npm run lint
```

- [ ] **Step 3: 真实浏览器验收**

使用临时端口/临时 DB/uploads，不触碰用户运行中的 8080/5174 服务。覆盖：
1. 新建人物选择农历，录入三档精度（年/年月/年日月）保存成功，详情展示正确；卡片/详情年龄正确。
2. 农历闰月：选择 2020 年闰四月并录入初一等保存成功，详情显示闰四月与对应公历；再测试无效闰月/小月三十/未来日期被阻止（前后端错误提示）。
3. 公历↔农历完整日精度切换自动换算（2020-05-23 ↔ 农历2020年闰四月初一）；年/月精度切换保留数值并提示无法自动换算；切回公历清除闰月。
4. 编辑已有公历人物为农历生日并保存，刷新/重启后端后字段与展示保留；旧数据库（无新列）迁移后原人物默认为公历且数据完整。
5. 农历年龄：用可等待或可控日期验证已过/未过农历生日、闰月回退规则（至少通过单元测试+页面检查一个已知年龄），已故人物按死亡日期；公历 2/29 等原回归通过。
6. 现有功能回归：多画布切换、创建公历/农历人物互不干扰、关系创建/连线渲染、头像上传、删除人物级联、错误状态与重试。
修复真实问题并补测试。清理临时进程/文件。

- [ ] **Step 4: 提交文档**

```bash
git add README.md docs/requirements.md docs/superpowers/specs/2026-12-20-lunar-birthday-design.md docs/superpowers/plans/2026-12-20-lunar-birthday.md
git commit -m "docs: 更新农历生日功能说明"
```
（若设计/计划文档已先单独提交，则按实际文件分提交。）

---

## 需求覆盖对照

| 设计条目 | 实现任务 |
| --- | --- |
| 字段、DB 迁移、store | Task 1 |
| 农历校验/换算/与死亡日期比较 | Task 1 |
| 类型、lunar-javascript 工具、年龄计算 | Task 2 |
| 创建/编辑/展示/切换界面、样式 | Task 3 |
| 文档、自动化检查、浏览器验收与回归 | Task 4 |
