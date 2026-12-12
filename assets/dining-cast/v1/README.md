# AIHouse 圆桌角色资源 v1

第一层默认别墅场景的分段加载资源，适配现有直径 0.90H 圆桌；不是替代 `assets/models/` 中的原始全动作模型。椅子在角色出现前外拉 0.09H，杯子在固定的坐下定位框中采样，不能跟椅子空位移动。

| 角色 | 入场后坐定 | 独立互动 |
| --- | --- | --- |
| 小叽 | SalonSeated | RoundSalonTeaLift |
| Gemini | SalonSeated | RoundSalonTeaLift |
| Grok | RoundSalonSeatedHem | RoundSalonTeaLift |
| GPT | SalonSeated | SalonDiningObserve |

GPT 不拿杯。一次只播放一个互动，结束回坐姿。三份茶杯轨迹用对应角色动作的同一时间。模型无损 Meshopt；GLTFLoader 应启用 MeshoptDecoder。保留角色原模型和所有已经确认的发束、裙摆与尾巴修正。此目录不包含或验证走路、起坐、开门、睡眠与表情。
