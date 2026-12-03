# 云账本 · Finance Advanced Online

联网版个人财务管理 Android 应用：注册登录、云端账本、多设备同步。

- 应用名：`云账本`
- 包名：`com.apkfactory.finance.online`
- 架构：Vue 3 + Capacitor 7（Android） → HTTPS REST `/api/v1` → FastAPI → PostgreSQL 16
- 产品定位：在 Finance Advanced 单机版基础上增加账号体系与云端数据，业务功能保持一致

## 1. 功能清单

| 模块 | 能力 |
|---|---|
| 账号 | 注册、登录、退出、资料修改、修改密码、登录状态恢复、过期处理 |
| 令牌 | Access JWT（30 分钟）+ Refresh Token（30 天，轮换 + 重放检测） |
| 账户 | 新增 / 修改 / 删除、余额计算、关联保护（有账单时禁止删除） |
| 分类 | 默认 11 个分类、自定义分类、收支类型、引用保护 |
| 账单 | 新增 / 编辑 / 删除 / 详情、月份 / 类型 / 账户 / 分类 / 关键词 / 日期筛选、排序、分页 |
| 转账 | 账户间转账、编辑、删除，不计入收支统计 |
| 预算 | 月度总预算、分类预算、进度 / 剩余 / 超支提示 |
| 周期账单 | 周期规则 CRUD、启停、到期补生成，服务端保证幂等 |
| 分析 | 月度趋势、分类占比、账户余额、总资产、预算使用，全部由服务端聚合 |
| 备份 | 服务端 JSON 导出 / 导入（校验 + 二次确认 + 事务回滚）、本机最近 5 份快照 |
| 联网状态 | 在线 / 离线 / 同步中横幅、失败提示、断网只读缓存 |

## 2. 目录结构

```text
advanced-online/
├── src/                    # Vue 3 前端
│   ├── services/api/       # 统一 HTTP 客户端与各业务 API
│   ├── database/           # Dexie 缓存（按账号隔离）
│   ├── stores/             # auth / finance / analytics / sync
│   ├── views/              # 12 个页面
│   ├── components/         # 通用组件
│   ├── layouts/ router/ types/ utils/
├── android/                # Capacitor Android 工程
├── backend/                # FastAPI 后端
│   ├── app/{api,core,db,models,schemas,repositories,services}
│   ├── alembic/            # 数据库迁移（0001_initial）
│   ├── tests/              # Pytest（51 个本地用例 + 11 个 PostgreSQL 专属用例）
│   ├── Dockerfile
│   └── requirements.txt
├── deploy/                 # docker-compose + nginx + .env.example
├── docs/                   # 需求 / 架构 / 数据库 / API / 页面 / 部署 / 安全 / 测试 / 技术讲解
├── tests/                  # 前端 Vitest 与 Playwright
├── capacitor.config.ts
├── .env.example
└── README.md
```

## 3. 本地启动

### 3.1 后端

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # 修改 DATABASE_URL / JWT_SECRET_KEY
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

- Swagger：<http://127.0.0.1:8000/docs>
- 健康检查：`/health`、`/health/db`
- 未配置 PostgreSQL 时默认使用 SQLite（仅开发）；生产强制 PostgreSQL。

### 3.2 前端

```bash
npm ci
cp .env.example .env.local    # VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1
npm run dev
```

### 3.3 同步到 Android 工程

```bash
npm run build
npx cap sync android
```

本机不需要 Android SDK；APK 由 GitHub Actions 云端构建。

## 4. 环境变量

| 变量 | 位置 | 说明 |
|---|---|---|
| `VITE_API_BASE_URL` | 前端 `.env.local` / GitHub Actions 变量 | 必须包含 `/api/v1`；Release 必须 HTTPS |
| `DATABASE_URL` | `backend/.env` / 部署环境 | 生产为 `postgresql+psycopg://...` |
| `JWT_SECRET_KEY` | `backend/.env` / 部署环境 | 生产至少 32 字符 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | 后端 | 默认 30 |
| `REFRESH_TOKEN_EXPIRE_DAYS` | 后端 | 默认 30 |
| `AUTH_RATE_LIMIT_ATTEMPTS` / `_WINDOW_SECONDS` | 后端 | 默认 10 次 / 300 秒 |
| `CORS_ORIGINS` | 后端 | JSON 数组，原生 App 不需要 |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | `deploy/.env` | 数据库凭据 |

仓库不包含任何真实密钥；`.env`、证书、keystore 均已被 `.gitignore` 排除。

## 5. 测试

```bash
# 前端
npm run type-check && npm run lint && npm run test && npm run build

# 后端
cd backend && python -m pytest
```

本次实际结果：

- 前端：type-check 通过，lint 0 warning，**75 个用例 / 11 个文件全部通过**，Vite 构建成功。
- 后端：**51 passed, 11 skipped**（SQLite 本地；11 个 PostgreSQL 专属用例需设置 `TEST_DATABASE_URL`）。
- 迁移：`alembic check` 无差异。
- 浏览器人工验证：注册、记账、退出重登数据保留、第二账号不可见第一账号数据、周期账单重复调用不重复生成。

详见 [`docs/test-report.md`](docs/test-report.md)。

## 6. 后端部署

```bash
cd deploy
cp .env.example .env       # 填写数据库密码、JWT_SECRET_KEY、DOMAIN
mkdir -p nginx/certs       # 放入 fullchain.pem / privkey.pem
docker compose up -d --build
curl -fsS https://<domain>/health
```

`api` 容器启动时自动执行 `alembic upgrade head`。完整步骤（证书、备份、排错）见 [`docs/deployment.md`](docs/deployment.md) 与 [`deploy/README.md`](deploy/README.md)。

> 本次未部署到任何公网服务器，仓库中不包含真实域名或服务器地址。

## 7. GitHub Actions 构建 APK

工作流：`.github/workflows/build-android.yml`

1. 仓库 Variables 配置 `VITE_API_BASE_URL`（Release 必须 HTTPS）。
2. Actions → Run workflow：
   - `app_dir` = `generated/finance/advanced-online`
   - `build_type` = `debug` / `release`
3. 流水线会校验 API 地址、运行后端 Pytest、前端检查与构建、`cap sync`、Gradle 构建、APK 校验与上传。
4. Release 需要 4 个签名 Secrets：`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`。

> 本次未在 GitHub 上实际触发构建，也未执行本地 Gradle；APK 产物以下一次真实 CI 运行为准。

## 8. 文档

| 文档 | 内容 |
|---|---|
| [requirements.md](docs/requirements.md) | 产品范围、类型与档位识别、验收条件 |
| [architecture.md](docs/architecture.md) | 前后端分离架构、分层、数据流 |
| [database-design.md](docs/database-design.md) | 表结构、字段、索引、约束 |
| [api-documentation.md](docs/api-documentation.md) | 全部 REST 接口与错误码 |
| [pages.md](docs/pages.md) | 12 个页面、路由、交互与异常状态 |
| [deployment.md](docs/deployment.md) | 环境变量、Docker、HTTPS、CI、备份 |
| [security.md](docs/security.md) | 密码、令牌、限流、越权防护、已知限制 |
| [test-report.md](docs/test-report.md) | 真实测试结果与未覆盖项 |
| [technical-guide.md](docs/technical-guide.md) | 按代码讲解技术实现 |

## 9. 已知限制

- 联网优先，不做离线编辑与冲突合并；断网仅可查看最近一次缓存。
- 限流为进程内实现，多实例部署需替换为 Redis。
- 令牌保存在 Capacitor Preferences（应用私有存储），未接入 Android Keystore 级加密。
- 未实现邮箱验证、找回密码、账号注销。
- 未在真实 Android 设备、PostgreSQL 容器、GitHub Actions 上完成端到端验证；相关结论以实际运行记录为准。PostgreSQL 16 集成测试工作流见 `.github/workflows/test-finance-online-postgres.yml`，本轮尚未在 GitHub 触发。
