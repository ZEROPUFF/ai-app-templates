# 简记账 — Finance Lite

个人记账 Android 应用（Finance 母版 Lite 档）。Vue 3 + TypeScript + Vite + Vant 4 + Capacitor 7 + Dexie（IndexedDB），纯本地运行，无账号、无网络请求。

## 功能

- 记录收入 / 支出：金额、分类、日期、备注
- 编辑、删除账单（删除前二次确认）
- 首页显示总收入、总支出、当前余额（全部由真实账单汇总）
- 最近 5 条账单预览，一键进入全部账单
- 账单按日期分组，展示每日小计；点击编辑，左滑删除
- 数据保存在设备 IndexedDB，关闭应用后重新打开仍然存在
- 内置 11 个收支分类（Lite 档不提供分类管理）

## 页面

| 路由 | 页面 | 说明 |
|---|---|---|
| `/` | 首页 | 余额卡片、总收入/总支出、快捷记账、最近账单 |
| `/record` | 记一笔 | 支出/收入切换、金额、分类、日期、备注 |
| `/record/:id` | 编辑账单 | 复用记账表单，保存后回到账单列表 |
| `/bills` | 账单 | 全部账单按日期分组、每日小计、左滑删除 |

## 技术栈

- Vue 3.5（`<script setup>` + Composition API）、TypeScript strict、Vue Router 4（hash 模式）
- Vant 4（唯一 UI 库）、Pinia（跨页面共享账单状态）
- Dexie 4 / IndexedDB：业务数据唯一存储，页面只通过 `src/database` 仓储层读写
- Capacitor 7：Android 容器；状态栏、软键盘、返回键均已配置

## 本地开发

```bash
npm ci
npm run dev
npm run type-check
npm run lint
npm run test
npm run build
```

Android APK 只通过 GitHub Actions 云端构建（根目录 `.github/workflows/build-android.yml`，构建目标选择 `generated/finance/lite`），本地不执行 Gradle。

## Android 应用标识

- 应用名：简记账
- applicationId / appId：`com.apkfactory.finance.lite`
- versionCode 1 / versionName 1.0.0
- namespace 沿用基础母版 `com.apkfactory.app`（类包名不随 applicationId 变化）

## 数据与金额规则

- 金额统一以「分」为单位的整数存储与计算，绝不使用浮点数直接相加
- 账单日期格式 `YYYY-MM-DD`（本地时区），月份 key 为 `YYYY-MM`
- 删除账单后余额与统计立即由剩余账单重新计算
- 无服务器、无账号、无云同步

详细设计见 [docs/requirements.md](docs/requirements.md)、[docs/data-model.md](docs/data-model.md)、[docs/pages.md](docs/pages.md)、[docs/test-report.md](docs/test-report.md)。
