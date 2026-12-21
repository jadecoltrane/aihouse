import {useQuery,useQueryClient} from "@tanstack/react-query";
import {api} from "./api";

// Share reminder and detail caches without coupling a read to a sync action.
export const workbenchCardsKey=["workbenchCards"] as const;

export function useWorkbenchCards(full:boolean, enabled=true) {
  return useQuery({
    queryKey:full?workbenchCardsKey:[...workbenchCardsKey,"summary"],
    queryFn:()=>api.listWorkbenchCards(full?{}:{summary:true}),
    enabled,staleTime:12000,gcTime:30*60000,
    refetchInterval:full?15000:30000,refetchIntervalInBackground:false,
    refetchOnWindowFocus:true,refetchOnReconnect:true,
  });
}

export function useWorkbenchProgress() {
  const query=useWorkbenchCards(true);
  const qc=useQueryClient();
  // Only the open workbench can initiate a compatibility sync when a
  // background bridge is missing/stale. Dock and homepage remain read-only.
  const fallback=useQuery({
    queryKey:["workbenchSyncFallback"],
    enabled:!!query.data?.syncDelayed,
    queryFn:async()=>{
      const sync=await api.syncWorkbenchNow({});
      if(sync.ran)void qc.invalidateQueries({queryKey:workbenchCardsKey});
      return sync;
    },
    retry:false,staleTime:15000,refetchInterval:20000,refetchIntervalInBackground:false,
  });
  async function refreshProgress(){
    try{await fallback.refetch({throwOnError:true});}catch{/* Keep the last snapshot and retry the read. */}
    // 刷新进度同时同步最近提交（Jade 2026-12-21）：外部推送的
    // 提交也进动态，失败不挡进度刷新，列表会明说没同步上。
    try{await api.syncWorkbenchCommits({});}catch{/* 提交同步失败保留账本 */ }
    void qc.invalidateQueries({queryKey:["workbenchCommits"]});
    await query.refetch();
  }
  return {query,refreshProgress};
}
