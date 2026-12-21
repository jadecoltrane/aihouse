# AIHouse · 粉色别墅娃娃屋

三层微缩别墅、四位 AI 成员、日常聊天和项目工作台（手账入口已撤，后端保留屋规与共同记忆）。使用 React、Three.js、Bun、Drizzle 和 Hatch Space SDK。

## Jade 从这里开始

继续在这座别墅里做 AI 协作。优先让你只说一次需求，就能看到谁接了、交给谁检查、最后得到什么。

| 你想做什么 | 去哪里 |
| --- | --- |
| 交代一件事 | 跟小叽说，或在工作台点「＋ 派发任务」，核对确认页后派出。别墅聊天不派活 |
| 安排谁做什么 | 工作台项目页的「角色分工」：施工、架构、技术美术、复核、需求翻译 |
| 登记项目、看进度和拍板 | 打开别墅手机里的工作台。登记项目不会启动任务 |
| 知道做到哪了 | 看[步骤地图](docs/STEPS.md)。第 5 步中的真实任务联调是近期重点 |
| 让新 AI 接手 | 看[文档目录、重构清单和交接说明](docs/README.md) |

工作台已加入「派发任务」和项目「角色分工」（代码已进 main，空间发布与真实成员联调待确认）。工作标记过期只表示缺少新报告，不代表任务完成。代码与 Muse 上线分开验收。

## 代码入口

| 路径 | 职责 |
| --- | --- |
| [client/src/App.tsx](client/src/App.tsx) | 别墅页面和交互状态，手机内的工作台和聊天由 [VillaPhone](client/src/VillaPhone.tsx) 组织 |
| [client/src/scene.tsx](client/src/scene.tsx) | 相机、渲染循环、天气和角色加载 |
| [client/src/house/](client/src/house/) | 建筑、家具、室内外场景、视角和空间配置 |
| [client/src/villaResidents.ts](client/src/villaResidents.ts) | 站位、按可见楼层分批加载、显示与释放 |
| [server/src/](server/src/) · [drizzle/](drizzle/) | 服务端操作、数据模型和迁移 |
| [status-bridge/](status-bridge/) | 主机端状态同步和工作台流程 |
| [scripts/](scripts/) | 离线检查，入口见[别墅总规范](docs/specs/villa-standards.md) |

现行规范统一从 [docs/specs](docs/specs/README.md#现行专项规范) 进入：全屋、手机 UI、渲染预算、角色动作、素材入库。历史施工记录不覆盖现行规范。

## 运行资源和验证

远景用完整外壳不加载住户，双击房子进中景看贴图小人，点人物进近景 GLB；桌面与手机同一套分层逻辑。打包需要八份同源 GLB，路径见[模型交接](docs/models/README.md)。克隆仓库不会下载运行模型或平台 SDK。参考图和原始模型按[素材规范](docs/specs/repository-assets.md)在仓库外维护。

- `bun run check:core` 是手机、聊天、工作台和派活的统一离线入口；[平台与真机验收](docs/README.md#验证入口)另行执行。
- `bun run check:scene` 检查场景类型和别墅规范。
- `bun run check:spatial` 检查空间、人物站位与相邻区域。
- `bun scripts/check-resident-loading.mjs` 离线检查加载顺序、请求失败和退出清理。
- `bun run typecheck` 需要 Hatch SDK 和平台生成的类型。
- `bun run check:repo-assets` 检查暂存区素材。

构建和发布见 [AGENTS.md](AGENTS.md)，协作和验收见 [WORKFLOW.md](WORKFLOW.md)。不要修改已构建产物或运行中的 app.db。
