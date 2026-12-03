# 架构设计

## 1. 总体架构

```text
┌────────────────────────────────────────────┐
│ Android App（Capacitor WebView）           │
│  Vue 3 + TypeScript + Vite + Pinia         │
│  Vue Router（Hash）+ Vant 4 + Dexie 缓存    │
└───────────────┬────────────────────────────┘
                │ HTTPS REST（Bearer Access Token）
                ▼
┌────────────────────────────────────────────┐
│ FastAPI                                    │
│  api/v1/endpoints  →  services  →  repositories │
│  core：配置 / 安全 / 错误 / 限流            │
└───────────────┬────────────────────────────┘
                │ SQLAlchemy 2.0（同步会话）
                ▼
┌────────────────────────────────────────────┐
│ PostgreSQL 16（Docker Compose）             │
│  Alembic 管理结构演进                       │
└────────────────────────────────────────────┘
```

- PostgreSQL 是唯一的业务数据权威来源。
- 前端 IndexedDB 只作为「最近一次同步数据」的缓存与离线只读展示。
- 前端不包含任何数据库凭据、JWT 密钥或服务器内部逻辑。

## 2. 前端结构

```text
src/
├── components/        # AppHeader、LedgerRow、图表、SyncBanner
├── constants/         # 账户类型、颜色、图标选项
├── database/          # Dexie 缓存层（按账号隔离）
├── layouts/           # DefaultLayout（安全区 + 底部 Tabbar）
├── router/            # 路由与登录守卫
├── services/
│   ├── api/           # HTTP 客户端与各资源接口（config/client/auth/finance）
│   ├── accounts.ts    # 余额计算（纯函数）
│   ├── budgets.ts     # 预算进度计算（纯函数）
│   ├── ledger.ts      # 账单合并 / 筛选 / 排序（纯函数）
│   ├── snapshot.ts    # 备份快照解析与校验
│   ├── statistics.ts  # 首页与账单页的本地聚合（纯函数）
│   └── backup.ts      # 本机备份存取（按账号隔离）
├── stores/            # auth / finance / analytics / sync
├── styles/            # 设计变量与全局样式
├── types/             # TypeScript 类型（金额单位、实体、API 返回）
├── utils/             # 金额、日期、格式化、存储、日志
└── views/             # 12 个页面
```

### 2.1 状态职责

| Store | 职责 |
|---|---|
| `auth` | 登录 / 注册 / 退出 / 恢复登录 / 刷新令牌 / 资料与密码 |
| `finance` | 业务数据（账户、分类、账单、转账、预算、周期规则）与全部写操作 |
| `analytics` | 服务端聚合的分析结果，按月份与账户筛选 |
| `sync` | 网络状态、同步中状态、最近同步时间 |

### 2.2 数据流

```text
页面 → Store action → API（HTTPS）→ 服务器事务 → 成功
                                   → Store.refreshFromServer()
                                   → 覆盖 Dexie 缓存 → 页面渲染
失败 → ApiError（中文 message）→ 页面 Toast / 表单错误，不修改本地状态
```

## 3. 后端结构

```text
backend/app/
├── api/
│   ├── deps.py                 # Bearer 认证、当前用户、限流键
│   └── v1/
│       ├── router.py           # 路由汇总，统一前缀 /api/v1
│       └── endpoints/          # auth/users/accounts/categories/transactions/
│                               # transfers/budgets/recurring/analytics/backup
├── core/
│   ├── config.py               # pydantic-settings，全部来自环境变量
│   ├── errors.py               # AppError + 统一错误响应
│   ├── security.py             # Argon2id、JWT、刷新令牌摘要
│   └── ratelimit.py            # 进程内滑动窗口限流
├── db/                         # 引擎、会话、声明基类
├── models/                     # SQLAlchemy 2.0 映射
├── schemas/                    # Pydantic v2（camelCase 别名）
├── repositories/               # 数据访问（查询均带 user_id）
├── services/                   # 业务规则（认证、账本、预算、周期、分析、备份）
└── main.py                     # 应用装配、CORS、异常兜底、健康检查
```

分层约束：

- `endpoints` 只做参数解析、依赖注入与响应模型声明，不写 SQL。
- `services` 承载业务规则（归属校验、关联冲突、事务、幂等、统计）。
- `repositories` 封装查询，所有查询强制附带 `user_id`。
- `models` 不感知 HTTP；`schemas` 不感知数据库。

## 4. 认证与令牌流程

```text
注册/登录
  └─ 校验 → Argon2id 校验密码 → 签发 Access JWT（30 分钟）
       + 随机 Refresh Token（30 天，仅存 SHA-256 摘要）

业务请求
  └─ Authorization: Bearer <access>
       401 token_expired → 前端调用 /auth/refresh
         ├─ 成功：轮换 Refresh（旧的立即作废）→ 重试原请求
         └─ 失败：清空本地登录态 → 跳转登录页

检测到已作废的 Refresh Token 再次使用
  └─ 判定为泄露重放 → 作废该用户全部 Refresh Token
```

前端令牌保存在 Capacitor Preferences（应用私有存储），并集中由 `auth` Store 管理；
HTTP 客户端通过「认证桥接」读取令牌与触发刷新，避免循环依赖。

## 5. 缓存与离线策略

- 缓存库名：`finance-online-<userId>`，不同账号物理隔离。
- 缓存表：与业务实体一一对应，另含 `meta`（`lastSyncedAt`）。
- 刷新时在单个 Dexie 事务中清空并写入全量数据，避免读到半套数据。
- 断网启动：读取缓存并标记 `fromCache = true`，顶部横幅提示同步时间。
- 退出登录：作废服务端 Refresh Token → 清空 Preferences 会话 → 清空并删除该账号缓存库。
- 写入失败（离线、超时、5xx、409）一律抛出错误，不写入缓存、不更新界面。

## 6. 错误处理

统一响应结构（失败）：

```json
{"error": {"code": "conflict", "message": "该账户关联 2 条账单、0 条转账，请先处理这些记录"}}
```

- 业务异常 `AppError(status, code, message)`。
- 参数校验失败由 FastAPI 400/422 处理并归一化为同一结构。
- 未捕获异常由中间件兜底返回 500 与通用文案，堆栈只写入服务器日志。
- 前端 `ApiError` 携带 `status` 与 `code`，页面直接展示服务端中文提示。

## 7. 多设备同步

首版采用「请求时同步」：

1. App 启动 / 进入页面调用 `initialize()`，从服务器拉取全量数据并覆盖缓存。
2. 任一写操作成功后立即重新拉取，保证同一客户端看到服务器最新状态。
3. 第二台设备下一次进入页面或点击同步横幅「刷新」即可看到最新数据（实测验证）。
4. 周期账单补生成在每次加载首页时触发，服务端幂等，重复请求不会重复记账。

不实现 WebSocket 实时推送，也不实现离线编辑与冲突合并。

## 8. 关键技术决策

| 决策 | 原因 |
|---|---|
| 刷新令牌使用不透明随机串 + 摘要存储 | 可即时作废、轮换与重放检测，避免长寿命 JWT 无法撤销 |
| 业务接口用同步 SQLAlchemy 会话 | 个人财务请求量小，事务边界清晰，测试简单 |
| 金额全部整数分 | 避免浮点误差，前后端口径一致 |
| 转账独立表 | 避免把转账错误计入收入 / 支出 |
| 周期执行表唯一约束 | 从数据库层保证幂等，配合 SAVEPOINT 处理并发 |
| 分析接口服务端聚合 | 统一统计口径，减少前端重复计算与大数据量拉取 |
| 缓存按账号分库 | 同一设备多账号切换时不串数据，退出即删除 |
| 测试使用 SQLite 内存库 | CI 与本地零依赖执行；生产强制 PostgreSQL |

## 9. 部署拓扑

```text
Internet ──HTTPS──▶ Nginx（TLS 终止 / 反代）
                      │
                      ▼
                   api 容器（uvicorn，alembic upgrade head 后启动）
                      │
                      ▼
                   db 容器（PostgreSQL 16，数据卷持久化）
```

Android APK 通过 GitHub Actions 云端构建，构建时注入 `VITE_API_BASE_URL`，
Release 强制要求 HTTPS 地址。仓库不包含任何真实域名、密钥或证书。
