# 四角色模型 · 当前交接（2026-12-12）

最新运行包见下方「手机接入包」。此处为历史索引，原 v17 交接文档保留为[历史记录](../archive/models/交接文档-动作v17.md)。原始发布说明中的检查结论为历史记录；历史版本见 [manifest.json](https://github.com/jadecoltrane/aihouse/blob/edffcc7d72fe04f392a2486333b3cb0e0e5a7978/assets/models/manifest.json)。

## 文件与身份（历史动作包）

| 角色 | 成员 ID | Figure | 模型路径（仓库根目录相对） | 版本 | 动作数 |
| --- | --- | --- | --- | --- | --- |
| 小叽 | chii | chick | assets/models/chii.glb | v21 跪坐发裙修复 | 16 |
| Gemini | gemini | gemini | assets/models/gemini.glb | v14 短裙椅坐修复 | 14 |
| GPT（共享模型） | gpt-chat / gpt-astra | codex | assets/models/gpt.glb | v9 优化 | 14 |
| Grok | grok | grok | assets/models/grok.glb | v13 优化 | 14 |

更新时保持英文文件名和成员 ID 稳定，更新 manifest 中的版本、来源文件名、大小与校验值。GPT 的两个后端成员 ID 已拆为 gpt-chat 和 gpt-astra，figure 仍为 codex；共用原 GLB，不复制模型。

## 版本变化

- 小叽 v21：在 v18 基础上修正 RestCushion 跪坐腿部、双手落裙及头发/裙摆形变，保留 16 个动作。
- Gemini v14：以 v12 优化版为基础调整普通椅坐的裙摆，避免过长、过度上翻；保持普通椅坐而非跪坐，保留 14 个动作。
- GPT v9、Grok v13：继续使用原优化版，文件不变。
- Grok 延续无脸版本线，保留原设计。
- 目录整理直接复用原 Git blob；不重编码、不缩放、不重新导出 GLB。原 SHA-256 值来自发布清单。

## 模型与家具接口（历史动作包）

依据历史交接与现有 [furnitureConfig.ts](../../client/src/house/furnitureConfig.ts)：

- 角色基准 H = 1.0 m，保持原比例；交接记录中的挂点为 socket_head、socket_hand_r、socket_back。
- 楼层站位使用 FurnitureSlot 的 x/y/z 与 facingDeg；y 为所在楼面的世界高度。不要重复叠加动画已包含的高度偏移。
- 历史通用椅面 0.34、沙发 0.30、茶室坐垫 0.11、床面 0.36 m；这不是现行餐椅尺寸，餐椅完成面为 0.28 m，见[全屋规范](../specs/villa-standards.md)。历史交接的厨房台面目标 0.62 m、床铺占地 0.68 × 1.08 m。
- 茶室 RestCushion、厨房 Cooking、床铺 Sleep、办公 Typing、餐桌 Eat、沙发 Sit/Talk 是建议的接入映射。现有 SlotAction 尚未区分 RestCushion，需要在接入阶段明确映射；浇花和寻路仍待实现。
- 现有头像图继续用于团队栏与 Widget；GLB 资源不代表运行时已加载。

## 验证边界和待办（历史动作包）

原发布说明记录了 GLB v2 文件头、accessor 范围、动画名称与数据对比，但未进行实际渲染、完整 glTF Validator 或场景兼容性测试。小叽 v21 和 Gemini v14 已进行此前的软件预览及本地文件校验；此次替换仅验证 Git blob SHA 和字节数与上传清单一致，不重新进行模型几何验证。Blender 渲染、实际家具接触及运行时集成仍待验证。原历史交接中的验证结果与已知限制原样保留。

- [ ] 确认 Hatch SDK 静态资源打包与加载路径。
- [ ] 四人完整角色运行时；GPT 已有最小共享 GLTFLoader/AnimationMixer 接入，仍须实机验证。
- [ ] 检查 RestCushion、Cooking、Eat、Sleep 的接触、穿模及过渡。
- [ ] 检查头发/尾巴无物理的限制以及椅子、桌边匹配。
- [ ] 重新评估整屋与四角色同时渲染的 draw calls、三角面、帧率和移动端表现。
- [ ] 复审共面检测未通过项，不为消除统计数字盲目修改建筑。

## 手机接入包（2026-12-18，仓库接入记录）

四位角色的轻量 GLB 已接入运行时：`client/src/villaResidents.ts` 最初按别墅物理导航巡游（小叽与 Grok 一楼、GPT 二楼、Gemini 三楼，不假装电梯已接通），`client/src/scene.tsx` 配置 `__villaResidentAssets` 指向打包后的同源 `assets/*.glb`。GLB 本体按仓库规则不进 Git（`.gitignore` 的 `*.glb` 与素材规范），原档在 Drive 受限文件夹，本机副本在 `~/workspace/models/phone-pack/`；文件经 SHA-256 与接入包 manifest 核对一致，打包产物中的四份 GLB 校验值与 manifest 相同。

| 角色 | 来源版本 | 字节 | 三角面 | SHA-256 |
| --- | --- | --- | --- | --- |
| 小叽 chii | 候选 v5 | 2,802,048 | 8,271 | dbb7e8a9b3819d565745630466d4e10deca923de9d5a37c6e83fd5aec2855a6c |
| Gemini | 合身 v15 | 4,009,300 | 10,720 | 2897319066711873b060630e6d1f3a64f5268ae00192c8eae34dbd2ff2a0fc03 |
| GPT | 试装 v12 | 3,015,128 | 8,525 | 869e61594b750f7259ca8c766634bb3be362f3436be1348fd8c4fc8712123e07 |
| Grok | 袖口 v14 | 1,691,040 | 11,439 | 8f1ce578b98e43b94f723f74a5bba5f0df1aa61d37af7f77743e42773f69e4ee |

四人各内嵌同一 Mixamo 步态 `Walk_Feminine_InPlace`（0.967 秒）与 57 个面部形态目标。已知限制：材质数未达每人 2–3 个的长期目标，手机性能须实机验收；部分步态下裙摆仍有局部碎折，未宣称不穿模；鞋底离地约 0–7 mm（接入包本地采样）。

### 2026-12-18 裙子变白修复（运行时清自发光，模型文件不改）

首发后实机截图：四人头发有颜色、裙子整块纯白。复核 GLB 确认贴图都在且有颜色（小叽裙贴图均值粉、Grok 裙贴图均值深色），问题在材质自发光把颜色冲白：Grok 裙材质（非 unlit）`emissiveFactor` 0.86 且 `emissiveTexture` 与底色同图，袖口两材质底色纯黑、全靠 0.5~0.77 的自发光发亮；其余三人的裙材质（unlit）也都挂着 `emissiveTexture`。自发光叠上小屋室内光后，底色被冲成整块白。修法在加载侧：`client/src/villaResidents.ts` 在每个角色 GLB 加载完成后遍历全部材质，凡带 emissive 的一律归零并摘掉 emissiveMap，只保留 baseColorTexture，并确认底色贴图色彩空间为 sRGB；四个角色同一处理。模型文件保持接入包原档字节不变（上表 SHA-256 与 manifest 一致）。此前一版曾尝试把贴图转 PNG 重打包，因定案修法不在模型侧，已回滚至原档。

### 当前运行与打包路径

| 视角 | 资产（`client/src/assets/models/`） | 加载与回退 |
| --- | --- | --- |
| 桌面、兼容回退 | 四份 `chii.glb`、`gemini.glb`、`gpt.glb`、`grok.glb` | 旧版同源模型，按可见层加载；新版近景失败时沿用旧路径 |
| 手机总览和楼层 | 四份 `*-far.webp` | 仓库内远景图集，不在总览同时加载四份近景；图集加载失败回退旧 GLB |
| 手机单人聚焦 | 四份 `*-close.glb` | 只加载被点的人；近景成功画过首帧再切，退出释放，失败回退旧 GLB |

所有路径均静态导入；打包前放齐八份私有 GLB，校对所用版本的清单与 SHA-256。克隆仓库只有图集，不能用公开 Drive 链接代替同源资产。旧四份表格仅用于其对应版本，不是新版近景校验值。站位以 `residentSpots` 为准；加载顺序及失败回退由 `check-resident-loading.mjs` 覆盖，真实首帧、画风和性能仍看实体手机。
