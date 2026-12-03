# 记账本 — Finance Standard

完整的个人记账 Android 应用（Finance 母版 Standard 档）。在 Lite 的收支记账基础上增加自定义分类、月度与分类统计、历史月份切换、账单搜索/筛选/排序和图表统计。Vue 3 + TypeScript + Vite + Vant 4 + Capacitor 7 + Dexie（IndexedDB），纯本地运行。

## 功能

- 收入/支出账单新增、编辑、删除（金额、分类、日期、备注）
- 自定义收支分类：新增、重命名、换图标、换颜色、排序值、删除（被引用时阻止）
- 月度收支统计与历史月份切换
- 分类统计（金额、笔数、占比）与近 6 个月收支趋势
- 账单搜索（备注关键字）、按分类筛选、按日期区间筛选、四种排序
- 手写 SVG 图表：6 个月柱状图 + 分类占比环形图
- 数据保存在设备 IndexedDB，重开应用后仍然存在

## 页面

| 路由 | 页面 | 说明 |
|---|---|---|
| `/` | 首页 | 月份切换、当月收入/支出/结余、快捷记账、当月最近账单 |
| `/record` | 记一笔 | 支出/收入、金额、分类、日期、备注 |
| `/record/:id` | 编辑账单 | 复用记账表单并回填 |
| `/bills` | 账单 | 搜索、类型/分类/日期筛选、排序、分组列表、左滑删除 |
| `/categories` | 分类管理 | 收入/支出分类的增删改与排序 |
| `/statistics` | 统计 | 月份切换、6 个月柱状图、分类环形图与排名 |

底部 Tabbar：首页 / 记账 / 账单 / 分类 / 统计。

## 技术栈

- Vue 3.5（`<script setup>`）、TypeScript strict、Vue Router 4（hash）、Pinia
- Vant 4 为唯一 UI 库；图表为内联 SVG，未引入任何图表依赖
- Dexie 4 / IndexedDB：`finance-standard` 库，页面只通过 `src/database` 仓储层访问
- Capacitor 7 Android 容器：状态栏、软键盘、返回键已适配

## 本地开发

```bash
npm ci
npm run dev
npm run type-check
npm run lint
npm run test
npm run build
```

Android APK 只通过 GitHub Actions 云端构建（构建目标选择 `generated/finance/standard`），本地不执行 Gradle。

## Android 应用标识

- 应用名：记账本
- applicationId / appId：`com.apkfactory.finance.standard`
- versionCode 1 / versionName 1.0.0
- namespace 沿用基础母版 `com.apkfactory.app`

## 金额与数据规则

- 金额以「分」为单位的整数存储与计算，不使用浮点累加
- 统计全部来自真实账单；增删改后 Store 强制重新读库，首页/账单/统计保持一致
- 分类被账单引用时无法删除；同一类型至少保留一个分类
- 无服务器、无账号、无云同步

详细设计见 [docs/requirements.md](docs/requirements.md)、[docs/data-model.md](docs/data-model.md)、[docs/pages.md](docs/pages.md)、[docs/test-report.md](docs/test-report.md)。
