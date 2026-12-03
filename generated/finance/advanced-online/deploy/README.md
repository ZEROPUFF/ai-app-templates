# 部署说明（deploy/）

本目录提供 Finance Advanced Online 后端的单机 Docker 部署方案：PostgreSQL 16 + FastAPI + Nginx（HTTPS）。

完整说明（环境变量、证书、备份、排错）见 [`../docs/deployment.md`](../docs/deployment.md)。

## 1. 快速启动

```bash
cd deploy
cp .env.example .env
# 修改 .env：POSTGRES_PASSWORD、JWT_SECRET_KEY（openssl rand -hex 32）、DOMAIN
mkdir -p nginx/certs
# 放入 fullchain.pem 与 privkey.pem
docker compose up -d --build
docker compose ps
docker compose logs -f api
```

`api` 容器启动时会自动执行 `alembic upgrade head`，无需手动建表。

## 2. 健康检查

```bash
curl -fsS https://<domain>/health      # 服务存活
curl -fsS https://<domain>/health/db   # 数据库连通
```

## 3. 端口与暴露

| 服务 | 端口 | 说明 |
|---|---|---|
| nginx | 80 / 443 | 对外唯一入口，80 全量跳转 443 |
| api | 8000（仅容器网络） | `expose`，不对宿主机映射 |
| db | 5432（仅容器网络） | 数据卷 `pgdata` |

## 4. 常用命令

```bash
docker compose exec api alembic upgrade head     # 手动迁移
docker compose exec nginx nginx -t               # 校验配置
docker compose exec nginx nginx -s reload        # 重载证书/配置
docker compose logs -f api                       # 查看后端日志
docker compose down                              # 停止（保留数据卷）
docker compose down -v                           # 停止并删除数据卷（危险）
```

## 5. 数据库备份

```bash
docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > backup.sql
```

## 6. 安全提示

- `.env` 与 `nginx/certs/` 均已被 `.gitignore` 排除，禁止提交真实密码与证书。
- API 端口不要直接暴露到公网，`X-Forwarded-For` 必须由 Nginx 写入。
- 生产环境 `ENVIRONMENT=production` 会强制校验 JWT 密钥长度与 PostgreSQL 连接。
