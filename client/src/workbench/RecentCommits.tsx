// 最近提交动态（Jade 2026-12-21）：所有项目仓库的每次
// 提交一条，每条标项目名；项目-仓库对应从工作台登记
// 派生，没填仓库的项目明说缺登记。协作队列导出状态也
// 在这里明说，失败可手动重导出。
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { stamp } from "./shared";

export function RecentCommits() {
  const [expanded, setExpanded] = useState(false);
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["workbenchCommits"],
    queryFn: () => api.listWorkbenchCommits({}),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  const reexport = useMutation({
    mutationFn: () => api.exportWorkbenchQueue({}),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["workbenchCommits"] }),
  });
  const commits = query.data?.commits ?? [];
  const shown = expanded ? commits : commits.slice(0, 8);
  const repoProblems = (query.data?.repos ?? []).filter((r) => r.status !== "ok");
  const missingRepo = query.data?.missingRepo ?? [];
  const queueExport = query.data?.queueExport;
  return (
    <section aria-label="最近提交" aria-busy={query.isPending}>
      <h3 className="wb-section-heading">最近提交</h3>
      {query.isPending && <p className="wb-commit-empty">提交记录同步中…</p>}
      {query.isError && (
        <p role="alert">
          提交记录暂时没同步上。
          <button type="button" className="room-expand" onClick={() => void query.refetch()}>
            再试一次
          </button>
        </p>
      )}
      {query.data && !commits.length && (
        <p className="wb-commit-empty">还没有同步到提交记录，点「刷新进度」再看看。</p>
      )}
      {!!commits.length && (
        <ul className="wb-commits">
          {shown.map((c) => (
            <li key={c.repo + ":" + c.sha} className="wb-commit">
              <small>
                {c.project && <strong>{c.project}</strong>}
                {c.project ? " · " : ""}
                {stamp(c.committedAt)} · {c.author}
                {c.area ? ` · ${c.area}` : ""}
              </small>
              <span>{c.subject}</span>
            </li>
          ))}
        </ul>
      )}
      {commits.length > 8 && (
        <button
          type="button"
          className="wb-expand"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "收起" : `查看更多提交（最近 ${commits.length} 条）`}
        </button>
      )}
      {missingRepo.length > 0 && (
        <p className="wb-commit-empty" role="status">
          {missingRepo.join("、")} 没登记仓库，提交动态同步不了——在项目里填上仓库地址就会自动同步。
        </p>
      )}
      {repoProblems.map((r) => (
        <p key={r.repo} className="wb-commit-empty" role="status">
          {r.project}（{r.repo}）：{r.detail}
        </p>
      ))}
      {queueExport && (
        <p className="wb-commit-empty" role={queueExport.ok ? "status" : "alert"}>
          {queueExport.at
            ? `协作队列${queueExport.ok ? "已导出到 Memory 仓库" : "导出失败"} · ${stamp(queueExport.at)}${queueExport.detail ? " · " + queueExport.detail : ""}`
            : "协作队列还没导出过，工作台变化后会自动导出。"}
          <button
            type="button"
            className="room-expand"
            disabled={reexport.isPending}
            onClick={() => reexport.mutate()}
          >
            {reexport.isPending ? "导出中…" : "重新导出"}
          </button>
        </p>
      )}
    </section>
  );
}
