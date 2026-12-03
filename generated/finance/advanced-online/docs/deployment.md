# 部署指南

本项目为前后端分离架构：

- 前端：Vue 3 + Capacitor 7，打包为 Android APK（由 GitHub Actions 云端构建）。
- 后端：FastAPI（`backend/`），需要 PostgreSQL 16 与 HTTPS 反向代理。
- 部署编排：`deploy/docker-compose.yml`（db + api + nginx）。

> 仓库不包含任何真实域名、服务器地址、证书或数据库密码。下文中的 `finance.example.com` 与密码示例均需替换。

## 1. 目录与文件

```text
backend/
├── Dockerfile              # 非 root 运行，内置 HEALTHCHECK
├── requirements.txt
├── alembic.ini
├── alembic/                # 迁移脚本（0001_initial）
└── .env.example            # 后端环境变量示例

deploy/
├── docker-compose.yml      # postgres:16-alpine + api + nginx
├── .env.example            # 部署环境变量示例（复制为 .env）
├── nginx/conf.d/finance.conf
└── nginx/certs/            # 放 fullchain.pem / privkey.pem（.gitignore 已排除）
```

## 2. 环境变量

### 2.1 后端（`backend/.env` 或容器环境）

| 变量 | 必填 | 默认 | 说明 |
|---|---|---|---|
| `ENVIRONMENT` | 是 | `development` | 生产必须为 `production`，会强制 HTTPS 相关配置校验 |
| `DATABASE_URL` | 是 | `sqlite:///./finance_online_dev.db` | 生产必须为 `postgresql+psycopg://user:pass@host:5432/db` |
| `JWT_SECRET_KEY` | 是 | 开发占位值 | 生产必须显式配置至少 32 字符随机串；示例 / 占位值会被拒绝；`openssl rand -hex 32` |
| `JWT_ALGORITHM` | 否 | `HS256` | 固定 HS256 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | 否 | `30` | Access Token 有效期 |
| `REFRESH_TOKEN_EXPIRE_DAYS` | 否 | `30` | Refresh Token 有效期 |
| `AUTH_RATE_LIMIT_ATTEMPTS` | 否 | `10` | 限流窗口内允许次数 |
| `AUTH_RATE_LIMIT_WINDOW_SECONDS` | 否 | `300` | 限流窗口秒数 |
| `CORS_ORIGINS` | 否 | `[]` | JSON 数组；原生 App 不需要 |
| `DATABASE_ECHO` | 否 | `false` | 是否打印 SQL |

`ENVIRONMENT=production` 时若密钥过短或使用 SQLite，应用会在启动阶段直接抛出错误，避免误上线。

### 2.2 部署编排（`deploy/.env`）

```bash
POSTGRES_DB=finance_online
POSTGRES_USER=finance
POSTGRES_PASSWORD=<strong-password>
JWT_SECRET_KEY=<openssl rand -hex 32>
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=30
CORS_ORIGINS=[]
DOMAIN=finance.example.com
```

`deploy/.env` 已被 `.gitignore` 排除，禁止提交。

### 2.3 前端（构建时注入）

| 变量 | 说明 |
|---|---|
| `VITE_API_BASE_URL` | 后端 API 根地址，必须包含 `/api/v1`，Release 必须是 `https://` |

本地开发放在项目根 `.env.local`；CI 使用仓库变量 `VITE_API_BASE_URL`。未配置时登录页提示「未配置服务器地址」，不会回退到任何虚构地址。

## 3. 后端本地启动

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # 修改 DATABASE_URL / JWT_SECRET_KEY
alembic upgrade head        # 生产/预发必须显式迁移
uvicorn app.main:app --reload --port 8000
```

- `development` / `test` 环境下应用启动时会 `create_all` 兜底建表，方便本机直接跑；生产不会自动改表。
- Swagger：`http://127.0.0.1:8000/docs`（仅开发 / 测试环境；production 下关闭）
- 健康检查：`GET /health`、`GET /health/db`

### 使用 PostgreSQL 本地开发

```bash
docker run -d --name finance-db \
  -e POSTGRES_DB=finance_online \
  -e POSTGRES_USER=finance \
  -e POSTGRES_PASSWORD=finance_dev_password \
  -p 5432:5432 postgres:16-alpine
# DATABASE_URL=postgresql+psycopg://finance:finance_dev_password@localhost:5432/finance_online
alembic upgrade head
```

### 数据库迁移

```bash
alembic upgrade head                # 应用全部迁移
alembic current                     # 查看当前版本
alembic check                       # 校验模型与迁移是否一致
alembic revision --autogenerate -m "describe change"   # 修改模型后生成新迁移
```

## 4. 前端本地启动与 Android 同步

```bash
cd generated/finance/advanced-online
npm ci
cp .env.example .env.local        # 填写 VITE_API_BASE_URL
npm run dev                       # http://localhost:5173
npm run type-check && npm run lint && npm run test && npm run build
npx cap sync android              # 把 dist 同步到 Android 工程
```

Android APK 不要求本机安装 Android SDK，统一使用第 7 节的云端构建。

## 5. Docker Compose 部署

```bash
cd deploy
cp .env.example .env
# 编辑 .env：数据库密码、JWT_SECRET_KEY、DOMAIN
mkdir -p nginx/certs              # 放入 fullchain.pem 与 privkey.pem
docker compose up -d --build
docker compose ps
docker compose logs -f api
```

启动顺序与行为：

1. `db` 启动并通过 `pg_isready` 健康检查。
2. `api` 构建镜像，启动命令为 `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers`，自动完成迁移。
3. `nginx` 监听 80/443，80 全量 301 跳转 HTTPS，`/` 反向代理到 `api:8000`。

验证：

```bash
curl -fsS http://<server-ip>/health                 # 若 80 已跳转，使用 https
curl -fsS https://<domain>/health                   # {"status":"ok",...}
curl -fsS https://<domain>/health/db                # {"status":"ok","database":"reachable"}
```

手动执行迁移 / 进入容器：

```bash
docker compose exec api alembic upgrade head
docker compose exec api python -c "import app.main"
docker compose exec db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

## 6. HTTPS 证书

1. 将证书文件放到 `deploy/nginx/certs/`：
   - `fullchain.pem`
   - `privkey.pem`
2. 修改 `deploy/nginx/conf.d/finance.conf` 中的 `server_name finance.example.com;` 为真实域名（两处）。
3. 重新加载 Nginx：

```bash
docker compose exec nginx nginx -t
docker compose exec nginx nginx -s reload
```

Let's Encrypt 示例（证书签发在宿主机执行，然后复制到 `certs/`）：

```bash
sudo certbot certonly --standalone -d finance.example.com
sudo cp /etc/letsencrypt/live/finance.example.com/fullchain.pem deploy/nginx/certs/
sudo cp /etc/letsencrypt/live/finance.example.com/privkey.pem  deploy/nginx/certs/
cd deploy && docker compose exec nginx nginx -s reload
```

证书到期前需续期并重复复制 + reload。

## 7. Android APK 云端构建（GitHub Actions）

工作流：`.github/workflows/build-android.yml`（`workflow_dispatch`）。

1. 仓库 Settings → Secrets and variables → Actions → **Variables** 新增：
   - `VITE_API_BASE_URL = https://<domain>/api/v1`
2. 选择 **Run workflow**：
   - `app_dir`：`generated/finance/advanced-online`
   - `build_type`：`debug` 或 `release`
3. 联网版额外步骤：
   - 校验 API Base URL：缺失即失败；Release 非 HTTPS 即失败。
   - 安装 Python 3.12 并运行后端 Pytest（`DATABASE_URL=sqlite://`、`ENVIRONMENT=test`、临时测试密钥）。
   - 依次执行 `npm ci` → `type-check` → `lint` → `test` → `build` → `npx cap sync android`。
   - Gradle `assembleDebug` / `assembleRelease`，校验 APK 存在，Release 额外用 `apksigner` 验签。
   - 上传 APK 与构建日志 Artifact（保留 14 天）。
4. Release 还需 4 个签名 Secrets：`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`；缺失时任务直接失败，不会产出未签名 APK。

构建目标白名单在运行时再次校验，只允许 lite / standard / advanced / advanced-online 四个目录。

> 本次交付未在 GitHub 上实际触发构建，也未运行本地 Gradle；APK 构建结果以实际 CI 运行记录为准。

### 7.1 PostgreSQL 16 集成测试工作流

独立工作流 `.github/workflows/test-finance-online-postgres.yml`：

- 触发：手动运行，或 `generated/finance/advanced-online/backend/**` 变更时触发。
- `runs-on: ubuntu-latest`，使用 `postgres:16` service container（`pg_isready` 健康检查，映射 5432）。
- Python 3.12 + `backend/requirements.txt`。
- `DATABASE_URL` / `TEST_DATABASE_URL` 指向服务容器，执行：
  - `alembic upgrade head`
  - `alembic check`
  - `python -m pytest`（全部测试改为连接 PostgreSQL，不使用 SQLite）
- 测试覆盖：连接与版本、迁移版本、BIGINT 字段、外键 RESTRICT / CASCADE、预算部分唯一索引、事务回滚、周期幂等、双用户隔离等。

> 本地没有 Docker 时不会自动回退到 SQLite；必须在具有 PostgreSQL 16 的环境或该工作流中运行。

## 8. 数据库备份与恢复

```bash
# 备份
docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > backup-$(date +%F).sql

# 恢复（谨慎：会覆盖现有数据）
docker compose exec -T db psql -U "$POSTGRES_USER" "$POSTGRES_DB" < backup-2026-01-01.sql
```

应用层还提供用户自助的 JSON 导出 / 导入（`/api/v1/backup/*`），与数据库级备份相互独立。

## 9. 常见问题

| 现象 | 排查方向 |
|---|---|
| `502 Bad Gateway` | `docker compose logs api`，检查迁移是否失败、数据库是否健康 |
| 启动报「生产环境必须显式设置 JWT_SECRET_KEY」 | `deploy/.env` 未设置或仍为默认开发密钥 |
| 启动报「不能包含示例占位内容」 | 仍在使用 `replace-with` / `change-me` 等示例值，改用 `openssl rand -hex 32` |
| 启动报「生产环境必须使用 PostgreSQL」 | `DATABASE_URL` 仍是 sqlite |
| 登录 429 | 触发限流，等待窗口结束或调整 `AUTH_RATE_LIMIT_*` |
| 前端提示网络不可用 | 检查 `VITE_API_BASE_URL` 是否包含 `/api/v1`、证书是否受信任 |
| 证书告警 | 证书域名与 `server_name` 不一致，或未复制最新证书 |

## 10. 生产加固建议

- 限流改为 Redis 等集中式实现（当前为进程内）。
- `/docs`、`/redoc`、`/openapi.json` 已在 production 环境关闭。
- API 端口不对公网暴露，仅允许 Nginx 访问；确认 `X-Forwarded-For` 由可信代理写入。
- 配置日志收集、监控告警、数据库定时备份与磁盘加密。
- 使用多实例部署时，`uvicorn --workers` 需与限流方案一起评估。
