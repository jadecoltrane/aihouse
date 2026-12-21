# 粉色别墅现行规范 · 总入口

> 现行规范只在本目录（2026-12-21 审计归位）。历史施工基线与旧方案在 `docs/archive/`，不覆盖现行规范与运行代码。

## 现行专项规范

| 要改什么 | 先看 |
| --- | --- |
| 全屋规则、空间与验收 | [别墅总规范](villa-standards.md) |
| 场景改动同类排查 | [anti-whack-a-mole](anti-whack-a-mole.md) |
| 空间/插槽单一源 | [spatial-reality](spatial-reality.md) |
| 建筑/装饰挂载 API | [architecture-mounts](architecture-mounts.md) |
| 当前家具布局图 | [as-built-interior](as-built-interior.md) |
| 分层加载与视角（方案 A） | [分层加载与视角方案](分层加载与视角方案.md) |
| 手机三主页面、工具页、单聊与 UE 路径 | [别墅功能 UI](07-villa-functional-ui.md) |
| 移动渲染、计数口径与真机 | [手机场景预算](mobile-scene-budget.md)（面数/绘制以 sceneBudget.ts 代码为准） |
| 四人站位、待机与动作接入 | [角色动作](08-resident-actions.md) · [模型交接](../models/README.md) |
| 角色配件、材质和虹膜验收 | [配件与虹膜工作流](resident-accessories-and-eyes.md) |
| 防闪规则 | [04-anti-flicker-rules](04-anti-flicker-rules.md) |
| 夜景灯光 | [小屋夜景灯光-优化规范](小屋夜景灯光-优化规范.md) |
| 角色光照（待派活） | [统一赛璐璐光照-材质阴影规范](统一赛璐璐光照-材质阴影规范.md) |
| 大文件、原画和内部证据 | [素材规范](repository-assets.md) |

## 反向指向

- 项目计划与设计转向（精简人话）：远端 Memory 仓库 `jadecoltrane/Memory` 的 `projects/粉色别墅重构/00-plan.md` 与 `01-devlog.md`。
- 施工单与项目计划打架时：坐标、尺寸、改法以本目录文件为准；目标、范围、阶段划分以远端 00-plan 为准。
