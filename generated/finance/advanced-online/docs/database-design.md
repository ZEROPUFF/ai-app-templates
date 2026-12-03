# 数据库设计

数据库：PostgreSQL 16（生产）/ SQLite（本地开发与自动化测试，仅用于零依赖验证）。
ORM：SQLAlchemy 2.0 声明式映射；迁移：Alembic（`backend/alembic/versions/0001_initial.py`）。

## 1. 实体关系

```text
users 1 ── n refresh_tokens
users 1 ── n accounts
users 1 ── n categories
users 1 ── n transactions ── n:1 categories
                          └─ n:1 accounts
users 1 ── n transfers ── n:1 accounts（转出 / 转入）
users 1 ── n budgets ── n:1 categories（可空 = 总预算）
users 1 ── n recurring_rules ── n:1 categories / accounts
recurring_rules 1 ── n recurring_executions ── n:1 transactions
```

所有业务表都带 `user_id`，服务端以登录身份作为唯一过滤条件。

## 2. 表结构

### 2.1 users

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | varchar(32) | PK | uuid4 hex |
| email | varchar(255) | NOT NULL, UNIQUE | 统一小写存储 |
| password_hash | varchar(255) | NOT NULL | Argon2id 哈希，不含明文 |
| display_name | varchar(40) | NOT NULL | 昵称 |
| created_at / updated_at | timestamptz | NOT NULL | UTC |

索引：`ix_users_email (email, unique)`

### 2.2 refresh_tokens

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | varchar(32) | PK | |
| user_id | varchar(32) | FK → users.id, ON DELETE CASCADE | |
| token_hash | varchar(64) | NOT NULL, UNIQUE | 刷新令牌 SHA-256 摘要 |
| expires_at | timestamptz | NOT NULL | 30 天 |
| revoked_at | timestamptz | NULL | 非空表示已作废 |
| replaced_by | varchar(32) | NULL | 轮换后的新令牌 id |
| created_at | timestamptz | NOT NULL | |

索引：`ix_refresh_tokens_user_id`、`ix_refresh_tokens_token_hash (unique)`

### 2.3 accounts

| 字段 | 类型 | 约束 |
|---|---|---|
| id | varchar(32) | PK |
| user_id | varchar(32) | FK → users.id CASCADE |
| name | varchar(24) | NOT NULL |
| type | varchar(16) | `cash` / `bank` / `wallet` / `credit` |
| initial_balance_cents | bigint | NOT NULL，可为负（信用卡） |
| color | varchar(9) | NOT NULL，`#RRGGBB` |
| sort_order | integer | NOT NULL |
| created_at / updated_at | timestamptz | NOT NULL |

索引：`ix_accounts_user_sort (user_id, sort_order)`

### 2.4 categories

| 字段 | 类型 | 约束 |
|---|---|---|
| id | varchar(32) | PK |
| user_id | varchar(32) | FK → users.id CASCADE |
| name | varchar(16) | NOT NULL |
| type | varchar(8) | `income` / `expense` |
| icon | varchar(32) | Vant 图标名 |
| color | varchar(9) | `#RRGGBB` |
| sort_order | integer | 同类型内排序 |
| created_at / updated_at | timestamptz | NOT NULL |

索引：`ix_categories_user_sort (user_id, sort_order)`

### 2.5 transactions（账单）

| 字段 | 类型 | 约束 |
|---|---|---|
| id | varchar(32) | PK |
| user_id | varchar(32) | FK → users.id CASCADE |
| type | varchar(8) | `income` / `expense` |
| amount_cents | bigint | 正整数（分） |
| category_id | varchar(32) | FK → categories.id RESTRICT |
| account_id | varchar(32) | FK → accounts.id RESTRICT |
| date | varchar(10) | `YYYY-MM-DD` |
| note | varchar(120) | 默认空串 |
| created_at / updated_at | timestamptz | NOT NULL |

索引：`(user_id, date)`、`(user_id, account_id)`、`(user_id, category_id)`

### 2.6 transfers（转账）

| 字段 | 类型 | 约束 |
|---|---|---|
| id | varchar(32) | PK |
| user_id | varchar(32) | FK → users.id CASCADE |
| from_account_id | varchar(32) | FK → accounts.id RESTRICT |
| to_account_id | varchar(32) | FK → accounts.id RESTRICT |
| amount_cents | bigint | 正整数 |
| date | varchar(10) | `YYYY-MM-DD` |
| note | varchar(120) | |
| created_at / updated_at | timestamptz | NOT NULL |

索引：`(user_id, date)`、`(user_id, from_account_id)`、`(user_id, to_account_id)`

> 转账不写入 `transactions`，因此不会进入收入 / 支出统计，只影响账户余额。

### 2.7 budgets

| 字段 | 类型 | 约束 |
|---|---|---|
| id | varchar(32) | PK |
| user_id | varchar(32) | FK → users.id CASCADE |
| month | varchar(7) | `YYYY-MM` |
| category_id | varchar(32) | FK → categories.id CASCADE，NULL 表示总预算 |
| amount_cents | bigint | CHECK > 0 |
| created_at / updated_at | timestamptz | NOT NULL |

索引：

- `ix_budgets_user_month (user_id, month)`
- `uq_budgets_user_month_category (user_id, month, category_id) WHERE category_id IS NOT NULL`
- `uq_budgets_user_month_total (user_id, month) WHERE category_id IS NULL`

唯一性：分类预算与总预算分别由两个 PostgreSQL 部分唯一索引保证；
`category_id IS NULL` 的总预算不能依赖普通唯一约束（NULL 互不相等），
服务层在并发冲突时回滚并按更新已有预算处理。

### 2.8 recurring_rules

| 字段 | 类型 | 约束 |
|---|---|---|
| id | varchar(32) | PK |
| user_id | varchar(32) | FK → users.id CASCADE |
| type | varchar(8) | `income` / `expense` |
| amount_cents | bigint | CHECK > 0 |
| category_id | varchar(32) | FK → categories.id RESTRICT |
| account_id | varchar(32) | FK → accounts.id RESTRICT |
| note | varchar(120) | |
| day_of_month | integer | CHECK BETWEEN 1 AND 28 |
| start_month | varchar(7) | `YYYY-MM` |
| enabled | boolean | |
| last_applied_month | varchar(7) | 服务端已生成到的月份 |
| created_at / updated_at | timestamptz | NOT NULL |

索引：`ix_recurring_rules_user_enabled (user_id, enabled)`

### 2.9 recurring_executions（幂等记录）

| 字段 | 类型 | 约束 |
|---|---|---|
| id | varchar(32) | PK |
| user_id | varchar(32) | FK → users.id CASCADE |
| rule_id | varchar(32) | FK → recurring_rules.id CASCADE |
| period | varchar(7) | 生成月份 |
| transaction_id | varchar(32) | FK → transactions.id CASCADE |
| created_at | timestamptz | NOT NULL |

约束：`UNIQUE (rule_id, period)` → 同一规则同一个月最多一条执行记录。
索引：`(user_id, rule_id)`

## 3. 关键业务规则与数据库的关系

### 3.1 金额

- 全部为整数分；API 与数据库字段一致，前端不做浮点中间运算。
- 预算、周期规则、账单均校验 `> 0`；账户初始余额允许负数。

### 3.2 账户余额（读时计算）

```text
balance(account) = initial_balance_cents
                 + Σ income(account)  - Σ expense(account)
                 + Σ transfer_in(account) - Σ transfer_out(account)
```

不保存冗余余额字段，避免账单修改 / 删除后余额不一致；以 SQL 聚合在服务端计算。

### 3.3 关联删除保护

| 操作 | 检查 | 结果 |
|---|---|---|
| 删除账户 | 是否有账单或转账引用 | 409，并返回数量 |
| 删除分类 | 是否有账单或周期规则引用 | 409，并返回数量 |
| 删除分类 | 是否有分类预算引用 | 409 |
| 修改分类收支类型 | 是否已有账单引用 | 409 |
| 删除用户 | 不提供该接口 | — |

### 3.4 周期账单幂等

1. 生成前读取该规则已执行月份集合；
2. 同月已执行 → 跳过；
3. 插入账单 + 执行记录使用 SAVEPOINT，`UNIQUE(rule_id, period)` 兜底并发；
4. 冲突时跳过该月，不重复记账、不中断其他规则；
5. `last_applied_month` 推进到已处理月份。

### 3.5 备份导入

- 导入前校验：版本、ID 唯一、账户 / 分类引用存在、分类类型与账单类型一致、
  转账账户不同、预算范围合法。
- 校验通过后在单个事务中删除并重建该用户全部业务数据，ID 重新生成并重建引用，
  避免跨用户主键冲突；任何异常整体回滚。
- 空快照导入后自动补齐默认账户与分类，保证应用仍可用。

## 4. 迁移

```bash
cd backend
alembic upgrade head        # 创建 / 升级结构
alembic revision --autogenerate -m "描述"   # 修改模型后生成迁移
```

生产容器启动命令已内置 `alembic upgrade head`（见 `deploy/docker-compose.yml`），
`ENVIRONMENT=production` 时应用不会自动建表，必须依赖迁移。
