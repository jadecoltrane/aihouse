import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { VillaSheet } from "./VillaSheet";
import { JournalView, HouseView, useRoomJournal } from "./RoomJournal";
import { AgendaPanel } from "./Agenda";
import { WorkbenchPanel } from "./Workbench";
import type { DrawerTab, SheetHeight } from "./villaInteraction";

/**
 * 统一底部抽屉：手账 / 议事 / 工作台三页签（胶囊），工作台页签带
 * 等拍板数字角标；右上角小图标进「屋规 · 共同记忆」。切页签不改
 * 高度（默认 70dvh），长文展开才升到 88。
 */
export function DrawerSheet({ initialTab, height, onHeight, onClose, onLongRead }: { initialTab: DrawerTab; height: SheetHeight; onHeight: (h: SheetHeight) => void; onClose: () => void; onLongRead: () => void }) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [house, setHouse] = useState(false);
  const journal = useRoomJournal();
  const cards = useQuery({ queryKey: ["workbenchCards"], queryFn: () => api.listWorkbenchCards({}), refetchInterval: 20000, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 15000, gcTime: 30 * 60000 });
  const waiting = (cards.data?.cards ?? []).filter((c) => c.status === "waiting").length;
  const header = house ? (
    <div className="drawer-tabs">
      <button type="button" className="drawer-back" onClick={() => setHouse(false)}>‹ 返回</button>
      <span className="drawer-house-title">屋规 · 共同记忆</span>
    </div>
  ) : (
    <div className="drawer-tabs">
      <nav className="drawer-capsules" aria-label="抽屉页签">
        <button type="button" aria-pressed={tab === "journal"} onClick={() => setTab("journal")}>手账</button>
        <button type="button" aria-pressed={tab === "projects"} onClick={() => setTab("projects")}>议事</button>
        <button type="button" aria-pressed={tab === "workbench"} onClick={() => setTab("workbench")}>工作台{waiting > 0 && <span className="drawer-tab-badge" aria-label={`有 ${waiting} 张卡等拍板`}>{waiting}</span>}</button>
      </nav>
      <button type="button" className="drawer-house-btn" aria-label="屋规和共同记忆" onClick={() => setHouse(true)}>
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7" /><path d="M6 9.5V20h12V9.5" /></svg>
      </button>
    </div>
  );
  return (
    <VillaSheet label={house ? "屋规和共同记忆" : tab === "journal" ? "别墅手账" : tab === "projects" ? "别墅议事" : "别墅工作台"} header={header} height={height} onHeight={onHeight} onClose={onClose}>
      <div className="villa-journal">
        {house ? <HouseView data={journal.data} />
          : tab === "journal" ? <>
              {journal.isError && <p role="status">手账暂时没取到，<button onClick={() => void journal.refetch()}>再试一次</button></p>}
              <JournalView data={journal.data} waitingCount={waiting} onOpenWorkbench={() => setTab("workbench")} onLongRead={onLongRead} />
            </>
          : tab === "projects" ? <AgendaPanel />
          : <WorkbenchPanel />}
      </div>
    </VillaSheet>
  );
}
