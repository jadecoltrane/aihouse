# 阶段三：法式乡村精装、灯光质感与随墙隐藏方案

> 本文档与当前代码实现（`scene.tsx`、`houseConfig.ts`、`materials.ts`、`shell.ts`、`roof.ts`、`views.ts`、`index.ts`、`furnitureConfig.ts`、`furniture.ts`、`courtyardDecor.ts`）完全同步。

## 1. 整体视觉与氛围目标

参考法式乡村微缩娃娃屋实拍风格，彻底告别“空房白膜／夜晚冷蓝灰／暗黑块体家具”的生硬感：

- **色彩基调**：奶油白外墙（`#f5efe6`）、草莓粉屋顶与淡粉法式双开百叶窗、暖米条纹小碎花内墙纸、蜂蜜橡木纹理木地板、燕麦亚麻与暖焦糖橡木家具。
- **灯光与色调映射（`scene.tsx` / `houseConfig.ts`）**：
  - 渲染器启用 `THREE.ACESFilmicToneMapping`（`toneMappingExposure = 1.08`），高光过渡柔和、暖光不溢出。
  - 室内升级为 6 盏暖琥珀 `PointLight`（`#ffd28e`，覆盖 1F 厨房、1F 客餐厅、1F 茶室、2F 工作室、2F 书房/卧室、3F 阁楼），夜景强度提升至 `11.5`。
  - 夜景环境光由冷蓝灰改为暖暮薰衣草奶白（`hemiSky: 0xd8c6dc`、`hemiGround: 0x7d6558`、`sunColor: 0xffdfb8`、`fillColor: 0xffe0c0`），配合外墙/内墙/地板/屋顶内衬分层暖色自发光，呈现温暖发光的微缩橱窗效果。
- **外立面精装（`shell.ts` / `materials.ts` / `roof.ts`）**：
  - 东/西/南 2F/北主立面拱窗配淡粉法式双开百叶窗（`addPinkShutters`，离墙 `0.030` 防闪）。
  - 东墙 1F/2F 南侧新增攀爬粉蔷薇花藤，与南门廊花藤呼应。
  - 屋顶与山墙圆珠由 `0.055/0.040` 收细至 `0.038/0.030`，比例更精致。

## 2. 分层家具清单（`furniture.ts` & `furnitureConfig.ts`）

全屋家具按楼层挂入 `furniture_1f`、`furniture_2f`、`furniture_3f` 三个受控组，并在 `furniture.ts` 内生成 4 张程序化 Canvas 贴图（`woodGrain` 橡木纹、`wovenRug` 编织地毯、`kitchenTileMat` 花砖地垫、`quilt` 柔和菱格床品），由 `index.ts` 在 `dispose()` 时统一释放。

| 楼层组 | 区域 | 核心陈设 | 角色视野与防遮挡策略 |
|---|---|---|---|
| `furniture_1f` | 厨房 | 奶油白镶板橱柜、法式复古灶台（炉头＋旋钮＋铜锅）、中岛备餐台（面包篮与藤筐）、花砖地垫 | 台面高度低于小人视线，无遮挡吊柜 |
| `furniture_1f` | 客厅 | 燕麦亚麻卷臂法式沙发、弧背单人扶手椅、橡木茶几与茶具、编织地毯、壁炉装饰画 | 替换原深炭灰笨重沙发，低背浅色显通透 |
| `furniture_1f` | 餐厅 | 法式橡木餐桌、4 把圆形雕背餐椅、桌面甜品架与花瓶 | 留足桌周通道，不遮挡走动小人 |
| `furniture_1f` | 茶室 | 日式/法式混搭矮茶桌、4 枚柔粉/奶油蒲团、茶具托盘、矮储物柜 | 低矮陈设，俯视/日常视角一览无余 |
| `furniture_2f` | 工作室 | 双人长橡木工作台、2 台笔记本电脑、2 盏暖光黄铜台灯、3 把圆背工作椅、燕麦读角单椅＋脚凳、软木灵感板、靠墙通高书架 | 软木板绑定 `wall_2f_w`，书架绑定 `wall_2f_n` 与 `wall_2f_e`，随墙降下自动隐藏 |
| `furniture_2f` | 卧室 A & 书房 | 法式拱形栏杆单人床＋菱格奶油床品、床头柜＋暖光台灯、靠墙书桌与书柜 | 靠墙高柜绑定 `hideWithWall`，转视角不挡镜头 |
| `furniture_3f` | 阁楼双卧 | 2 张法式拱形栏杆床＋柔粉/奶油床品、中央编织地毯、床头灯、橡木人字屋架桁架与 2 盏复古吊灯 | 橡木桁架与吊灯绑定 `hideWithWall: "roof_main"`，掀屋顶时自动收起，不悬空挡床 |

## 3. 庭院景观精装（`courtyardDecor.ts`）

独立受控组 `courtyard_decor`（在 `f2`、`f3`、`studio` 视角自动隐藏，避免悬空）：
- **4 棵纤细多枝开花庭院树**：多叉橡木树干＋`InstancedMesh` 奶油白/樱花粉花簇与橄榄绿小叶，替代生硬的球形树冠。
- **右侧庭院下午茶区**：粉白条纹遮阳伞、圆桌、4 把法式雕背铁艺椅与三层甜品架。
- **修剪盆栽与花灌**：4 座奶油石盆修剪绿植（topiary urns）与草坪边缘低矮开花灌木丛。

## 4. 随墙隐藏与压矮防闪机制（`views.ts` & `index.ts`）

为确保旋转任意角度时小人（`叽` / `Gemini` / `Grok` / `GPT`）不被靠墙高柜、壁饰或吊灯遮挡，并彻底解决压矮墙体时的纸片闪烁（P2-2）：

1. **`userData.hideWhenCut = true`**：挂在墙组内的窗饰、百叶窗、花箱、壁灯、花藤与招牌子组，当所属墙体 `visible === false` 或 `scale.y < 0.85` 时自动隐藏。
2. **`userData.hideWithWall = "<targetGroupName>"`**：挂在家具组内的靠墙高柜、软木板、壁画与 3F 桁架吊灯子组，实时跟随目标墙体或屋顶（如 `wall_2f_n`、`wall_2f_e`、`wall_2f_w`、`roof_main`）显隐与压矮状态自动隐藏。
3. **合批保护**：`index.ts` 的 `hoistAnonymousGroups` 保留带 `hideWhenCut` 或 `hideWithWall` 标记的子组，内部静态网格仍正常按材质桶合批，兼顾运行性能与动态联动。
