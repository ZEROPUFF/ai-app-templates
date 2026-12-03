# 财务管家 — Finance Advanced

功能完整的个人财务管理 Android 应用（Finance 母版 Advanced 档）。在 Standard 的记账与统计之上，增加多账户、账户转账、月度/分类预算、周期收支、财务趋势分析，以及数据导入导出与本地备份恢复。Vue 3 + TypeScript + Vite + Vant 4 + Capacitor 7 + Dexie（IndexedDB），纯本地运行，无服务器与账号。

## 功能

- 收入/支出账单：新增、编辑、删除；自定义收支分类
- 多账户管理：现金/银行卡/钱包/信用卡，初始余额、账户配色、实时余额
- 账户间转账：独立实体，只影响两端账户余额，绝不计入收入/支出
- 月度预算与分类预算：按月份设置，展示已用/剩余/百分比，超支高亮
- 周期性收入/支出：每月固定日期自动补生成到期账单，同一规则同月不重复
- 账单页：月份、类型（含转账）、账户、分类、日期区间、关键字筛选 + 四种排序 + 按日分组
- 财务分析：近 6 个月收支柱状图、结余走势折线、分类占比环形图、账户分布、预算执行
- 数据导出/导入：带版本号的 JSON 文件，导入前完整校验 + 二次确认覆盖
- 本地备份：最多 5 份快照，可恢复/删除（Capacitor Preferences）
- 设置页：账本入口、导入导出、备份恢复、清空数据、关于

## 页面

| 路由 | 页面 | 说明 |
|---|---|---|
| `/` | 首页 | 总资产、账户余额、本月收支、预算摘要、快捷入口、最近记录 |
| `/record`、`/record/:id` | 记账 | 支出/收入、金额、分类、账户、日期、备注 |
| `/transfer`、`/transfer/:id` | 转账 | 转出/转入账户、金额、日期、备注 |
| `/bills` | 账单 | 月份/类型/账户/关键字筛选、排序、分组、编辑/删除 |
| `/accounts` | 账户管理 | 账户增删改、余额与收支小计 |
| `/categories` | 分类管理 | 收入/支出分类增删改 |
| `/budgets` | 预算管理 | 预算 Tab（总/分类预算、进度）+ 周期账单 Tab（规则增删改、启用开关） |
| `/analysis` | 财务分析 | 账户过滤、趋势、分类占比、账户分布、预算概览 |
| `/settings` | 设置（我的） | 导入导出、备份恢复、清空数据、关于 |

底部 Tabbar：首页 / 记账 / 账单 / 分析 / 我的。

## 技术栈

- Vue 3.5（`<script setup>`）、TypeScript strict、Vue Router 4（hash）、Pinia
- Vant 4 为唯一 UI 库；图表全部为手写内联 SVG，未引入图表依赖
- Dexie 4 / IndexedDB：`finance-advanced` 库（6 张表）
- Capacitor 7：状态栏、软键盘、返回键适配；Preferences 用于本地快照

## 本地开发

```bash
npm ci
npm run dev
npm run type-check
npm run lint
npm run test
npm run build
```

Android APK 只通过 GitHub Actions 云端构建（构建目标选择 `generated/finance/advanced`），本地不执行 Gradle。

## Android 应用标识

- 应用名：财务管家
- applicationId / appId：`com.apkfactory.finance.advanced`
- versionCode 1 / versionName 1.0.0
- namespace 沿用基础母版 `com.apkfactory.app`

## 金额与一致性规则

- 金额一律整数分；收入、支出、转账、预算全部由整数分计算
- 账户余额 = 初始余额 + 收入 − 支出 + 转入 − 转出
- 删除账户前检查账单与转账引用，被引用时阻止并说明原因
- 删除分类前检查账单引用；同类型至少保留一个分类
- 删除账单/转账/预算/账户后，首页、账单、分析、预算进度同步刷新
- 无后端、无账号、无云同步

详细设计见 [docs/requirements.md](docs/requirements.md)、[docs/data-model.md](docs/data-model.md)、[docs/pages.md](docs/pages.md)、[docs/test-report.md](docs/test-report.md)。
