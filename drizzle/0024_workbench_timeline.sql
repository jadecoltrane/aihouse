ALTER TABLE workbench_projects ADD COLUMN pinned integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE workbench_projects ADD COLUMN pause_reason text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE workbench_projects ADD COLUMN criteria_json text NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE workbench_projects ADD COLUMN completion_json text;
--> statement-breakpoint
ALTER TABLE workbench_cards ADD COLUMN project_id text;
--> statement-breakpoint
ALTER TABLE workbench_cards ADD COLUMN step_id text;
--> statement-breakpoint
ALTER TABLE workbench_cards ADD COLUMN step_number integer;
--> statement-breakpoint
ALTER TABLE workbench_cards ADD COLUMN step_version text;
--> statement-breakpoint
ALTER TABLE workbench_cards ADD COLUMN effect text;
--> statement-breakpoint
CREATE INDEX workbench_card_step ON workbench_cards(project_id, step_version, step_id);
--> statement-breakpoint
CREATE TABLE workbench_changes (
  seq integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  project text NOT NULL,
  label text NOT NULL,
  card_id text,
  at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX workbench_change_project ON workbench_changes(project, seq);
--> statement-breakpoint
CREATE TRIGGER wb_progress_change AFTER UPDATE OF current_step,status,map_version ON workbench_projects
WHEN OLD.status <> NEW.status OR OLD.current_step <> NEW.current_step OR OLD.map_version <> NEW.map_version
BEGIN
  INSERT INTO workbench_changes(project,label,at) VALUES (NEW.name,
    CASE WHEN NEW.status='paused' THEN '暂挂在第 ' || NEW.current_step || ' 步' || CASE WHEN NEW.pause_reason<>'' THEN ' · ' || NEW.pause_reason ELSE '' END
    WHEN NEW.status='done' THEN '已结项'
    WHEN NEW.map_version<>OLD.map_version THEN '步骤计划已更新'
    WHEN OLD.status='paused' THEN '恢复到第 ' || NEW.current_step || ' 步'
    WHEN NEW.current_step<OLD.current_step THEN '重新打开第 ' || NEW.current_step || ' 步'
    ELSE '进度更新到第 ' || NEW.current_step || ' 步' END, NEW.updated_at);
END;
--> statement-breakpoint
CREATE TRIGGER wb_result_arrived AFTER INSERT ON workbench_cards
BEGIN
  INSERT INTO workbench_changes(project,label,card_id,at) VALUES (
    COALESCE((SELECT name FROM workbench_projects WHERE id=NEW.project_id),
      NULLIF(CASE WHEN substr(NEW.title,1,1)='[' AND instr(NEW.title,']')>2 THEN trim(substr(NEW.title,2,instr(NEW.title,']')-2)) END,''),'粉色别墅'),
    '收到新成果', NEW.id, NEW.created_at);
END;
--> statement-breakpoint
CREATE TRIGGER wb_result_changed AFTER UPDATE OF status,revision ON workbench_cards
WHEN NEW.status<>OLD.status OR NEW.revision<>OLD.revision
BEGIN
  INSERT INTO workbench_changes(project,label,card_id,at) VALUES (
    COALESCE((SELECT name FROM workbench_projects WHERE id=NEW.project_id),
      NULLIF(CASE WHEN substr(NEW.title,1,1)='[' AND instr(NEW.title,']')>2 THEN trim(substr(NEW.title,2,instr(NEW.title,']')-2)) END,''),'粉色别墅'),
    CASE WHEN NEW.status='waiting' THEN '成果有改动，请重新核对'
    WHEN NEW.status='paused' THEN '决定先停' || CASE WHEN NEW.direction_note IS NULL THEN '' ELSE ' · ' || NEW.direction_note END
    WHEN NEW.status='continued' THEN '同意继续'
    WHEN NEW.direction_note LIKE '逐条确认：%' THEN '部分放行'
    WHEN NEW.direction_note LIKE '拍板申请退回：%' THEN '申请退回'
    ELSE '提出新方向' END,
    NEW.id, COALESCE(NEW.decided_at,CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)));
END;
--> statement-breakpoint
CREATE TRIGGER wb_bind_new_card AFTER INSERT ON workbench_cards
WHEN NEW.step_id IS NOT NULL AND NEW.project_id IS NULL AND substr(NEW.title,1,1)='[' AND instr(NEW.title,']')>2
BEGIN
  UPDATE workbench_cards SET project_id=(SELECT id FROM workbench_projects WHERE name=trim(substr(NEW.title,2,instr(NEW.title,']')-2))) WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER wb_bind_new_project AFTER INSERT ON workbench_projects
BEGIN
  UPDATE workbench_cards SET project_id=NEW.id WHERE project_id IS NULL AND step_id IS NOT NULL
    AND substr(title,1,1)='[' AND instr(title,']')>2 AND trim(substr(title,2,instr(title,']')-2))=NEW.name;
END;
