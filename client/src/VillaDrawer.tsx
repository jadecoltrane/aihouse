import { VillaSheet } from "./VillaSheet";
import { WorkbenchPanel } from "./Workbench";
import type { MemberChatId, SheetHeight } from "./villaInteraction";

/** 工作台是独立主入口；群聊和更多从别墅主界面打开。 */
export function DrawerSheet({ height, onHeight, onClose, onStepChat }: { height: SheetHeight; onHeight: (h: SheetHeight) => void; onClose: () => void; onStepChat?: (memberId: MemberChatId, text: string) => void }) {
  return <VillaSheet label="别墅工作台" header={<h2 className="drawer-house-title">工作台</h2>} height={height} onHeight={onHeight} onClose={onClose}>
    <div className="villa-journal"><WorkbenchPanel onStepChat={onStepChat} /></div>
  </VillaSheet>;
}
