# 别墅功能 UI 一期

不改原房屋/家具模型、布局、灯协议、状态机。默认 fullCollection 已有 living coffee
上的 interior_open_book（.931, .300, -.039，楼面 0.45），直接作为手账入口。
餐桌沿用 SALON_DINING.table。按 Jade 确认，取消庭院开会入口及微光；庭院仅供观赏和旋转缩放，完整外壳观赏仍由镜头菜单控制。未来真实聚会功能另议。
拾取采用实际可见合批 mesh raycast + 屏幕热区，优先手账、餐桌、楼层；
遮挡/隐藏对象不显示提示。微光提示为 DOM 元素，不添加场景 mesh 或 draw call。
视角移动时隐藏提示，停稳或尺寸变化后一次更新，不在静止状态周期性 raycast。正常 pointerup 优先于 OrbitControls 释放 capture；正常 lostpointercapture 不撤销双击候选。OrbitControls 不被接管；9px / 300ms 短按，
双指、移出阈值、取消均不点击；楼层双击 340ms / 28px，长按 600ms。
长按镜头进入纯净观赏保留当前镜头，场景长按或 Esc 恢复。

App 用一个 sheet discriminant，单壳 40/65/88dvh；短按拖拽条/背景关闭，
上拖升档，下拖关闭，正文在顶部下滑关闭；长文、议事/辩论详情展开至 88。
暖白半透明渐变模拟磨砂玻璃，刻意不使用全屏 backdrop-filter（已知 iOS WebGL 闪烁）。
移除旧书签、视角条、统计条及旧抽屉壳；HUD 不订阅成员状态。
Dock 保留 displaySeats 的 GPT 合席，工作绿环优先、休息灰环；
Dock 独立低频查询圆桌列表，仅当真实 REVIEWING 档案存在才读其冻结 executor、
为对应成员亮待验收金环（GPT 两身份合席）；当前 REVIEWING 仍是预留状态，
禁止根据任务名、休息或冻结契约假造待验收。
首屏旧动态不弹，ID 前进后浮出 5 秒。Dock 上滑/键盘上方向键进入详情。
现有独立桌面 Widget 不在别墅场景 HUD 范围。

测试 node --experimental-strip-types --test scripts/check-villa-ui.mjs；
部署环境 bun run typecheck、bun run check:scene（drawCalls<=150）及
bun scripts/check-scene-budget.mjs。手机验证日常/全敞开/观赏、各楼层与遮挡，
拖动/双指不误触、纯净退出、软键盘/滚动/单抽屉、4 席呼吸、5 秒浮层与 reduced motion。
新增拾取与提示不创建 WebGL mesh；全场实际预算仍需现有 scene 检查及实机测量。
