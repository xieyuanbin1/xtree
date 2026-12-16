# 人物关系图 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现一个前后端分离的人物关系图应用：无限画布上自由摆放人物卡片，通过配偶（正常/离异）与父母子女（生/养、父/母）两类关系连线，支持联合亲子连线、详情查看编辑、已故置灰与数据持久化。

**Architecture:** 后端 Go + Gin + SQLite（`modernc.org/sqlite`，纯 Go 无 CGO）提供 `/api/v1` REST API 与本地头像上传；前端 React + TypeScript + Vite，使用 `@xyflow/react` 提供无限画布、节点拖拽与视口，配偶线与家庭组联合亲子线使用自定义 SVG 连线组件绘制（数据由 Zustand Store 提供，拖拽时实时重算）。需求依据 `docs/requirements.md` v1.0。

**Tech Stack:** Go 1.27、Gin、`modernc.org/sqlite`、`github.com/google/uuid`、`gin-contrib/cors`；React + TypeScript + Vite、`@xyflow/react`、Zustand、Vitest。

---

## 0. 前置条件与约定

- 已验证本机环境：Go 1.27.0、Node v22.22.1、npm 10.9.4、Git 2.56.0。
- 端口：后端 `8080`，前端 Vite `5173`。
- 运行目录约定：`backend/` 为 Go module 根目录（module 名 `xtree/backend`），`frontend/` 为 Vite 根目录。
- ID 使用 UUID 字符串；时间戳使用 UTC RFC3339 字符串；所有日期支持三档精度，存储格式即精度：`YYYY`、`YYYY-MM`、`YYYY-MM-DD`。
- API 统一返回信封：成功 `{"code":0,"message":"ok","data":...}`；失败 `{"code":40001,"message":"...","data":null}`，HTTP 状态码 400/404/500。
- 前端表单中可空日期/字符串用 `""` 表示清空/未填写；接口响应中为 `null`。
- 每个任务结束后执行对应验证命令并提交一次 git commit。
- 验证命令汇总：
  - 后端：`cd backend && go test ./...`
  - 前端单测：`cd frontend && npm test`
  - 前端类型检查与构建：`cd frontend && npm run build`

---

## 1. 文件结构

```
.
├── .gitignore
├── README.md                              # 任务 19
├── docs/
│   ├── requirements.md                    # 已存在（v1.0）
│   └── superpowers/plans/2026-12-16-relationship-graph.md
├── backend/
│   ├── go.mod / go.sum
│   ├── cmd/server/main.go                 # 入口：配置、DB、路由
│   └── internal/
│       ├── config/config.go               # 环境变量配置
│       ├── apperr/apperr.go               # 业务错误类型
│       ├── dateutil/date.go / date_test.go # 三档精度日期解析、比较、未来说校验
│       ├── model/model.go                 # 数据结构与请求 DTO
│       ├── store/store.go / schema.go     # SQLite 初始化、schema
│       ├── store/persons.go               # 人物 CRUD
│       ├── store/relationships.go         # 关系 CRUD + 成对查找
│       ├── store/store_test.go            # Store 集成测试（临时 SQLite 文件）
│       ├── service/service.go / person.go # 人物业务校验与 CRUD
│       ├── service/relationship.go        # 关系业务校验、环检测、角色/数量限制
│       ├── service/relationship_test.go   # 关系校验测试
│       ├── service/person_test.go         # 人物校验测试
│       ├── httpapi/router.go              # 路由、CORS、静态上传目录
│       ├── httpapi/response.go            # 统一响应与错误映射
│       ├── httpapi/person_handler.go
│       ├── httpapi/relationship_handler.go
│       ├── httpapi/upload_handler.go
│       └── httpapi/router_test.go         # HTTP 集成测试
└── frontend/
    ├── package.json / vite.config.ts / tsconfig*.json
    ├── index.html
    └── src/
        ├── main.tsx / App.tsx / styles.css
        ├── types.ts                       # 与后端 JSON 对齐的类型
        ├── api/client.ts                  # fetch 封装、去除信封、ApiError
        ├── store/useGraphStore.ts         # Zustand 全局状态与异步 actions
        ├── utils/dates.ts / dates.test.ts # 日期精度、年龄计算
        ├── utils/family.ts / family.test.ts # 家庭组分组、配偶/亲子几何计算
        ├── assets/defaultAvatar.tsx       # 默认占位头像组件
        └── components/
            ├── Canvas.tsx                 # ReactFlow、节点/边装配、拖拽保存、双击新建
            ├── PersonCardNode.tsx         # 人物卡片节点 + 连接 Handle
            ├── edges/SpouseEdge.tsx       # 配偶连线（实线/虚线）
            ├── edges/FamilyEdge.tsx       # 家庭组联合连线（生/养样式、养标记）
            ├── Toolbar.tsx                # 添加人物、Fit View、重置缩放、缩放比例
            ├── Legend.tsx                 # 图例
            ├── DetailDrawer.tsx           # 详情查看/编辑、关系列表、删除
            ├── PartialDateInput.tsx       # 三档精度日期输入（年/年-月/年-月-日）
            ├── PersonCreateDialog.tsx     # 新建人物弹窗
            ├── RelationshipDialog.tsx     # 新建/编辑关系弹窗（支持固定双方或选择目标）
            ├── ConfirmDialog.tsx          # 通用二次确认
            ├── Toast.tsx                  # 全局轻提示
            └── EmptyState.tsx             # 无人物时的引导
```

---

## 2. 数据与接口契约

### 2.1 SQLite Schema

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS persons (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  avatar_url    TEXT,
  gender        TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male','female','unknown')),
  birth_date    TEXT,
  death_date    TEXT,
  is_deceased   INTEGER NOT NULL DEFAULT 0,
  address       TEXT,
  occupation    TEXT,
  pos_x         REAL NOT NULL DEFAULT 0,
  pos_y         REAL NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
  id              TEXT PRIMARY KEY,
  type            TEXT NOT NULL CHECK (type IN ('spouse','parent_child')),
  from_person_id  TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  to_person_id    TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  is_divorced     INTEGER NOT NULL DEFAULT 0,
  marriage_date   TEXT,
  divorce_date    TEXT,
  parent_type     TEXT CHECK (parent_type IN ('biological','adoptive')),
  parent_role     TEXT CHECK (parent_role IN ('father','mother')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  CHECK (from_person_id <> to_person_id),
  UNIQUE (type, from_person_id, to_person_id)
);

CREATE INDEX IF NOT EXISTS idx_rel_from ON relationships(from_person_id);
CREATE INDEX IF NOT EXISTS idx_rel_to   ON relationships(to_person_id);
```

### 2.2 REST API

| 方法 | 路径 | 请求体 | data 返回 |
| --- | --- | --- | --- |
| GET | `/api/v1/health` | — | `{"status":"ok"}` |
| GET | `/api/v1/graph` | — | `{"persons": Person[], "relationships": Relationship[]}` |
| POST | `/api/v1/persons` | `PersonInput` | `Person` |
| GET | `/api/v1/persons/:id` | — | `Person` |
| PUT | `/api/v1/persons/:id` | `PersonInput` | `Person` |
| PATCH | `/api/v1/persons/:id/position` | `{ "x": number, "y": number }` | `Person` |
| DELETE | `/api/v1/persons/:id` | — | `{"id":"..."}` |
| POST | `/api/v1/uploads/avatar` | `multipart/form-data`，字段名 `file` | `{"url":"/uploads/<uuid>.<ext>"}` |
| POST | `/api/v1/relationships` | `RelationshipInput` | `Relationship` |
| PATCH | `/api/v1/relationships/:id` | `RelationshipUpdateInput` | `Relationship` |
| DELETE | `/api/v1/relationships/:id` | — | `{"id":"..."}` |
| GET | `/api/v1/relationships` | — | `Relationship[]` |

`PersonInput`（可空字段用 `""` 表示清空；`x`,`y` 仅创建时生效，移动坐标走 position 接口）：

```json
{
  "name": "张三", "avatarUrl": "", "gender": "male",
  "birthDate": "1950-03-01", "deathDate": "", "isDeceased": false,
  "address": "北京市", "occupation": "教师", "x": 100, "y": 200
}
```

`RelationshipInput`：

```json
{
  "type": "spouse",
  "fromPersonId": "a", "toPersonId": "b",
  "isDivorced": false, "marriageDate": "1980-01-01", "divorceDate": "",
  "parentType": "biological", "parentRole": "father"
}
```

- `type = spouse`：`marriageDate`、`divorceDate`、`isDivorced` 有效；`parentType`/`parentRole` 必须为空，否则 400。
- `type = parent_child`：`parentType`（空默认 `biological`，可选 `adoptive`）、`parentRole`（必填 `father` / `mother`）有效；`fromPersonId` 是父母方，`toPersonId` 是子女方。
- `PATCH /relationships/:id`（`RelationshipUpdateInput`）为「完整提交可编辑字段」：
  - 配偶：`{ "isDivorced": bool, "marriageDate": string, "divorceDate": string }`；
  - 父母子女：`{ "parentType": string, "parentRole": string }`；
  - 不支持修改关系类型与方向，需删除后重建。

### 2.3 关键校验规则（后端为准，前端同规则预校验）

1. **人物**：姓名 trim 后 1–50 字符必填；性别只能是 `male/female/unknown`（空默认 `unknown`）；地址 ≤255、工作 ≤100、头像 URL ≤255；日期按 `dateutil.Parse` 校验合法；出生/死亡日期不得晚于今天；死亡日期不得早于出生日期（按公共精度比较）；填写 `deathDate` 自动置 `isDeceased=true`；`isDeceased=false` 时清空 `deathDate`。
2. **关系通用**：`fromPersonId != toPersonId`；双方人物必须存在；同一对人物（不论方向）只能存在一条任意类型关系（重复/配偶与亲子冲突统一拒绝「关系已存在」或明确冲突文案）。
3. **配偶**：入库时按 `fromPersonId < toPersonId` 规范化；`isDivorced=false` 时清空 `divorceDate`；`divorceDate` 非空时强制 `isDivorced=true`；结婚/离婚日期不得晚于今天；离婚日期早于结婚日期（`Compare < 0`）拒绝；允许一人多条配偶关系。
4. **父母子女**：
   - `parentType` 默认 `biological`；`parentRole` 必填 `father`/`mother`。
   - 同一子女、同一 `parentType` 下，同一 `parentRole` 最多 1 位（即生父/生母/养父/养母各最多 1 位）。
   - 环检测：新增 `parent → child` 时，若现有亲子有向图中 `child` 可到达 `parent`，则拒绝「不能建立循环的亲子关系」。
   - 父母无配偶关系也可共同拥有子女并成组。
5. **删除人物**：级联删除其全部关系（外键 `ON DELETE CASCADE`）。

### 2.4 家庭组分组与几何规则（前端 `utils/family.ts`）

- **分组**：对每个子女，按 `parentType` 把其父母边分成两组（生/养）；每组内父母 ID 排序后构造 key：`${parentType}:${sortedParentIds.join('+')}`；拥有相同 key 的子女属于同一 `FamilyGroup`。因此：
  - 一对生父母 + 多名子女 = 一个生父母组；
  - 同一子女同时有生父母和养父母 = 两个组；
  - 同一父亲与不同配偶/伴侣的子女按父母集合不同自动拆成多个组；
  - 单亲 = `parentIds` 长度为 1 的组。
- `hasSpouse`：组内恰有 2 位父母且二者之间存在 `spouse` 关系时为 true。
- **配偶线**：两卡片中心连线和各自卡片矩形边界的交点之间的直线；线段中点为 `mid`。
- **家庭组几何**：
  - 家庭节点（起点）：单亲为卡片底边中点；双亲有配偶关系时为配偶线中点；双亲无配偶关系时为两卡片底边中点的中点。
  - 梁高度 `busY`：若所有子女顶部都在 `max(父母卡片底边) + 16` 之下，则 `busY = (max(父母底边) + min(子女顶部)) / 2`；否则 `busY = min(子女顶部) - 24`。
  - 主干：从家庭节点垂直连到 `(junction.x, busY)`；横梁：`busY` 上横向覆盖 junction.x 与所有子女中心 x；分支：每个子女中心 x 从 `busY` 垂直连到卡片顶部中心。
  - 养父母组样式：点线 `stroke-dasharray: 2 4` + 横梁/主干标注「养」；生父母组：实线；配偶离异：`6 4` 虚线。

---

## 3. 任务清单

### Task 1: 项目骨架与 `.gitignore`

**Files:**
- Create: `.gitignore`

- [ ] **Step 1: 创建 `.gitignore`**

```gitignore
.DS_Store
backend/data/
backend/uploads/
frontend/node_modules/
frontend/dist/
*.local
```

- [ ] **Step 2: 确认忽略生效并提交**

Run: `git status --short`
Expected: 不出现 `.DS_Store`；出现 `.gitignore` 修改。

```bash
git add .gitignore
git commit -m "chore: 初始化项目结构与 gitignore"
```

---

### Task 2: 后端初始化、错误类型与日期工具（TDD）

**Files:**
- Create: `backend/go.mod`（通过命令生成）
- Create: `backend/internal/apperr/apperr.go`
- Create: `backend/internal/dateutil/date.go`
- Test: `backend/internal/dateutil/date_test.go`

- [ ] **Step 1: 初始化 Go module 并安装依赖**

```bash
cd backend
go mod init xtree/backend
go get github.com/gin-gonic/gin@latest github.com/gin-contrib/cors@latest github.com/google/uuid@latest modernc.org/sqlite@latest
```

- [ ] **Step 2: 写日期工具失败测试 `internal/dateutil/date_test.go`**

```go
package dateutil

import (
	"testing"
	"time"
)

func TestParse(t *testing.T) {
	valid := []string{"1990", "1990-05", "1990-05-20", "2000-02-29"}
	for _, s := range valid {
		if _, err := Parse(s); err != nil {
			t.Fatalf("Parse(%q) unexpected error: %v", s, err)
		}
	}
	invalid := []string{"", "90", "1990-13", "1990-02-30", "2001-02-29", "1990/05/20", "1990-5-1", "abcd"}
	for _, s := range invalid {
		if _, err := Parse(s); err == nil {
			t.Fatalf("Parse(%q) expected error", s)
		}
	}
}

func TestComparePartial(t *testing.T) {
	mustParse := func(s string) Parts {
		p, err := Parse(s)
		if err != nil {
			t.Fatal(err)
		}
		return p
	}
	cases := []struct {
		a, b string
		want int
	}{
		{"1990", "1991", -1},
		{"1990-06", "1990-05", 1},
		{"1990-05-02", "1990-05-01", 1},
		{"1990", "1990-05", 0},
		{"1990", "1990-05-20", 0},
		{"1990-05", "1990-05-20", 0},
		{"1990-05-20", "1990-05-20", 0},
	}
	for _, c := range cases {
		if got := Compare(mustParse(c.a), mustParse(c.b)); got != c.want {
			t.Fatalf("Compare(%s,%s)=%d want %d", c.a, c.b, got, c.want)
		}
	}
}

func TestValidateNotFuture(t *testing.T) {
	today := time.Date(2026, 12, 16, 10, 0, 0, 0, time.UTC)
	for _, s := range []string{"2026-12-16", "2026-12", "2026", "2027"} {
		err := ValidateNotFuture(s, today)
		if s == "2027" {
			if err == nil {
				t.Fatalf("ValidateNotFuture(%s) expected error", s)
			}
			continue
		}
		if err != nil {
			t.Fatalf("ValidateNotFuture(%s) unexpected error: %v", s, err)
		}
	}
	if err := ValidateNotFuture("2026-12-17", today); err == nil {
		t.Fatal("expected error for tomorrow")
	}
}
```

- [ ] **Step 3: 运行测试确认失败**

Run: `cd backend && go test ./internal/dateutil -v`
Expected: FAIL（`undefined: Parse`）。

- [ ] **Step 4: 实现 `internal/apperr/apperr.go`**

```go
package apperr

import "fmt"

type Error struct {
	Status  int
	Code    int
	Message string
}

func (e *Error) Error() string { return e.Message }

func New(status, code int, format string, args ...any) *Error {
	return &Error{Status: status, Code: code, Message: fmt.Sprintf(format, args...)}
}

func BadRequest(format string, args ...any) *Error {
	return New(400, 40001, format, args...)
}

func NotFound(format string, args ...any) *Error {
	return New(404, 40404, format, args...)
}
```

- [ ] **Step 5: 实现 `internal/dateutil/date.go`**

```go
package dateutil

import (
	"errors"
	"time"
)

var ErrInvalidDate = errors.New("日期格式不正确，支持 YYYY、YYYY-MM、YYYY-MM-DD")

type Parts struct {
	Year  int
	Month int
	Day   int
}

func isDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func atoi(s string) int {
	n := 0
	for i := 0; i < len(s); i++ {
		n = n*10 + int(s[i]-'0')
	}
	return n
}

func isLeapYear(y int) bool {
	return y%4 == 0 && (y%100 != 0 || y%400 == 0)
}

func daysInMonth(y, m int) int {
	switch m {
	case 1, 3, 5, 7, 8, 10, 12:
		return 31
	case 4, 6, 9, 11:
		return 30
	case 2:
		if isLeapYear(y) {
			return 29
		}
		return 28
	}
	return 0
}

func Parse(s string) (Parts, error) {
	switch len(s) {
	case 4:
		if !isDigits(s) {
			return Parts{}, ErrInvalidDate
		}
		y := atoi(s)
		if y < 1 {
			return Parts{}, ErrInvalidDate
		}
		return Parts{Year: y}, nil
	case 7:
		if s[4] != '-' || !isDigits(s[:4]) || !isDigits(s[5:]) {
			return Parts{}, ErrInvalidDate
		}
		y, m := atoi(s[:4]), atoi(s[5:])
		if y < 1 || m < 1 || m > 12 {
			return Parts{}, ErrInvalidDate
		}
		return Parts{Year: y, Month: m}, nil
	case 10:
		if s[4] != '-' || s[7] != '-' || !isDigits(s[:4]) || !isDigits(s[5:7]) || !isDigits(s[8:]) {
			return Parts{}, ErrInvalidDate
		}
		y, m, d := atoi(s[:4]), atoi(s[5:7]), atoi(s[8:])
		if y < 1 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m) {
			return Parts{}, ErrInvalidDate
		}
		return Parts{Year: y, Month: m, Day: d}, nil
	default:
		return Parts{}, ErrInvalidDate
	}
}

// Compare 仅比较双方均已知的精度；无法判定时返回 0。
func Compare(a, b Parts) int {
	if a.Year != b.Year {
		if a.Year < b.Year {
			return -1
		}
		return 1
	}
	if a.Month != 0 && b.Month != 0 && a.Month != b.Month {
		if a.Month < b.Month {
			return -1
		}
		return 1
	}
	if a.Day != 0 && b.Day != 0 && a.Day != b.Day {
		if a.Day < b.Day {
			return -1
		}
		return 1
	}
	return 0
}

func ValidateNotFuture(s string, today time.Time) error {
	p, err := Parse(s)
	if err != nil {
		return err
	}
	t := Parts{Year: today.Year(), Month: int(today.Month()), Day: today.Day()}
	if Compare(p, t) > 0 {
		return errors.New("日期不能晚于今天")
	}
	return nil
}
```

- [ ] **Step 6: 运行测试确认通过**

Run: `cd backend && go test ./internal/dateutil -v`
Expected: PASS（3 个测试）。

- [ ] **Step 7: 提交**

```bash
git add backend/go.mod backend/go.sum backend/internal/apperr backend/internal/dateutil
git commit -m "feat(backend): 添加错误类型与三档精度日期工具"
```

---

### Task 3: 后端数据模型、SQLite Schema 与 Store

**Files:**
- Create: `backend/internal/model/model.go`
- Create: `backend/internal/store/store.go`
- Create: `backend/internal/store/schema.go`
- Create: `backend/internal/store/persons.go`
- Create: `backend/internal/store/relationships.go`
- Test: `backend/internal/store/store_test.go`

- [ ] **Step 1: 创建 `internal/model/model.go`**

```go
package model

type Person struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	AvatarURL   *string `json:"avatarUrl"`
	Gender      string  `json:"gender"`
	BirthDate   *string `json:"birthDate"`
	DeathDate   *string `json:"deathDate"`
	IsDeceased  bool    `json:"isDeceased"`
	Address     *string `json:"address"`
	Occupation  *string `json:"occupation"`
	X           float64 `json:"x"`
	Y           float64 `json:"y"`
	CreatedAt   string  `json:"createdAt"`
	UpdatedAt   string  `json:"updatedAt"`
}

type Relationship struct {
	ID           string  `json:"id"`
	Type         string  `json:"type"`
	FromPersonID string  `json:"fromPersonId"`
	ToPersonID   string  `json:"toPersonId"`
	IsDivorced   bool    `json:"isDivorced"`
	MarriageDate *string `json:"marriageDate"`
	DivorceDate  *string `json:"divorceDate"`
	ParentType   *string `json:"parentType"`
	ParentRole   *string `json:"parentRole"`
	CreatedAt    string  `json:"createdAt"`
	UpdatedAt    string  `json:"updatedAt"`
}

type PersonInput struct {
	Name       string  `json:"name"`
	AvatarURL  string  `json:"avatarUrl"`
	Gender     string  `json:"gender"`
	BirthDate  string  `json:"birthDate"`
	DeathDate  string  `json:"deathDate"`
	IsDeceased bool    `json:"isDeceased"`
	Address    string  `json:"address"`
	Occupation string  `json:"occupation"`
	X          float64 `json:"x"`
	Y          float64 `json:"y"`
}

type PositionInput struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

type RelationshipInput struct {
	Type         string `json:"type"`
	FromPersonID string `json:"fromPersonId"`
	ToPersonID   string `json:"toPersonId"`
	IsDivorced   bool   `json:"isDivorced"`
	MarriageDate string `json:"marriageDate"`
	DivorceDate  string `json:"divorceDate"`
	ParentType   string `json:"parentType"`
	ParentRole   string `json:"parentRole"`
}

type RelationshipUpdateInput struct {
	IsDivorced   bool   `json:"isDivorced"`
	MarriageDate string `json:"marriageDate"`
	DivorceDate  string `json:"divorceDate"`
	ParentType   string `json:"parentType"`
	ParentRole   string `json:"parentRole"`
}

type Graph struct {
	Persons       []Person       `json:"persons"`
	Relationships []Relationship `json:"relationships"`
}
```

- [ ] **Step 2: 创建 `internal/store/schema.go`**

```go
package store

const schema = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS persons (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  avatar_url    TEXT,
  gender        TEXT NOT NULL DEFAULT 'unknown' CHECK (gender IN ('male','female','unknown')),
  birth_date    TEXT,
  death_date    TEXT,
  is_deceased   INTEGER NOT NULL DEFAULT 0,
  address       TEXT,
  occupation    TEXT,
  pos_x         REAL NOT NULL DEFAULT 0,
  pos_y         REAL NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
  id              TEXT PRIMARY KEY,
  type            TEXT NOT NULL CHECK (type IN ('spouse','parent_child')),
  from_person_id  TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  to_person_id    TEXT NOT NULL REFERENCES persons(id) ON DELETE CASCADE,
  is_divorced     INTEGER NOT NULL DEFAULT 0,
  marriage_date   TEXT,
  divorce_date    TEXT,
  parent_type     TEXT CHECK (parent_type IN ('biological','adoptive')),
  parent_role     TEXT CHECK (parent_role IN ('father','mother')),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  CHECK (from_person_id <> to_person_id),
  UNIQUE (type, from_person_id, to_person_id)
);

CREATE INDEX IF NOT EXISTS idx_rel_from ON relationships(from_person_id);
CREATE INDEX IF NOT EXISTS idx_rel_to   ON relationships(to_person_id);
`
```

- [ ] **Step 3: 创建 `internal/store/store.go`**

```go
package store

import (
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

var ErrNotFound = errors.New("not found")

type Store struct {
	db *sql.DB
}

func Open(path string) (*Store, error) {
	if dir := filepath.Dir(path); dir != "." && dir != "" {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, err
		}
	}
	dsn := fmt.Sprintf("file:%s?_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)", path)
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(schema); err != nil {
		_ = db.Close()
		return nil, err
	}
	return &Store{db: db}, nil
}

func (s *Store) Close() error { return s.db.Close() }

func ptr(ns sql.NullString) *string {
	if !ns.Valid {
		return nil
	}
	v := ns.String
	return &v
}

func nullStr(p *string) sql.NullString {
	if p == nil {
		return sql.NullString{}
	}
	return sql.NullString{String: *p, Valid: true}
}
```

- [ ] **Step 4: 创建 `internal/store/persons.go`**

实现以下方法（SQL 按 `schema.go` 字段顺序）：

- `CreatePerson(ctx, *model.Person) error`：`INSERT INTO persons (...13列...) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`，`is_deceased` 用 `boolToInt(p.IsDeceased)`。
- `GetPerson(ctx, id) (*model.Person, error)`：`SELECT` 全部字段 `WHERE id=?`；`sql.ErrNoRows` 返回 `nil, ErrNotFound`；扫描可空列为 `sql.NullString`，通过 `ptr()` 转换；`is_deceased` 扫描为 int 再 `!= 0`。
- `ListPersons(ctx) ([]model.Person, error)`：`ORDER BY created_at ASC, id ASC`，空时返回 `[]model.Person{}`（非 nil）。
- `UpdatePerson(ctx, *model.Person) error`：`UPDATE persons SET name=?,avatar_url=?,gender=?,birth_date=?,death_date=?,is_deceased=?,address=?,occupation=?,updated_at=? WHERE id=?`；`RowsAffected()==0` 返回 `ErrNotFound`。
- `UpdatePersonPosition(ctx, id string, x, y float64, updatedAt string) (*model.Person, error)`：事务或先 UPDATE 再 `GetPerson`；`RowsAffected()==0` 返回 `ErrNotFound`。
- `DeletePerson(ctx, id) error`：`DELETE FROM persons WHERE id=?`；`RowsAffected()==0` 返回 `ErrNotFound`（关系删除依赖 `ON DELETE CASCADE`）。

辅助函数 `boolToInt(b bool) int`（true→1，false→0）放在 `store.go`。

- [ ] **Step 5: 创建 `internal/store/relationships.go`**

实现以下方法：

- `CreateRelationship(ctx, *model.Relationship) error`：插入全部 14 列。
- `GetRelationship(ctx, id) (*model.Relationship, error)`：查单条，`sql.ErrNoRows` → `ErrNotFound`。扫描顺序：`id,type,from_person_id,to_person_id,is_divorced,marriage_date,divorce_date,parent_type,parent_role,created_at,updated_at`。
- `ListRelationships(ctx) ([]model.Relationship, error)`：`ORDER BY created_at ASC, id ASC`，空返回空切片。
- `UpdateRelationship(ctx, *model.Relationship) error`：完整更新可编辑字段 `is_divorced, marriage_date, divorce_date, parent_type, parent_role, updated_at WHERE id=?`；无行返回 `ErrNotFound`。
- `DeleteRelationship(ctx, id) error`：无行返回 `ErrNotFound`。
- `FindRelationshipBetweenPair(ctx, a, b string) (*model.Relationship, error)`：`WHERE (from_person_id=? AND to_person_id=?) OR (from_person_id=? AND to_person_id=?) LIMIT 1`，无结果返回 `nil, nil`（注意不是 ErrNotFound）。

- [ ] **Step 6: 写 Store 测试 `internal/store/store_test.go`**

```go
package store

import (
	"context"
	"path/filepath"
	"testing"

	"xtree/backend/internal/model"
)

func TestPersonAndRelationshipCRUD(t *testing.T) {
	ctx := context.Background()
	s, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	now := "2026-12-16T00:00:00Z"
	p1 := &model.Person{ID: "p1", Name: "A", Gender: "male", X: 1, Y: 2, CreatedAt: now, UpdatedAt: now}
	p2 := &model.Person{ID: "p2", Name: "B", Gender: "female", X: 3, Y: 4, CreatedAt: now, UpdatedAt: now}
	if err := s.CreatePerson(ctx, p1); err != nil {
		t.Fatal(err)
	}
	if err := s.CreatePerson(ctx, p2); err != nil {
		t.Fatal(err)
	}
	got, err := s.UpdatePersonPosition(ctx, "p1", 10, 20, now)
	if err != nil || got.X != 10 || got.Y != 20 {
		t.Fatalf("position update failed: %+v %v", got, err)
	}

	r := &model.Relationship{ID: "r1", Type: "spouse", FromPersonID: "p1", ToPersonID: "p2", CreatedAt: now, UpdatedAt: now}
	if err := s.CreateRelationship(ctx, r); err != nil {
		t.Fatal(err)
	}
	found, err := s.FindRelationshipBetweenPair(ctx, "p2", "p1")
	if err != nil || found == nil || found.ID != "r1" {
		t.Fatalf("pair lookup failed: %+v %v", found, err)
	}
	if err := s.DeletePerson(ctx, "p1"); err != nil {
		t.Fatal(err)
	}
	rels, err := s.ListRelationships(ctx)
	if err != nil || len(rels) != 0 {
		t.Fatalf("expected cascade delete, got %v %v", rels, err)
	}
	if _, err := s.GetPerson(ctx, "p1"); err != ErrNotFound {
		t.Fatalf("expected ErrNotFound, got %v", err)
	}
}
```

- [ ] **Step 7: 运行 Store 测试**

Run: `cd backend && go test ./internal/store -v`
Expected: PASS。

- [ ] **Step 8: 提交**

```bash
git add backend/internal/model backend/internal/store
git commit -m "feat(backend): 添加数据模型与 SQLite 存储层"
```

---

### Task 4: 后端人物 Service 与校验

**Files:**
- Create: `backend/internal/service/service.go`
- Create: `backend/internal/service/person.go`
- Test: `backend/internal/service/person_test.go`

- [ ] **Step 1: 创建 `service.go`**

```go
package service

import (
	"strings"
	"time"

	"xtree/backend/internal/apperr"
	"xtree/backend/internal/dateutil"
	"xtree/backend/internal/store"
)

type Service struct {
	store *store.Store
	now   func() time.Time
}

func New(s *store.Store) *Service {
	return &Service{store: s, now: time.Now}
}

func trimPtr(s string) *string {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return &s
}

func (s *Service) optDate(raw, field string) (*string, *dateutil.Parts, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil, nil
	}
	p, err := dateutil.Parse(raw)
	if err != nil {
		return nil, nil, apperr.BadRequest("%s格式不正确，支持 YYYY、YYYY-MM、YYYY-MM-DD", field)
	}
	if err := dateutil.ValidateNotFuture(raw, s.now()); err != nil {
		return nil, nil, apperr.BadRequest("%s不能晚于今天", field)
	}
	return &raw, &p, nil
}
```

- [ ] **Step 2: 创建 `internal/service/person.go`**

实现方法：

- `func (s *Service) normalizePersonInput(in model.PersonInput) (*model.Person, error)`：
  - `name := strings.TrimSpace(in.Name)`；若空或 `utf8.RuneCountInString(name) > 50` 返回 `apperr.BadRequest("请输入姓名（1-50个字符）")`。
  - `gender := strings.TrimSpace(in.Gender)`；空则 `unknown`；不在 `male/female/unknown` 返回 `apperr.BadRequest("性别值不合法")`。
  - 头像 trim ≤255；地址 trim ≤255；工作 trim ≤100。
  - 校验 `birthDate`/`deathDate`（走 `optDate`）；都非空且 `dateutil.Compare(birth, death) > 0` 返回 `apperr.BadRequest("死亡日期不能早于出生日期")`。
  - `isDeceased := in.IsDeceased`；若 `deathDate != nil` 则 `isDeceased = true`；若 `!isDeceased` 则 `deathDate = nil`。
  - 返回填充好的 `*model.Person`（ID/时间戳在 Create/Update 中补）。
- `CreatePerson(ctx, in model.PersonInput) (*model.Person, error)`：调用 normalize；生成 `uuid.NewString()`；`now := s.now().UTC().Format(time.RFC3339)`；写入 CreatedAt/UpdatedAt；`store.CreatePerson`。
- `GetPerson(ctx, id)`：`store.GetPerson`，`ErrNotFound` 转 `apperr.NotFound("人物不存在")`。
- `ListPersons(ctx)`：直接返回 store 列表。
- `UpdatePerson(ctx, id, in) (*model.Person, error)`：先 `GetPerson` 确认存在；normalize；保留原 ID/CreatedAt；更新 UpdatedAt；`store.UpdatePerson`。
- `UpdatePersonPosition(ctx, id, in model.PositionInput) (*model.Person, error)`：校验 `!math.IsNaN/IsInf`（否则 400）；`store.UpdatePersonPosition`，`ErrNotFound` → 404。
- `DeletePerson(ctx, id) error`：`store.DeletePerson`，`ErrNotFound` → 404。
- `GetGraph(ctx) (*model.Graph, error)`：分别 `ListPersons`、`ListRelationships` 返回。

- [ ] **Step 3: 写人物校验失败测试 `person_test.go`**

```go
package service

import (
	"context"
	"path/filepath"
	"testing"

	"xtree/backend/internal/model"
	"xtree/backend/internal/store"
)

func newTestService(t *testing.T) *Service {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = st.Close() })
	return New(st)
}

func TestCreatePersonValidation(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()

	bad := []model.PersonInput{
		{Name: "   "},
		{Name: "A", Gender: "other"},
		{Name: "A", BirthDate: "1990-02-30"},
		{Name: "A", BirthDate: "2000-01-01", DeathDate: "1999-12-31"},
		{Name: "A", BirthDate: "2099"},
	}
	for i, in := range bad {
		if _, err := s.CreatePerson(ctx, in); err == nil {
			t.Fatalf("case %d expected error", i)
		}
	}

	p, err := s.CreatePerson(ctx, model.PersonInput{Name: " 张三 ", Gender: "male", BirthDate: "1950-03", DeathDate: "2020-05-01"})
	if err != nil {
		t.Fatal(err)
	}
	if p.Name != "张三" || !p.IsDeceased || p.DeathDate == nil {
		t.Fatalf("unexpected person: %+v", p)
	}

	p2, err := s.CreatePerson(ctx, model.PersonInput{Name: "李四", IsDeceased: true})
	if err != nil || !p2.IsDeceased || p2.DeathDate != nil || p2.Gender != "unknown" {
		t.Fatalf("deceased with unknown date: %+v %v", p2, err)
	}

	p3, err := s.CreatePerson(ctx, model.PersonInput{Name: "王五", DeathDate: "2021"})
	if err != nil || !p3.IsDeceased {
		t.Fatalf("death date should imply deceased: %+v %v", p3, err)
	}
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `cd backend && go test ./internal/service -v`
Expected: PASS（若日期校验依赖当前日期，`2099` 一定在未来）。

- [ ] **Step 5: 提交**

```bash
git add backend/internal/service
git commit -m "feat(backend): 实现人物业务校验与 CRUD"
```

---

### Task 5: 后端关系 Service（配偶/父母子女/环检测）

**Files:**
- Create: `backend/internal/service/relationship.go`
- Test: `backend/internal/service/relationship_test.go`

- [ ] **Step 1: 创建 `relationship.go`**

实现：

```go
func createsCycle(rels []model.Relationship, parentID, childID string) bool {
	adj := map[string][]string{}
	for _, r := range rels {
		if r.Type == "parent_child" {
			adj[r.FromPersonID] = append(adj[r.FromPersonID], r.ToPersonID)
		}
	}
	seen := map[string]bool{}
	var dfs func(cur string) bool
	dfs = func(cur string) bool {
		if cur == parentID {
			return true
		}
		if seen[cur] {
			return false
		}
		seen[cur] = true
		for _, nxt := range adj[cur] {
			if dfs(nxt) {
				return true
			}
		}
		return false
	}
	return dfs(childID)
}
```

`CreateRelationship(ctx, in model.RelationshipInput) (*model.Relationship, error)` 流程：

1. trim 所有字符串字段；`in.FromPersonID`、`in.ToPersonID` 必须非空且不相等，否则 400「不能与本人建立关系」/「请选择关联人物」。
2. 检查双方存在：`store.GetPerson` 失败 `ErrNotFound` → `apperr.BadRequest("关联人物不存在")`；确保两人都存在。
3. `existing, _ := store.FindRelationshipBetweenPair(ctx, from, to)`；若 `existing != nil`：
   - 同类型同数据重复或任意成对重复统一返回 `apperr.BadRequest("关系已存在")`。
4. 按类型分派：
   - **spouse**：
     - `ParentType`/`ParentRole` 非空 → 400「配偶关系不能设置父母类型或角色」。
     - 规范化顺序：若 `from > to` 交换。
     - 校验 `MarriageDate`、`DivorceDate`（非空时 `optDate`）。
     - `isDivorced := in.IsDivorced`；若 `divorceDate != nil` 则 `isDivorced = true`；若 `!isDivorced` 则 `divorceDate = nil`。
     - 若两日期均非空且 `dateutil.Compare(*divorceParsed, *marriageParsed) < 0` → 400「离婚日期不能早于结婚日期」。
     - 构造 `Relationship{Type:"spouse", IsDivorced: isDivorced, MarriageDate, DivorceDate}`。
   - **parent_child**：
     - `parentType := strings.TrimSpace(in.ParentType)`；空则 `"biological"`；仅允许 `biological`/`adoptive`。
     - `parentRole := strings.TrimSpace(in.ParentRole)`；必须 `father` 或 `mother`，否则 400「请选择父亲/母亲角色」。
     - `MarriageDate`/`DivorceDate` 非空 → 400「父母子女关系不能设置婚姻日期」；`IsDivorced == true` → 400。
     - 读取全部关系 `rels`；遍历 `parent_child` 且 `ToPersonID == child` 且 `FromPersonID != parent`（冗余保护）：若 `r.ParentType != nil && *r.ParentType == parentType && r.ParentRole != nil && *r.ParentRole == parentRole` → 400「该子女已存在生父/生母/养父/养母」（按性输出：`map[string]string{"biological:father":"生父","biological:mother":"生母","adoptive:father":"养父","adoptive:mother":"养母"}`）。
     - 若 `createsCycle(rels, parent, child)` → 400「不能建立循环的亲子关系」。
     - 构造 `Relationship{Type:"parent_child", ParentType:&parentType, ParentRole:&parentRole}`。
   - 其他 type → 400「关系类型不合法」。
5. 生成 UUID、UTC RFC3339 时间戳，`store.CreateRelationship`，返回创建的对象。

`UpdateRelationship(ctx, id string, in model.RelationshipUpdateInput) (*model.Relationship, error)`：

- 取现有关系；不存在 → 404「关系不存在」。
- 若 `existing.Type == "spouse"`：
  - 校验 `MarriageDate`/`DivorceDate`；`isDivorced := in.IsDivorced`；`divorceDate != nil` 强制 true；`!isDivorced` 清空 `divorceDate`；两日期比较 `<0` 返回 400「离婚日期不能早于结婚日期」；保留 ParentType/ParentRole 为 nil；更新 UpdatedAt 并 `store.UpdateRelationship`。
- 若 `existing.Type == "parent_child"`：
  - `parentType` 规则同上（空则 `biological`）；`parentRole` 必填 `father/mother`；
  - 校验角色唯一：遍历该子女的其他 `parent_child` 关系（`r.ID != id`），同 `parentType` 同 `parentRole` → 400「该子女已存在…」；
  - 日期字段忽略/置 nil；更新。
- 返回更新后对象。

`DeleteRelationship(ctx, id) error`：`store.DeleteRelationship`，`ErrNotFound` → 404「关系不存在」。

- [ ] **Step 2: 写关系测试 `relationship_test.go`**

必须覆盖以下用例（使用 `newTestService(t)`，先创建人物）：

1. 自关联 → 报错；不存在的人物 → 报错。
2. 配偶创建成功；`fromPersonId > toPersonId` 时入库被规范化；重复配偶 → 报错。
3. 配偶日期：`divorceDate` 早于 `marriageDate` → 报错；`divorceDate` 非空自动 `isDivorced=true`；`isDivorced=false` 清空离婚日期；未来日期报错。
4. 同一人可与多人建立多条配偶关系 → 成功；同一对人物同时建立配偶与亲子 → 报错。
5. 配偶传 `parentType`/`parentRole` → 报错；亲子传 `isDivorced=true` 或婚姻日期 → 报错。
6. 亲子 `parentRole` 缺失或非法 → 报错；`parentType` 空默认 `biological`。
7. 一子女生父 + 生母 → 成功；再加第二位生父 → 报错「已存在生父」；再加养父 + 养母 → 成功（合计 4 位）。
8. 同一对人物同时登记生父母与养父母 → 报错「关系已存在」。
9. 环检测：A→B 后尝试 B→A 报错；A→B→C 后尝试 C→A 报错；A→B 后尝试 A→C（不构成环）成功。
10. 父母无配偶关系但共同有子女（父亲 + 另一个不是配偶的“母亲”）→ 两条亲子关系均成功。
11. 更新：配偶切换 `isDivorced`/日期；亲子修改 `parentType`/`parentRole` 并触发角色唯一校验。
12. 删除关系后再建同关系 → 成功。

示例测试骨架：

```go
func TestRelationshipRules(t *testing.T) {
	s := newTestService(t)
	ctx := context.Background()
	mk := func(name, gender string) *model.Person {
		p, err := s.CreatePerson(ctx, model.PersonInput{Name: name, Gender: gender})
		if err != nil {
			t.Fatal(err)
		}
		return p
	}
	a, b, c := mk("A", "male"), mk("B", "female"), mk("C", "male")

	_, err := s.CreateRelationship(ctx, model.RelationshipInput{
		Type: "parent_child", FromPersonID: a.ID, ToPersonID: b.ID, ParentRole: "father",
	})
	if err != nil {
		t.Fatal("create father:", err)
	}
	if _, err := s.CreateRelationship(ctx, model.RelationshipInput{
		Type: "parent_child", FromPersonID: c.ID, ToPersonID: b.ID, ParentRole: "father",
	}); err == nil {
		t.Fatal("second bio father should fail")
	}
	if _, err := s.CreateRelationship(ctx, model.RelationshipInput{
		Type: "parent_child", FromPersonID: b.ID, ToPersonID: a.ID, ParentRole: "mother",
	}); err == nil {
		t.Fatal("cycle should fail")
	}
}
```

- [ ] **Step 3: 运行测试**

Run: `cd backend && go test ./internal/service -v`
Expected: 全部 PASS。

- [ ] **Step 4: 提交**

```bash
git add backend/internal/service
git commit -m "feat(backend): 实现关系校验、角色限制与环检测"
```

---

### Task 6: 后端 HTTP API、头像上传与入口

**Files:**
- Create: `backend/internal/config/config.go`
- Create: `backend/internal/httpapi/response.go`
- Create: `backend/internal/httpapi/router.go`
- Create: `backend/internal/httpapi/person_handler.go`
- Create: `backend/internal/httpapi/relationship_handler.go`
- Create: `backend/internal/httpapi/upload_handler.go`
- Create: `backend/cmd/server/main.go`
- Test: `backend/internal/httpapi/router_test.go`

- [ ] **Step 1: 实现 `config/config.go`**

```go
package config

import "os"

type Config struct {
	Port       string
	DBPath     string
	UploadDir  string
	CORSOrigin string
}

func Load() Config {
	get := func(k, def string) string {
		if v := os.Getenv(k); v != "" {
			return v
		}
		return def
	}
	return Config{
		Port:       get("PORT", "8080"),
		DBPath:     get("DB_PATH", "data/xtree.db"),
		UploadDir:  get("UPLOAD_DIR", "uploads"),
		CORSOrigin: get("CORS_ORIGIN", "http://localhost:5173"),
	}
}
```

- [ ] **Step 2: 实现 `httpapi/response.go`**

```go
package httpapi

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"xtree/backend/internal/apperr"
)

type envelope struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data"`
}

func ok(c *gin.Context, data any) {
	c.JSON(http.StatusOK, envelope{Code: 0, Message: "ok", Data: data})
}

func fail(c *gin.Context, err error) {
	var ae *apperr.Error
	if errors.As(err, &ae) {
		c.JSON(ae.Status, envelope{Code: ae.Code, Message: ae.Message, Data: nil})
		return
	}
	c.JSON(http.StatusInternalServerError, envelope{Code: 50000, Message: "服务器内部错误", Data: nil})
}
```

- [ ] **Step 3: 实现 Handler 与 Router**

- `person_handler.go`：`createPerson`（`ShouldBindJSON(&model.PersonInput)` 失败 → `fail(c, apperr.BadRequest("请求参数格式错误"))`；调用 `svc.CreatePerson`）；`getPerson`；`updatePerson`（`PUT`，读取 `:id`）；`updatePosition`（绑定 `model.PositionInput`）；`deletePerson`；`getGraph`。
- `relationship_handler.go`：`createRelationship`（`POST` 绑定 `model.RelationshipInput`）；`updateRelationship`（`PATCH` 绑定 `model.RelationshipUpdateInput`）；`deleteRelationship`；`listRelationships`。
- `upload_handler.go`：`uploadAvatar`：
  - `file, err := c.FormFile("file")`；失败 → 400「请选择头像文件」。
  - `file.Size > 2<<20` → 400「头像大小不能超过 2MB」。
  - 打开文件读取前 512 字节，`http.DetectContentType` 仅允许 `image/jpeg`、`image/png`、`image/webp`，否则 400「仅支持 JPG/PNG/WebP 格式」；扩展名映射 `jpeg→.jpg`。
  - `os.MkdirAll(uploadDir, 0o755)`；文件名 `uuid.NewString() + ext`；`os.WriteFile(filepath.Join(uploadDir, name), data, 0o644)`（`io.ReadAll` 后写入或 `SaveUploadedFile`，先校验再重读文件）。
  - 返回 `ok(c, gin.H{"url": "/uploads/" + name})`。
- `router.go`：

```go
type handlers struct {
	svc       *service.Service
	uploadDir string
}

func NewRouter(svc *service.Service, uploadDir, corsOrigin string) *gin.Engine {
	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery())
	r.Use(cors.New(cors.Config{
		AllowOrigins: []string{corsOrigin},
		AllowMethods: []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowHeaders: []string{"Content-Type"},
	}))
	h := &handlers{svc: svc, uploadDir: uploadDir}
	api := r.Group("/api/v1")
	api.GET("/health", func(c *gin.Context) { ok(c, gin.H{"status": "ok"}) })
	api.GET("/graph", h.getGraph)
	api.POST("/persons", h.createPerson)
	api.GET("/persons/:id", h.getPerson)
	api.PUT("/persons/:id", h.updatePerson)
	api.PATCH("/persons/:id/position", h.updatePosition)
	api.DELETE("/persons/:id", h.deletePerson)
	api.POST("/uploads/avatar", h.uploadAvatar)
	api.POST("/relationships", h.createRelationship)
	api.GET("/relationships", h.listRelationships)
	api.PATCH("/relationships/:id", h.updateRelationship)
	api.DELETE("/relationships/:id", h.deleteRelationship)
	r.Static("/uploads", uploadDir)
	return r
}
```

- [ ] **Step 4: 实现 `cmd/server/main.go`**

```go
package main

import (
	"log"

	"xtree/backend/internal/config"
	"xtree/backend/internal/httpapi"
	"xtree/backend/internal/service"
	"xtree/backend/internal/store"
)

func main() {
	cfg := config.Load()
	st, err := store.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("open db: %v", err)
	}
	defer st.Close()
	svc := service.New(st)
	r := httpapi.NewRouter(svc, cfg.UploadDir, cfg.CORSOrigin)
	log.Printf("listening on :%s", cfg.Port)
	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatal(err)
	}
}
```

- [ ] **Step 5: 写 HTTP 集成测试 `router_test.go`**

用 `httptest.NewServer(NewRouter(svc, t.TempDir(), "http://localhost:5173"))` 与 `http.Client`，辅助函数 `doJSON(method, path, body) (status int, code int, data json.RawMessage)`。测试至少覆盖：

1. `GET /api/v1/health` → 200，code 0。
2. `POST /api/v1/persons` 空姓名 → 400，code 40001，message 非空。
3. 创建 2 人 → `GET /graph` 返回 2 人 0 关系；`PATCH /persons/:id/position` 更新坐标；`GET /persons/:id` 坐标已变。
4. 创建配偶 → 成功；创建父母子女（father）与另一个 child → 成功；环检测冲突返回 400。
5. 删除人物 → `GET /graph` 中该人物及其关系均消失。
6. 上传：构造一个最小合法 PNG（`[]byte{0x89,'P','N','G',0x0d,0x0a,0x1a,0x0a,...}` 使 DetectContentType 返回 image/png 即可，可加若干字节）mime/multipart 上传 → 200 返回 `/uploads/...`；上传文本文件 → 400。
7. 未找到的人物/关系 → 404。

- [ ] **Step 6: 运行后端全部测试并冒烟**

Run: `cd backend && go test ./...`
Expected: 全部 PASS。

Run: `cd backend && go run ./cmd/server`（另开终端）`curl -s http://localhost:8080/api/v1/health`
Expected: `{"code":0,"message":"ok","data":{"status":"ok"}}`。验证后 Ctrl-C 停止。

- [ ] **Step 7: 提交**

```bash
git add backend
git commit -m "feat(backend): 提供人物、关系与头像上传 REST API"
```

---

### Task 7: 前端脚手架、类型与 API Client

**Files:**
- Create: `frontend/`（Vite 模板）
- Modify: `frontend/vite.config.ts`
- Modify: `frontend/package.json`（test 脚本）
- Create: `frontend/src/types.ts`
- Create: `frontend/src/api/client.ts`
- Delete: 模板中未使用的 `src/App.css`、`src/assets/react.svg` 可保留但不再引用

- [ ] **Step 1: 初始化项目并安装依赖**

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install @xyflow/react zustand
npm install -D vitest
```

- [ ] **Step 2: 配置 `vite.config.ts` 与 `package.json`**

```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/uploads': 'http://localhost:8080',
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
```

`package.json` 的 `"scripts"` 增加 `"test": "vitest run"`。

- [ ] **Step 3: 创建 `src/types.ts`**

```ts
export type Gender = 'male' | 'female' | 'unknown'
export type ParentType = 'biological' | 'adoptive'
export type ParentRole = 'father' | 'mother'
export type RelationType = 'spouse' | 'parent_child'

export interface Person {
  id: string
  name: string
  avatarUrl: string | null
  gender: Gender
  birthDate: string | null
  deathDate: string | null
  isDeceased: boolean
  address: string | null
  occupation: string | null
  x: number
  y: number
  createdAt: string
  updatedAt: string
}

export interface Relationship {
  id: string
  type: RelationType
  fromPersonId: string
  toPersonId: string
  isDivorced: boolean
  marriageDate: string | null
  divorceDate: string | null
  parentType: ParentType | null
  parentRole: ParentRole | null
  createdAt: string
  updatedAt: string
}

export interface Graph {
  persons: Person[]
  relationships: Relationship[]
}

export interface PersonInput {
  name: string
  avatarUrl: string
  gender: Gender
  birthDate: string
  deathDate: string
  isDeceased: boolean
  address: string
  occupation: string
  x: number
  y: number
}

export interface RelationshipInput {
  type: RelationType
  fromPersonId: string
  toPersonId: string
  isDivorced: boolean
  marriageDate: string
  divorceDate: string
  parentType: string
  parentRole: string
}

export interface RelationshipUpdateInput {
  isDivorced: boolean
  marriageDate: string
  divorceDate: string
  parentType: string
  parentRole: string
}
```

- [ ] **Step 4: 创建 `src/api/client.ts`**

```ts
import type {
  Graph, Person, PersonInput, Relationship, RelationshipInput, RelationshipUpdateInput,
} from '../types'

const BASE = '/api/v1'

interface Envelope<T> {
  code: number
  message: string
  data: T
}

export class ApiError extends Error {
  constructor(message: string, public code: number, public status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, init)
  } catch {
    throw new ApiError('无法连接服务器，请检查后端是否启动', -1, 0)
  }
  let body: Envelope<T>
  try {
    body = await res.json()
  } catch {
    throw new ApiError('服务响应异常', -1, res.status)
  }
  if (!res.ok || body.code !== 0) {
    throw new ApiError(body.message || '请求失败', body.code ?? -1, res.status)
  }
  return body.data
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const api = {
  getGraph: () => request<Graph>('/graph'),
  createPerson: (input: PersonInput) => request<Person>('/persons', jsonInit('POST', input)),
  updatePerson: (id: string, input: PersonInput) =>
    request<Person>(`/persons/${id}`, jsonInit('PUT', input)),
  updatePosition: (id: string, x: number, y: number) =>
    request<Person>(`/persons/${id}/position`, jsonInit('PATCH', { x, y })),
  deletePerson: (id: string) => request<{ id: string }>(`/persons/${id}`, { method: 'DELETE' }),
  uploadAvatar: async (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<{ url: string }>('/uploads/avatar', { method: 'POST', body: fd })
  },
  createRelationship: (input: RelationshipInput) =>
    request<Relationship>('/relationships', jsonInit('POST', input)),
  updateRelationship: (id: string, input: RelationshipUpdateInput) =>
    request<Relationship>(`/relationships/${id}`, jsonInit('PATCH', input)),
  deleteRelationship: (id: string) =>
    request<{ id: string }>(`/relationships/${id}`, { method: 'DELETE' }),
}
```

- [ ] **Step 5: 验证模板可构建**

Run: `cd frontend && npm run build`
Expected: 构建成功（此时 App.tsx 仍是模板内容，无类型错误）。

- [ ] **Step 6: 提交**

```bash
git add frontend
git commit -m "feat(frontend): 初始化 React 工程、类型与 API Client"
```

---

### Task 8: 前端日期精度与年龄工具（TDD）

**Files:**
- Create: `frontend/src/utils/dates.ts`
- Test: `frontend/src/utils/dates.test.ts`

- [ ] **Step 1: 写失败测试 `dates.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { calcAgeText, comparePartialDates, isValidPartialDate } from './dates'

describe('isValidPartialDate', () => {
  it('accepts three precisions and rejects invalid calendar dates', () => {
    expect(isValidPartialDate('1990')).toBe(true)
    expect(isValidPartialDate('1990-05')).toBe(true)
    expect(isValidPartialDate('2000-02-29')).toBe(true)
    expect(isValidPartialDate('1990-02-30')).toBe(false)
    expect(isValidPartialDate('2001-02-29')).toBe(false)
    expect(isValidPartialDate('1990-13')).toBe(false)
    expect(isValidPartialDate('')).toBe(false)
  })
})

describe('comparePartialDates', () => {
  it('compares only known precision', () => {
    expect(comparePartialDates('1990-06', '1990-05')).toBe(1)
    expect(comparePartialDates('1990', '1990-05')).toBe(0)
    expect(comparePartialDates('1990-05-02', '1990-05-01')).toBe(1)
  })
})

describe('calcAgeText', () => {
  const now = new Date(2026, 11, 16)

  it('computes living age in full years', () => {
    expect(calcAgeText('1990-12-16', null, false, now)).toBe('36岁')
    expect(calcAgeText('1990-12-17', null, false, now)).toBe('35岁')
  })

  it('handles feb 29 birthday on feb 28 in non-leap years', () => {
    expect(calcAgeText('2000-02-29', null, false, new Date(2026, 1, 27))).toBe('25岁')
    expect(calcAgeText('2000-02-29', null, false, new Date(2026, 1, 28))).toBe('26岁')
  })

  it('computes deceased age at death', () => {
    expect(calcAgeText('1940-01-01', '2020-01-01', true, now)).toBe('享年 80 岁')
    expect(calcAgeText('1940-01-01', '2019-12-31', true, now)).toBe('享年 79 岁')
  })

  it('shows dash for missing or partial dates', () => {
    expect(calcAgeText(null, null, false, now)).toBe('—')
    expect(calcAgeText('1990', null, false, now)).toBe('—')
    expect(calcAgeText('1990-05', null, false, now)).toBe('—')
    expect(calcAgeText('1990-05-01', null, true, now)).toBe('—')
    expect(calcAgeText('1990-05-01', '2020', true, now)).toBe('—')
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `cd frontend && npm test`
Expected: FAIL（模块不存在）。

- [ ] **Step 3: 实现 `src/utils/dates.ts`**

```ts
interface Parts {
  year: number
  month: number
  day: number
  precision: 'year' | 'month' | 'day'
}

function isDigits(s: string): boolean {
  return /^\d+$/.test(s)
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function parsePartialDate(s: string): Parts | null {
  if (!s) return null
  let m = /^(\d{4})$/.exec(s)
  if (m) {
    const year = Number(m[1])
    return year >= 1 ? { year, month: 0, day: 0, precision: 'year' } : null
  }
  m = /^(\d{4})-(\d{2})$/.exec(s)
  if (m) {
    const year = Number(m[1])
    const month = Number(m[2])
    if (year < 1 || month < 1 || month > 12) return null
    return { year, month, day: 0, precision: 'month' }
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (m) {
    const year = Number(m[1])
    const month = Number(m[2])
    const day = Number(m[3])
    if (year < 1 || month < 1 || month > 12) return null
    if (day < 1 || day > daysInMonth(year, month)) return null
    return { year, month, day, precision: 'day' }
  }
  return null
}

export function isValidPartialDate(s: string): boolean {
  return parsePartialDate(s) !== null
}

export function comparePartialDates(a: string, b: string): number {
  const pa = parsePartialDate(a)
  const pb = parsePartialDate(b)
  if (!pa || !pb) return 0
  if (pa.year !== pb.year) return pa.year < pb.year ? -1 : 1
  if (pa.month && pb.month && pa.month !== pb.month) return pa.month < pb.month ? -1 : 1
  if (pa.day && pb.day && pa.day !== pb.day) return pa.day < pb.day ? -1 : 1
  return 0
}

function isLeapYear(y: number): boolean {
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)
}

function ageBetween(birth: Parts, refYear: number, refMonth: number, refDay: number): number {
  let age = refYear - birth.year
  let bMonth = birth.month
  let bDay = birth.day
  // 非闰年 2 月 29 日生日按 2 月 28 日计（Q5）
  if (bMonth === 2 && bDay === 29 && !isLeapYear(refYear)) {
    bDay = 28
  }
  const beforeBirthday =
    refMonth < bMonth || (refMonth === bMonth && refDay < bDay)
  if (beforeBirthday) age -= 1
  return age
}

export function calcAgeText(
  birthDate: string | null,
  deathDate: string | null,
  isDeceased: boolean,
  now: Date = new Date(),
): string {
  const birth = birthDate ? parsePartialDate(birthDate) : null
  if (!birth || birth.precision !== 'day') return '—'
  if (isDeceased) {
    const death = deathDate ? parsePartialDate(deathDate) : null
    if (!death || death.precision !== 'day') return '—'
    return `享年 ${ageBetween(birth, death.year, death.month, death.day)} 岁`
  }
  return `${ageBetween(birth, now.getFullYear(), now.getMonth() + 1, now.getDate())}岁`
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `cd frontend && npm test`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/utils/dates.ts frontend/src/utils/dates.test.ts
git commit -m "feat(frontend): 添加三档日期校验与年龄计算工具"
```

---

### Task 9: 前端家庭组分组与连线几何算法（TDD）

**Files:**
- Create: `frontend/src/utils/family.ts`
- Test: `frontend/src/utils/family.test.ts`

- [ ] **Step 1: 写失败测试 `family.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import type { Relationship } from '../types'
import { CARD_H, CARD_W, buildFamilyGroups, familyGeometry, spouseLine, type Rect } from './family'

const rel = (partial: Partial<Relationship>): Relationship => ({
  id: Math.random().toString(), type: 'parent_child', fromPersonId: '', toPersonId: '',
  isDivorced: false, marriageDate: null, divorceDate: null,
  parentType: 'biological', parentRole: 'father',
  createdAt: '', updatedAt: '', ...partial,
})

describe('buildFamilyGroups', () => {
  it('groups siblings sharing the same parent set and type', () => {
    const rels = [
      rel({ fromPersonId: 'f', toPersonId: 'c1', parentRole: 'father' }),
      rel({ fromPersonId: 'm', toPersonId: 'c1', parentRole: 'mother' }),
      rel({ fromPersonId: 'f', toPersonId: 'c2', parentRole: 'father' }),
      rel({ fromPersonId: 'm', toPersonId: 'c2', parentRole: 'mother' }),
      rel({ fromPersonId: 'f', toPersonId: 'c3', parentRole: 'father' }),
    ]
    const groups = buildFamilyGroups(rels, [])
    expect(groups).toHaveLength(2)
    const couple = groups.find(g => g.parentIds.length === 2)!
    expect(couple).toMatchObject({ parentIds: ['f', 'm'], parentType: 'biological', childIds: ['c1', 'c2'] })
    const single = groups.find(g => g.parentIds.length === 1)!
    expect(single).toMatchObject({ parentIds: ['f'], childIds: ['c3'] })
  })

  it('splits bio and adoptive groups and detects spouse relation', () => {
    const rels = [
      rel({ fromPersonId: 'f', toPersonId: 'c1', parentRole: 'father' }),
      rel({ fromPersonId: 'm', toPersonId: 'c1', parentRole: 'mother' }),
      rel({ fromPersonId: 'af', toPersonId: 'c1', parentRole: 'father', parentType: 'adoptive' }),
      rel({ fromPersonId: 'am', toPersonId: 'c1', parentRole: 'mother', parentType: 'adoptive' }),
      rel({ id: 's1', type: 'spouse', fromPersonId: 'f', toPersonId: 'm' }),
    ]
    const groups = buildFamilyGroups(rels, rels)
    expect(groups).toHaveLength(2)
    const bio = groups.find(g => g.parentType === 'biological')!
    const adoptive = groups.find(g => g.parentType === 'adoptive')!
    expect(bio.hasSpouse).toBe(true)
    expect(adoptive.hasSpouse).toBe(false)
    expect(adoptive.parentIds).toEqual(['af', 'am'])
  })
})

describe('geometry', () => {
  const rect = (x: number, y: number): Rect => ({ x, y, w: CARD_W, h: CARD_H })

  it('clips spouse line at card edges', () => {
    const line = spouseLine(rect(0, 0), rect(300, 0))
    expect(line).toEqual({ x1: CARD_W, y1: CARD_H / 2, x2: 300, y2: CARD_H / 2, midX: (CARD_W + 300) / 2, midY: CARD_H / 2 })
  })

  it('computes family geometry with shared bus', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)], ['c1', rect(0, 400)], ['c2', rect(300, 400)],
    ])
    const g = familyGeometry(
      { parentIds: ['f', 'm'], parentType: 'biological', childIds: ['c1', 'c2'], hasSpouse: true, key: 'k' },
      rects,
      0,
    )!
    expect(g.junctionX).toBe((CARD_W + 300) / 2)
    expect(g.busY).toBe((CARD_H + 400) / 2)
    expect(g.branches).toEqual([
      `M ${CARD_W / 2} ${g.busY} L ${CARD_W / 2} 400`,
      `M ${300 + CARD_W / 2} ${g.busY} L ${300 + CARD_W / 2} 400`,
    ])
  })

  it('uses virtual midpoint of bottom anchors when parents have no spouse relation', () => {
    const rects = new Map<string, Rect>([
      ['f', rect(0, 0)], ['m', rect(300, 0)], ['c1', rect(100, 400)],
    ])
    const g = familyGeometry(
      { parentIds: ['f', 'm'], parentType: 'biological', childIds: ['c1'], hasSpouse: false, key: 'k' },
      rects, 0,
    )!
    expect(g.junctionX).toBe((CARD_W / 2 + 300 + CARD_W / 2) / 2)
    expect(g.junctionY).toBe(CARD_H)
  })
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `cd frontend && npm test`
Expected: FAIL（`./family` 不存在）。

- [ ] **Step 3: 实现 `src/utils/family.ts`**

```ts
import type { ParentType, Relationship } from '../types'

export const CARD_W = 180
export const CARD_H = 220

export interface Rect { x: number; y: number; w: number; h: number }

export interface FamilyGroup {
  key: string
  parentIds: string[]
  parentType: ParentType
  childIds: string[]
  hasSpouse: boolean
}

export interface SpouseLine { x1: number; y1: number; x2: number; y2: number; midX: number; midY: number }

export interface FamilyGeometry {
  junctionX: number
  junctionY: number
  busY: number
  trunk: string
  bus: string
  branches: string[]
  labelX: number
  labelY: number
}

export function buildFamilyGroups(
  relationships: Relationship[],
  allRelationships: Relationship[] = relationships,
): FamilyGroup[] {
  // childId -> parentType -> parentIds[]
  const byChild = new Map<string, Map<ParentType, string[]>>()
  for (const r of relationships) {
    if (r.type !== 'parent_child' || !r.parentType) continue
    const type = r.parentType
    let byType = byChild.get(r.toPersonId)
    if (!byType) {
      byType = new Map()
      byChild.set(r.toPersonId, byType)
    }
    const parents = byType.get(type) ?? []
    if (!parents.includes(r.fromPersonId)) parents.push(r.fromPersonId)
    byType.set(type, parents)
  }

  const groups = new Map<string, FamilyGroup>()
  for (const [childId, byType] of byChild) {
    for (const [parentType, parentIdsRaw] of byType) {
      const parentIds = [...parentIdsRaw].sort()
      const key = `${parentType}:${parentIds.join('+')}`
      let g = groups.get(key)
      if (!g) {
        const hasSpouse =
          parentIds.length === 2 &&
          allRelationships.some(
            (r) =>
              r.type === 'spouse' &&
              ((r.fromPersonId === parentIds[0] && r.toPersonId === parentIds[1]) ||
                (r.fromPersonId === parentIds[1] && r.toPersonId === parentIds[0])),
          )
        g = { key, parentIds, parentType, childIds: [], hasSpouse }
        groups.set(key, g)
      }
      if (!g.childIds.includes(childId)) g.childIds.push(childId)
    }
  }
  return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key))
}

export function rectFromPos(x: number, y: number): Rect {
  return { x, y, w: CARD_W, h: CARD_H }
}

function center(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
}

function edgeExit(c: { x: number; y: number }, tx: number, ty: number, r: Rect) {
  const dx = tx - c.x
  const dy = ty - c.y
  if (dx === 0 && dy === 0) return c
  const sx = dx !== 0 ? (r.w / 2) / Math.abs(dx) : Infinity
  const sy = dy !== 0 ? (r.h / 2) / Math.abs(dy) : Infinity
  const t = Math.min(sx, sy)
  return { x: c.x + dx * t, y: c.y + dy * t }
}

export function spouseLine(a: Rect, b: Rect): SpouseLine {
  const ca = center(a)
  const cb = center(b)
  const p1 = edgeExit(ca, cb.x, cb.y, a)
  const p2 = edgeExit(cb, ca.x, ca.y, b)
  return {
    x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
    midX: (p1.x + p2.x) / 2, midY: (p1.y + p2.y) / 2,
  }
}

function bottomCenter(r: Rect): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h }
}

export function familyGeometry(
  group: Pick<FamilyGroup, 'parentIds' | 'childIds' | 'hasSpouse'>,
  rects: Map<string, Rect>,
  _selectedOffset = 0,
): FamilyGeometry | null {
  const parentRects = group.parentIds.map((id) => rects.get(id)).filter((r): r is Rect => !!r)
  const childRects = group.childIds
    .map((id) => ({ id, rect: rects.get(id) }))
    .filter((x): x is { id: string; rect: Rect } => !!x.rect)
  if (parentRects.length === 0 || childRects.length === 0) return null

  let junctionX: number
  let junctionY: number
  if (parentRects.length === 1) {
    const bc = bottomCenter(parentRects[0])
    junctionX = bc.x
    junctionY = bc.y
  } else {
    const pA = parentRects[0]
    const pB = parentRects[1]
    if (group.hasSpouse) {
      const line = spouseLine(pA, pB)
      junctionX = line.midX
      junctionY = line.midY
    } else {
      const bA = bottomCenter(pA)
      const bB = bottomCenter(pB)
      junctionX = (bA.x + bB.x) / 2
      junctionY = (bA.y + bB.y) / 2
    }
  }

  const parentBottomY = Math.max(...parentRects.map((r) => r.y + r.h))
  const children = childRects
    .map(({ rect }) => ({ rect, cx: rect.x + rect.w / 2, topY: rect.y }))
    .sort((a, b) => a.cx - b.cx)
  const minChildTop = Math.min(...children.map((c) => c.topY))

  const busY =
    minChildTop > parentBottomY + 16
      ? (parentBottomY + minChildTop) / 2
      : minChildTop - 24

  const allX = [junctionX, ...children.map((c) => c.cx)]
  const minX = Math.min(...allX)
  const maxX = Math.max(...allX)

  const trunk = `M ${junctionX} ${junctionY} L ${junctionX} ${busY}`
  const bus = `M ${minX} ${busY} L ${maxX} ${busY}`
  const branches = children.map((c) => `M ${c.cx} ${busY} L ${c.cx} ${c.topY}`)

  return {
    junctionX, junctionY, busY, trunk, bus, branches,
    labelX: (minX + maxX) / 2,
    labelY: busY - 6,
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `cd frontend && npm test`
Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add frontend/src/utils/family.ts frontend/src/utils/family.test.ts
git commit -m "feat(frontend): 实现家庭组分组与联合连线几何算法"
```

---

### Task 10: 前端状态 Store 与数据加载

**Files:**
- Create: `frontend/src/store/useGraphStore.ts`

- [ ] **Step 1: 实现 Zustand Store**

状态字段：`persons: Record<string, Person>`、`relationships: Record<string, Relationship>`、`selectedPersonId: string | null`、`selectedEdgeId: string | null`、`drawerOpen: boolean`、`loading: boolean`、`loadError: string | null`、`toast: string | null`。

Actions（均通过 `api` 调用，成功后更新本地 map，失败 `throw err` 供调用方展示）：

- `loadGraph()`：置 loading=true；`api.getGraph()` 转 Record；失败设置 `loadError`；finally loading=false。
- `showToast(msg)`：设置 toast 并 3 秒后清空（若期间有新消息则覆盖）。
- `selectPerson(id | null)`：设置 `selectedPersonId`，`drawerOpen = id !== null`；非空时清空 `selectedEdgeId`。
- `closeDrawer()`：`drawerOpen=false`、`selectedPersonId=null`。
- `selectEdge(edgeId | null)`：设置 `selectedEdgeId`；非空时关闭抽屉。
- `movePersonLocal(id, x, y)`：仅更新 persons[id].x/y（拖动过程中实时更新，用于连线跟随）。
- `savePersonPosition(id, prev: {x,y})`：调用 `api.updatePosition(id, p.x, p.y)` 成功后用返回值替换 person；失败回滚到 `prev` 并 `showToast(err.message)`。
- `createPerson(input)`：调用 api 后写入 persons，返回 Person。
- `updatePerson(id, input)`：调用 api 后替换，返回 Person。
- `deletePerson(id)`：调用 api 后删除 person 以及所有涉及该人的 relationships；若当前选中该人则关闭抽屉。
- `uploadAvatar(file)`：返回 URL 字符串。
- `createRelationship(input)` / `updateRelationship(id, input)`：调用 api 后写入/替换 relationships。
- `deleteRelationship(id)`：调用 api 后删除；若 `selectedEdgeId` 指向该关系则清空。

- [ ] **Step 2: 类型检查**

Run: `cd frontend && npx tsc --noEmit`
Expected: 无错误。

- [ ] **Step 3: 提交**

```bash
git add frontend/src/store
git commit -m "feat(frontend): 添加图数据 Zustand 状态管理"
```

---

### Task 11: 画布基础、工具栏、图例与人物卡片

**Files:**
- Create: `frontend/src/components/Canvas.tsx`
- Create: `frontend/src/components/PersonCardNode.tsx`
- Create: `frontend/src/components/Toolbar.tsx`
- Create: `frontend/src/components/Legend.tsx`
- Create: `frontend/src/components/EmptyState.tsx`
- Create: `frontend/src/assets/defaultAvatar.tsx`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/main.tsx`
- Modify: `frontend/src/styles.css`

- [ ] **Step 1: 默认头像 `defaultAvatar.tsx`**

导出一个无状态组件 `DefaultAvatar`（内联 SVG：圆形浅灰底 + 人物轮廓剪影，宽高 100%）。

- [ ] **Step 2: 人物卡片节点 `PersonCardNode.tsx`**

- 接收 React Flow `NodeProps`，节点数据类型为 `{ person: Person }`。
- 从 store 读取 `selectedPersonId` 判断选中态；卡片根元素 `className={`person-card ${deceased ? 'deceased' : ''} ${selected ? 'selected' : ''}`}`，固定宽高 `CARD_W × CARD_H`（由 CSS 设置，与 `family.ts` 常量一致）。
- 内容结构：
  1. 顶部头像区（约 96px 高）：`avatarUrl ? <img src={avatarUrl} alt={name}/> : <DefaultAvatar/>`。
  2. 姓名：单行省略，`title={name}`。
  3. 信息行：`{{ male: '男', female: '女', unknown: '未知' }[gender]} · {calcAgeText(birthDate, deathDate, isDeceased)}`。
- 连接 Handle（`@xyflow/react` 的 `Handle`、`Position`）：
  - 两个隐藏居中 Handle 用于自定义连线定位：`<Handle type="target" id="center-tgt" position={Position.Top} isConnectable={false} className="center-handle"/>` 与 `<Handle type="source" id="center-src" position={Position.Bottom} isConnectable={false} className="center-handle"/>`。
  - 四个连接点：top/right/bottom/left，`type="source"`，id 分别为 `conn-top`/`conn-right`/`conn-bottom`/`conn-left`，`position` 对应，`isConnectable`，class `connect-handle`（默认隐藏，卡片 hover/selected 时显示）。

- [ ] **Step 3: 画布 `Canvas.tsx`\)

- 使用 `useGraphStore` 取 `persons`、`relationships`、`selectedPersonId`、`loadGraph` 等；`useReactFlow()`（由外层 `ReactFlowProvider` 提供）。
- `nodes`：`Object.values(persons).map(p => ({ id: p.id, type: 'person', position: { x: p.x, y: p.y }, data: { person: p }, draggable: true, selectable: false }))`，用 `useMemo` 依赖 `persons`。
- `<ReactFlow nodes={nodes} edges={edges} nodeTypes={{ person: PersonCardNode }} edgeTypes={...} connectionMode={ConnectionMode.Loose} minZoom={0.1} maxZoom={4} fitView proOptions={{ hideAttribution: true }} ...>`。
- 交互：
  - `onNodesChange`：处理 `type === 'position'` 的变更并调用 `movePersonLocal(change.id, change.position.x, change.position.y)`（实时更新连线）；其余变更忽略。
  - `onNodeDragStart`：把 `node.position` 存入 `dragOriginsRef.current[node.id]`。
  - `onNodeDragStop`：调用 `savePersonPosition(node.id, dragOriginsRef.current[node.id] ?? node.position)`。
  - `onNodeClick`：`selectPerson(node.id)`。
  - `onPaneClick`：关闭抽屉并清空连线选中。
  - `onEdgeClick`：`selectEdge(edge.id)`（任务 12 接入边后生效）。
  - 拖拽连线（`onConnect`）与空白双击新建人物的接入分别在任务 16、任务 14 完成；本任务只实现节点渲染与视口交互。
- 放置 `<Background variant={BackgroundVariant.Dots} gap={24} size={1}/>`。
- 当 `Object.keys(persons).length === 0 && !loading` 时显示 `<EmptyState/>` 覆盖层（不拦截画布拖拽，文案「点击左上角「添加人物」或双击画布空白处开始」）。

- [ ] **Step 4: 工具栏 `Toolbar.tsx` 与图例 `Legend.tsx`**

- Toolbar 使用 `useReactFlow` 与 `useViewport`：
  - 标题「人物关系图」。
  - 「适应画布」按钮：`fitView({ padding: 0.2, duration: 300 })`。
  - 「重置缩放」按钮：`zoomTo(1, { duration: 200 })`。
  - 显示 `Math.round(zoom * 100)%`。
  - 「添加人物」按钮在任务 14 加入。
- Legend 固定显示：实线=配偶、虚线=离异、实线折线=生父母子女、点线「养」=养父母子女、灰色卡片=已故。

- [ ] **Step 5: App 组装与样式**

`main.tsx` 渲染 `<ReactFlowProvider><App/></ReactFlowProvider>`。`App.tsx`：`useEffect` 调 `loadGraph()`；`loading` 时显示加载中；`loadError` 时显示错误与「重试」按钮；布局为 `<div className="app"><Toolbar/><div className="canvas-wrap"><Canvas/><Legend/></div>...</div>`。

`styles.css` 至少包含：
- `.app` 全屏 flex 布局；`.canvas-wrap` 相对定位占满剩余区域。
- `.person-card`：白底、12px 圆角、阴影、固定 180×220px、flex 纵向居中、padding、cursor grab；`.person-card.selected` 主题色边框+外发光；`.person-card.deceased` 使用 `filter: grayscale(1); opacity: .72; background: #f1f2f4;`。
- `.person-card img`：80×80 圆形 `object-fit: cover`。
- `.center-handle { opacity: 0; pointer-events: none; left: 50% !important; top: 50% !important; transform: translate(-50%, -50%) !important; }`。
- `.connect-handle { opacity: 0; }`，`.person-card:hover .connect-handle, .person-card.selected .connect-handle { opacity: 1; }`。
- Toolbar、Legend、EmptyState、Toast 基础样式。

- [ ] **Step 6: 验证构建并手动检查**

Run: `cd frontend && npm run build`
Expected: 构建成功。
联调（后端 `go run ./cmd/server` + 前端 `npm run dev`）：页面空状态显示；通过 `curl` 向 API 创建 2 个人物后刷新，画布出现两张卡片，头像/姓名/性别/年龄/已故置灰正确；平移缩放正常，范围 10%–400%。

- [ ] **Step 7: 提交**

```bash
git add frontend/src
git commit -m "feat(frontend): 实现无限画布、人物卡片、工具栏与图例"
```

---

### Task 12: 连线渲染（配偶线 + 家庭组联合连线）

**Files:**
- Create: `frontend/src/components/edges/SpouseEdge.tsx`
- Create: `frontend/src/components/edges/FamilyEdge.tsx`
- Modify: `frontend/src/components/Canvas.tsx`
- Modify: `frontend/src/styles.css`

- [ ] **Step 1: 实现 `SpouseEdge.tsx`**

- Props 使用 `EdgeProps`，`data` 类型 `{ relationshipId: string; isDivorced: boolean }`。
- 从 store 读取 `persons` 与 `selectedEdgeId`，取 `source`/`target` 人物坐标，构造 `rectFromPos(p.x, p.y)`，计算 `spouseLine(rectA, rectB)`。
- 渲染：
  - `<g>` 根元素；视觉线 `<line x1 y1 x2 y2 className={`edge spouse ${isDivorced ? 'divorced' : ''} ${selected ? 'selected' : ''}`} strokeWidth={selected ? 3 : 2}/>`；
  - 透明命中线 `<line ... stroke="transparent" strokeWidth={14} style={{ pointerEvents: 'stroke' }}/>` 便于点击选中。
- 样式：`.edge.spouse { stroke: #d97777; } .edge.spouse.divorced { stroke-dasharray: 6 4; stroke: #9aa0a6; } .edge.selected { stroke: #2f6fed; }`。

- [ ] **Step 2: 实现 `FamilyEdge.tsx`**

- `data` 类型为 `FamilyGroup`；从 store 读取 `persons`、`selectedEdgeId`。
- 将 store persons 映射为 `Map<string, Rect>`；调用 `familyGeometry(data, rects)`；为 null 时返回 `null`。
- 渲染（`<g>`）：
  - 主干、横梁、各分支分别渲染两条 path（透明命中 path `strokeWidth={14}` + 视觉 path）：
    - 生父母：`className="edge family biological"`（实线 `#8a94a6`，1.5px）；
    - 养父母：`className="edge family adoptive"`（点线 `stroke-dasharray: 2 4`，颜色 `#b07d2b`），并在 `(labelX, labelY)` 渲染 `<text className="edge-label">养</text>`。
    - 选中时：`selected` class 变为主题色并加粗。
- 透明命中 path 保证点击可触发 React Flow `onEdgeClick`。

- [ ] **Step 3: 在 `Canvas.tsx` 装配 edges**

```ts
const edges = useMemo<Edge[]>(() => {
  const list: Edge[] = []
  for (const r of Object.values(relationships)) {
    if (r.type === 'spouse') {
      list.push({
        id: `spouse:${r.id}`, source: r.fromPersonId, target: r.toPersonId,
        sourceHandle: 'center-src', targetHandle: 'center-tgt',
        type: 'spouse', data: { relationshipId: r.id, isDivorced: r.isDivorced },
        selectable: true,
      })
    }
  }
  for (const g of buildFamilyGroups(Object.values(relationships))) {
    if (!persons[g.parentIds[0]] || !persons[g.childIds[0]]) continue
    list.push({
      id: `family:${g.key}`, source: g.parentIds[0], target: g.childIds[0],
      sourceHandle: 'center-src', targetHandle: 'center-tgt',
      type: 'family', data: g, selectable: true,
    })
  }
  return list
}, [relationships, persons])
```

注册 `edgeTypes={{ spouse: SpouseEdge, family: FamilyEdge }}`。由于 `SpouseEdge/FamilyEdge` 订阅 store 中的 persons，拖动时位置变化会立即触发边重绘。

- [ ] **Step 4: 验证连线**

Run: `cd frontend && npm run build`
Expected: 构建成功。
联调检查（用 API/界面造数据）：
1. 夫妻两人：实线连接，拖动任意一方线跟随并吸附在卡片边缘。
2. 切换离异（通过 PATCH API 临时验证）：虚线显示。
3. 双亲 + 2 子女：配偶线中点下引主干 → 居中横梁 → 两条垂直分支到两个子女卡片顶部中心；拖动父母或子女实时重算。
4. 单亲 + 子女：从单亲卡片底边中点下引。
5. 双亲无配偶关系：从两卡片底边中点连线的中点下引。
6. 养父母组：点线 + 「养」标记。
7. 同一子女同时有生父母与养父母：显示两组独立连线，分别汇入子女卡片顶部。
8. 线条位于卡片下方，点击连线可选中高亮。

- [ ] **Step 5: 提交**

```bash
git add frontend/src
git commit -m "feat(frontend): 实现配偶线与亲子联合连线渲染"
```

---

### Task 13: 卡片拖动持久化与选中逻辑

**Files:**
- Modify: `frontend/src/components/Canvas.tsx`
- Modify: `frontend/src/components/PersonCardNode.tsx`

- [ ] **Step 1: 完善拖拽与点击区分**

确认以下行为：
- 拖动过程中仅调用 `movePersonLocal`，连线实时跟随；松手后 `savePersonPosition(id, origin)` 持久化；失败回滚并 toast。
- React Flow 的 `onNodeClick` 只在非拖拽点击时触发（React Flow 默认区分 drag threshold），点击卡片 → `selectPerson(id)` 打开抽屉（抽屉组件任务 15 接入；本任务先确保 store 选中态与卡片选中边框生效）。
- 点击空白 `onPaneClick` 清除选中并关闭抽屉。
- 被选中的卡片在视觉上置顶：CSS `.react-flow__node:has(.person-card.selected) { z-index: 10 !important; }`（或节点数据设置 `zIndex: selected ? 10 : 0`）。

- [ ] **Step 2: 手动验证**

联调：拖动卡片后刷新页面位置保持；拖动超过阈值松手不打开抽屉、不误触发选中；拖动中连线实时跟随；断开后端服务后拖动 → 卡片回滚并出现错误 toast。

- [ ] **Step 3: 提交**

```bash
git add frontend/src
git commit -m "feat(frontend): 卡片拖动实时更新连线并持久化坐标"
```

---

### Task 14: 人物新建、头像上传与三档日期输入组件

**Files:**
- Create: `frontend/src/components/PartialDateInput.tsx`
- Create: `frontend/src/components/PersonCreateDialog.tsx`
- Modify: `frontend/src/components/Canvas.tsx`
- Modify: `frontend/src/components/Toolbar.tsx`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/styles.css`

- [ ] **Step 1: 实现 `PartialDateInput.tsx`**

- Props：`{ value: string; onChange: (value: string) => void; label?: string }`。
- 内部状态：根据 `value` 长度初始化精度：`''→'none'`、4→`'year'`、7→`'month'`、10→`'day'`；若外部 value 变化（如切换编辑对象）同步解析。
- 渲染：精度下拉（未填写 / 年 / 年-月 / 年-月-日）+ 年输入（4 位）+ 月输入（显示条件：month/day）+ 日输入（显示条件：day）。
- 变更时拼装：`YYYY` / `YYYY-MM` / `YYYY-MM-DD` 调用 `onChange`；精度改为「未填写」时 `onChange('')`；月/日输入允许 1–2 位，最终格式补零。限制输入为数字，maxLength 4/2/2。
- 导出辅助 `isCompleteValid(value)` 复用 `isValidPartialDate`（可选空值合法）。

- [ ] **Step 2: 实现 `PersonCreateDialog.tsx`**

- Props：`{ x: number; y: number; onClose: () => void; onCreated: (person: Person) => void }`。
- 表单字段：姓名（必填，自动聚焦）、性别（下拉 男/女/未知，默认未知）、头像（文件选择 + 预览 + 可选）。
- 头像选择：客户端校验大小 ≤2MB、类型 jpg/png/webp；调用 `uploadAvatar(file)` 得到 URL 存入表单状态；显示预览与「移除头像」。
- 提交：`createPerson({ name, avatarUrl, gender, birthDate:'', deathDate:'', isDeceased:false, address:'', occupation:'', x, y })`；成功后 `onCreated(person)` 并关闭；失败在弹窗内显示错误信息（`err instanceof Error ? err.message`）。
- 顶部标题「添加人物」，按钮「取消」「创建」。

- [ ] **Step 3: 接入 Canvas、Toolbar 与 App**

- App 管理 `creatingAt: {x:number;y:number} | null` 状态；在 Toolbar 加入「添加人物」按钮，`onAddPerson` 使用 `useReactFlow().screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })` 计算视口中心世界坐标，并做级联错位：若该位置附近 ±20px 已有卡片，则依次偏移 `(24, 24)` 直到不重叠，然后设置 `creatingAt`。
- Canvas 外层容器增加 `onDoubleClick`：仅当 `event.target.classList.contains('react-flow__pane')` 时，用 `screenToFlowPosition({ x: event.clientX, y: event.clientY })` 设置 `creatingAt`。
- App 渲染 `<PersonCreateDialog x y onClose onCreated={p => selectPerson(p.id)} />`，创建后打开详情抽屉以便补充信息（抽屉在任务 15 接入，本任务先确保卡片出现在画布并选中）。

- [ ] **Step 4: 验证并提交**

Run: `cd frontend && npm run build`
手动：工具栏与双击两种方式创建卡片位置正确；未填姓名被拦截并提示；上传头像后卡片显示头像；性别默认未知；同名/极端长度由后端兜底。

```bash
git add frontend/src
git commit -m "feat(frontend): 支持新建人物、头像上传与三档日期输入"
```

---

### Task 15: 人物详情抽屉（查看/编辑/删除）

**Files:**
- Create: `frontend/src/components/DetailDrawer.tsx`
- Create: `frontend/src/components/ConfirmDialog.tsx`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/styles.css`

- [ ] **Step 1: 实现 `ConfirmDialog.tsx`**

- Props：`{ title: string; message: string; confirmText?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }`。
- 遮罩层 + 居中弹窗；点击遮罩取消；按钮「取消」/「确认」（danger 为红色）。

- [ ] **Step 2: 实现 `DetailDrawer.tsx`**

- 从 store 读取 `drawerOpen`、`selectedPersonId`、`persons`、`relationships`；`selectedPerson = selectedPersonId ? persons[selectedPersonId] : null`；为空或未打开返回 `null`。
- 抽屉固定在右侧（宽约 380px，全高），顶部显示姓名与关闭按钮。
- **查看模式**（默认）：
  - 头像（无则 `DefaultAvatar`）、姓名、性别（男/女/未知）、出生日期（原样展示 `缺失显示「未填写」`）、死亡日期（未填写显示「未填写」）、年龄/享年（`calcAgeText`）、家庭住址、工作。
  - 关系摘要区：
    - 配偶：筛选 `type === 'spouse'` 且涉及当前人物，展示对方姓名、正常/离异、结婚日期、离婚日期（未填显示「未填写」），每项有「编辑」「删除」按钮；点击姓名跳转选中对方。
    - 父母：筛选 `type === 'parent_child'` 且 `toPersonId === 当前人物`，按角色映射展示标签 `{{'biological:father':'生父','biological:mother':'生母','adoptive:father':'养父','adoptive:mother':'养母'}}`，点击跳转。
    - 子女：筛选 `fromPersonId === 当前人物`，展示对方姓名按生/养前缀（生/养 + 子/女可简化显示为「子女（生/养）」），点击跳转。
  - 「添加关系」按钮：打开 `RelationshipDialog`（`allowPickTarget` 模式，当前人物固定为 A，任务 16 接入）。
  - 底部按钮：「编辑」「删除」。
  - 「删除」打开 `ConfirmDialog`，文案包含 `将同时删除 ${relatedCount} 条相关关系，是否继续？`；确认后调用 `deletePerson(id)`，失败 toast，成功关闭抽屉。
- **编辑模式**：
  - 可编辑字段：头像（上传/移除，逻辑同新建）、姓名、性别、出生日期（`PartialDateInput`）、死亡日期（`PartialDateInput`）、是否已故（checkbox）、家庭住址、工作。
  - 交互规则：填写死亡日期时自动勾选并锁定「已故」；取消勾选「已故」时清空死亡日期；仅勾选已故不填日期允许。
  - 「保存」：调用 `updatePerson(id, input)`（空字段转 `""`），成功退出编辑模式并 toast「已保存」；失败在抽屉内显示错误。字段 `x,y` 保持当前人物坐标。
  - 「取消」：丢弃修改回到查看模式。
  - 编辑时隐藏/禁用删除避免误操作。

- [ ] **Step 3: 接入 App 与关系跳转**

`App.tsx` 在画布右侧渲染 `<DetailDrawer/>`。关系项点击跳转：`selectPerson(otherId)` 并调用 `useReactFlow().fitView({ nodes: [{ id: otherId }], duration: 300, maxZoom: 1.2 })`（`DetailDrawer` 位于 `ReactFlowProvider` 内，可使用该 hook）。`ConfirmDialog` 可复用于关系删除。

- [ ] **Step 4: 验证并提交**

Run: `cd frontend && npm run build`
手动验证：点击卡片打开抽屉展示全部字段；编辑并保存后卡片同步更新；三档日期保存与展示正确；设置死亡日期后卡片置灰、年龄显示享年，仅有年份时年龄显示 `—`；删除有二次确认并级联移除关系；地址/工作为空显示「未填写」。

```bash
git add frontend/src
git commit -m "feat(frontend): 实现人物详情查看、编辑与删除"
```

---

### Task 16: 关系创建（拖拽连线 + 抽屉入口）与关系弹窗

**Files:**
- Create: `frontend/src/components/RelationshipDialog.tsx`
- Modify: `frontend/src/components/Canvas.tsx`
- Modify: `frontend/src/components/DetailDrawer.tsx`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/styles.css`

- [ ] **Step 1: 实现 `RelationshipDialog.tsx`**

Props 设计：

```ts
type Props =
  | { mode: 'create'; personAId: string; personBId: string; onClose: () => void }
  | { mode: 'create'; fixedPersonId: string; allowPickTarget: true; onClose: () => void }
  | { mode: 'edit'; relationship: Relationship; onClose: () => void }
```

- 创建-固定双方：
  - 展示 A、B 姓名。
  - 关系类型单选：`配偶` / `离异配偶` / `父母子女`。
  - 配偶/离异配偶：
    - 若选「离异配偶」则 `isDivorced=true`；
    - 显示「结婚日期」（`PartialDateInput`）；若已离异显示「离婚日期」（`PartialDateInput`，可空）。
  - 父母子女：
    - 方向单选：「A 是 B 的父母」（默认）/「B 是 A 的父母」；切换后重新按所选父母的性别预选角色；
    - 关系性质单选：「生父母」（`biological`）/「养父母」（`adoptive`）；
    - 角色单选：「父亲」（`father`）/「母亲」（`mother`）；默认值由所选父母性别决定：`male→father`、`female→mother`、`unknown→不预选`，未知时必须手动选择；
    - 提交 payload：`type:'parent_child', fromPersonId: parent.id, toPersonId: child.id, parentType, parentRole, isDivorced:false, marriageDate:'', divorceDate:''`。
  - 提交：`createRelationship(input)`；成功关闭弹窗（store 更新后画布自动重绘）；失败在弹窗内显示错误。
- 创建-抽屉选择目标（`allowPickTarget`）：
  - 顶部 `<select>` 选择目标人物（排除当前人物，展示所有其他人物姓名，默认空白必选）。
  - 选定后进入与「固定双方」相同的表单逻辑（A=当前人物，B=目标人物）。
- 编辑模式：
  - 配偶：显示「已离异」checkbox（默认取 `relationship.isDivorced`）、结婚日期、离婚日期（勾选离异时可填）；当取消勾选离异时清空离婚日期。提交 `updateRelationship(id, { isDivorced, marriageDate, divorceDate, parentType:'', parentRole:'' })`。
  - 父母子女：仅可编辑关系性质与角色（方向不可改），提交 `{ isDivorced:false, marriageDate:'', divorceDate:'', parentType, parentRole }`。
  - 成功调用 `onClose`。

- [ ] **Step 2: 接入两个入口**

1. **卡片拖拽连线**：`Canvas.tsx` 中 `onConnect={(conn) => { if (!conn.source || !conn.target || conn.source === conn.target) return; setCreateBetween({ a: conn.source, b: conn.target }); }}`；App 渲染 `RelationshipDialog mode="create" personAId={a} personBId={b}`。`nodesConnectable` 保持 true，连接点由卡片 Handle 提供。
2. **详情抽屉「添加关系」**：打开 `RelationshipDialog mode="create" fixedPersonId={selectedPersonId} allowPickTarget`。
3. **关系编辑**：详情抽屉关系项的「编辑」按钮打开 `RelationshipDialog mode="edit" relationship={rel}`（由 DetailDrawer 本地状态控制）。

- [ ] **Step 3: 验证并提交**

Run: `cd frontend && npm run build`
手动验证：
- 从卡片连接点拖到另一卡片 → 弹窗；选择配偶 → 实线出现；选择离异配偶 → 虚线出现并可填离婚日期；选父母子女并选择方向/生养/父女角色 → 对应联合连线出现；养父母 → 点线 +「养」。
- 抽屉「添加关系」同样能创建全部类型。
- 性别未知的父母角色未选时提交被阻断并提示。
- 重复关系、环、角色重复等后端错误在弹窗内显示。
- 已有配偶关系可编辑日期与离异状态，连线样式实时变化。

```bash
git add frontend/src
git commit -m "feat(frontend): 支持拖拽连线与抽屉入口创建及编辑关系"
```

---

### Task 17: 关系删除、连线选中、Delete 键与全局提示

**Files:**
- Create: `frontend/src/components/Toast.tsx`
- Modify: `frontend/src/components/Canvas.tsx`
- Modify: `frontend/src/components/DetailDrawer.tsx`
- Modify: `frontend/src/App.tsx`
- Modify: `frontend/src/styles.css`

- [ ] **Step 1: Toast 组件**

- 渲染 `useGraphStore(s => s.toast)`；非空时固定在底部居中展示，自动消失由 store 控制。`App.tsx` 挂载 `<Toast/>`。

- [ ] **Step 2: 详情抽屉关系删除**

- 关系项「删除」触发 `ConfirmDialog`（文案：配偶「确定解除该配偶关系？」；父母子女「确定解除 {roleLabel} 与 {childName} 的亲子关系？」），确认后 `deleteRelationship(id)`；失败 toast；成功画布重绘，仅剩单亲则按单亲组渲染，无父母则连线消失。

- [ ] **Step 3: 连线选中与 Delete 键**

- 选中态：点击连线 `selectEdge(edge.id)`；`SpouseEdge`/`FamilyEdge` 根据 `selectedEdgeId` 应用 `selected` 样式。点击空白清除。
- 配偶线删除：当选中的 `selectedEdgeId` 以 `spouse:` 开头时，在画布顶部显示悬浮操作条「删除连线」按钮；同时监听全局 `keydown`：`Delete`/`Backspace` 且当前焦点不在 `input/textarea/select` 且无弹窗打开时，弹出确认后调用 `deleteRelationship(relationshipId)`。
- 家庭组连线选中仅高亮，不通过 Delete 删除（删除亲子关系统一在详情抽屉，避免误删整组）。
- 删除后清空 `selectedEdgeId`。

- [ ] **Step 4: 验证并提交**

Run: `cd frontend && npm run build`
手动验证：点击配偶连线选中并显示删除按钮；Delete 键弹确认并可删除；在输入框中按 Backspace 不触发删除连线；家庭组连线选中高亮但 Delete 不删除；删除亲子关系后家庭组正确重算（单亲/消失）。

```bash
git add frontend/src
git commit -m "feat(frontend): 支持关系删除、连线选中与全局提示"
```

---

### Task 18: 界面样式打磨与异常状态

**Files:**
- Modify: `frontend/src/styles.css`
- Modify: `frontend/src/components/Toolbar.tsx`
- Modify: `frontend/src/components/DetailDrawer.tsx`
- Modify: `frontend/src/components/RelationshipDialog.tsx`
- Modify: `frontend/src/App.tsx`

- [ ] **Step 1: 统一样式规范**

在 `styles.css` 定义 CSS 变量并应用：主题色 `#2f6fed`、文字 `#1f2937`、次要文字 `#6b7280`、边框 `#e5e7eb`、背景 `#f7f8fa`；卡片/抽屉/弹窗圆角与阴影；按钮主次态（primary/secondary/danger）与 hover/disabled；表单控件统一高度、focus ring；弹窗遮罩 `rgba(15,23,42,.35)`；抽屉滑入过渡；响应式最小宽度 1024px 下布局不破版。

- [ ] **Step 2: 补齐交互细节**

- Toolbar 按钮 disabled 状态：loading 时禁用「添加人物」。
- 表单提交中按钮显示「保存中...」并禁用，防重复提交。
- 弹窗按 `Esc` 关闭（编辑中有未保存改动时不强制拦截，直接关闭）。
- 抽屉打开时切换选中卡片内容实时切换。
- 关系弹窗中日期输入提示「可只填年份或年月」。
- 错误提示统一红色文本/Toast；接口错误信息直接展示后端 `message`。

- [ ] **Step 3: 验证并提交**

Run: `cd frontend && npm run build && npm test`
Expected: 构建与单测通过。

```bash
git add frontend/src
git commit -m "style(frontend): 完善界面样式与交互细节"
```

---

### Task 19: 端到端验收、README 与最终检查

**Files:**
- Create: `README.md`
- Modify: `.gitignore`（如有新增产物）

- [ ] **Step 1: 编写 `README.md`**

包含：项目简介、功能清单、技术栈、目录结构、本地启动步骤（后端 `cd backend && go run ./cmd/server`；前端 `cd frontend && npm install && npm run dev`；访问 `http://localhost:5173`）、环境变量（`PORT`、`DB_PATH`、`UPLOAD_DIR`、`CORS_ORIGIN`）、测试命令、默认数据位置（`backend/data/xtree.db`、`backend/uploads/`）。

- [ ] **Step 2: 全量自动化检查**

Run:
```bash
cd backend && go test ./...
cd ../frontend && npm test && npm run build
```
Expected: 全部通过，无 TypeScript 错误。

- [ ] **Step 3: 按需求第 10 章逐项手动验收**

启动后端与前端，使用真实浏览器完成并勾选：

- [ ] 无限画布可任意方向平移、滚轮 10%–400% 缩放，无边界。
- [ ] 可添加人物卡片；卡片纵向依次为头像、姓名、性别 · 年龄；已故卡片置灰。
- [ ] 卡片可任意拖动，连线实时跟随；刷新后坐标保留；拖动不误开详情。
- [ ] 点击卡片打开详情抽屉，展示并编辑姓名、头像、性别、出生日期、死亡日期、家庭住址、工作。
- [ ] 可建立配偶关系（实线），填写/编辑结婚日期、离婚日期；离异显示虚线；离婚日期填写自动离异，取消离异清空离婚日期。
- [ ] 可建立父母子女关系：生父母实线联合连线、养父母点线 +「养」；区分生父/生母/养父/养母；双亲共享横梁分支出多个子女；单亲、多段婚姻、无配偶共同子女、生养并存分组正确。
- [ ] 两处入口都能创建关系：卡片拖拽连线、详情抽屉「添加关系」。
- [ ] 人物与关系可编辑、删除（有二次确认并说明级联影响）；删除后连线与家庭组正确重绘。
- [ ] 日期三档精度可保存展示；2 月 29 日生日在非闰年按 2 月 28 日计算年龄；精度不足时年龄显示 `—`。
- [ ] 后端校验生效：自关联、重复关系、亲子环、角色重复、父母数量上限、日期合法性、性别枚举。
- [ ] 刷新/重启后人物、关系、头像、坐标完整保留；头像可上传、更换、移除。
- [ ] 空状态、加载失败重试、后端操作失败提示正常。

- [ ] **Step 4: 提交最终文档与收尾**

```bash
git add README.md
git commit -m "docs: 添加项目 README 与启动说明"
```

---

## 4. 需求覆盖对照

| 需求章节 | 实现任务 |
| --- | --- |
| 无限画布、缩放/平移/适配视图/网格 | Task 11 |
| 人物卡片展示、已故置灰、选中、连接点 | Task 8、11 |
| 人物 CRUD、头像上传、三档日期 | Task 4、6、8、14、15 |
| 配偶关系（日期、离异虚线、多段婚姻） | Task 5、6、12、15、16 |
| 父母子女（生/养、父/母、联合连线、家庭组） | Task 5、9、12、16 |
| 关系创建双入口、编辑、删除 | Task 16、17 |
| 后端校验（环、角色唯一、上限、日期） | Task 2、4、5 |
| 数据持久化、异常提示、空状态 | Task 3、10、11、13、18 |
| 验收与文档 | Task 19 |
