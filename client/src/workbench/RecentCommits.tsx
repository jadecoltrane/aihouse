// 最近提交动态（Jade 2026-12-21）：每次提交一条，不管从
// 对话派活、builder 还是外部 AI 推送来；刷新进度时同步。
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { stamp } from "./shared";

export function RecentCommits() {
  const [expanded, setExpanded] = useState(false);
  const query = useQuery({
    queryKey: ["workbenchCommits"],
    queryFn: () => api.listWorkbenchCommits({}),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  const commits = query.data?.commits ?? [];
  const shown = expanded ? commits : commits.slice(0, 8);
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
            <li key={c.sha} className="wb-commit">
              <small>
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
    </section>
  );
}
