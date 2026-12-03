# 测试报告

记录本次交付实际执行过的测试与结果。未执行的项目会明确标注，不以推断代替验证。

## 1. 测试环境

| 项目 | 版本 / 说明 |
|---|---|
| 操作系统 | Windows（Asia/Shanghai） |
| Node.js | v26.13.0 |
| npm | 11.20.0 |
| Python（本地后端测试） | 3.10.9 |
| Python（Dockerfile / CI） | 3.12 |
| 前端测试框架 | Vitest 3.2.7 + jsdom |
| 后端测试框架 | Pytest + FastAPI TestClient（httpx） |
| 后端测试数据库 | SQLite 内存库（`sqlite://`），每次测试重建表 |

> 本地 `python` 为 3.10.9，业务代码兼容 3.10+；镜像与 CI 均使用 3.12。本次未在本机启动 PostgreSQL 实例，后端自动化测试全部跑在 SQLite 内存库上。

## 2. 前端检查结果

执行目录：`generated/finance/advanced-online`

```bash
npm run type-check && npm run lint && npm run test && npm run build
```

| 命令 | 结果 |
|---|---|
| `npm run type-check`（`vue-tsc --noEmit`） | 通过，无类型错误 |
| `npm run lint`（`eslint .`） | 通过，0 error / 0 warning |
| `npm run test`（`vitest run`） | **11 个测试文件，75 个用例全部通过**（耗时约 9.3s） |
| `npm run build`（`vite build`） | 通过，402 个模块转换完成，产物写入 `dist/` |

前端用例分布：

| 文件 | 用例数 | 覆盖点 |
|---|---|---|
| `tests/unit/ledger.spec.ts` | 19 | 账单/转账合并排序、分组、编辑回填、类型与分类一致性 |
| `tests/unit/snapshot.spec.ts` | 10 | 备份 JSON 解析、版本、字段校验、ID 唯一、引用完整性 |
| `tests/unit/date.spec.ts` | 9 | 月份键、日期区间、跨月边界、格式化 |
| `tests/unit/apiClient.spec.ts` | 7 | 统一错误结构、401 刷新重试、超时与网络错误文案、查询参数 camelCase |
| `tests/unit/statistics.spec.ts` | 7 | 收入支出汇总、按月过滤、日期分组、分类占比、月度序列 |
| `tests/unit/budgets.spec.ts` | 7 | 总预算/分类预算进度、超支判断、空预算 |
| `tests/unit/money.spec.ts` | 6 | 元/分转换、四舍五入、负数与非法输入 |
| `tests/unit/accounts.spec.ts` | 5 | 账户余额计算（收入/支出/转入/转出）、总资产 |
| `tests/unit/backup.spec.ts` | 2 | 本机备份按账号隔离、最多保留 5 份 |
| `tests/unit/format.spec.ts` | 2 | 金额与时间展示格式 |
| `tests/unit/AppHeader.spec.ts` | 1 | 标题栏渲染与返回事件 |

> `tests/e2e/home.spec.ts` 为 Playwright 用例，需要先启动后端与前端预览服务；本次未作为自动化套件执行（见第 5 节的人工验证）。

## 3. 后端测试结果

执行目录：`generated/finance/advanced-online/backend`

```bash
python -m pytest
```

实际输出（本地 SQLite，`--tb=short` 截取统计行）：

```text
52 passed, 11 skipped in 7.39s
```

- 52 个用例在 SQLite 内存库通过。
- 11 个 PostgreSQL 专属集成用例因未设置 `TEST_DATABASE_URL` 被跳过（不会用 SQLite 结果代替）。
- 按文件分布：

### 3.1 认证（`test_auth.py`，12 个）

- 注册成功：返回令牌对、创建默认账户与 11 个默认分类。
- 重复邮箱注册返回 409。
- 弱密码（纯数字 / 过短）返回 422。
- 登录成功；错误密码返回 401 且不区分账号是否存在。
- `GET /users/me`、`PATCH /users/me` 昵称更新。
- 未携带 / 无效 / 过期 Access Token 均返回 401（`unauthorized` / `invalid_token` / `token_expired`）。
- Refresh Token 轮换：旧令牌立即失效，再次使用返回 401 `refresh_token_reused`。
- 退出登录作废 Refresh Token。
- 修改密码后旧密码失效，新密码可登录。
- 登录限流：超过阈值返回 429 `rate_limited`。

### 3.2 账务（`test_ledger.py`，7 个）

- 账单 CRUD 与筛选（月份、类型、账户、分类、关键词、日期区间、排序）。
- 账单类型与分类类型不一致 → 400。
- 引用他人分类 → 404。
- 账户 CRUD；存在关联账单时删除 → 409。
- 分类 CRUD；被账单引用时删除 → 409。
- 转账只改变账户余额，不影响收入 / 支出统计。
- 分页参数 `page` / `pageSize` 生效（camelCase）。

### 3.3 预算与周期账单（`test_budget_recurring.py`，5 个）

- `PUT /budgets` 新增与更新、`/budgets/overview` 进度计算。
- 预算绑定收入分类 → 400。
- 周期账单重复调用只生成一次（幂等）。
- 停用的规则、未来起始月份的规则不生成。
- 周期规则 CRUD。

### 3.4 分析（`test_analytics.py`，2 个）

- `GET /analytics/overview` 的月度序列、汇总、分类占比、账户余额、总资产、预算进度均来自真实账单。
- 回归保护：编译 PostgreSQL 方言 SQL，断言月度序列的 `GROUP BY substr(transactions.date, 1, 7)` 与 SELECT 使用完全相同的字面量表达式，防止再次出现参数占位符不一致导致 PostgreSQL 分组错误。

### 3.5 备份（`test_backup.py`，5 个）

- 导出仅包含当前用户数据且带 `version: 1`。
- 导入覆盖当前数据并返回各实体数量。
- 引用不存在的分类时整体拒绝，原数据保持不变。
- 未知版本拒绝导入。
- 用户 A 的快照导入到用户 B 后成为独立副本。

### 3.6 跨用户隔离（`test_isolation.py`，4 个）

- 用户 B 读取用户 A 的账户 / 分类 / 账单 / 转账 / 预算 / 规则 → 404。
- 用户 B 修改、删除 A 的资源 → 404。
- 用户 B 在创建账单、转账、预算时引用 A 的资源 → 404 / 400。
- 攻击后重新以 A 查询，数据完好无损。

### 3.7 金额边界（`test_amounts.py`，5 个）

- 账单金额达到业务上限 `1,000,000,000,000` 分可写入并读回一致。
- 账户初始余额可写入 `-1,000,000,000,000` 分。
- 预算金额达到业务上限可写入。
- 转账金额达到业务上限可写入。
- 超过业务上限（`MAX+1`）及超过 BIGINT 范围（`10^19`）返回 422。

### 3.8 生产密钥校验（`test_config.py`，12 个）

- 空值、纯空白、过短、默认开发密钥、`replace-with`、`change-me`、`example`、`placeholder`、`your-secret` 等占位值在 production 下全部抛错。
- 64 位随机十六进制密钥通过。
- production 使用 SQLite 被拒绝。
- development 允许默认开发密钥。

### 3.9 PostgreSQL 专属集成测试（`test_postgres_integration.py`，11 个，本地跳过）

设置 `TEST_DATABASE_URL` 后执行，覆盖：PostgreSQL 连接与版本、迁移处于 head、5 个金额字段为 BIGINT、外键 RESTRICT、用户删除级联账户/分类/刷新令牌、删除账单级联执行记录、分类/总预算部分唯一索引、预算并发 upsert 只保留一条、事务回滚、PostgreSQL 上的双用户隔离。

> 本轮本地未运行该文件；需通过 `.github/workflows/test-finance-online-postgres.yml` 或具备 PostgreSQL 16 的环境执行。

## 4. 多用户数据隔离结论

1. 服务端所有查询强制带 `user_id` 条件（仓储层统一实现），不使用客户端传入的 `userId`。
2. 越权访问统一返回 404，避免通过状态码枚举他人资源。
3. 上述 4 个隔离用例 + 备份跨用户用例均通过，用户 A / B 数据互不可见、互不可改。

## 5. 浏览器端到端人工验证

方式：本机启动 `uvicorn app.main:app`（SQLite 开发库）+ `vite preview`，在浏览器中实际操作，观察后端日志与页面结果。

| 步骤 | 结果 |
|---|---|
| 打开应用 | 未登录自动跳转 `/login` |
| 注册新账号 | 成功，自动进入首页，总资产 ¥0.00，默认账户与分类存在 |
| 新增 25.00 元支出 | 提交成功，账单列表出现该记录，首页汇总同步更新 |
| 退出后重新登录 | 数据仍在（来自服务端，非前端内存） |
| 使用另一账号登录 | 账单列表为 0 条，看不到第一个账号的数据 |
| 重复调用 `POST /recurring/run` | 均返回 200 且未产生重复账单 |

验证过程中发现并修复的问题：开发环境未建表导致注册 500（已增加 lifespan 自动建表），以及异常响应缺少 CORS 头（已调整中间件顺序并统一 500 结构）。修复后上述流程全部通过。

## 6. 数据库迁移验证

```bash
alembic upgrade head
alembic check
```

`alembic check` 输出 `No new upgrade operations detected.`。当前迁移链为 `0001_initial` → `0002_bigint_amounts` → `0003_budget_unique_indexes`。

SQLite 仅用于开发与本地单元测试，`0002` 的金额类型变更在 SQLite 上按设计跳过（SQLite 的 INTEGER 本身为 64 位），PostgreSQL 上会实际执行 `ALTER COLUMN ... TYPE BIGINT`。

## 7. 未执行 / 未覆盖项

| 项目 | 说明 |
|---|---|
| 真实 Android 设备 / 模拟器测试 | 未执行；本机未安装 Android SDK，未做真机安装与手势/键盘/返回键验证 |
| Android APK 构建 | 未执行本地 Gradle；需在 GitHub Actions 选择 `generated/finance/advanced-online` 运行后产出 |
| Release 签名验证 | 未执行；需配置签名 Secrets 后由 CI 的 `apksigner verify` 完成 |
| PostgreSQL 实库测试 | 本地未执行；已新增 `test_postgres_integration.py` 与 GitHub Actions PostgreSQL 16 工作流，需在云端运行后记录结果 |
| Docker 镜像实际构建与容器启动 | 未执行；本机无 Docker，且按要求不使用本地 Docker / WSL / VPS |
| GitHub Actions PostgreSQL 工作流 | 未在 GitHub 上实际触发，结果待云端运行 |
| HTTPS / 证书 | 未执行；需真实域名与证书 |
| Playwright 自动化 E2E | 未执行自动化套件，仅做第 5 节的人工浏览器验证 |
| 多设备真实同步 | 未使用两台物理设备；以两个独立浏览器会话模拟设备 A / B 完成读写可见性验证 |
| 性能与并发压测 | 未执行 |

以上未执行项不影响源码与自动化测试结论，但在正式上线前必须补齐。
