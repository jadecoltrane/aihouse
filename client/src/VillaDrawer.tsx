import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { VillaSheet } from "./VillaSheet";
import { JournalView, useRoomJournal } from "./RoomJournal";
import { DailyChat } from "./DailyChat";
import { AgendaPanel } from "./Agenda";
import { WorkbenchPanel } from "./Workbench";
import type { DrawerTab, SheetHeight } from "./villaInteraction";

/**
 * 统一底部抽屉只剩两件事：工作台（干正事，唯一等拍板入口）｜
 * 日常（手账留言 + 闲聊议事）。屋规挪进右下「更多」，抽屉右上
 * 只剩关闭。切页签不改高度。
 */
export function DrawerSheet({ initialTab, height, onHeight, onClose, onLongRead }: { initialTab: DrawerTab; height: SheetHeight; onHeight: (h: SheetHeight) => void; onClose: () => void; onLongRead: () => void }) {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const journal = useRoomJournal();
  const cards = useQuery({ queryKey: ["workbenchCards"], queryFn: () => api.listWorkbenchCards({}), refetchInterval: 20000, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: 15000, gcTime: 30 * 60000 });
  const waiting = (cards.data?.cards ?? []).filter((c) => c.status === "waiting").length;
  const header = (
    <div className="drawer-tabs">
      <nav className="drawer-capsules" aria-label="抽屉页签">
        <button type="button" aria-pressed={tab === "workbench"} onClick={() => setTab("workbench")}>工作台{waiting > 0 && <span className="drawer-tab-badge" aria-label={`有 ${waiting} 张卡等拍板`}>{waiting}</span>}</button>
        <button type="button" aria-pressed={tab === "daily"} onClick={() => setTab("daily")}>日常</button>
      </nav>
    </div>
  );
  return (
    <VillaSheet label={tab === "workbench" ? "别墅工作台" : "别墅日常"} header={header} height={height} onHeight={onHeight} onClose={onClose}>
      <div className="villa-journal">
        {tab === "workbench" ? <WorkbenchPanel /> : <>
          <h3 className="daily-heading">日常手账 · 聊天</h3>
          <DailyChat />
          <h3 className="daily-heading">手账留言</h3>
          {journal.isError && <p role="status">手账暂时没取到，<button onClick={() => void journal.refetch()}>再试一次</button></p>}
          <JournalView data={journal.data} waitingCount={waiting} onOpenWorkbench={() => setTab("workbench")} onLongRead={onLongRead} />
          <h3 className="daily-heading">闲聊议事</h3>
          <AgendaPanel />
        </>}
      </div>
    </VillaSheet>
  );
}
