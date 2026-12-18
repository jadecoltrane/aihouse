import { spaceQueryClient } from "@hatch/space-sdk/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { cleanSpaceStorage } from "./storage";
import "./theme.css";
// Before rendering: stamps the device target on <html> (see spaceTarget.ts).
import { spaceView } from "./spaceTarget";
import { Widget } from "./Widget";

// v2 清污：版本对不上先清本空间旧 localStorage 键再渲染。
cleanSpaceStorage();

// 兜底拦文字选中：theme.css 的 user-select 已全画面覆盖，这里再拦
// selectstart 本身，堵个别浏览器/元素不吃 CSS 的漏网；输入框里
// 照常选字改字。
document.addEventListener("selectstart", (e) => {
  const t = e.target instanceof Element ? e.target : (e.target as Node | null)?.parentElement;
  if (t?.closest("input, textarea, .daily-chat-bubble, .wb-card, .wb-proj-card, .wb-meeting-text, .room-sticky")) return;
  e.preventDefault();
});

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

// If you edit this file: keep `<QueryClientProvider client={spaceQueryClient}>`
// wrapping the app (every space shares the SDK's QueryClient), and keep
// BOTH the `hatch-space-root` class AND the `data-hatch-space-root`
// attribute on the outer div. The SDK styles select on
// `.hatch-space-root[data-hatch-space-root]` to apply mobile safe-area
// insets (notches, gesture bars, etc.), correct viewport sizing, and the
// hosting header/chrome offsets — dropping either breaks layout silently.
//
// The host opens the widget with `#hatch_view=widget`; it renders in the same
// frame as the app, in place of it.
createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={spaceQueryClient}>
      <div className="hatch-space-root" data-hatch-space-root>
        {spaceView === "widget" ? <Widget /> : <App />}
      </div>
    </QueryClientProvider>
  </StrictMode>,
);
