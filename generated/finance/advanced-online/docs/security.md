# 安全设计

本文描述的是**代码中已实现**的安全措施，以及明确的已知限制。凡未实现的加固项均列在第 8 节，不会当作已完成。

## 1. 威胁模型与边界

- 客户端（Android APK）完全不可信：所有业务规则、归属校验、金额校验必须在服务端重复执行。
- 服务端信任的是 `Authorization: Bearer <access_token>` 解析出的用户身份，**不信任**请求体或查询参数中的 `userId`。
- 数据库、JWT 密钥、Refresh Token 摘要等只存在于服务端与部署环境，不进入前端源码或 APK。
- APK 中唯一与后端相关的配置是 `VITE_API_BASE_URL`（公开地址，非密钥）。

## 2. 密码安全

| 项目 | 实现 |
|---|---|
| 哈希算法 | Argon2id（`argon2-cffi` 的 `PasswordHasher` 默认参数） |
| 明文存储 | 不存在，`users.password_hash` 只保存哈希 |
| 密码强度 | 8–128 位，必须同时包含字母与数字（Pydantic 校验） |
| 校验时机 | 登录、修改密码 |
| 日志 | 任何日志均不打印密码、哈希或令牌 |

`backend/app/core/security.py` 中的 `hash_password` / `verify_password` 是唯一的密码处理入口。

## 3. 令牌机制

### 3.1 Access Token

- 类型：JWT，算法 HS256，密钥来自环境变量 `JWT_SECRET_KEY`。
- 载荷：`sub`（用户 ID）、`type=access`、`iat`、`exp`、`jti`。
- 有效期：默认 30 分钟（`ACCESS_TOKEN_EXPIRE_MINUTES`）。
- 校验：`app/api/deps.py::get_current_user` 校验签名、过期时间与 `type`，并从数据库加载用户。
- 过期返回 401 `token_expired`，前端自动尝试刷新。

### 3.2 Refresh Token

- 类型：`secrets.token_urlsafe(48)` 生成的不透明随机字符串，**不是 JWT**。
- 存储：数据库只保存 SHA-256 摘要（`refresh_tokens.token_hash`），泄露数据库也无法直接使用。
- 有效期：默认 30 天（`REFRESH_TOKEN_EXPIRE_DAYS`）。
- 轮换：每次 `POST /auth/refresh` 签发新令牌，旧令牌立即写入 `revoked_at` 并记录 `replaced_by`。
- 重放检测：已作废令牌再次被使用时返回 401 `refresh_token_reused`，并**作废该用户全部刷新令牌**，强制所有设备重新登录。
- 退出登录：`POST /auth/logout` 作废对应令牌，幂等。
- 修改密码：作废该用户全部刷新令牌。

### 3.3 前端令牌存储

- Android 上通过 `@capacitor/preferences` 保存会话（应用私有存储），不写入 LocalStorage / IndexedDB / 源码。
- 退出登录时删除会话键并关闭、删除该账号的 IndexedDB 缓存库。
- 前端不持久化密码。

## 4. 认证接口限流

- 实现：`app/core/ratelimit.py` 的进程内滑动窗口计数器。
- 策略：默认 300 秒内 10 次，按以下键计数：
  - `register:<client_ip>`
  - `login:<client_ip>:<email>`
  - `refresh:<client_ip>`
- 超限返回 429 `rate_limited`，错误信息不泄露账号是否存在。
- 客户端 IP 优先取 `X-Forwarded-For` 首个地址（部署时必须由 Nginx 写入，且 API 不应直接暴露公网）。

## 5. 用户数据隔离与越权防护（IDOR）

- 所有业务表都有 `user_id` 外键，并在 `(user_id, ...)` 上建立索引。
- 仓储层（`app/repositories/*`）的每个查询都强制带 `user_id` 条件，例如：
  - `get_account(db, user_id, account_id)`
  - `query_transactions(db, user_id, filters)`
- 访问不属于当前用户的资源统一返回 **404 not_found**，不区分「不存在」与「无权限」，避免通过状态码探测他人数据。
- 创建 / 修改账单时校验：
  - 账户属于当前用户；
  - 分类属于当前用户且类型与账单类型一致；
  - 转账的两个账户都属于当前用户且不相同。
- 跨用户隔离由 `backend/tests/test_isolation.py` 覆盖：读取、修改、删除、导出、导入、统计均验证用户 B 无法操作用户 A 的数据。

## 6. 输入校验与错误处理

- 所有请求体、查询参数通过 Pydantic 模型校验（金额为正整数分、日期 `YYYY-MM-DD`、月份 `YYYY-MM`、颜色 `#RRGGBB`、字符串长度上限）。
- 密码、邮箱使用 `EmailStr` 与自定义校验。
- 统一错误结构：

```json
{"error": {"code": "validation_error", "message": "请求参数不合法"}}
```

- 未捕获异常由 `catch_unhandled_exceptions` 中间件兜底，返回 500 `internal_error`，**不返回堆栈、SQL 或文件路径**；完整堆栈只写入服务端日志。
- 该中间件注册在 CORS 之前，保证异常响应仍带 CORS 头。

## 7. 传输、CORS 与配置

| 项目 | 实现 |
|---|---|
| HTTPS | 生产由 Nginx 终止 TLS（见 `deploy/nginx/conf.d/finance.conf`），并启用 HSTS |
| CORS | 默认 `CORS_ORIGINS=[]` 不放开；原生 App 不走 CORS，仅 Web 调试时按需配置白名单 |
| 密钥管理 | `JWT_SECRET_KEY`、`DATABASE_URL` 通过环境变量 / `deploy/.env` 注入，`.env` 已被 `.gitignore` 排除 |
| 生产校验 | `validate_production()`：production 下拒绝空值、默认开发密钥、包含 change-me / replace-with / example / placeholder 等占位值的密钥，并要求至少 32 字符；同时强制 PostgreSQL |
| 文档暴露 | production 下关闭 `/docs`、`/redoc`、`/openapi.json`；开发与测试环境保持开启 |
| 数据库凭据 | 只存在于 `deploy/.env` 与容器环境变量，前端与 APK 中不存在 |
| CI | 构建工作流使用临时测试密钥与 SQLite；PostgreSQL 工作流使用仅限 CI 的 `postgres:16` 服务容器账号，不涉及真实凭据 |
| 日志 | 不记录密码、令牌、请求体中的敏感字段；异常日志只记录方法与路径 |

## 8. 密钥与生产配置

- 生产环境 `JWT_SECRET_KEY` 必须显式提供，代码中的开发默认值会被拒绝。
- 空字符串、纯空白、长度不足 32 字符、以及包含 `change-me`、`replace-with`、`example`、`placeholder`、`your-secret`、`secret-key`、`dev-only` 的占位值全部拒绝启动。
- 推荐生成方式：`openssl rand -hex 32`（64 个十六进制字符）。
- 开发 / 测试环境不执行上述规则，方便本地直接运行；该分支与生产校验在 `app/core/config.py` 中明确分离。
- `deploy/.env.example` 与 `backend/.env.example` 只保留占位值，不含任何真实密钥。

## 9. 已知限制（未实现，需在生产加固时补齐）

1. **限流为进程内实现**：多实例 / 多容器部署时计数不共享，需要替换为 Redis 等集中式限流。
2. **Access Token 无法提前吊销**：改密或退出后，已签发的 Access Token 在剩余有效期内仍可用（最长 30 分钟），依赖短有效期控制风险。
3. **令牌存储未使用硬件密钥库**：使用 Capacitor Preferences（应用私有目录），未接入 Android Keystore / EncryptedSharedPreferences 级别的加密存储。
4. **未实现邮箱验证、找回密码、账号注销**：注册后邮箱即生效。
5. **`X-Forwarded-For` 信任**：后端信任该头，部署时必须只允许 Nginx 访问 API 端口；若 API 直接暴露公网，攻击者可伪造 IP 绕过限流。
6. **未实现审计日志与异常登录告警**。
7. **未做数据库字段级加密**：账单备注等业务数据以明文存储于 PostgreSQL，依赖数据库访问控制与磁盘加密。
8. **本地缓存未加密**：Dexie 缓存为离线只读副本，退出登录会删除；如需更强保护可接入加密存储插件。
9. **Docker Compose 为单机方案**：未包含数据库备份定时任务、监控与日志采集。
