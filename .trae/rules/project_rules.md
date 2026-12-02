# TRAE CN 项目规则

开始任何应用开发或修改任务前，**必须先完整阅读项目内的三份规范文件**：
1. `ai_app_rules/AGENTS.md`（总规则、固定 Vue3 + Vant 4 + Dexie + Capacitor 技术栈、包名注入与交付标准）
2. `ai_app_rules/app-types.md`（应用类型识别与设计模式）
3. `ai_app_rules/tiers.md`（Lite / Standard / Advanced 档位边界）

执行铁律：
- 收到需求后先按 `AGENTS.md` 第 5 节输出精简方案（含 `display_name`、`package_name`、页面清单、数据模型、能力边界），**等用户确认后再写代码**。
- 编码完成后必须在终端执行并全部通过：
  `npm run type-check && npm run lint && npm run test && npm run build`
- 同步更新 `capacitor.config.ts`、`android/app/build.gradle`（只改 `applicationId`/`versionCode`/`versionName`）和 `strings.xml`。
