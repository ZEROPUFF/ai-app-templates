# 简记账 — 测试报告（Finance Lite）

## 1. 测试环境

| 项 | 值 |
|---|---|
| 操作系统 | Windows |
| Node.js | v26.13.0 |
| npm | 11.20.0 |
| 依赖安装 | `npm ci`（来自仓库内 `package-lock.json`，未新增/升级依赖） |
| 浏览器/容器 | Vitest + jsdom（单元/逻辑测试）；未连接真实 Android 设备 |

## 2. 实际执行结果

| 命令 | 结果 | 说明 |
|---|---|---|
| `npm ci` | 通过 | 按锁文件安装依赖 |
| `npm run type-check` | 通过 | `vue-tsc --noEmit`，0 错误 |
| `npm run lint` | 通过 | `eslint .`，0 error / 0 warning |
| `npm run test` | 通过 | 5 个测试文件、20 条用例全部通过 |
| `npm run build` | 通过 | Vite 生产构建成功（345 modules） |

## 3. 测试用例清单

### tests/unit/money.spec.ts（4 条）

- 元 → 分：`12.34 → 1234`、`12.3 → 1230`、`12 → 1200`、`0.05 → 5`、带千分位空格输入
- 非法输入拒绝：空串、`0`、`0.00`、负数、三位小数、字母、科学计数法、以小数点开头
- 整数分精度：`0.1 + 0.2` 用整数分相加得到 `30`，不出现浮点误差
- `centsToInput`：`1234 → 12.34`、`1200 → 12`、`5 → 0.05`

### tests/unit/date.spec.ts（6 条）

- `shiftMonth` 跨年：`2026-01 - 1 月 → 2025-12`、`2026-12 + 1 月 → 2027-01`、`-12 月`
- `monthRange` 月末：2 月平年 28 日、闰年 29 日、12 月 31 日
- `isValidISODate`：接受真实日期，拒绝 `2026-02-30`、`2026-13-01`、`2026-1-1`、空串
- `monthOf` 从账单日期取月份 key
- `currentMonthKey` 符合 `YYYY-MM`
- `recentMonths` 跨年升序

### tests/unit/statistics.spec.ts（6 条）

- `summarize`：收入、支出分别累加，余额 = 收入 − 支出（含跨月账单）
- 空账本汇总为 0
- `filterByMonth`：`2026-12` 只命中 12 月账单（11-30 与 12-01 边界正确），不存在的月份返回空
- `filterByType`：收入 1 条 / 支出 3 条 / 全部 4 条
- `sortByDateDesc`：日期倒序，同日按创建时间倒序
- `groupByDate`：分组顺序、当日收入/支出小计、组内顺序

### tests/unit/format.spec.ts（3 条）

- `formatMoney`：正常值、0、分位补零、负数
- `formatSignedMoney`：收入 `+`、支出 `-`
- `formatDateLabel`：`2026-12-03 → 12月03日 周四`

### tests/unit/AppHeader.spec.ts（1 条）

- 组件渲染传入标题

## 4. 覆盖的业务风险点

| 风险 | 覆盖方式 |
|---|---|
| 收入和支出计算 | `summarize` 用例，含跨月数据 |
| 修改账单后的统计变化 | Store 每次写操作后 `load(true)` 重新读库，页面用同一份数据计算（逻辑层用例 + 代码路径确认） |
| 删除账单后的统计变化 | 同上，删除后重新加载全部账单 |
| 月份切换 | `shiftMonth` / `monthRange` / `filterByMonth` 跨年与月末用例（Lite 无月份切换 UI） |
| 分类筛选 | Lite 档不提供筛选（分类为固定常量） |
| 浮点误差 | `parseAmountToCents` 精度用例，全部金额整数分 |
| 输入校验 | 非法金额用例 + 表单行内错误提示 |

## 5. 浏览器功能冒烟（真实执行）

在 `npm run dev`（localhost:5199）上通过浏览器自动化实际走了一遍主流程：

1. 打开首页 → 显示「当前余额（元）」「总收入 0.00」「总支出 0.00」→ PASS
2. 点击「记支出」→ 输入金额 `12.34`、选择「餐饮」→ 保存 → 跳转账单页并提示「记账成功」→ PASS
3. 账单页出现「餐饮 无备注 -12.34」，总支出 `12.34` → PASS
4. 返回首页：总支出 `12.34`、最近账单出现该记录 → PASS
5. 刷新页面后：账单与统计仍然存在（IndexedDB 持久化）→ PASS

## 6. 未执行的验证（如实说明）

- 未执行 `npm run test:e2e`（Playwright 需要额外安装浏览器，且不属于本次静态检查链）。
- 未用浏览器自动化覆盖「编辑账单」和「左滑删除」两个手势流程（自动化滑动操作不稳定），这两条路径仅通过类型检查、逻辑单测与代码审查确认，未做 UI 自动化验证。
- 未连接 Android 真机/模拟器，未验证状态栏、软键盘在真实设备上的像素级表现。
- 未执行本地 Gradle 构建；APK 由 GitHub Actions 云端工作流构建，本轮未触发云端构建，因此**没有 APK 产物，也不声称 APK 已构建成功**。
- IndexedDB 读写未使用 fake-indexeddb 做单元测试（不新增依赖）；持久化由上述浏览器冒烟测试验证。
