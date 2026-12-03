# 技术讲解

本文按真实代码讲解 Finance Advanced Online 的实现思路，便于演示与维护。所有路径均相对于 `generated/finance/advanced-online/`。

## 1. 技术栈与职责

```text
Android App（Capacitor WebView）
  Vue 3 + TypeScript + Vite + Pinia + Vue Router + Vant 4
  Dexie(IndexedDB) = 只读缓存
        │ HTTPS REST /api/v1（JSON，camelCase）
        ▼
FastAPI（Python）
  api → services → repositories
        │ SQLAlchemy 2
        ▼
PostgreSQL 16（唯一权威数据源）
```

| 技术 | 作用 |
|---|---|
| Vue 3 + `<script setup>` | 页面与组件，Composition API |
| TypeScript | 前后端共享的数据结构定义（`src/types/index.ts`） |
| Vite | 开发服务器与生产构建 |
| Capacitor 7 | 把 Web 产物装入 Android WebView，提供 Preferences 等原生能力 |
| Pinia | 认证、财务数据、分析、同步状态四个 Store |
| Vue Router | Hash 路由与登录守卫 |
| Vant 4 | 表单、列表、弹窗、Toast、日历等 UI |
| Dexie | 按账号隔离的本地缓存，断网只读 |
| FastAPI | REST API、参数校验、OpenAPI 文档、异常统一处理 |
| SQLAlchemy 2 | ORM 与事务 |
| Pydantic v2 | 请求 / 响应模型与校验 |
| Alembic | 数据库结构迁移 |
| PostgreSQL | 事务、约束、索引与多用户数据 |

## 2. 前端结构

```text
src/
├── services/api/       # config / client / auth / finance —— 唯一网络出口
├── database/           # Dexie 缓存（按账号建库）
├── stores/             # auth / finance / analytics / sync
├── views/              # 12 个页面
├── components/         # LedgerRow、SyncBanner、AppHeader 等
├── layouts/            # DefaultLayout（标题栏 + Tabbar + 同步横幅）
├── router/             # 路由与登录守卫
├── types/              # 全部实体类型（id 均为 string）
└── utils/              # 金额、日期、日志、本地偏好
```

关键约定：

- 页面不直接 `fetch`，统一走 `src/services/api/client.ts`。
- 页面不直接操作 IndexedDB，统一走 `src/database/index.ts`。
- 页面不直接改 Store 内部数组，写操作必须调用 Store action。

### 2.1 应用启动顺序

1. `main.ts` 挂载 Vue、Pinia、Router、Vant。
2. 路由守卫调用 `useAuthStore().bootstrap()`。
3. `bootstrap()` 从 Capacitor Preferences 读取 `finance-online:session`，有会话则：
   - 打开该用户的 Dexie 库；
   - 调用 `GET /users/me` 校验令牌；
   - 401 → 清空会话回登录页；网络错误 → 保留登录态，允许只读缓存。
4. 进入页面后 `useFinanceStore().initialize()` 从云端拉取全量数据：
   - 成功：覆盖 Store 与 Dexie 缓存，`fromCache=false`；
   - 失败：读取 Dexie 缓存，`fromCache=true` 并提示原因；
   - 离线：直接读缓存并显示「当前无网络」横幅。

## 3. 网络层与错误处理

`src/services/api/client.ts` 的 `apiRequest<T>`：

1. 若 `VITE_API_BASE_URL` 为空，抛出 `missing_api_base`，提示构建时配置地址（不会回退到虚构地址）。
2. 自动附带 `Authorization: Bearer <accessToken>`。
3. 15 秒超时（`AbortController`），超时与断网分别给出中文提示。
4. 401 时通过认证桥接调用 Refresh Token 刷新，成功后**重试一次**原请求；仍 401 则清理会话。
5. 非 2xx 统一解析 `{"error":{"code","message"}}`，转换为 `ApiError(status, code)`；204 返回 `undefined`。

`configureAuthBridge` 由 `auth` Store 注入，避免网络层反向依赖 Store。

## 4. 认证流程

### 4.1 注册

```text
前端 RegisterView
  → POST /api/v1/auth/register {email, password, displayName}
  → auth_service.register()
      ├─ 邮箱小写归一化，重复则 409
      ├─ Argon2id 哈希密码
      ├─ 创建 users 记录
      ├─ seed_defaults()：2 个默认账户 + 11 个默认分类
      └─ 签发 Access + Refresh，写入 refresh_tokens
  → 返回 TokenPair + user
前端 applySession()：保存令牌 → 打开该账号缓存库 → 跳转首页
```

### 4.2 登录

- 查询邮箱（小写）→ `verify_password` Argon2id 校验。
- 账号不存在与密码错误返回同一错误码 `invalid_credentials`，防止账号枚举。
- 登录接口按 `IP + 邮箱` 限流（`SlidingWindowRateLimiter`）。

### 4.3 Token 工作原理

| 令牌 | 形式 | 存储 | 有效期 | 失效方式 |
|---|---|---|---|---|
| Access Token | JWT HS256（`sub/type/iat/exp/jti`） | 前端内存 + Preferences | 30 分钟 | 到期 |
| Refresh Token | 随机不透明字符串 | 数据库存 SHA-256 摘要 | 30 天 | 轮换、退出、改密、重放触发全量作废 |

- 每个受保护接口由 `get_current_user` 校验 JWT 签名、过期与 `type=access`，再从数据库加载用户。
- 刷新时旧 Refresh Token 写入 `revoked_at` 与 `replaced_by`，新令牌入库；旧令牌再次出现即判定重放，作废该用户全部刷新令牌。

## 5. 数据模型与账务逻辑

### 5.1 表结构

```text
users ─┬─ refresh_tokens
       ├─ accounts ──┬─ transactions ── categories
       │             └─ transfers(from_account_id / to_account_id)
       ├─ categories
       ├─ budgets(category_id 可空 = 总预算)
       └─ recurring_rules ── recurring_executions(rule_id, period 唯一)
```

所有业务表都有 `user_id`；金额字段为整数分（`*_cents`）；日期为 `YYYY-MM-DD` 字符串，月份为 `YYYY-MM`。

### 5.2 账单（transactions）

- `type`：`income` / `expense`；`amount_cents` 恒为正数，方向由 `type` 决定；金额列统一为 `BIGINT`，可覆盖业务上限 1,000,000,000,000 分。
- 创建 / 修改时服务端校验：账户属于当前用户、分类属于当前用户、分类类型与账单类型一致。
- 删除直接物理删除；统计与余额均实时从账单聚合，不存在冗余余额字段，因此修改 / 删除后不会出现余额不一致。

### 5.3 账户与转账

账户余额不落库，按需计算（前端 `services/accounts.ts`、后端分析服务同理）：

```text
余额 = 初始余额 + 收入 − 支出 + 转入 − 转出
```

转账是独立表 `transfers`，**不写入 transactions**，因此不会污染收入 / 支出统计。创建与修改转账时校验：

- 转出、转入账户都属于当前用户；
- 两者不能相同；
- 金额 > 0。

删除账户前统计其关联账单与转账，存在关联时返回 409 并给出数量，避免悬空引用。

### 5.4 预算

- `budgets` 由两个 PostgreSQL 部分唯一索引保证唯一：分类预算 `(user_id, month, category_id) WHERE category_id IS NOT NULL`，总预算 `(user_id, month) WHERE category_id IS NULL`；`category_id IS NULL` 表示当月总预算。并发插入触发约束冲突时，服务层回滚并改为更新已有记录，不返回 500。
- `PUT /budgets` 为 upsert：同范围已存在则更新金额，否则新建。
- 使用额来自当月支出账单；分类预算只允许绑定支出分类。
- 进度 = 已用 / 预算，`remaining = amount - used`，`overspent = used > amount`。

### 5.5 周期账单幂等

`recurring_service.run_due()`：

1. 对每条启用的规则，从 `last_applied_month + 1`（或 `start_month`）枚举到当前月。
2. 读取 `recurring_executions` 中已执行月份集合，跳过已生成月份。
3. 当月若未到 `day_of_month`，不提前生成。
4. 每个月份在 `db.begin_nested()`（SAVEPOINT）中插入账单 + 执行记录；`UNIQUE(rule_id, period)` 冲突时捕获 `IntegrityError` 跳过。
5. 更新 `last_applied_month` 并提交。

因此重复进入首页、重复调用 `POST /recurring/run`、两端并发调用都不会重复生成。

### 5.6 财务分析

`analytics_service.overview()` 全部使用 SQL 聚合：

- 月度收支：按 `type` 分组求和；
- 趋势：`substr(date,1,7)` 分组，缺失月份补 0；
- 支出分类占比：按分类求和后计算百分比；
- 账户余额：初始余额 + 各账户收支 + 转入转出；
- 总资产：全部账户余额之和；
- 预算进度：复用 `budget_service`。

`YYYY-MM` 字符串字典序即时间序，同一套 SQL 兼容 PostgreSQL 与 SQLite。

### 5.7 备份与恢复

- 导出：`GET /backup/export` 返回 `version: 1` 的完整快照，只包含当前用户数据。
- 导入：`POST /backup/import`
  1. 全量校验：版本、ID 唯一、账户 / 分类 / 账单 / 转账 / 预算引用关系、类型与金额；
  2. 任一项失败整体拒绝，**不修改现有数据**；
  3. 校验通过后在单事务内删除当前用户旧数据并按映射重建（ID 重新生成，引用同步映射）；
  4. 失败回滚。
- 前端导入前展示账户 / 账单 / 转账 / 预算数量并要求二次确认。

## 6. 多设备同步

首版不做 WebSocket，采用「请求即同步」：

```text
设备 A 写入 → POST/PATCH/DELETE 到服务器 → 成功后 refreshFromServer()
设备 B 打开/刷新 → GET 全量数据 → 覆盖本地 Store 与 Dexie
```

- 所有写操作先请求服务器，成功后才刷新本地；失败直接抛出并提示，不写入本地。
- `SyncBanner` 显示在线 / 离线 / 同步中状态，设置页提供「立即同步」。
- 不同账号使用不同 Dexie 库（`finance-online-<userId>`），退出登录删除该库，避免串号。

## 7. 权限控制

- 服务端唯一身份来源是 JWT 的 `sub`，请求体中的 `userId` 不被信任。
- 仓储层所有查询函数都要求传入 `user_id`，例如 `ledger_repo.get_account(db, user_id, account_id)`。
- 访问他人资源统一返回 404，避免暴露资源是否存在。
- 前端路由守卫只是体验层，真正的权限判断全部在服务端。

## 8. 后端代码结构

```text
backend/app/
├── main.py            # FastAPI 实例、CORS、异常兜底、健康检查、开发环境建表
├── api/
│   ├── deps.py        # Bearer 认证、get_current_user、client_key
│   └── v1/
│       ├── router.py  # 汇总 10 组路由
│       └── endpoints/ # auth/users/accounts/categories/transactions/transfers/budgets/recurring/analytics/backup
├── core/              # config、security、errors、ratelimit
├── db/                # engine、Session、Base、时间工具
├── models/            # SQLAlchemy 模型与索引
├── schemas/           # Pydantic 模型（camelCase alias）
├── repositories/      # 只做数据访问，全部带 user_id
└── services/          # 业务规则：认证、账务、预算、周期、分析、备份
```

分层原则：endpoint 只做参数接收与返回；业务规则集中在 service；SQL 集中在 repository，便于测试与复用。

### 8.1 统一错误

`app/core/errors.py` 定义 `AppError(status, code, message)`，并提供 `register_exception_handlers` 把 `AppError`、Pydantic 校验错误、`HTTPException` 统一转换为：

```json
{"error": {"code": "not_found", "message": "资源不存在"}}
```

`main.py` 的 HTTP 中间件兜底未捕获异常，返回 500 且不泄露堆栈；中间件注册在 CORS 之前，保证异常响应也有 CORS 头。

### 8.2 字段命名

Pydantic 使用 `alias_generator=to_camel`，Python 内部 `snake_case`，对外 JSON 全部 `camelCase`，与前端 TypeScript 类型一致。查询参数同样使用 camelCase 别名（`accountId`、`categoryId`、`dateFrom`、`dateTo`、`pageSize`）。

## 9. 数据库迁移

- `alembic/versions/0001_initial.py` 创建全部表、索引、唯一约束与 CHECK。
- `0002_bigint_amounts.py` 将 5 个金额字段从 `INTEGER` 改为 `BIGINT`（SQLite 上按设计跳过，因为其 INTEGER 本身就是 64 位）。
- `0003_budget_unique_indexes.py` 创建分类预算与总预算两个部分唯一索引。
- `alembic/env.py` 从 `app.core.config.settings.database_url` 读取连接，并导入全部模型。
- 开发 / 测试环境由 `lifespan` 执行 `Base.metadata.create_all` 兜底；**生产不自动建表**，由容器启动命令 `alembic upgrade head` 完成。
- 修改模型后：`alembic revision --autogenerate -m "..."`，并用 `alembic check` 确认无遗漏。

## 10. Android APK 云端构建

`.github/workflows/build-android.yml`：

1. `workflow_dispatch` 选择目录（含 `generated/finance/advanced-online`）与构建类型。
2. 运行时白名单校验目录，其他路径直接失败。
3. 联网版专有步骤：
   - 校验仓库变量 `VITE_API_BASE_URL`：缺失失败，Release 非 HTTPS 失败；
   - Python 3.12 安装依赖并运行后端 Pytest；
   - `npm ci` → `type-check` → `lint` → `test` → `build`（注入 `VITE_API_BASE_URL`）。
4. `npx cap sync android` 把 `dist/` 同步进 Android 工程。
5. Release 校验 4 个签名 Secrets，生成 `keystore.properties` 后 `assembleRelease`；Debug 直接 `assembleDebug`。
6. 校验 APK 存在；Release 用 `apksigner verify` 验签。
7. 上传 APK 与构建日志 Artifact，并写入 Job Summary。

APK 中不包含数据库密码、JWT 密钥或任何服务端秘密；唯一注入的是公开的 API 地址。

## 11. 与单机版的差异

| 维度 | Finance Advanced（单机） | Finance Advanced Online |
|---|---|---|
| 数据源 | IndexedDB 为权威 | PostgreSQL 为权威，IndexedDB 仅缓存 |
| 账号 | 无 | 注册 / 登录 / 令牌 / 多用户隔离 |
| 写入 | 本地事务 | 先服务端成功，再刷新缓存 |
| 同步 | 不需要 | 重新请求 API 实现多设备同步 |
| 分析 | 前端计算 | 服务端 SQL 聚合 |
| 备份 | 本地 JSON | 服务端导出 / 导入 + 本机 5 份快照 |
| 构建 | 单机目录 | 额外校验 API 地址并运行后端测试 |
