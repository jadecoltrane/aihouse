// 抽屉内容首拉时的骨架占位：先出界面形状，数据到了原地替换，
// 不再只剩一行「加载中…」干等远端 GitHub 读取。
export function SheetSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="room-skeleton" role="status" aria-label="正在加载">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} style={{ height: i === 0 ? 64 : 48 }} />
      ))}
    </div>
  );
}
