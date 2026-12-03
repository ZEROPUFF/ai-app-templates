# 财务管家 — 需求与实现说明（Finance Advanced）

## 1. 应用定位

```json
{
  "primary_type": "finance",
  "secondary_types": ["records", "analytics", "management"],
  "selected_tier": "advanced",
  "network_mode": "local",
  "backend_required": false,
  "native_capabilities": ["preferences-storage"]
}
```

- 主要类型：财务管理（finance）。
- 辅助类型：记录（records）、分析（analytics）、管理（management）。
- 档位：Advanced。9 个页面/路由组、6 张数据表、多实体关联与状态流转。
- 网络模式：`local`；无服务器、无账号、无云同步。
- 原生能力：Capacitor Preferences（本地快照存储），不申请任何 Android 权限。

## 2. 功能范围（已实现）

| 编号 | 功能 | 实现位置 |
|---|---|---|
| 1 | 收入/支出 CRUD | `RecordView.vue` + `finance` store |
| 2 | 自定义分类 | `CategoriesView.vue`、`categories` 表 |
| 3 | 月度/分类统计 | `statistics.ts`、`AnalysisView.vue` |
| 4 | 月份切换、搜索、筛选、排序 | `BillsView.vue`、`ledger.ts` |
| 5 | 图表 | `MonthlyBarChart.vue`、`NetTrendChart.vue`、`DonutChart.vue`（内联 SVG） |
| 6 | 多账户管理 | `AccountsView.vue`、`accounts` 表 |
| 7 | 账户余额 | `computeAccountBalances()` |
| 8 | 账户转账 | `TransferView.vue`、`transfers` 表 |
| 9 | 月度总预算 | `BudgetsView.vue`、`budgets` 表（`categoryId = null`） |
| 10 | 分类预算 | 同上（`categoryId` 指定分类） |
| 11 | 预算使用进度 | `computeBudgetProgress()`，进度条与超支高亮 |
| 12 | 周期性收支 | `recurring.ts` + 预算页「周期账单」Tab，启动时补生成 |
| 13 | 财务趋势分析 | `AnalysisView.vue`：6 个月柱状图 + 结余折线 |
| 14 | 多维度统计 | 分类占比、账户分布、预算执行，可切换账户过滤 |
| 15 | 数据导入 | 文件选择 → `parseSnapshot()` 校验 → 二次确认覆盖 |
| 16 | 数据导出 | `Blob` + `<a download>` 下载带版本号 JSON |
| 17 | 本地备份与恢复 | `backup.ts` + Preferences，最多 5 份快照 |
| 18 | 设置与清空数据 | `SettingsView.vue`，强确认 |

## 3. 明确不做

- 不提供账号登录、云同步、多设备同步
- 不提供服务器端报表或第三方 API 对接
- 不做银行卡直连/账单自动导入
- 不做多币种换算（金额统一按人民币「分」处理）

## 4. 页面与关键流程

1. 首页：查看总资产与账户余额 → 记录支出/收入/转账 → 查看本月预算进度与最近记录。
2. 记账：金额 → 分类 → 账户 → 日期 → 备注 → 保存；编辑时回填。
3. 转账：选择转出/转入账户（可一键交换）→ 金额 → 日期 → 保存；账户余额立即变化，收支统计不变。
4. 账单：按月份/类型/账户/关键字筛选，按日分组；点击编辑，左滑删除（转账同样可删除）。
5. 账户：新增/编辑账户（名称、类型、初始余额、颜色）；被引用账户禁止删除。
6. 预算：切换月份 → 设置总预算/分类预算 → 查看已用、剩余、百分比；「周期账单」Tab 管理规则。
7. 周期账单：保存规则后立即补生成到期账单；应用启动时自动补齐（每会话一次）。
8. 分析：账户过滤 → 6 个月趋势、结余走势、分类占比、账户分布、预算概览。
9. 设置：导出 JSON、导入 JSON、创建/恢复/删除本地备份、清空全部数据、关于。

## 5. 业务规则

- 金额：正整数分；输入最多两位小数且 > 0；账户初始余额可为负（信用卡）。
- 转账：转出与转入账户必须不同；转账不计入收入/支出，只影响两端账户余额。
- 预算：同月同范围唯一（`budgetId(month, categoryId)`）；只统计当月真实支出；预算为 0 时百分比按 0 处理，超出标记超支。
- 周期账单：`dayOfMonth` 限制 1–28；当月天数不足时取当月最后一天；只生成日期 ≤ 今天的账单；`lastAppliedMonth` 防止重复生成。
- 删除账户：存在关联账单/转账时阻止，并提示引用数量。
- 删除分类：被账单引用时阻止；同类型最后一个分类不可删除。
- 导入：校验版本、数组字段、金额为整数、日期格式、账户/分类引用、id 唯一；失败时给出中文错误且不修改现有数据。
- 清空/恢复/导入覆盖：均需二次确认。

## 6. 验收条件

- 新增支出后：账户余额减少、本月支出增加、预算进度增加，三者一致。
- 转账后：转出账户减少、转入账户增加、总收入/总支出不变。
- 删除账单后：余额、统计、预算进度同步回退。
- 修改分类名称后：账单列表与分析图表显示新名称。
- 周期规则跨月启动时补生成正确日期，且不会重复生成。
- 导出文件可被导入并完整还原；恢复快照后数据与备份时一致。
- 刷新/重开应用后数据仍然存在。

## 7. 依赖与约束

- 固定技术栈，未新增任何依赖。
- 数据只经 `src/database` 仓储层访问；页面与 Store 不直接使用 Dexie。
- APK 由 GitHub Actions 云端构建，本地不执行 Gradle。
