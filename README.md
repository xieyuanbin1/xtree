# 人物关系图（xtree）

## 项目简介

一个基于**无限画布**的人物关系图 Web 应用，用于记录和梳理家族、人物之间的关系。用户可以在画布上自由摆放人物卡片，通过连线表达**配偶**（含结婚、离婚信息）与**父母子女**（生父母/养父母、父亲/母亲角色）两类关系，形成一张可长期维护、可拖拽排布的人物关系网。

采用**单用户、无登录**设计，支持多画布（多项目）管理，每个画布拥有相互隔离的人物、关系与坐标；若部署到公网，任何访问者都可以编辑数据，请自行注意访问控制。

## 功能清单

- **多画布管理**：工具栏可切换画布，新建、重命名、删除画布；各画布的人物、关系与坐标完全隔离；首次启动自动创建默认画布「我的画布」；旧版单画布数据库启动时自动迁移到「我的画布」，保留全部人物、关系、头像引用与坐标；至少保留一个画布，最后一个画布不可删除；删除画布需二次确认并级联删除其全部人物与关系；记住上次选中的画布。
- **无限画布**：任意方向平移、滚轮以指针为中心缩放（10%–400%）、点阵背景、适应画布、重置缩放、图例；按住 Shift 拖拽空白处可框选多张卡片（也可 Shift/Ctrl/Cmd 点击增减选择），选中后拖动任一卡片可整体移动并保存各自坐标。
- **人物卡片**：纵向展示头像、姓名、性别 · 年龄；卡片边框按性别区分颜色（男蓝色、女粉色、未知灰色），已故卡片置灰并使用柔和同色系边框并显示享年；卡片可自由拖动，位置自动保存，拖动过程中连线实时跟随；拖动不会误触发点击。
- **人物管理**：工具栏「添加人物」或双击画布空白处创建；右侧详情抽屉查看、编辑、删除（二次确认并提示将一并删除的关联关系数量）；头像上传、更换、移除（JPG/PNG/WebP，≤ 2MB）。
- **出生日期公历/农历**：仅出生日期支持公历与传统农历切换（含闰月），死亡、结婚、离婚日期保持公历；农历支持年、年月、年月日三档精度，保存农历原文（含闰月）并自动换算对应公历；详情显示历法标签、农历中文日期与对应公历；农历日精度生日按农历周年计算周岁（闰月不存在时回退普通同月，无对应日取月末）；编辑切换历法时完整日精度自动换算，精度不足保留原值并提示；旧数据默认公历。
- **三档日期精度**：支持 `YYYY`、`YYYY-MM`、`YYYY-MM-DD`，适用于出生、死亡、结婚、离婚日期；公历年龄按周岁计算，2 月 29 日生日在非闰年按 2 月 28 日计；精度不足或已故但死亡日期不详时年龄显示 `—`。
- **配偶关系**：正常显示实线，离异显示虚线；可填写、编辑结婚日期与离婚日期；填写离婚日期自动视为离异；取消离异时清空离婚日期；支持多段婚姻。
- **父母子女关系**：区分生父母 / 养父母与父亲 / 母亲角色（生父、生母、养父、养母）；双亲与多个子女使用共享横梁的联合连线结构；支持单亲、无配偶共同子女、不同配偶的子女、生父母与养父母并存等分组；生父母为实线联合连线，养父母为点线并在连线上标注「养」。
- **关系管理**：支持卡片连接点拖拽连线与详情抽屉「添加关系」两种入口；支持编辑、删除关系；可在画布上选中配偶连线后删除；删除或修改人物/关系后连线与家庭组自动重绘。
- **后端校验**：自关联、重复关系、配偶与亲子互斥、亲子关系环检测、父母角色唯一与数量上限、日期合法性与先后关系、性别枚举等校验，返回明确的中文错误信息。
- **数据持久化**：画布、人物、关系、坐标持久化到 SQLite；头像文件保存到本地目录并通过静态资源访问；重启后数据完整保留。启动时自动执行建表与旧库迁移（旧版无画布字段的 `persons`/`relationships` 表会重建并归入默认画布「我的画布」；旧 `persons` 表自动补充出生历法与闰月列并默认按公历处理；重复启动幂等，不会重复创建默认画布）。数据库外键启用级联删除：删除画布时同时删除其人物与关系，删除人物时同时删除其关系。
- **异常处理**：空状态引导、加载失败重试、操作失败与保存失败的提示。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | React 19、TypeScript、Vite、React Flow（`@xyflow/react`）、Zustand、Vitest、oxlint |
| 后端 | Go 1.27、Gin、SQLite（`modernc.org/sqlite`）、`gin-contrib/cors` |
| 历法换算 | 后端 `github.com/6tail/lunar-go`，前端 `lunar-javascript` |
| 数据存储 | SQLite 数据库文件 + 本地头像文件目录 |

## 目录结构

```text
.
├── backend/
│   ├── cmd/server/main.go        # 后端服务入口
│   ├── internal/
│   │   ├── apperr/               # 业务错误类型
│   │   ├── config/               # 环境变量配置
│   │   ├── dateutil/             # 三档日期解析、比较与校验
│   │   ├── httpapi/              # Gin 路由、处理器与静态资源
│   │   ├── lunarutil/            # 农历日期解析、校验与公历换算
│   │   ├── model/                # 数据模型与请求结构
│   │   ├── service/              # 业务校验与逻辑
│   │   └── store/                # SQLite 访问与建表
│   ├── data/                     # 默认数据库目录（运行时生成，已忽略）
│   └── uploads/                  # 默认头像上传目录（运行时生成，已忽略）
├── frontend/
│   ├── src/
│   │   ├── api/                  # 统一 API 请求封装
│   │   ├── assets/               # 默认头像等资源
│   │   ├── components/           # 画布、卡片、抽屉、弹窗、工具栏等组件
│   │   │   └── edges/            # 配偶连线与父母子女联合连线组件
│   │   ├── store/                # Zustand 图数据与画布状态
│   │   └── utils/                # 日期、家庭组、关系、头像、画布名称与本地存储工具
│   ├── vite.config.ts            # 开发代理 /api、/uploads → http://localhost:8080
│   └── package.json
├── docs/
│   ├── backlog.md                # 待完善事项清单（优先级、方案与验收标准）
│   ├── requirements.md           # 需求文档
│   └── superpowers/
│       ├── plans/                # 实施计划
│       └── specs/                # 设计文档
└── README.md
```

## 本地启动步骤

前置要求：Go 1.27+；Node.js `^20.19.0` 或 `>=22.12.0`（Vite 8 要求）与 npm。

### 1. 启动后端

```bash
cd backend
go run ./cmd/server
```

默认监听 `http://localhost:8080`，首次启动会自动创建数据库目录与数据库文件、建表并创建默认画布「我的画布」；旧版数据库会在启动时自动迁移到「我的画布」；上传目录会在首次上传头像时自动创建。健康检查：

```bash
curl http://localhost:8080/api/v1/health
```

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

浏览器访问 <http://localhost:5173>。开发服务器已将 `/api` 与 `/uploads` 代理到 `http://localhost:8080`（见 `frontend/vite.config.ts`）。若后端使用了其他端口，请同步修改该代理目标。

### 环境变量（后端）

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8080` | HTTP 服务监听端口 |
| `DB_PATH` | `data/xtree.db` | SQLite 数据库文件路径；相对后端启动目录，`cd backend` 启动时即 `backend/data/xtree.db` |
| `UPLOAD_DIR` | `uploads` | 头像文件保存目录；相对后端启动目录，`cd backend` 启动时即 `backend/uploads/` |
| `CORS_ORIGIN` | `http://localhost:5173` | 允许跨域访问的前端来源 |

示例：

```bash
cd backend
PORT=9090 DB_PATH=/tmp/xtree.db UPLOAD_DIR=/tmp/uploads CORS_ORIGIN=http://localhost:5173 go run ./cmd/server
```

## 测试命令

后端：

```bash
cd backend && go test ./...
```

前端：

```bash
cd frontend
npm test        # Vitest 单元测试
npm run build   # TypeScript 类型检查与生产构建
npm run lint    # oxlint 代码检查
```

## 默认数据位置

- 数据库：`backend/data/xtree.db`（SQLite，采用 WAL 模式，运行时可能同时生成 `-wal` / `-shm` 文件）
- 头像上传目录：`backend/uploads/`，上传后通过 `/uploads/<文件名>` 访问

以上目录已写入 `.gitignore`；删除数据库文件并重启后端即可重置全部画布与数据（已上传的头像文件不会自动删除）；旧库文件在重启时自动迁移，无需手工执行 SQL。

## API 概览

所有接口统一前缀为 `/api/v1`，使用 JSON 交互，响应结构为 `{ "code": 0, "message": "ok", "data": ... }`，业务错误使用非 0 `code` 与中文 `message`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/health` | 健康检查 |
| GET | `/api/v1/canvases` | 获取画布列表（按创建时间升序） |
| POST | `/api/v1/canvases` | 创建画布（名称去首尾空白后 1–50 字符） |
| PATCH | `/api/v1/canvases/:canvasId` | 重命名画布 |
| DELETE | `/api/v1/canvases/:canvasId` | 删除画布（级联删除其人物与关系；至少保留一个画布） |
| GET | `/api/v1/canvases/:canvasId/graph` | 获取该画布的整图数据（人物 + 关系） |
| POST | `/api/v1/canvases/:canvasId/persons` | 在该画布创建人物 |
| GET | `/api/v1/canvases/:canvasId/persons/:id` | 获取该画布的人物详情 |
| PUT | `/api/v1/canvases/:canvasId/persons/:id` | 更新该画布的人物基本信息 |
| PATCH | `/api/v1/canvases/:canvasId/persons/:id/position` | 更新该画布卡片坐标 |
| DELETE | `/api/v1/canvases/:canvasId/persons/:id` | 删除该画布的人物（级联删除关系） |
| POST | `/api/v1/canvases/:canvasId/relationships` | 在该画布创建关系（双方人物须属于同一画布） |
| GET | `/api/v1/canvases/:canvasId/relationships` | 获取该画布的关系列表 |
| PATCH | `/api/v1/canvases/:canvasId/relationships/:id` | 更新该画布的关系 |
| DELETE | `/api/v1/canvases/:canvasId/relationships/:id` | 删除该画布的关系 |

头像上传与静态资源保持全局，不归属画布：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/v1/uploads/avatar` | 上传头像（字段名 `file`），返回 `/uploads/<文件名>` |
| GET | `/uploads/<文件名>` | 访问已上传的头像文件 |

不存在或不属于指定画布的访问返回 404（画布不存在 / 人物不存在），跨画布关联人物返回 400「关联人物不存在」；旧版全局 `/api/v1/graph`、`/api/v1/persons`、`/api/v1/relationships` 路由已移除。
