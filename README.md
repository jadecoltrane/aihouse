# AIHouse · 粉色别墅娃娃屋

AI 小团队的可视化工作与生活空间：三层法式乡村微缩别墅、四位 AI 成员、任务状态、活动记录与完成里程碑。当前是 Hatch TypeScript Space，面向桌面、移动端和 Widget。

## 当前开发基线（2026-12-12）

- 建筑、空房、阶段三法式精装与家具交互点已进入 main；别墅主线基线 [ba11992](https://github.com/jadecoltrane/aihouse/commit/ba11992c1ebdddeee31bdf92eb9b68f81a5b32f8)。
- 四个 GLB 角色资源已入库并统一目录；目前尚未接入 Three.js 场景。团队栏、成员面板与 Widget 使用的四张 PNG/JPG 头像继续保留；不再显示的旧 2D 姿势贴图已移除。
- 最新场景合并提交记录：147 draw calls（预算 150）、129 meshes、110,431 triangles；类型检查与场景/家具检查通过。共面检测仍未通过（1307 clusters），真机及四角色同时渲染待验证。这些是历史测试记录，不是本次整理的新测试结果。

## 目录

| 路径 | 职责 |
| --- | --- |
| [client/src/house/](client/src/house/) | 建筑、屋顶、家具、材质、庭院、视角与空间配置 |
| [client/src/scene.tsx](client/src/scene.tsx) | Three.js 场景、相机、灯光、渲染 |
| [client/src/team.tsx](client/src/team.tsx) | 成员映射、状态、头像裁切 |
| [client/src/assets/](client/src/assets/) | 四张仍在使用的界面头像 |
| [assets/models/](assets/models/) | 四个当前 GLB 模型和版本清单 |
| [server/src/](server/src/) | 服务端 actions、任务事件总线、数据库 schema |
| [drizzle/](drizzle/) | 数据库迁移 |
| [scripts/](scripts/) | 场景、家具、共面检测脚本 |
| [docs/specs/](docs/specs/) | 施工单、设计勘误、防闪规则 |
| [docs/models/](docs/models/) | 模型交接、集成约定与历史记录 |

## 当前角色模型

| 角色 | 后端成员 ID | 模型 | 版本 | 动作数 |
| --- | --- | --- | --- | --- |
| 小叽 | chii | [chii.glb](assets/models/chii.glb) | v21 跪坐发裙修复 | 16 |
| Gemini | gemini | [gemini.glb](assets/models/gemini.glb) | v14 短裙椅坐修复 | 14 |
| GPT | codex | [gpt.glb](assets/models/gpt.glb) | v9 优化 | 14 |
| Grok | grok | [grok.glb](assets/models/grok.glb) | v13 优化 | 14 |

共 58 个动画；版本、原文件名、字节数与 SHA-256 见 [manifest.json](assets/models/manifest.json)。模型约 12.30 MB（十进制）。小叽 v21 与 Gemini v14 已替换旧版，实际家具接触、Blender 渲染及运行时集成仍待验证。仓库路径不等于运行时 URL；接入前须确认 SDK 资源打包方式。

## 开发与检查

技术栈：React 19、TypeScript、Three.js、Bun、Drizzle ORM、Hatch Space SDK。

仓库定义了 `typecheck`、`check:scene`、`check:coplanar` 检查脚本（见 [package.json](package.json)）。构建、审计和发布须遵守 [AGENTS.md](AGENTS.md) 的 web artifact builder 流程；普通 Bun 构建不能替代平台发布。不要直接修改已构建产物或运行中的 app.db。

## 下一步

1. 确认 GLB 运行时资源路径，接入 GLTFLoader 和动画控制器。
2. 保留现有成员 ID，匹配家具交互点、角色比例与动画。
3. 验证坐垫、床面、厨房台面及动作过渡；处理共面问题并在真机测量完整场景性能。
4. 在此基础上再推进寻路、任务驱动行为和角色互动。

具体模型约定见 [当前交接文档](docs/models/README.md)。本次目录整理不改变别墅几何、材质、家具、后端逻辑或数据库。
