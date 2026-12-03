# Finance 应用母版（Lite / Standard / Advanced）

财务管理类 Android 应用母版三件套。三个版本都从基础母版 `vue3-capacitor` 复制生成、可独立运行、独立构建，使用同一套固定技术栈与设计语言，功能规模按档位递进。

```text
generated/finance/
├── lite/       简记账    com.apkfactory.finance.lite
├── standard/   记账本    com.apkfactory.finance.standard
└── advanced/   财务管家  com.apkfactory.finance.advanced
```

## 功能对比

| 功能 | Lite 简记账 | Standard 记账本 | Advanced 财务管家 |
|---|:---:|:---:|:---:|
| 收入 / 支出记账 | ✅ | ✅ | ✅ |
| 账单编辑 / 删除 | ✅ | ✅ | ✅ |
| 总收入 / 总支出 / 余额 | ✅（全部账单） | ✅（按月，可切月） | ✅（按月，可切月） |
| 账单列表 | ✅ 按日分组 | ✅ 按日分组 + 当日小计 | ✅ 按日分组 + 当日小计 |
| 本地持久化（IndexedDB/Dexie） | ✅ | ✅ | ✅ |
| 固定内置分类 | ✅ 11 个 | ✅ 可自定义 | ✅ 可自定义 |
| 自定义收支分类管理 | — | ✅ 增删改/图标/颜色/排序 | ✅ 增删改/图标/颜色 |
| 月度收支统计 | — | ✅ | ✅ |
| 分类统计 / 占比 | — | ✅ | ✅ |
| 历史月份切换 | — | ✅ | ✅ |
| 账单搜索（备注） | — | ✅ | ✅ |
| 按分类筛选 | — | ✅ | ✅ |
| 按日期区间筛选 | — | ✅ | ✅ |
| 账单排序 | — | ✅ 4 种 | ✅ 4 种 |
| 图表（手写 SVG） | — | ✅ 近 6 月柱状图 + 分类环形图 | ✅ 柱状图 + 结余折线 + 环形图 + 账户分布 |
| 多账户管理 / 实时余额 | — | — | ✅ |
| 账户间转账（不计收支） | — | — | ✅ |
| 月度总预算 | — | — | ✅ |
| 分类预算 / 使用进度 / 超支提示 | — | — | ✅ |
| 周期性收入与支出 | — | — | ✅ 启动自动补生成 |
| 财务趋势 / 多维度分析 | — | — | ✅ 可切换账户 |
| 数据导出 / 导入（JSON） | — | — | ✅ 校验 + 二次确认 |
| 本地备份 / 恢复（≤5 份） | — | — | ✅ |
| 清空数据 / 关于 | — | — | ✅ |
| 页面数（路由组） | 4 | 6 | 9 |
| 数据表 | 1 | 2 | 6 |
| 单元/逻辑测试 | 20 | 43 | 76 |
| Tabbar | 首页/记账/账单 | 首页/记账/账单/分类/统计 | 首页/记账/账单/分析/我的 |

三个版本均不包含：账号登录、云同步、多设备同步、服务器端功能、任何网络请求。

## 目录结构（每个版本相同）

```text
<version>/
├── src/
│   ├── components/   通用组件（账单行、图表等）
│   ├── constants/    分类/账户等常量与默认数据
│   ├── database/     Dexie 数据访问层（页面禁止直连）
│   ├── layouts/      页面布局与底部 Tabbar
│   ├── router/       hash 路由
│   ├── services/     统计、筛选、账户余额、预算、周期、快照（纯函数）
│   ├── stores/       Pinia 账本状态
│   ├── styles/       设计令牌与 Vant 主题映射
│   ├── types/        TypeScript 类型
│   ├── utils/        金额、日期、格式化、日志
│   └── views/        页面
├── tests/unit/       Vitest 单元/逻辑测试
├── tests/e2e/        Playwright 用例（未在本次执行）
├── android/          Capacitor Android 工程（applicationId 已注入）
├── docs/             requirements / data-model / pages / test-report
├── README.md
├── capacitor.config.ts
└── package.json / package-lock.json
```

## 统一规则

- 金额一律以「分」为单位的整数存储与计算，不使用浮点累加。
- 业务数据只经 `src/database` 仓储层读写 IndexedDB。
- 所有统计、余额、预算进度均由真实账单/转账计算，无写死演示数据。
- 增删改后 Store 重新读库，页面之间数据一致。
- 日期使用 `YYYY-MM-DD`（本地时区）与月份 key `YYYY-MM`，月份边界由 `monthRange()` 计算。
- 转账是独立实体，不计入收入/支出。
- 无服务器、无账号、无云端同步；不申请任何 Android 危险权限。

## 本地检查

在任一版本目录下：

```bash
npm ci
npm run type-check
npm run lint
npm run test
npm run build
```

## Android 云端构建

GitHub Actions 工作流 `.github/workflows/build-android.yml` 已支持构建目标选择：

| 输入 | 可选值 |
|---|---|
| `app_dir` | `generated/finance/lite`、`generated/finance/standard`、`generated/finance/advanced` |
| `build_type` | `debug`、`release` |

工作流会先校验 `app_dir` 属于上述三个目录（运行时白名单），再在该目录执行 `npm ci → type-check → lint → test → build → npx cap sync android`，随后用 Gradle 构建 APK，并按 `apk-<lite|standard|advanced>-<debug|release>-<run_number>` 上传产物；Release 仍需签名 Secrets 并通过 `apksigner verify`。

本仓库未在本地执行任何 Gradle 构建，本轮也未触发云端构建，因此当前**没有 APK 产物**。

## 本次验证结论

| 版本 | type-check | lint | test | build |
|---|---|---|---|---|
| lite | 通过 | 通过（0 警告） | 20/20 通过 | 通过 |
| standard | 通过 | 通过（0 警告） | 43/43 通过 | 通过 |
| advanced | 通过 | 通过（0 警告） | 76/76 通过 | 通过 |

另对三个版本各做了一次浏览器功能冒烟（真实点击、真实 IndexedDB 写入），结果见各自 `docs/test-report.md`。未做 Android 真机验证，未产出 APK。

## 三个版本的已知限制

- **Lite**：仅内置分类，不支持筛选/统计/图表/多账户。
- **Standard**：不支持多账户、转账、预算与周期账单；不含导入导出。
- **Advanced**：导出依赖浏览器下载能力，部分 Android WebView 若不接管下载会失败（可用本地备份兜底）；未在真机验证。
- 三者均未执行 Playwright e2e，未在 Android 真机/模拟器上验证状态栏与软键盘表现。
