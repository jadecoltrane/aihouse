-- 已读未读（Jade 2026-12-21）：她发的每批消息带每位成员的
-- 已读计划时刻 {memberId: readAtMs}，发送时按真人随机延迟
-- 落库，刷新/重进不丢不回退；旧轮次为空，读出时按确定性
-- 兜底（已完成的轮次视为已读）。只加列，不动既有数据。
ALTER TABLE daily_chat_turns ADD COLUMN read_plan_json TEXT NOT NULL DEFAULT '{}';
