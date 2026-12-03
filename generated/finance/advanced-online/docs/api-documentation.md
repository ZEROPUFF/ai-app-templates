# API 文档

- Base URL：`https://<your-domain>/api/v1`（由部署环境决定，仓库不含真实域名）
- 认证：`Authorization: Bearer <access_token>`（注册 / 登录 / 刷新 / 退出除外）
- 数据格式：JSON；字段命名 camelCase（与前端 TypeScript 类型一致）
- 交互式文档：后端启动后访问 `/docs`（Swagger UI）与 `/openapi.json`；production 环境关闭这些端点
- 金额字段统一为整数「分」

## 1. 统一响应

成功：直接返回资源对象或分页对象，HTTP 200/201；删除返回 204 无响应体。

失败：

```json
{"error": {"code": "conflict", "message": "该账户关联 2 条账单、0 条转账，请先处理这些记录"}}
```

| HTTP | code | 场景 |
|---|---|---|
| 400 | bad_request | 引用不存在、分类类型不匹配、转出转入相同 |
| 401 | unauthorized / token_expired / invalid_credentials / refresh_token_reused | 未登录、令牌过期、密码错误、刷新令牌重放 |
| 403 | forbidden | 预留（当前越权访问统一返回 404） |
| 404 | not_found | 资源不存在或不属于当前用户 |
| 409 | conflict | 邮箱已注册、账户 / 分类存在关联数据 |
| 422 | validation_error | 参数格式、金额、日期校验失败 |
| 429 | rate_limited | 认证接口触发限流 |
| 500 | internal_error | 服务器内部错误（不返回堆栈） |

## 2. 认证

### POST /auth/register

```json
{"email": "user@example.com", "password": "Passw0rd123", "displayName": "小明"}
```

- 密码：8–128 位，必须同时包含字母与数字；昵称 1–20 字符。
- 201 返回令牌对，同时创建默认账户（现金 / 银行卡）与 11 个默认分类。
- 409：邮箱已注册。

### POST /auth/login

```json
{"email": "user@example.com", "password": "Passw0rd123"}
```

- 200 返回令牌对；401 `invalid_credentials`（不区分账号不存在与密码错误）。
- 按 IP + 邮箱限流，默认 5 分钟内 10 次，超限 429。

### POST /auth/refresh

```json
{"refreshToken": "<opaque token>"}
```

- 200 返回新的令牌对（旧 Refresh Token 立即作废）。
- 401 `refresh_token_reused`：使用了已作废令牌，服务端作废该用户全部刷新令牌。

### POST /auth/logout

```json
{"refreshToken": "<opaque token>"}
```

- 204；重复调用同样返回 204（幂等）。

### 令牌响应结构

```json
{
  "accessToken": "eyJ...",
  "refreshToken": "9xQ...",
  "tokenType": "Bearer",
  "expiresIn": 1800,
  "user": {"id": "…", "email": "user@example.com", "displayName": "小明", "createdAt": 1767225600000}
}
```

## 3. 用户

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/users/me` | 当前用户资料 |
| PATCH | `/users/me` | `{"displayName": "新昵称"}` |
| POST | `/users/me/password` | `{"currentPassword": "...", "newPassword": "..."}`，成功后作废全部刷新令牌 |

## 4. 账户

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/accounts` | 按 sortOrder 返回全部账户 |
| POST | `/accounts` | `{"name","type","initialBalanceCents","color"}` |
| PATCH | `/accounts/{id}` | 部分字段更新 |
| DELETE | `/accounts/{id}` | 有关联账单 / 转账时 409 |

```json
{"id":"…","name":"现金","type":"cash","initialBalanceCents":0,"color":"#f59e0b","sortOrder":1,
 "createdAt":1767225600000,"updatedAt":1767225600000}
```

## 5. 分类

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/categories` | 按类型与 sortOrder 返回 |
| POST | `/categories` | `{"name","type","icon","color"}` |
| PATCH | `/categories/{id}` | 已有账单时不允许修改 `type`（409） |
| DELETE | `/categories/{id}` | 有账单 / 周期规则 / 预算引用时 409 |

## 6. 账单

### GET /transactions

| 参数 | 类型 | 说明 |
|---|---|---|
| month | string | `YYYY-MM` |
| type | string | `income` / `expense` |
| accountId | string | 账户 |
| categoryId | string | 分类 |
| keyword | string | 备注模糊匹配 |
| dateFrom / dateTo | string | `YYYY-MM-DD`，闭区间 |
| sort | string | `date-desc`（默认）/ `date-asc` / `amount-desc` / `amount-asc` |
| page / pageSize | int | 默认 1 / 50，pageSize 上限 200 |

响应：

```json
{"items": [{"id":"…","type":"expense","amountCents":2500,"categoryId":"…","accountId":"…",
            "date":"2026-01-15","note":"午餐","createdAt":…,"updatedAt":…}],
 "page":1,"pageSize":50,"total":1,"pages":1}
```

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/transactions/{id}` | 详情（不属于当前用户 → 404） |
| POST | `/transactions` | `{"type","amountCents","categoryId","accountId","date","note"}` |
| PATCH | `/transactions/{id}` | 部分更新，校验分类类型与账户归属 |
| DELETE | `/transactions/{id}` | 204 |

## 7. 转账

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/transfers` | 支持 `month`、`accountId`、`dateFrom`、`dateTo`、`page`、`pageSize` |
| GET | `/transfers/{id}` | 详情 |
| POST | `/transfers` | `{"fromAccountId","toAccountId","amountCents","date","note"}`，两账户不能相同 |
| PATCH | `/transfers/{id}` | 部分更新 |
| DELETE | `/transfers/{id}` | 204 |

转账不进入收支统计，只影响账户余额。

## 8. 预算

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/budgets?month=YYYY-MM` | 列表（month 可省略） |
| PUT | `/budgets` | `{"month","categoryId","amountCents"}`，`categoryId=null` 表示总预算；同范围已存在则更新；并发冲突时服务端回滚后按更新处理，无法恢复时返回 409 |
| DELETE | `/budgets/{id}` | 204 |
| GET | `/budgets/overview?month=YYYY-MM` | 进度：`total` + `categories` |

```json
{"total": {"budgetId":"…","categoryId":null,"amountCents":100000,"usedCents":30000,
           "remainingCents":70000,"percent":30,"overspent":false},
 "categories": [{"budgetId":"…","categoryId":"…","amountCents":50000,"usedCents":30000,
                 "remainingCents":20000,"percent":60,"overspent":false}]}
```

## 9. 周期账单

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/recurring/rules` | 规则列表 |
| POST | `/recurring/rules` | `{"type","amountCents","categoryId","accountId","note","dayOfMonth","startMonth","enabled"}` |
| PATCH | `/recurring/rules/{id}` | 部分更新（含 `enabled`） |
| DELETE | `/recurring/rules/{id}` | 204 |
| POST | `/recurring/run` | 补生成到当前月的账单，幂等 |

`POST /recurring/run` 响应：

```json
{"generated": 2, "transactions": [{"id":"…","date":"2026-01-01","amountCents":1500, "...": "..."}]}
```

重复调用时 `generated` 为 0；多端同时调用不会产生重复账单。

## 10. 财务分析

### GET /analytics/overview

| 参数 | 默认 | 说明 |
|---|---|---|
| month | 必填 | 统计月份 `YYYY-MM` |
| months | 6 | 趋势月份数（1–24） |
| accountId | 全部 | 仅统计指定账户 |

```json
{
  "month": "2026-01",
  "months": [{"month":"2025-08","incomeCents":0,"expenseCents":0,"netCents":0}],
  "totals": {"incomeCents": 500000, "expenseCents": 30000, "balanceCents": 470000},
  "expenseCategories": [{"categoryId":"…","amountCents":30000,"percent":100}],
  "accounts": [{"accountId":"…","balanceCents":470000,"incomeCents":500000,"expenseCents":30000}],
  "totalAssetsCents": 470000,
  "budgets": {"total": null, "categories": []}
}
```

所有数值均由服务端基于真实账单聚合。

## 11. 备份与恢复

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/backup/export` | 返回带 `version: 1` 的完整快照 |
| POST | `/backup/import` | 校验后事务内覆盖当前用户数据，返回各实体数量 |

导入失败示例：`400 bad_request`，`{"message": "存在引用了不存在分类的账单，已终止导入"}`，
此时现有数据不会被修改。

## 12. 系统

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/health` | 存活检查（无需认证） |
| GET | `/health/db` | 数据库连通性检查 |
