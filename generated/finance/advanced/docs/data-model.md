# 财务管家 — 数据结构说明

## 1. 存储方式

| 项 | 内容 |
|---|---|
| 数据库 | IndexedDB（Dexie 4） |
| 访问层 | `src/database/index.ts` |
| 库名 | `finance-advanced` |
| 版本 | `version(1)` |
| 表 | `accounts`、`categories`、`transactions`、`transfers`、`budgets`、`recurringRules` |
| 额外存储 | Capacitor Preferences：本地备份快照（最多 5 份） |

页面与 Store 只调用各仓储函数，不直接书写 Dexie 查询。默认数据（11 个分类 + 现金/银行卡两个账户）由 `ensureDefaults()` 在首次加载时写入一次。

## 2. 表结构

### 2.1 `accounts` 账户（索引：`id, sortOrder`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 主键 |
| `name` | string | 账户名 |
| `type` | `'cash' \| 'bank' \| 'wallet' \| 'credit'` | 账户类型 |
| `initialBalanceCents` | number | 初始余额（分），可为负 |
| `color` | string | 十六进制色值 |
| `sortOrder` / `createdAt` | number | 排序与创建时间 |

### 2.2 `categories` 分类（索引：`id, type, sortOrder`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 主键（默认分类固定 id，新建为 `category-<时间戳>-<随机>`） |
| `name` / `type` / `icon` / `color` | — | 名称、收支类型、Vant 图标名、颜色 |
| `sortOrder` / `createdAt` | number | 排序与创建时间 |

### 2.3 `transactions` 账单（索引：`++id, date, type, categoryId, accountId`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | number | 自增主键 |
| `type` | `'income' \| 'expense'` | 收支方向 |
| `amountCents` | number | 正整数（分） |
| `categoryId` | string | → `categories.id` |
| `accountId` | string | → `accounts.id` |
| `date` | string | `YYYY-MM-DD`（本地时区） |
| `note` | string | 备注 |
| `createdAt` / `updatedAt` | number | epoch 毫秒 |

### 2.4 `transfers` 转账（索引：`++id, date, fromAccountId, toAccountId`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | number | 自增主键 |
| `fromAccountId` / `toAccountId` | string | → `accounts.id`，两者必须不同 |
| `amountCents` | number | 正整数（分） |
| `date` | string | `YYYY-MM-DD` |
| `note` | string | 备注 |
| `createdAt` / `updatedAt` | number | epoch 毫秒 |

转账是独立实体：**不进入收入/支出统计**，只影响两端账户余额。

### 2.5 `budgets` 预算（索引：`id, month`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | `budgetId(month, categoryId)` → `<YYYY-MM>:total` 或 `<YYYY-MM>:<categoryId>` |
| `month` | string | `YYYY-MM` |
| `categoryId` | `string \| null` | `null` = 总预算，否则为分类预算 |
| `amountCents` | number | 预算金额（分） |
| `createdAt` / `updatedAt` | number | epoch 毫秒 |

同一月份同一范围唯一，写操作按 id upsert。

### 2.6 `recurringRules` 周期规则（索引：`id, enabled`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 主键 |
| `type` / `amountCents` / `categoryId` / `accountId` / `note` | — | 生成账单所用字段 |
| `dayOfMonth` | number | 每月几号（1–28） |
| `startMonth` | string | 起始月份 `YYYY-MM` |
| `enabled` | boolean | 是否启用 |
| `lastAppliedMonth` | `string \| null` | 已生成到的月份，防重复生成 |
| `createdAt` | number | epoch 毫秒 |

## 3. 关键计算口径

- **账户余额** = `initialBalanceCents` + 该账户收入 − 该账户支出 + 转入 − 转出。
- **总资产** = 所有账户余额之和。
- **本月收入/支出** = 当月 `transactions` 按类型求和（不含转账）。
- **预算已用**：总预算 = 当月全部支出；分类预算 = 当月该分类支出。
- **周期账单到期**：从 `lastAppliedMonth` 的下一个月（或 `startMonth`）到当前月，逐月取 `min(dayOfMonth, 当月最后一天)`，只保留 `date ≤ 今天` 的日期，每规则每月最多一条。

## 4. 导入/导出与备份

- 快照结构（`FinanceSnapshot`）：`{ version, exportedAt, accounts, categories, transactions, transfers, budgets, recurringRules }`。
- 导出：`snapshotToText()` 生成 JSON，通过 `Blob` + `<a download>` 保存。
- 导入：`parseSnapshot()` 校验版本、数组字段、整数金额、`YYYY-MM-DD` 日期、账户/分类引用存在、id 唯一；校验通过后二次确认覆盖写入。
- 本地备份：快照 JSON 存入 Preferences，最多保留 5 份（`mergeBackupEntries` 按时间倒序截断）；恢复即用快照覆盖全部表。

## 5. 引用完整性

| 操作 | 校验 |
|---|---|
| 删除账户 | 统计账单与转账引用数，>0 时抛出中文错误并阻止 |
| 删除分类 | 统计账单引用数，>0 时阻止；同类型最后一个分类不可删除 |
| 删除账单/转账/预算 | 直接删除，统计与余额由真实数据重新计算 |
| 导入/恢复 | 引用不存在时整体拒绝，不写入部分数据 |

## 6. 迁移

数据升级必须新增 Dexie `version(n).upgrade()`，保留用户已有数据；不得通过清库或改库名的方式“迁移”。

## 7. 账单筛选参数（`BillFilter`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `month` | string | `YYYY-MM`，未启用日期区间时的时间范围 |
| `type` | `'all' \| 'income' \| 'expense' \| 'transfer'` | 类型筛选 |
| `accountId` | string | `'all'` 不限；转账匹配转出或转入账户 |
| `categoryId` | string | `'all'` 不限；指定分类时转账不出现（转账无分类） |
| `keyword` | string | 匹配备注与分类名，忽略大小写与首尾空格 |
| `dateFrom` / `dateTo` | string | 空串表示该端不限；任一端有效即启用闭区间，可跨月并覆盖月份范围；写反自动归一化 |

筛选、排序、分组均为 `src/services/ledger.ts` 中的纯函数，输入真实账单/转账数据，便于单元测试。
