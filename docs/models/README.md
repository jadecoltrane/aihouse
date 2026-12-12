# 四角色模型 · 当前交接（2026-12-12）

本页为当前发布索引，原 v17 交接文档保留为[历史记录](https://github.com/jadecoltrane/aihouse/blob/afa288d4589e60943d31301646f0ddbc439de55e/docs/models/history/%E4%BA%A4%E6%8E%A5%E6%96%87%E6%A1%A3-%E5%8A%A8%E4%BD%9Cv17.md)。原始发布说明中的检查结论为历史记录；当前版本以 [manifest.json](../../assets/models/manifest.json) 为准。

## 文件与身份

| 角色 | 成员 ID | Figure | 模型路径（仓库根目录相对） | 版本 | 动作数 |
| --- | --- | --- | --- | --- | --- |
| 小叽 | chii | chick | assets/models/chii.glb | v18 RestCushion 修复 | 16 |
| Gemini | gemini | gemini | assets/models/gemini.glb | v12 优化 | 14 |
| GPT | codex | codex | assets/models/gpt.glb | v9 优化 | 14 |
| Grok | grok | grok | assets/models/grok.glb | v13 优化 | 14 |

更新时保持英文文件名和成员 ID 稳定，更新 manifest 中的版本、来源文件名、大小与校验值。GPT 的显示名称是 GPT，后端 ID 仍为 codex；不迁移数据库身份。

## 版本变化

- 小叽 v18：根据原发布说明，相比 v17 仅 Outer_Skirt 与 Hair_and_Ears 的两个形变位置 accessor 发生变化；动画数据不变。
- Gemini v12、GPT v9、Grok v13：采用优化版；原发布说明记录规范化 GLB JSON、accessor 字节与嵌入图像数据和对应原版一致。
- Grok 延续无脸版本线，保留原设计。
- 目录整理直接复用原 Git blob；不重编码、不缩放、不重新导出 GLB。原 SHA-256 值来自发布清单。

## 模型与家具接口

依据历史交接与现有 [furnitureConfig.ts](https://github.com/jadecoltrane/aihouse/blob/afa288d4589e60943d31301646f0ddbc439de55e/client/src/house/furnitureConfig.ts)：

- 角色基准 H = 1.0 m，保持原比例；交接记录中的挂点为 socket_head、socket_hand_r、socket_back。
- 楼层站位使用 FurnitureSlot 的 x/y/z 与 facingDeg；y 为所在楼面的世界高度。不要重复叠加动画已包含的高度偏移。
- 椅面 0.34、沙发 0.30、茶室坐垫 0.11、床面 0.36 m；历史交接的厨房台面目标 0.62 m、床铺占地 0.68 × 1.08 m。
- 茶室 RestCushion、厨房 Cooking、床铺 Sleep、办公 Typing、餐桌 Eat、沙发 Sit/Talk 是建议的接入映射。现有 SlotAction 尚未区分 RestCushion，需要在接入阶段明确映射；浇花和寻路仍待实现。
- 现有头像图继续用于团队栏与 Widget；GLB 资源不代表运行时已加载。

## 验证边界和待办

本压缩包仅包含四个 GLB、模型清单和当前交接文档。打包前从 GitHub 取回四个 GLB，核对实际 SHA-256、字节数和模型内动作数：共 58 个动作。未在此打包环节重新进行 Blender 渲染或实景测试。

原发布说明记录了 GLB v2 文件头、accessor 范围、动画名称与数据对比，但未进行实际渲染、完整 glTF Validator 或场景兼容性测试。本次仅整理仓库路径与文档，不重新进行模型几何验证。原历史交接中的验证结果与已知限制原样保留。

- [ ] 确认 Hatch SDK 静态资源打包与加载路径。
- [ ] 实现 GLTFLoader、AnimationMixer、角色状态与动作映射。
- [ ] 检查 RestCushion、Cooking、Eat、Sleep 的接触、穿模及过渡。
- [ ] 检查头发/尾巴无物理的限制以及椅子、桌边匹配。
- [ ] 重新评估整屋与四角色同时渲染的 draw calls、三角面、帧率和移动端表现。
- [ ] 复审共面检测未通过项，不为消除统计数字盲目修改建筑。
