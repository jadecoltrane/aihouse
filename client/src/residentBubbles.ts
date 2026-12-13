import * as T from "three";
import type { ResidentId } from "./residentLife";

export type BubbleTone = "life" | "social" | "work" | "done";

export interface BubbleMessage {
  text: string;
  tone?: BubbleTone;
  duration?: number;
  badge?: boolean;
}

interface ActiveBubble {
  node: HTMLDivElement | null;
  text: string;
  tone: BubbleTone;
  badge: boolean;
  timeLeft: number;
  total: number;
}

const MAX_DISPLAY_SECONDS = 4.2;
const DEFAULT_DISPLAY_SECONDS = 3.5;

/**
 * Lightweight 2D DOM speech-bubble & completion-badge projector.
 * - 0 WebGL draw calls, 0 triangles.
 * - Direct DOM transform updates inside the scene animation loop (zero React re-renders).
 */
export class ResidentBubbleLayer {
  private readonly host: HTMLDivElement | null;
  private readonly items = new Map<ResidentId, ActiveBubble>();
  private notice: {id:ResidentId;item:ActiveBubble} | null = null;
  private readonly projected = new T.Vector3();
  private readonly worldPos = new T.Vector3();

  constructor(container?: HTMLElement | null) {
    if (container && typeof document !== "undefined") {
      const host = document.createElement("div");
      host.className = "villa-bubbles";

      container.appendChild(host);
      this.host = host;
    } else {
      this.host = null;
    }
  }

  private ensureItem(id: ResidentId): ActiveBubble {
    let item = this.items.get(id);
    if (item) return item;
    let node: HTMLDivElement | null = null;
    if (this.host) {
      node = document.createElement("div");
      node.className = "villa-bubble";
      node.setAttribute("aria-hidden","true");
      node.hidden = true;
      this.host.appendChild(node);
    }
    item = { node, text: "", tone: "life", badge: false, timeLeft: 0, total: DEFAULT_DISPLAY_SECONDS };
    this.items.set(id, item);
    return item;
  }

  show(id: ResidentId, msg: BubbleMessage) {
    const item = this.ensureItem(id);
    const duration = Math.min(MAX_DISPLAY_SECONDS, Math.max(2.2, msg.duration ?? DEFAULT_DISPLAY_SECONDS));
    item.text = msg.text;
    item.tone = msg.tone ?? "life";
    item.badge = Boolean(msg.badge);
    item.timeLeft = duration;
    item.total = duration;
    if (item.node) {
      item.node.textContent = msg.text;
      item.node.dataset.tone = item.tone;
      item.node.dataset.badge = item.badge ? "1" : "0";
      item.node.hidden = false;
      item.node.style.opacity = "1";
    }
  }

  showNotice(id:ResidentId,text:string,open:()=>void){
    this.notice?.item.node?.remove();
    if(!this.host)return;
    const node=document.createElement("div");
    node.className="villa-bubble villa-head-task-bubble";
    node.dataset.tone="work";
    node.setAttribute("role","button");
    node.tabIndex=0;
    node.textContent=Array.from(text).slice(0,20).join("");
    node.hidden=true;
    const activate=()=>{node.remove();this.notice=null;open();};
    node.addEventListener("click",activate);
    node.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();activate();}});
    this.host.appendChild(node);
    this.notice={id,item:{node,text,tone:"work",badge:false,timeLeft:7,total:7}};
  }

  clear(id: ResidentId) {
    const item = this.items.get(id);
    if (!item) return;
    item.timeLeft = 0;
    if (item.node) item.node.hidden = true;
  }

  activeText(id: ResidentId): string | null {
    const item = this.items.get(id);
    return item && item.timeLeft > 0 ? item.text : null;
  }

  tick(
    dt: number,
    camera: T.PerspectiveCamera | null,
    anchors: ReadonlyMap<ResidentId, { anchor: T.Group; visible: boolean }>,
    hidden: boolean,
  ) {
    const rect = this.host?.getBoundingClientRect();
    const canProject = Boolean(this.host && camera && rect && rect.width > 0 && rect.height > 0 && !hidden);

    const notice=this.notice;
    const entries=[...this.items,...(notice?[[notice.id,notice.item] as const]:[])];
    for (const [id, item] of entries) {
      if (item.timeLeft <= 0) {
        if (item.node && !item.node.hidden) item.node.hidden = true;
        continue;
      }
      item.timeLeft = Math.max(0, item.timeLeft - dt);
      if (!item.node) continue;

      if(notice&&item!==notice.item){item.node.hidden=true;continue;}
      const entry = anchors.get(id);
      if (item.timeLeft <= 0 || !canProject || !entry || !entry.visible) {
        item.node.hidden = true;
        continue;
      }

      entry.anchor.getWorldPosition(this.worldPos);
      this.worldPos.y += 1.08;
      this.projected.copy(this.worldPos).project(camera!);
      const onScreen =
        this.projected.z >= -1 &&
        this.projected.z <= 1 &&
        Math.abs(this.projected.x) <= 0.98 &&
        Math.abs(this.projected.y) <= 0.95;

      if (!onScreen) {
        item.node.hidden = true;
        continue;
      }

      const sx = (this.projected.x + 1) * 0.5 * rect!.width;
      const sy = (1 - this.projected.y) * 0.5 * rect!.height;
      const fadeOut = item.timeLeft < 0.45 ? item.timeLeft / 0.45 : 1;
      const elapsed = item.total - item.timeLeft;
      const fadeIn = elapsed < 0.2 ? elapsed / 0.2 : 1;
      const alpha = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));

      item.node.hidden = false;
      item.node.style.opacity = alpha.toFixed(2);
      item.node.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0) translate(-50%,-100%)`;
    }
    if(notice&&notice.item.timeLeft<=0){notice.item.node?.remove();this.notice=null;}
  }

  dispose() {
    for (const item of this.items.values()) {
      item.node?.remove();
    }
    this.items.clear();
    this.notice?.item.node?.remove();this.notice=null;
    this.host?.remove();
  }
}

/** Curated natural Chinese ("人话") dialogue library for P0 + P1. */
export const BUBBLE_LINES = {
  action: {
    watering: ["花骨朵要开了~", "多喝点水，快长高呀", "花房的香气真好闻~"],
    bath: ["玫瑰泡泡太治愈了~", "泡个热水澡好放松呀", "暖呼呼的都不想出来了~"],
    cooking: ["香气飘出来啦~", "先尝一口咸淡~", "今天做点拿手好菜！"],
    piano: ["♪ 弹首法式小夜曲~", "♪ 这个和弦真温柔", "♪ 伴着海风弹琴好惬意"],
    stargaze: ["今晚海风好舒服~", "那颗星星好亮呀", "阁楼圆窗看海最棒了~"],
    dressing: ["今天这身真精神~", "换个好心情出门~", "头发理顺啦，出发！"],
    wash: ["冷水拍脸清醒啦~", "早安呀，元气满满！", "洗漱完毕，去吃早饭~"],
    dining: ["这顿饭好香呀~", "大家一起吃最开心了！", "再添一杯红茶~"],
    sofa: ["烤着壁炉暖融融的~", "L型沙发太好窝了~", "歇一会儿聊聊天~"],
    rug: ["睡衣茶话会开始~", "地毯上软乎乎的真舒服", "聊聊今天的新鲜事吧~"],
    tea: ["下午茶时间到~", "花房喝茶好惬意", "甜点配红茶绝配~"],
    sleep: ["晚安…呼呼…", "今天也很充实呢…zzZ", "困啦，先睡咯~"],
    bookcase: ["翻翻这本设计图鉴~", "记个灵感小笔记", "书柜里藏着不少好书"],
    terrace: ["二楼露台风真清凉~", "海面波光粼粼的", "远处的摩天轮在转呢~"],
  },
  yield: [
    "借过一下~",
    "你先请呀~",
    "差点撞上啦，哈哈",
    "等会儿一起喝茶？",
  ],
  chatPairs: [
    ["等会儿一起喝下午茶吗？", "好呀，我正想歇会儿~"],
    ["今天海风好舒服呀！", "嗯嗯，晚点去露台吹风~"],
    ["你刚在忙什么呀？", "逛逛屋子，顺便找点灵感~"],
    ["待会儿想吃点什么？", "听你的，甜点也来一份~"],
    ["楼上泡泡浴超舒服的！", "真的吗，晚上我也去泡泡~"],
  ] as readonly (readonly [string, string])[],
  watchPiano: ["♪ 弹得好好听呀！", "♪ 这段旋律真温柔~", "♪ 我就在旁边静静听~"],
  watchCook: ["好香呀，今天做什么？", "闻着味道就饿啦~", "需要我帮忙端盘子吗？"],
  elevator: {
    board: ["去楼上串个门~", "坐电梯最省力啦~", "顺路一起搭一趟~"],
    workBoard: ["坐电梯去二楼工位~", "马上到工作室开干！"],
  },
  work: {
    accept: {
      chii: ["收到主人！我这就去工位~", "好嘞，马上安排处理！"],
      gemini: ["收到啦，我这就上二楼整理~", "交给我就好，马上开工！"],
      gpt: ["收到指令，立刻去工位处理~", "明白，我去工作室开干！"],
      grok: ["收到，我这就上工位看看~", "没问题，交给我来啃！"],
    },
    progress: [
      "灵感来了，马上好！",
      "思路打通了，稳稳推进中~",
      "快收尾啦，再核对一遍细节~",
      "专注码字中，很快交卷！",
    ],
    done: {
      chii: ["✨ 做好啦，主人快来看！", "✨ 搞定交卷咯~"],
      gemini: ["✨ 方案写好啦，请查收~", "✨ 完成了，快来看看吧！"],
      gpt: ["✨ 任务完成，结果已备好！", "✨ 写完收工，请主人检阅~"],
      grok: ["✨ 整理完毕，新鲜出炉！", "✨ 搞定啦，快来看看吧~"],
    },
    reward: {
      chii: ["终于忙完啦，去沙发窝一会儿~", "下班！去花房逛逛犒劳自己~"],
      gemini: ["终于写完啦，去泡个玫瑰泡泡浴~", "收工！去倒杯热茶歇一会儿~"],
      gpt: ["收工啦，去花房喝杯下午茶~", "完成任务，去吹吹海风放松下~"],
      grok: ["写完收工，去贵妃位瘫一会儿~", "下班啦，回阁楼看海放空~"],
    },
  },
} as const;
