# Finance Advanced Online — Hoody Computer 部署指南

本指南只适用于 **Hoody Computer（Debian 13）**：

- 服务器内运行 PostgreSQL 16 + FastAPI 两个容器。
- 不运行 Nginx，也不在服务器内申请 Let's Encrypt 证书。
- 外部 HTTPS 由 **Hoody 自带 Proxy** 通过 HTTP 8000 Proxy Alias 提供。
- 不修改原有 `docker-compose.yml`、`nginx/` 与传统 HTTPS 部署文档。

## 1. 部署结构

```text
Internet
   │ HTTPS（Hoody Proxy）
   ▼
Hoody Computer
   ├── api 容器：FastAPI 0.0.0.0:8000
   │       └── Docker 内部网络 finance
   └── db 容器：PostgreSQL 16:5432（不映射宿主机端口）
           └── 持久化卷 pgdata
```

| 服务 | 镜像 / 构建 | 端口 | 说明 |
|---|---|---|---|
| `db` | `postgres:16-alpine` | 仅内部 5432 | 不暴露公网，健康检查 `pg_isready` |
| `api` | `../backend/Dockerfile` | `8000:8000` | 启动前执行 `alembic upgrade head`，带 `/health` 健康检查 |

两个服务都配置 `restart: unless-stopped`，并限制为 1 CPU / 1GB 内存，适配 2 核 3GB 的 Hoody Computer。

## 2. 准备私有仓库访问

仓库：`ZEROPUFF/ai-app-templates`（私有）。

推荐二选一，不要使用带写权限的长期 Token：

### 方案 A：只读 Deploy Key（推荐）

在 Hoody Computer 上执行：

```bash
ssh-keygen -t ed25519 -C "hoody-finance-online" -f ~/.ssh/hoody_finance_online
cat ~/.ssh/hoody_finance_online.pub
```

将公钥添加到 GitHub 仓库：

`Settings → Deploy keys → Add deploy key`，勾选 **Allow write access 不勾选**（只读）。

配置 SSH：

```bash
cat >> ~/.ssh/config <<'EOF'
Host github.com
  HostName github.com
  User git
  IdentityFile ~/.ssh/hoody_finance_online
  IdentitiesOnly yes
EOF
chmod 600 ~/.ssh/config
ssh -T git@github.com
```

看到 `successfully authenticated` 即可。

### 方案 B：Hoody 已授权的 GitHub 集成

如果 Hoody 控制台已提供 GitHub 只读授权，可直接用该集成克隆，无需在服务器保存额外密钥。确保授权范围为只读。

### 克隆仓库

```bash
cd ~
git clone git@github.com:ZEROPUFF/ai-app-templates.git
```

下文用 `<repo-root>` 表示仓库根目录，例如 `~/ai-app-templates`。

## 3. 创建真实环境变量文件

```bash
cd <repo-root>/generated/finance/advanced-online/deploy
cp .env.hoody.example .env.hoody
chmod 600 .env.hoody
```

生成随机值：

```bash
openssl rand -hex 24   # 用作 POSTGRES_PASSWORD
openssl rand -hex 32   # 用作 JWT_SECRET_KEY
```

编辑 `.env.hoody`：

```dotenv
POSTGRES_DB=finance_online
POSTGRES_USER=finance
POSTGRES_PASSWORD=<上一步生成的 48 位十六进制密码>

# 必须与 POSTGRES_USER / POSTGRES_PASSWORD / POSTGRES_DB 完全一致
DATABASE_URL=postgresql+psycopg://finance:<同一个密码>@db:5432/finance_online

JWT_SECRET_KEY=<上一步生成的 64 位十六进制密钥>
ENVIRONMENT=production
CORS_ORIGINS=[]
```

注意事项：

- 密码建议使用十六进制，避免 `@`、`:`、`/` 等字符破坏 `DATABASE_URL`。
- `ENVIRONMENT=production` 时，后端会拒绝示例占位值、默认开发密钥和少于 32 字符的 JWT 密钥。
- `.env.hoody` 已被 `.gitignore` 排除，不要提交、不要粘贴到 Issue 或日志中。
- 原生 Android App 不需要 CORS；只有 Web 调试来源才把 `CORS_ORIGINS` 改为 JSON 数组，例如 `["https://your-hoody-address"]`。

## 4. 检查 Compose 配置

```bash
docker compose --env-file .env.hoody -f docker-compose.hoody.yml config >/dev/null
```

无输出且退出码为 0 表示 YAML、变量插值和路径均有效。

同时确认 Docker 可用：

```bash
docker --version
docker compose version
```

## 5. 启动服务

```bash
docker compose --env-file .env.hoody -f docker-compose.hoody.yml up -d --build
```

首次启动会：

1. 拉取 `postgres:16-alpine`；
2. 构建 FastAPI 镜像；
3. 等待数据库 `pg_isready` 健康；
4. 在 `api` 容器内执行 `alembic upgrade head`；
5. 启动 Uvicorn 监听 `0.0.0.0:8000`。

查看状态：

```bash
docker compose --env-file .env.hoody -f docker-compose.hoody.yml ps
```

预期：

- `db` 为 `healthy`，且 **没有宿主机端口映射**；
- `api` 为 `healthy`，显示 `0.0.0.0:8000->8000/tcp`。

查看日志：

```bash
docker compose --env-file .env.hoody -f docker-compose.hoody.yml logs -f api
docker compose --env-file .env.hoody -f docker-compose.hoody.yml logs db
```

## 6. 数据库迁移检查

```bash
docker compose --env-file .env.hoody -f docker-compose.hoody.yml exec api alembic current
docker compose --env-file .env.hoody -f docker-compose.hoody.yml exec api alembic check
```

预期 `alembic current` 显示最新版本（当前为 `0003_budget_unique_indexes`），`alembic check` 输出：

```text
No new upgrade operations detected.
```

## 7. 本机健康检查

在 Hoody Computer 上执行：

```bash
curl -fsS http://127.0.0.1:8000/health
curl -fsS http://127.0.0.1:8000/health/db
```

预期：

```json
{"status":"ok","service":"Finance Advanced Online","version":"1.0.0"}
{"status":"ok","database":"reachable"}
```

如果服务器没有 `curl`：

```bash
docker compose --env-file .env.hoody -f docker-compose.hoody.yml exec api \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/health').read().decode())"
```

确认数据库端口未暴露：

```bash
ss -lntp | grep 5432 || echo "5432 未监听公网"
docker compose --env-file .env.hoody -f docker-compose.hoody.yml ps
```

`ps` 输出中 `db` 不应出现 `0.0.0.0:5432` 或 `:::5432`。

## 8. 在 Hoody Hub 创建 HTTPS Proxy Alias

1. 打开 Hoody Hub，进入当前 Computer。
2. 找到 **Ports & addresses**（端口与地址）。
3. 新建一个 **HTTP 8000** 的 **Proxy Alias**，目标端口填 `8000`。
4. 保存后，Hoody 会分配一个 HTTPS 访问地址。
5. 记录该地址，例如 `https://<hoody-https-address>`（以 Hoody 控制台实际显示为准）。

验证：

```bash
curl -fsS https://<hoody-https-address>/health
curl -fsS https://<hoody-https-address>/health/db
```

安全说明：

- 不要把 `http://<server-ip>:8000` 作为客户端最终地址，正式访问统一使用 Hoody 提供的 HTTPS 地址。
- HTTPS 由 Hoody Proxy 终止，容器内仍是 HTTP，这是预期架构。
- API 仍然强制 JWT 认证，不会因为使用 Hoody Proxy 而放开任何业务接口。
- `production` 环境已关闭 `/docs`、`/redoc`、`/openapi.json`，访问返回 404 属于正常现象。

## 9. 后续更新命令

```bash
cd <repo-root>
git pull

cd <repo-root>/generated/finance/advanced-online/deploy
docker compose --env-file .env.hoody -f docker-compose.hoody.yml up -d --build
```

`api` 容器启动时会自动执行 `alembic upgrade head`。更新后建议复查：

```bash
docker compose --env-file .env.hoody -f docker-compose.hoody.yml ps
docker compose --env-file .env.hoody -f docker-compose.hoody.yml logs --tail=100 api
curl -fsS https://<hoody-https-address>/health
```

## 10. 资源与数据持久化

Hoody Computer 约 2 核 CPU / 3GB RAM / 20GB 磁盘：

- Compose 已将 `db` 与 `api` 各限制为 1 CPU / 1GB 内存，避免挤占系统。
- 只启动 PostgreSQL 与 FastAPI，不启动 Nginx 或其他辅助服务。
- PostgreSQL 数据保存在命名卷 `pgdata`，删除容器不会删除数据；**不要执行 `docker compose down -v`**。
- 定期查看磁盘：`df -h`、`docker system df`。
- 可清理旧镜像（不会删除卷）：`docker image prune -f`。

备份数据库：

```bash
cd <repo-root>/generated/finance/advanced-online/deploy
docker compose --env-file .env.hoody -f docker-compose.hoody.yml exec -T db \
  pg_dump -U finance -d finance_online > backup-$(date +%F).sql
```

恢复前先停止 API：

```bash
docker compose --env-file .env.hoody -f docker-compose.hoody.yml stop api
cat backup-2026-12-03.sql | docker compose --env-file .env.hoody -f docker-compose.hoody.yml exec -T db \
  psql -U finance -d finance_online
docker compose --env-file .env.hoody -f docker-compose.hoody.yml start api
```

## 11. 域名预留（本轮不配置）

后续计划使用 `api.zeropuff.ggff.net`。届时：

1. 在 Hoody Hub 为 HTTP 8000 创建对应域名的 Proxy Alias；
2. 在 Cloudflare 为该域名添加指向 Hoody 地址的 CNAME；
3. 等待 HTTPS 生效后，把客户端 `VITE_API_BASE_URL` 改为 `https://api.zeropuff.ggff.net/api/v1`；
4. 通过 GitHub Actions 重新构建 APK。

本轮不要修改 Cloudflare DNS，也不要自行申请证书。

## 12. 常见问题

| 现象 | 原因与处理 |
|---|---|
| `api` 启动即退出，日志提示「不能包含示例占位内容」 | `.env.hoody` 仍是示例值，替换为 `openssl rand -hex 32` 生成的密钥 |
| 日志提示数据库认证失败 | `DATABASE_URL` 与 `POSTGRES_*` 不一致，或密码含特殊字符；改用十六进制密码 |
| `database system is starting up` | 等待 `db` 健康检查通过，`api` 会在 `depends_on` 后启动 |
| 8000 端口被占用 | `ss -lntp \| grep 8000` 查找占用进程，停止旧服务后重启 |
| HTTPS 地址访问 502 | 确认 `api` 处于 `healthy`，Hoody Proxy 目标端口为 8000 |
| 访问 `/docs` 返回 404 | production 已关闭 API 文档，属于预期 |

## 13. 安全清单

- [ ] `db` 没有 `ports` 映射，5432 未对公网监听。
- [ ] `.env.hoody` 权限为 `600`，且未被 Git 跟踪。
- [ ] `JWT_SECRET_KEY` 为 64 位随机十六进制，不使用示例值。
- [ ] 正式客户端只使用 Hoody 提供的 HTTPS 地址。
- [ ] 业务接口继续要求 `Authorization: Bearer <access token>`。
- [ ] 不把数据库密码、JWT 密钥写入源码、日志或 Android APK。
- [ ] 不执行 `docker compose down -v`，避免删除 `pgdata`。
