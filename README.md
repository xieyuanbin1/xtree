# 人物关系图（xtree）

## 项目简介

一个基于**无限画布**的人物关系图 Web 应用，用于记录和梳理家族、人物之间的关系。用户可以在画布上自由摆放人物卡片，通过连线表达**配偶**（含结婚、离婚信息）与**父母子女**（生父母/养父母、父亲/母亲角色）两类关系，形成一张可长期维护、可拖拽排布的人物关系网。

一期为**单画布、单用户、无登录**设计；若部署到公网，任何访问者都可以编辑数据，请自行注意访问控制。

## 功能清单

- **无限画布**：任意方向平移、滚轮以指针为中心缩放（10%–400%）、点阵背景、适应画布、重置缩放、图例。
- **人物卡片**：纵向展示头像、姓名、性别 · 年龄；已故卡片置灰并显示享年；卡片可自由拖动，位置自动保存，拖动过程中连线实时跟随；拖动不会误触发点击。
- **人物管理**：工具栏「添加人物」或双击画布空白处创建；右侧详情抽屉查看、编辑、删除（二次确认并提示将一并删除的关联关系数量）；头像上传、更换、移除（JPG/PNG/WebP，≤ 2MB）。
- **三档日期精度**：支持 `YYYY`、`YYYY-MM`、`YYYY-MM-DD`，适用于出生、死亡、结婚、离婚日期；年龄按周岁计算，2 月 29 日生日在非闰年按 2 月 28 日计；精度不足或已故但死亡日期不详时年龄显示 `—`。
- **配偶关系**：正常显示实线，离异显示虚线；可填写、编辑结婚日期与离婚日期；填写离婚日期自动视为离异；取消离异时清空离婚日期；支持多段婚姻。
- **父母子女关系**：区分生父母 / 养父母与父亲 / 母亲角色（生父、生母、养父、养母）；双亲与多个子女使用共享横梁的联合连线结构；支持单亲、无配偶共同子女、不同配偶的子女、生父母与养父母并存等分组；生父母为实线联合连线，养父母为点线并在连线上标注「养」。
- **关系管理**：支持卡片连接点拖拽连线与详情抽屉「添加关系」两种入口；支持编辑、删除关系；可在画布上选中配偶连线后删除；删除或修改人物/关系后连线与家庭组自动重绘。
- **后端校验**：自关联、重复关系、配偶与亲子互斥、亲子关系环检测、父母角色唯一与数量上限、日期合法性与先后关系、性别枚举等校验，返回明确的中文错误信息。
- **数据持久化**：人物、关系、画布坐标持久化到 SQLite；头像文件保存到本地目录并通过静态资源访问；重启后数据完整保留。
- **异常处理**：空状态引导、加载失败重试、操作失败与保存失败的提示。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | React 19、TypeScript、Vite、React Flow（`@xyflow/react`）、Zustand、Vitest、oxlint |
| 后端 | Go 1.27、Gin、SQLite（`modernc.org/sqlite`）、`gin-contrib/cors` |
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
│   │   ├── store/                # Zustand 图数据状态
│   │   └── utils/                # 日期、家庭组、关系、头像工具
│   ├── vite.config.ts            # 开发代理 /api、/uploads → http://localhost:8080
│   └── package.json
├── docs/
│   ├── requirements.md           # 需求文档
│   └── superpowers/plans/        # 实施计划
└── README.md
```

## 本地启动步骤

前置要求：Go 1.27+；Node.js `^20.19.0` 或 `>=22.12.0`（Vite 8 要求）与 npm。

### 1. 启动后端

```bash
cd backend
go run ./cmd/server
```

默认监听 `http://localhost:8080`，首次启动会自动创建数据库目录与数据库文件；上传目录会在首次上传头像时自动创建。健康检查：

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

以上目录已写入 `.gitignore`；删除数据库文件并重启后端即可重置数据。

## API 概览

所有接口统一前缀为 `/api/v1`，使用 JSON 交互，响应结构为 `{ "code": 0, "message": "ok", "data": ... }`，业务错误使用非 0 `code` 与中文 `message`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/health` | 健康检查 |
| GET | `/api/v1/graph` | 获取整图数据（全部人物 + 全部关系） |
| POST | `/api/v1/persons` | 创建人物 |
| GET | `/api/v1/persons/:id` | 获取人物详情 |
| PUT | `/api/v1/persons/:id` | 更新人物基本信息 |
| PATCH | `/api/v1/persons/:id/position` | 更新卡片坐标 |
| DELETE | `/api/v1/persons/:id` | 删除人物（级联删除关系） |
| POST | `/api/v1/uploads/avatar` | 上传头像（字段名 `file`） |
| POST | `/api/v1/relationships` | 创建关系 |
| GET | `/api/v1/relationships` | 获取关系列表 |
| PATCH | `/api/v1/relationships/:id` | 更新关系 |
| DELETE | `/api/v1/relationships/:id` | 删除关系 |
