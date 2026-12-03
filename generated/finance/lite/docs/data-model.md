# 简记账 — 数据结构说明

## 1. 存储方式

| 项 | 内容 |
|---|---|
| 数据库 | IndexedDB |
| 访问层 | Dexie 4，`src/database/index.ts` |
| 库名 | `finance-lite` |
| 版本 | `version(1)` |
| 表 | `transactions` |
| 索引 | `++id, date, type, categoryId` |

页面组件与 Pinia Store 只调用 `transactionsRepository`，不直接持有 Dexie 查询语句。

## 2. 账单表 `transactions`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | number | 自增主键 | Dexie 自动生成 |
| `type` | `'income' \| 'expense'` | 必填 | 收/支方向 |
| `amountCents` | number | 必填，正整数（分） | 金额，始终为正数，方向由 `type` 决定 |
| `categoryId` | string | 必填 | 内置分类 id，如 `expense-food` |
| `date` | string | 必填，`YYYY-MM-DD` | 账单日期（本地时区） |
| `note` | string | 可空，≤30 字符 | 备注 |
| `createdAt` | number | 必填 | Unix epoch 毫秒，用于同日排序 |
| `updatedAt` | number | 必填 | 最后修改时间 |

TypeScript 定义见 `src/types/index.ts`。

## 3. 金额规则

- 所有金额以「分」为单位的整数存储，例如 `12.34 元 → 1234`。
- 用户输入由 `parseAmountToCents()` 转换：正则限制最多两位小数，拒绝 0、负数、科学计数法和超过两位小数的输入。
- 展示由 `formatMoney()` 格式化为两位小数文本；所有金额元素使用 `tabular-nums` 等宽数字。
- 统计全部由整数分相加/相减得到，不存在浮点累加误差。

## 4. 分类

Lite 档分类是只读常量（`src/constants/finance.ts`），不占数据库表：

| 类型 | 分类（id） |
|---|---|
| 支出 | 餐饮 `expense-food`、交通 `expense-transport`、购物 `expense-shopping`、居住 `expense-home`、娱乐 `expense-fun`、医疗 `expense-medical`、其他 `expense-other` |
| 收入 | 工资 `income-salary`、奖金 `income-bonus`、理财 `income-invest`、其他 `income-other` |

分类包含 `name`、Vant `icon` 名称、`color` 十六进制色值，用于列表与表单图标。

## 5. 仓储 API

| 方法 | 说明 |
|---|---|
| `listAll()` | 全部账单，日期倒序、同日按创建时间倒序 |
| `listByMonth(monthKey)` | 按 `YYYY-MM` 区间查询（`monthRange()` 计算首末日期） |
| `getById(id)` | 单条查询 |
| `create(draft)` | 写入并自动补 `createdAt` / `updatedAt` |
| `update(id, draft)` | 更新业务字段并刷新 `updatedAt` |
| `remove(id)` | 删除 |
| `count()` | 账单数量 |

## 6. 一致性与迁移

- 编辑/删除后 Store 重新从数据库加载全部账单，首页、账单列表与统计同源，不会出现缓存不一致。
- `version(1)` 未包含破坏性迁移；后续字段变更应通过 Dexie `version(n).upgrade()` 完成，不得直接清库。
- 删除账单不影响分类常量（分类是只读的），因此不存在孤儿引用。
