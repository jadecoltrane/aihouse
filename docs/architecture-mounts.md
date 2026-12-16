# AI House：建筑与装饰的第一段拆分

建筑仍用现有房屋尺寸、真门窗洞和楼层规则。运行时仍按原有墙面和材质合批；挂载点是建造数据，不是要绘制的物件。这个改动不换房型、不迁移数据，也不修改石材或昼夜着色器。

| 怎么看 | API | 本轮范围 |
|---|---|---|
| 建筑检查 | `buildVilla({ architecturePreview: true })` | 墙、开口、楼板、屋顶、电梯和建筑基座；不生成家具、庭院/海岛及已迁移的挂饰。保留硬装、门窗玻璃和还没有拆出去的固定饰面。 |
| 保留家具、关闭这一批装饰 | `buildVilla({ architectureDecor: false })` | 关闭已迁移的外窗花箱和入口／茶室灯具，不改变家具与庭院配置。 |
| 正常查看 | `buildVilla()` | 保持当前房屋的全部装饰、视角和场景装配。 |

## 换建筑时怎么复用

- 新白模提供稳定的挂载点 ID、支撑组内的局部位置、朝向，以及窗宽。窗台的数据来自和窗洞相同的窗表，不另维护世界坐标。门廊灯跟随主门位置，茶室吊灯跟随屋顶中心和标高。
- `buildShell(materials, { mountedDecor: false, onMount })` 可获取支撑组和挂载点；正常场景也可以传 `buildVilla({ architectureDecor: false, onArchitectureMount })` 给这些位置装另一套资产。通过 `installAtMount` 装自己的独立对象：资产自身以安装面为原点，墙面外法线是局部 +Z，Y 向上。与墙关联的装饰留在原先用于剖切的支撑组；它们并不随相机单独创建。茶室灯应保留 `hideWithWall: "roof_tea"` 的支撑关系。
- 现有花箱样式不需要知道窗在哪面墙、在哪个楼层。以后可换成手建或导入的资产，不动洞口代码。
- 余下墙纸、线脚、窗框、部分庭院和室内点位仍在旧模块，后续按层迁移。当前不承诺换任意房屋后，所有旧装饰、照明和动线就自动适配。

回归验证：`bun scripts/check-architecture-mounts.mjs` 和 `bun scripts/check-exterior-night-stone.mjs`。

## 第二轮：独立墙纸和立面线脚

- 内墙表面可选 `wallCovering: "villa"`（现有碎花墙纸）、`"plain"`（无纹样底色）或自定义 `{ color, createTexture }`。换墙纸不会复制墙面或门窗洞；材料仍跟随房间照明和休息模式。自定义贴图工厂须为每次构建提供新贴图。
- `facadeTrim: false` 可关闭已拆出的腰线、檐口和山墙花边；对应檐口灯带一起去掉，避免悬空。不会移除支撑它们的墙、门窗和楼板。正常模式默认仍开启。
- 建筑预览默认用无纹样内墙并去掉这一批立面线脚；仍可单独开启用于定位。窗套、阳台构件及其余硬装并未全部迁移。
- 回归验证：`bun scripts/check-villa-finish-layers.mjs`。
