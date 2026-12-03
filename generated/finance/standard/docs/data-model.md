# 记账本 — 数据结构说明

## 1. 存储方式

| 项 | 内容 |
|---|---|
| 数据库 | IndexedDB（Dexie 4） |
| 访问层 | `src/database/index.ts` |
| 库名 | `finance-standard` |
| 版本 | `version(1)` |
| 表 | `transactions`、`categories` |

页面与 Pinia Store 只调用 `transactionsRepository` / `categoriesRepository`，不直接持有 Dexie 查询。

## 2. 账单表 `transactions`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | number | 自增主键 | |
| `type` | `'income' \| 'expense'` | 必填 | 收支方向 |
| `amountCents` | number | 正整数（分） | 金额，方向由 type 决定 |
| `categoryId` | string | 必填，外键 → `categories.id` | 分类 |
| `date` | string | `YYYY-MM-DD` | 账单日期（本地时区） |
| `note` | string | ≤30 字符 | 备注 |
| `createdAt` / `updatedAt` | number | epoch 毫秒 | 排序与审计 |

索引：`++id, date, type, categoryId`。

## 3. 分类表 `categories`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | string | 主键 | 默认分类固定 id；新建为 `category-<时间戳>-<随机>` |
| `name` | string | 必填，同类型内唯一 | 分类名 |
| `type` | `'income' \| 'expense'` | 必填 | 所属类型 |
| `icon` | string | 必填 | Vant 图标名 |
| `color` | string | 必填 | 十六进制色值 |
| `sortOrder` | number | 必填 | 升序排序值 |
| `createdAt` | number | epoch 毫秒 | 同排序值时按创建时间排序 |

索引：`id, type, sortOrder`。

### 默认分类（首次启动写入一次）

- 支出：餐饮、交通、购物、居住、娱乐、医疗、其他（7 个）
- 收入：工资、奖金、理财、其他（4 个）

`seedDefaults()` 在 `rw` 事务内先判断 `categories.count() === 0` 才写入，重复启动不会产生重复数据。

## 4. 金额规则

- 存储与计算一律整数分。
- 输入 `parseAmountToCents()`：仅接受 `1~2` 位小数的正数，拒绝 0、负数、科学计数法、超过两位小数。
- 展示 `formatMoney()`；金额元素使用 `tabular-nums`。
- 汇总、占比、图表坐标均由整数分计算后再格式化，不参与浮点累加。

## 5. 仓储 API

| 仓储 | 方法 | 说明 |
|---|---|---|
| transactions | `listAll()` | 全部账单（日期倒序、同日按创建时间倒序） |
| transactions | `getById(id)` | 单条 |
| transactions | `create(draft)` / `update(id, draft)` / `remove(id)` | 写入并维护时间戳 |
| transactions | `countByCategory(categoryId)` | 分类引用计数（删除前校验） |
| categories | `listAll()` | 按 `sortOrder`、`createdAt` 升序 |
| categories | `seedDefaults()` | 空库时写入默认分类 |
| categories | `create(draft)` / `update(id, draft)` | 分类写入 |
| categories | `remove(id)` | 被引用或为同类型最后一个时抛出中文错误 |

## 6. 一致性

- 每次账单/分类写操作后 Store 执行 `load(true)` 重新读库，所有页面共享同一份真实数据。
- 分类删除前会统计引用数，杜绝孤儿账单。
- 数据结构升级应新增 Dexie `version(n)` 与 `upgrade()`，不得直接清库导致用户数据丢失。
