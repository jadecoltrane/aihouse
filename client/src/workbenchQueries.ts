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
    refetchOnWindowFocus:false,refetchOnReconnect:false,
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
    await query.refetch();
  }
  return {query,refreshProgress};
}
