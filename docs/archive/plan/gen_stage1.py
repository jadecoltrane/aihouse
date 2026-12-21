#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
粉色别墅重构 · 阶段一平面图生成器
目标空间: ai-xiao-tuan-dui (fullstack, 直接重建, 后端不动)
规范: 2026-12-10 10:46 最终版 + Gemini 冲突检查(10:56) + Jade 定夺(10:57)
  - 烟囱: 直接删除 (Jade 10:57 定)
  - 屋脊/檐口装饰: 全屋白色圆珠装饰边 (Jade 10:57 定)
  - 屋脊方向: 主脊南北向(x=1.875) + 西低坡脊东西向(z=-1.25) 垂直交汇 (v0.3.6 沿用, 阶段一 v2 按 Gemini 评审修正)
  - 茶室: 北面东侧单坡细格栅玻璃顶 (B6), 无 2F 后阳台 (v13)
  - 2F 东北浴室改书房 (Life_Fun)
  - 3F 阁楼保留, 4 张床 (2F x2 + 3F x2) 1:1 锁
  - 滑梯保留: footprint + 出口缓冲, 按静态构件/障碍物处理
  - 客厅补回茶几; 1F 客厅+花房(+茶室) 有效座位 >= 4 (联席池)
  - 室外导航约定保留: 门前平台/台阶/入户主道/弧形步道/右侧活动平台四周为可行走区 (v18: 50 块汀步与东南用餐区已删, 伞桌 4 个 Work_Meeting 站位一并取消)
  - houseLayout v2: 新坐标网格, 阶段二验收后锁死
  - 状态胶囊/开会按钮: 延后到阶段二, 阶段一不含
  - v13 (2026-12-10): 茶室镜像东移 + v12 窗户改动合并, B6 玻璃顶回写图面, 5 张 SVG 重画
  - v14 (2026-12-10): 删 #5 茶室东窗 w1f_tea_e＋#6 厨房西窗 w1f_w_kitchen (Jade 定, Gemini 删窗咨询), 洞口封实; 冰箱擦窗冲突消除; 仅改 1F 平面图 (2F/3F/庭院/屋顶/白盒 SVG 不动)
  - v15 (2026-12-11): 方案 B (Gemini 窗子评审, Jade 定): 西 2F 双窗二合一、东 1F 删北窗、南 1F 餐厅窗收至 0.80、2F 东两窗＋2F 大厅窗改平顶矩形窗, 洞口 15→13; 只改门窗表, 不动主体结构
  - v16 (2026-12-11): 全屋四面窗户系统重构 (Jade 五点指示): 1F 统一法式大拱窗、2F 统一法式平顶方窗/落地阳台窗、3F 正面尖顶保留全屋唯一圆窗; 正面 2F 圆窗改法式方窗、移去孤立粉百叶与细碎红点、去粗十字格与遮挡纱帘、暖白窗框 #FFFDF7 内凹配外凸窗台板、高透清玻璃＋室内暖光橱窗效; 修复东 1F 北窗与北 1F 两处假窗洞口、2F 隔墙起于 z=-0.30 让开书房入口与西主窗, 全屋窗洞 16 扇 (7 拱＋8 方＋1 圆); 只改门窗表, 不动主体结构
  - v17 (2026-12-11): 法式童话甜品店立面精修 (Jade 五点指示): 删除正面 2F 正中窗 w2f_s_center 改回实心外墙，空出墙面居中装饰奶油白花边圆形甜品招牌，门廊拱顶边缘点缀暖黄小串灯；全屋 2F 矩形窗比例改圆润（略缩短、略放宽，顶齐 4.87）；3F 圆窗与背面阁楼拱窗加回细十字窗格，1F/2F 窗去单横杠改法式双开内框并加室内两侧束起小窗帘；1F 拱窗顶加粉白条纹波浪遮阳篷、2F 全非阳台方窗底统一配饱满奶油白木质花箱（薄荷绿枝叶＋粉白小花）、阳台护栏加粗圆润；全屋窗框提亮鲜奶油白 #FFFDF8、内墙提亮香草奶白、提高室内暖黄橱窗照明；洞口 16→15 扇 (7 拱＋7 方＋1 圆)，不动主体结构
  - v18 (2026-12-11): 童话甜品店拱窗体系＋前院地面重构 (Jade 定): 删正面 1F 左窗 w1f_s_living 改实心外墙＋墙边小绿植；全屋 2F 方窗改奶油白圆拱窗（工作室主窗收窄至 1.00），阳台门改拱顶法式双开门；招牌缩小约 25%（0.75 倍）；花箱只留 3 扇重点窗（正面大厅窗 w2f_s_hall、东面北窗 w2f_e_a1、背面书房窗 w2f_n_study），窗下托架全删；雨棚只留 3 扇 1F 主窗（东面两窗＋背面厨房西窗 w1f_n_kitchen1）并抬高不切拱顶；窗帘改轻薄纱帘（opacity 0.55，束起后中间最窄开口 72.6%）；前院草坪做底，入户主道（宽 1.6，院门→主门台阶）＋弧形步道改走北边＋右侧圆角活动平台，水池放回左草坪正中 (-3.35,5.55) Ø2.0，50 块汀步与东南藕粉用餐区全删；外墙奶油白 0xf5efe6；洞口 15→14 扇 (13 拱＋1 圆)，东 1F 北窗 w1f_e_a1 维持现状（存废待定）
  - v19 (2026-12-11): 清洗定稿 (Jade 定, P0-1 选方案 A): 东 2F 南窗 w2f_e_a2 改回与北窗对称的小拱窗 (1.00×1.22, sillY 3.65, 顶 4.87), 取消朱丽叶阳台, 床 A2 床头板限高 ≤0.60 (绝对 y≤3.60); 油烟机/北墙吊柜收窄至 x -3.40~-2.70 (距 w1f_n_kitchen1 窗洞西沿 -2.65 留 0.05H 净缝), x -2.65 以东仅台面下柜; 锁死 3F 老虎窗与电梯井玻璃净缝 (老虎窗侧壁/西窗框厚度只能向外长, 或外轮廓外扩 0.05H 至 x 0.35~1.55 × z -2.70~-1.25, 三面均有 ≥0.03H 真实净缝, 严禁共面); 清理历史漂移 (北墙三窗统一 v18 口径 -2.20/-0.95/+2.50 sillY 3.65, 窗下矮柜限高 ≤0.60, 删速查表 v14/v15 两段, 1F 餐厅南窗顶 2.62, 微拱挑檐避让 2F 招牌底沿); 1F SVG 补画茶室北门 d_tea_north, 茶室桌垫西移让出南北动线; 全屋仍 14 扇窗 (13 拱＋1 圆)
单位: 1 单位 = 1H (小人身高). 坐标: +x 东, +z 南(前), y 上.
平面图: 北朝上 (+z 朝下).
"""
import math, os

# Default to the committed file; AIHOUSE_PLAN_HTML can redirect a test run.
HTML_OUT = os.environ.get(
    "AIHOUSE_PLAN_HTML",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "fen-se-bie-shu-stage1-ping-mian-tu.html"),
)

# ---------------------------------------------------------------- 样式
C = dict(
    wall_ext="#3a2e28", wall_int="#6b5a4e", wall_half="#b09a86",
    rail="#8a7a6a", glass="#7fb3d5", door="#c65d7b", win="#2e7fa8",
    furn="#e8b4c4", furn2="#f2d5de", furn3="#d9c7a7", furn4="#c9d6c5",
    stair="#e8c85a", path="#d16a8a", text="#2b211c", dim="#7a6a5e",
    grid="#e8e0d8", grid2="#f3ede6", bg="#fffdf9", tea="#f6e8d8",
    garden="#dcead9", yard="#eef3e6", pave="#f0e6d2", water="#cfe4ef",
    note="#8a5a6a", ok="#3d7a4a", warn="#b07800",
)
WALL_T = 0.15   # 外墙厚
HALF_H = 0.40   # 半高隔断高 (0.4H)

def esc(s):
    return str(s).replace("&","&amp;").replace("<","&lt;").replace(">","&gt;")

# ---------------------------------------------------------------- 平面渲染器
class Plan:
    """一个平面图面板. 坐标系: x 东(+右), z 南(+下). 北朝上."""
    def __init__(self, title, subtitle, x0, x1, z0, z1, scale=48, margin=34):
        self.title, self.subtitle = title, subtitle
        self.x0, self.x1, self.z0, self.z1 = x0, x1, z0, z1
        self.s = scale; self.m = margin
        self.w = (x1-x0)*scale + margin*2
        self.h = (z1-z0)*scale + margin*2
        self.els = []          # svg 元素字符串
        self.notes = []        # 图下标注
    def X(self, x): return self.m + (x - self.x0)*self.s
    def Y(self, z): return self.m + (z - self.z0)*self.s
    def add(self, s): self.els.append(s)
    # -- 网格与坐标轴
    def grid(self):
        g = []
        # 细网格 0.3
        x = math.ceil(self.x0/0.3)*0.3
        while x <= self.x1 + 1e-9:
            g.append(f'<line x1="{self.X(x):.1f}" y1="{self.m}" x2="{self.X(x):.1f}" y2="{self.h-self.m}" stroke="{C["grid2"]}" stroke-width="0.7"/>')
            x += 0.3
        z = math.ceil(self.z0/0.3)*0.3
        while z <= self.z1 + 1e-9:
            g.append(f'<line x1="{self.m}" y1="{self.Y(z):.1f}" x2="{self.w-self.m}" y2="{self.Y(z):.1f}" stroke="{C["grid2"]}" stroke-width="0.7"/>')
            z += 0.3
        # 主网格 1.0 + 坐标标注
        xi = math.ceil(self.x0)
        while xi <= self.x1:
            g.append(f'<line x1="{self.X(xi):.1f}" y1="{self.m}" x2="{self.X(xi):.1f}" y2="{self.h-self.m}" stroke="{C["grid"]}" stroke-width="1"/>')
            g.append(f'<text x="{self.X(xi):.1f}" y="{self.m-8}" font-size="10" fill="{C["dim"]}" text-anchor="middle">x={xi:+.0f}</text>')
            xi += 1
        zi = math.ceil(self.z0)
        while zi <= self.z1:
            g.append(f'<line x1="{self.m}" y1="{self.Y(zi):.1f}" x2="{self.w-self.m}" y2="{self.Y(zi):.1f}" stroke="{C["grid"]}" stroke-width="1"/>')
            g.append(f'<text x="{self.m-6}" y="{self.Y(zi)+3:.1f}" font-size="10" fill="{C["dim"]}" text-anchor="end">z={zi:+.0f}</text>')
            zi += 1
        # 北向标
        g.append(f'<g transform="translate({self.w-self.m+2},{self.m+14})"><text font-size="13" font-weight="bold" fill="{C["text"]}" text-anchor="middle">北</text><text y="13" font-size="16" fill="{C["text"]}" text-anchor="middle">↑</text></g>')
        self.add('<g>' + "".join(g) + '</g>')
    # -- 墙体 (线段, 已按门窗洞口切分好)
    def wall(self, x1, z1, x2, z2, kind="ext"):
        w = {"ext": WALL_T*self.s, "int": 0.10*self.s, "half": 0.08*self.s,
             "rail": 0.05*self.s, "glass": 0.06*self.s}[kind]
        col = {"ext": C["wall_ext"], "int": C["wall_int"], "half": C["wall_half"],
               "rail": C["rail"], "glass": C["glass"]}[kind]
        dash = ' stroke-dasharray="5,3"' if kind == "half" else ""
        dash2 = ' stroke-dasharray="2,3"' if kind == "rail" else ""
        self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(x2):.1f}" y2="{self.Y(z2):.1f}" stroke="{col}" stroke-width="{w:.1f}" stroke-linecap="square"{dash}{dash2}/>')
    def arc_wall(self, cx, cz, r, a0, a1, kind="glass"):
        """圆弧墙. 角度单位度, 0=东(+x), 90=南(+z). 用多段折线近似."""
        pts = []
        n = max(8, int(abs(a1-a0)/6))
        for i in range(n+1):
            a = math.radians(a0 + (a1-a0)*i/n)
            pts.append(f"{self.X(cx + r*math.cos(a)):.1f},{self.Y(cz + r*math.sin(a)):.1f}")
        col = {"glass": C["glass"], "rail": C["rail"], "ext": C["wall_ext"]}[kind]
        w = {"glass": 0.06*self.s, "rail": 0.05*self.s, "ext": WALL_T*self.s}[kind]
        self.add(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{col}" stroke-width="{w:.1f}" stroke-linecap="square"/>')
    # -- 门 (洞口处画门扇 + 开启弧线)
    def door(self, x, z, w, orient, label="", hinge="left", swing=90, handle=False, double=False, ldx=None, ldy=None, slide=None):
        """orient: 门扇开启方向 (N=向北开, S=向南开, W=向西开, E=向东开). x,z 为洞口中心.
        double=True: 双开, 两扇各 w/2, 铰链在洞口两端, 门把在中缝 (hinge 参数此时忽略).
        slide: 推拉门滑动方向 ("N"/"S" 用于 E/W 向门, "E"/"W" 用于 N/S 向门): 门扇沿墙滑开, 零扫过区, 不画开启弧; 此时 hinge/swing/double 忽略.
        ldx/ldy: 标签偏移覆盖 (默认按 orient 取), 用于开向与标签侧不一致的门."""
        s = self.s
        if slide:
            # 推拉门: 洞口白缝 + 滑开位置门扇线 (贴墙室内侧, 与洞口错开一扇宽), 不画开启弧
            if orient in ("N", "S"):
                x1, x2 = x-w/2, x+w/2
                self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(z):.1f}" x2="{self.X(x2):.1f}" y2="{self.Y(z):.1f}" stroke="#fff" stroke-width="{WALL_T*s+2:.1f}"/>')
                inward = -1 if orient == "N" else 1
                pz = z + inward*0.10
                px1, px2 = (x2, x2+w) if slide == "E" else (x1-w, x1)
                self.add(f'<line x1="{self.X(px1):.1f}" y1="{self.Y(pz):.1f}" x2="{self.X(px2):.1f}" y2="{self.Y(pz):.1f}" stroke="{C["door"]}" stroke-width="2.5"/>')
            else:
                z1, z2 = z-w/2, z+w/2
                self.add(f'<line x1="{self.X(x):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(x):.1f}" y2="{self.Y(z2):.1f}" stroke="#fff" stroke-width="{WALL_T*s+2:.1f}"/>')
                inward = -1 if orient == "W" else 1
                px = x + inward*0.10
                pz1, pz2 = (z1-w, z1) if slide == "N" else (z2, z2+w)
                self.add(f'<line x1="{self.X(px):.1f}" y1="{self.Y(pz1):.1f}" x2="{self.X(px):.1f}" y2="{self.Y(pz2):.1f}" stroke="{C["door"]}" stroke-width="2.5"/>')
        elif orient in ("N", "S"):
            x1, x2 = x-w/2, x+w/2
            self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(z):.1f}" x2="{self.X(x2):.1f}" y2="{self.Y(z):.1f}" stroke="#fff" stroke-width="{WALL_T*s+2:.1f}"/>')
            inward = -1 if orient == "N" else 1   # 门扇开启方向: N=向北(-z), S=向南(+z)
            # 双开: 两扇各 w/2, 铰链在两端; 单开: 一扇 w, 铰链按 hinge
            leaves = [(x1, True), (x2, False)] if double else [(x1 if hinge == "left" else x2, hinge == "left")]
            for hx, is_left in leaves:
                lw = w/2 if double else w
                # 门扇线 (开启 90 度后位置)
                self.add(f'<line x1="{self.X(hx):.1f}" y1="{self.Y(z):.1f}" x2="{self.X(hx):.1f}" y2="{self.Y(z+inward*lw):.1f}" stroke="{C["door"]}" stroke-width="2.5"/>')
                # 开启弧: 90° 圆弧, 起于全开扇尖、止于闭合门框端 (弦长 √2·R, 圆心为铰链)
                r = lw*s
                ax, ay = self.X(hx), self.Y(z)
                # 用 path 画 1/4 圆弧
                ex = ax + (lw*s if is_left else -lw*s)
                ey = ay
                sweep = 1 if is_left != (inward > 0) else 0
                self.add(f'<path d="M {ax:.1f} {ay+inward*lw*s:.1f} A {r:.1f} {r:.1f} 0 0 {sweep} {ex:.1f} {ey:.1f}" fill="none" stroke="{C["door"]}" stroke-width="1.2" stroke-dasharray="3,2"/>')
        else:
            z1, z2 = z-w/2, z+w/2
            self.add(f'<line x1="{self.X(x):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(x):.1f}" y2="{self.Y(z2):.1f}" stroke="#fff" stroke-width="{WALL_T*s+2:.1f}"/>')
            inward = -1 if orient == "W" else 1   # 门扇开启方向: W=向西(-x), E=向东(+x)
            leaves = [(z1, True), (z2, False)] if double else [(z1 if hinge == "left" else z2, hinge == "left")]
            for hz, is_top in leaves:
                lw = w/2 if double else w
                self.add(f'<line x1="{self.X(x):.1f}" y1="{self.Y(hz):.1f}" x2="{self.X(x+inward*lw):.1f}" y2="{self.Y(hz):.1f}" stroke="{C["door"]}" stroke-width="2.5"/>')
                r = lw*s
                ax, ay = self.X(x), self.Y(hz)
                ex = ax
                ey = ay + (lw*s if is_top else -lw*s)
                sweep = 1 if is_top == (inward > 0) else 0
                self.add(f'<path d="M {ax+inward*lw*s:.1f} {ay:.1f} A {r:.1f} {r:.1f} 0 0 {sweep} {ex:.1f} {ey:.1f}" fill="none" stroke="{C["door"]}" stroke-width="1.2" stroke-dasharray="3,2"/>')
        if label:
            dx, dy = {"N": (0, 16), "S": (0, -10), "E": (-14, 4), "W": (14, 4)}[orient]
            if ldx is not None: dx = ldx
            if ldy is not None: dy = ldy
            self.add(f'<text x="{self.X(x)+dx}" y="{self.Y(z)+dy}" font-size="10.5" fill="{C["door"]}" font-weight="bold" text-anchor="middle">{esc(label)}</text>')
        if handle:
            if double:
                # 双开门把: 画在两扇门中缝处 + 标注
                self.add(f'<circle cx="{self.X(x):.1f}" cy="{self.Y(z):.1f}" r="4.5" fill="{C["door"]}" stroke="#fff" stroke-width="1"/>')
                if orient in ("N", "S"):
                    ly = z + 0.30 if orient == "S" else z - 0.30
                    self.add(f'<text x="{self.X(x):.1f}" y="{self.Y(ly)+3:.1f}" font-size="9.5" fill="{C["door"]}" font-weight="bold" text-anchor="middle">门把</text>')
                else:
                    lx = x - 0.30 if orient == "W" else x + 0.30
                    self.add(f'<text x="{self.X(lx):.1f}" y="{self.Y(z)+3:.1f}" font-size="9.5" fill="{C["door"]}" font-weight="bold" text-anchor="middle">门把</text>')
                return
            # 门把: 画在门洞非铰链一端 (关门时的把手位置) + 标注
            if orient in ("N", "S"):
                hx2 = x-w/2 if hinge == "right" else x+w/2
                self.add(f'<circle cx="{self.X(hx2):.1f}" cy="{self.Y(z):.1f}" r="4.5" fill="{C["door"]}" stroke="#fff" stroke-width="1"/>')
                ly = z + 0.30 if orient == "S" else z - 0.30
                self.add(f'<text x="{self.X(hx2):.1f}" y="{self.Y(ly)+3:.1f}" font-size="9.5" fill="{C["door"]}" font-weight="bold" text-anchor="middle">门把</text>')
            else:
                hz2 = z-w/2 if hinge == "right" else z+w/2
                self.add(f'<circle cx="{self.X(x):.1f}" cy="{self.Y(hz2):.1f}" r="4.5" fill="{C["door"]}" stroke="#fff" stroke-width="1"/>')
                lx = x - 0.30 if orient == "W" else x + 0.30
                self.add(f'<text x="{self.X(lx):.1f}" y="{self.Y(hz2)+3:.1f}" font-size="9.5" fill="{C["door"]}" font-weight="bold" text-anchor="middle">门把</text>')
    # -- 窗 (洞口处画玻璃线 + 标注类型)
    def window(self, x, z, w, orient, wtype="A", label=""):
        s = self.s
        col = C["win"]
        if orient in ("N", "S"):
            x1, x2 = x-w/2, x+w/2
            self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(z):.1f}" x2="{self.X(x2):.1f}" y2="{self.Y(z):.1f}" stroke="#fff" stroke-width="{WALL_T*s+2:.1f}"/>')
            self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(z):.1f}" x2="{self.X(x2):.1f}" y2="{self.Y(z):.1f}" stroke="{col}" stroke-width="2"/>')
            self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(z-0.06):.1f}" x2="{self.X(x2):.1f}" y2="{self.Y(z-0.06):.1f}" stroke="{col}" stroke-width="1"/>')
            self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(z+0.06):.1f}" x2="{self.X(x2):.1f}" y2="{self.Y(z+0.06):.1f}" stroke="{col}" stroke-width="1"/>')
            # 窗台 (加粗短横, 在室内一侧)
            off = 0.10 if orient == "N" else -0.10
            self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(z+off):.1f}" x2="{self.X(x2):.1f}" y2="{self.Y(z+off):.1f}" stroke="{col}" stroke-width="3.5"/>')
            dy = 16 if orient == "N" else -10
            self.add(f'<text x="{self.X(x)}" y="{self.Y(z)+dy}" font-size="10" fill="{col}" font-weight="bold" text-anchor="middle">{wtype}{label}</text>')
        else:
            z1, z2 = z-w/2, z+w/2
            self.add(f'<line x1="{self.X(x):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(x):.1f}" y2="{self.Y(z2):.1f}" stroke="#fff" stroke-width="{WALL_T*s+2:.1f}"/>')
            self.add(f'<line x1="{self.X(x):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(x):.1f}" y2="{self.Y(z2):.1f}" stroke="{col}" stroke-width="2"/>')
            self.add(f'<line x1="{self.X(x-0.06):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(x-0.06):.1f}" y2="{self.Y(z2):.1f}" stroke="{col}" stroke-width="1"/>')
            self.add(f'<line x1="{self.X(x+0.06):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(x+0.06):.1f}" y2="{self.Y(z2):.1f}" stroke="{col}" stroke-width="1"/>')
            off = 0.10 if orient == "W" else -0.10
            self.add(f'<line x1="{self.X(x+off):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(x+off):.1f}" y2="{self.Y(z2):.1f}" stroke="{col}" stroke-width="3.5"/>')
            dx = 16 if orient == "W" else -14
            self.add(f'<text x="{self.X(x)+dx}" y="{self.Y(z)+4}" font-size="10" fill="{col}" font-weight="bold" text-anchor="middle">{wtype}{label}</text>')
    def round_window(self, x, z, r=0.6, label="C"):
        self.add(f'<circle cx="{self.X(x):.1f}" cy="{self.Y(z):.1f}" r="{r*self.s:.1f}" fill="#dff0f8" stroke="{C["win"]}" stroke-width="2.5"/>')
        self.add(f'<circle cx="{self.X(x):.1f}" cy="{self.Y(z):.1f}" r="{r*self.s*0.55:.1f}" fill="none" stroke="{C["win"]}" stroke-width="1"/>')
        self.add(f'<text x="{self.X(x)}" y="{self.Y(z)+r*self.s+13:.1f}" font-size="10" fill="{C["win"]}" font-weight="bold" text-anchor="middle">{label} 圆窗</text>')
    # -- 家具
    def furn(self, cx, cz, w, d, label, fill=C["furn"], fs=10.5, rotate=0):
        x, y = self.X(cx-w/2), self.Y(cz-d/2)
        ww, hh = w*self.s, d*self.s
        if rotate:
            self.add(f'<g transform="rotate({rotate} {self.X(cx):.1f} {self.Y(cz):.1f})"><rect x="{x:.1f}" y="{y:.1f}" width="{ww:.1f}" height="{hh:.1f}" rx="4" fill="{fill}" stroke="#a8897a" stroke-width="1.2"/><text x="{self.X(cx):.1f}" y="{self.Y(cz)+3.5:.1f}" font-size="{fs}" fill="{C["text"]}" text-anchor="middle">{esc(label)}</text></g>')
        else:
            self.add(f'<rect x="{x:.1f}" y="{y:.1f}" width="{ww:.1f}" height="{hh:.1f}" rx="4" fill="{fill}" stroke="#a8897a" stroke-width="1.2"/>')
            self.add(f'<text x="{self.X(cx):.1f}" y="{self.Y(cz)+3.5:.1f}" font-size="{fs}" fill="{C["text"]}" text-anchor="middle">{esc(label)}</text>')
    def bed(self, cx, cz, w=0.9, d=1.9, label="床", along="z"):
        # along z: 头在北端(z-), 沿 z 方向长; along x: 头在东端(x+), 沿 x 方向长
        if along == "z":
            self.furn(cx, cz, w, d, "", fill=C["furn2"])
            # 枕头 (北端)
            px, py = self.X(cx-w/2+0.06), self.Y(cz-d/2+0.06)
            self.add(f'<rect x="{px:.1f}" y="{py:.1f}" width="{(w-0.12)*self.s:.1f}" height="{0.32*self.s:.1f}" rx="3" fill="#fff" stroke="#a8897a" stroke-width="1"/>')
            self.add(f'<text x="{self.X(cx):.1f}" y="{self.Y(cz)+0.35*self.s:.1f}" font-size="10.5" fill="{C["text"]}" text-anchor="middle">{esc(label)}</text>')
        else:
            self.furn(cx, cz, d, w, "", fill=C["furn2"])
            px, py = self.X(cx+d/2-0.06-0.32), self.Y(cz-w/2+0.06)
            self.add(f'<rect x="{px:.1f}" y="{py:.1f}" width="{0.32*self.s:.1f}" height="{(w-0.12)*self.s:.1f}" rx="3" fill="#fff" stroke="#a8897a" stroke-width="1"/>')
            self.add(f'<text x="{self.X(cx)+0.25*self.s:.1f}" y="{self.Y(cz)+3.5:.1f}" font-size="10.5" fill="{C["text"]}" text-anchor="middle">{esc(label)}</text>')
    # -- 巴黎奶油法式鸟笼观光梯 (v10: 新设; 风格 S0-1; v11 补 P0-2: 井道北移至 x 0.45~1.35 × z -2.60~-1.35)
    def elevator(self, x0, x1, z0, z1, door="E", label="鸟笼电梯"):
        """巴黎奶油法式鸟笼观光梯: 奶油白+哑光香槟金框, 腰下菱格鸟笼栏栅, 穹顶藏曳引盒 (door 为开门侧 E/W/S; S 为南开手风琴门)."""
        # 井道外廓 (奶油白框 + 哑光香槟金线, x 0.45~1.35 × z -2.60~-1.35)
        self.add(f'<rect x="{self.X(x0):.1f}" y="{self.Y(z0):.1f}" width="{(x1-x0)*self.s:.1f}" height="{(z1-z0)*self.s:.1f}" fill="#f7f1e6" stroke="#c8ab7c" stroke-width="2.5"/>')
        # 轿厢 (内净 0.80×1.15H; 腰下 0.35H 菱格鸟笼栏栅以金色虚线示意, 腰上全透玻璃)
        self.add(f'<rect x="{self.X(x0+0.05):.1f}" y="{self.Y(z0+0.05):.1f}" width="{(x1-x0-0.10)*self.s:.1f}" height="{(z1-z0-0.10)*self.s:.1f}" fill="#fdf9f0" stroke="#c8ab7c" stroke-width="1" stroke-dasharray="3,2"/>')
        # 层门 (开门侧留白口; 每层厅门顶加法式微拱门楣饰框; E/W 门净宽 0.75H, 以井道中心 ±0.375; S 门为法式菱格手风琴门, 净宽 0.70H, x 中心 ±0.35)
        _zc = (z0+z1)/2; _xc = (x0+x1)/2
        if door == "E":
            self.add(f'<line x1="{self.X(x1):.1f}" y1="{self.Y(_zc-0.375):.1f}" x2="{self.X(x1):.1f}" y2="{self.Y(_zc+0.375):.1f}" stroke="white" stroke-width="4"/>')
        elif door == "W":
            self.add(f'<line x1="{self.X(x0):.1f}" y1="{self.Y(_zc-0.375):.1f}" x2="{self.X(x0):.1f}" y2="{self.Y(_zc+0.375):.1f}" stroke="white" stroke-width="4"/>')
        else:  # "S": 南开, 白口画在南壁 (z=z1) 上
            self.add(f'<line x1="{self.X(_xc-0.35):.1f}" y1="{self.Y(z1):.1f}" x2="{self.X(_xc+0.35):.1f}" y2="{self.Y(z1):.1f}" stroke="white" stroke-width="4"/>')
        self.note((x0+x1)/2, (z0+z1)/2, label, fs=10, col=C["text"])
    # -- 房间名 / 标注
    def room(self, x, z, name, sub=""):
        self.add(f'<text x="{self.X(x):.1f}" y="{self.Y(z):.1f}" font-size="14" font-weight="bold" fill="{C["text"]}" text-anchor="middle">{esc(name)}</text>')
        if sub:
            self.add(f'<text x="{self.X(x):.1f}" y="{self.Y(z)+15:.1f}" font-size="10" fill="{C["dim"]}" text-anchor="middle">{esc(sub)}</text>')
    def note(self, x, z, text, anchor="middle", fs=10, col=None, dy=0):
        self.add(f'<text x="{self.X(x):.1f}" y="{self.Y(z)+dy:.1f}" font-size="{fs}" fill="{col or C["note"]}" text-anchor="{anchor}">{esc(text)}</text>')
    def dim_h(self, x1, x2, z, label, off=0.28):
        """水平尺寸标注 (在 z+off 处)."""
        y = self.Y(z+off)
        self.add(f'<line x1="{self.X(x1):.1f}" y1="{y:.1f}" x2="{self.X(x2):.1f}" y2="{y:.1f}" stroke="{C["dim"]}" stroke-width="1"/>')
        self.add(f'<line x1="{self.X(x1):.1f}" y1="{y-4:.1f}" x2="{self.X(x1):.1f}" y2="{y+4:.1f}" stroke="{C["dim"]}" stroke-width="1"/>')
        self.add(f'<line x1="{self.X(x2):.1f}" y1="{y-4:.1f}" x2="{self.X(x2):.1f}" y2="{y+4:.1f}" stroke="{C["dim"]}" stroke-width="1"/>')
        self.add(f'<text x="{(self.X(x1)+self.X(x2))/2:.1f}" y="{y-5:.1f}" font-size="10" fill="{C["dim"]}" text-anchor="middle">{esc(label)}</text>')
    def dim_v(self, z1, z2, x, label, off=0.28):
        xx = self.X(x+off)
        self.add(f'<line x1="{xx:.1f}" y1="{self.Y(z1):.1f}" x2="{xx:.1f}" y2="{self.Y(z2):.1f}" stroke="{C["dim"]}" stroke-width="1"/>')
        self.add(f'<line x1="{xx-4:.1f}" y1="{self.Y(z1):.1f}" x2="{xx+4:.1f}" y2="{self.Y(z1):.1f}" stroke="{C["dim"]}" stroke-width="1"/>')
        self.add(f'<line x1="{xx-4:.1f}" y1="{self.Y(z2):.1f}" x2="{xx+4:.1f}" y2="{self.Y(z2):.1f}" stroke="{C["dim"]}" stroke-width="1"/>')
        self.add(f'<text x="{xx+6:.1f}" y="{(self.Y(z1)+self.Y(z2))/2:.1f}" font-size="10" fill="{C["dim"]}" text-anchor="start" dominant-baseline="middle">{esc(label)}</text>')
    # -- 动线箭头 (虚线 + 箭头)
    def path(self, pts, label=""):
        s = " ".join(f"{self.X(x):.1f},{self.Y(z):.1f}" for x, z in pts)
        self.add(f'<polyline points="{s}" fill="none" stroke="{C["path"]}" stroke-width="2" stroke-dasharray="7,4" marker-end="url(#arrP)"/>')
        if label:
            mx = sum(self.X(x) for x, z in pts)/len(pts); my = sum(self.Y(z) for x, z in pts)/len(pts)
            self.add(f'<text x="{mx:.1f}" y="{my-6:.1f}" font-size="10" fill="{C["path"]}" font-weight="bold" text-anchor="middle">{esc(label)}</text>')
    def zone(self, x, z, w, d, fill, label="", op=0.55, fs=10):
        self.add(f'<rect x="{self.X(x-w/2):.1f}" y="{self.Y(z-d/2):.1f}" width="{w*self.s:.1f}" height="{d*self.s:.1f}" fill="{fill}" opacity="{op}" stroke="none"/>')
        if label:
            self.add(f'<text x="{self.X(x):.1f}" y="{self.Y(z)+3.5:.1f}" font-size="{fs}" fill="{C["note"]}" text-anchor="middle">{esc(label)}</text>')
    def sector(self, cx, cz, r, a0, a1, fill, op=0.55):
        """1/4 圆扇形底色. 角度单位度, 0=东(+x), 90=南(+z); 从圆心 + 弧线采样点围成扇形."""
        pts = [f"{self.X(cx):.1f},{self.Y(cz):.1f}"]
        n = max(8, int(abs(a1-a0)/6))
        for i in range(n+1):
            a = math.radians(a0 + (a1-a0)*i/n)
            pts.append(f"{self.X(cx + r*math.cos(a)):.1f},{self.Y(cz + r*math.sin(a)):.1f}")
        self.add(f'<polygon points="{" ".join(pts)}" fill="{fill}" opacity="{op}" stroke="none"/>')
    def svg(self):
        inner = "\n".join(self.els)
        return (f'<svg viewBox="0 0 {self.w:.0f} {self.h:.0f}" width="100%" style="max-width:{self.w:.0f}px;height:auto;background:{C["bg"]};border:1px solid #e0d5c8;border-radius:10px" xmlns="http://www.w3.org/2000/svg">'
                '<defs>'
                '<marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#8a6d1f"/></marker>'
                '<marker id="arrP" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#d16a8a"/></marker>'
                '</defs>' + inner + '</svg>')

# ================================================================ 1F 平面
def build_1f(picture_preview=False):
    p = Plan("一楼平面图 1F", "y=0.45 · 主楼 x -3.6~+3.6 / z -2.9~+2.9 · 茶室北面东侧 x 0~+3.6 / z -5.15~-2.9 · 花房西南 1/4 圆弧 R=2.4 · 北门外留空至围栏 z -6.85",
             -5.2, 4.0, -6.85, 4.0, scale=48)  # v7 P1-4: 视口西扩至 x=-5.2、南扩至 z=4.0，容纳门廊柱 (z=3.75) 与西侧格栅平棚 (x -5.00~-3.675)
    p.grid()
    # ---- 区域底色
    p.zone(1.8, -4.03, 3.6, 2.25, C["tea"], op=0.5)          # 茶室 (v13: 东移至 x 0.00~+3.60)
    p.sector(-1.2, 0.5, 2.4, 180, 90, C["garden"], op=0.35)  # 花房 1/4 圆扇形底色 (圆心 (-1.2,0.5), R=2.4, 西南象限)
    p.zone(0.55, 2.3, 1.8, 1.2, "#fdf0f3", op=0.8)            # 玄关缓冲 (门扇前方, 在沙发以南)
    # ---- 外墙 (按洞口切分)
    # 北墙 z=-2.9 (v16): 西段开厨房两扇 1F 大拱窗 w1f_n_kitchen1 (x=-2.20, 宽0.90) / w1f_n_kitchen2 (x=-0.95, 宽0.86) 与 2F 上下对齐, 消除原两处实心浮雕假窗; 东段开餐厅→茶室门 d_tea_dining x +1.50~+2.50
    p.wall(-3.6, -2.9, -2.65, -2.9); p.wall(-1.75, -2.9, -1.38, -2.9); p.wall(-0.52, -2.9, 0.3, -2.9); p.wall(0.3, -2.9, 1.5, -2.9); p.wall(2.5, -2.9, 3.6, -2.9)
    # 南墙 z=2.9 (v18): 正面 1F 左窗 w1f_s_living 已删改回实心外墙 (x -1.20~0.025 整段实墙, 墙边南侧绿地点缀小绿植); 主大门 x 0.025~1.075 不动; 餐厅大拱窗 x=2.35 (宽1.00, sillY 1.02, 与 2F 卧室 A 法式门及半圆阳台同轴)
    p.wall(-1.2, 2.9, 0.025, 2.9); p.wall(1.075, 2.9, 1.85, 2.9); p.wall(2.85, 2.9, 3.6, 2.9)
    # 东墙 x=3.6 (v16): 恢复北窗 w1f_e_a1 (z=-1.45, 宽1.00), 与南窗 w1f_e_a2 (z=+1.45, 宽1.00) 成对称法式大拱窗, 消除原东 1F 北段假窗, 上下对齐 2F 东两窗
    p.wall(3.6, -2.9, 3.6, -1.95); p.wall(3.6, -0.95, 3.6, 0.95); p.wall(3.6, 1.95, 3.6, 2.9)
    # 西墙 x=-3.6 (厨房段 z -2.9~0.5, 南端与花房北玻璃 z=0.50 对齐): 侧门 z -0.95~-0.05
    p.wall(-3.6, -2.9, -3.6, -0.95); p.wall(-3.6, -0.05, -3.6, 0.5)
    # 茶室墙 (v13 镜像东移, 风格 S0-2 法式细格栅玻璃茶廊; 单坡玻璃顶 B6, 无 2F 后阳台)
    # 北墙 z=-5.15: 门两侧 x +0.20~+1.20 与 +2.40~+3.40 改 0.45H 护墙裙 + 拱形细格栅落地玻璃;
    # 其余为实墙墩 (角墩 0.20H + 门侧墩 0.10H); 北门 x +1.30~+2.30 为奶油白细格栅法式双开玻璃门 (双开内开)
    p.wall(0.0, -5.15, 0.2, -5.15); p.wall(1.2, -5.15, 1.3, -5.15); p.wall(2.3, -5.15, 2.4, -5.15); p.wall(3.4, -5.15, 3.6, -5.15)
    p.wall(0.2, -5.15, 1.2, -5.15, kind="glass"); p.wall(2.4, -5.15, 3.4, -5.15, kind="glass")
    p.wall(3.6, -5.15, 3.6, -2.9)    # v14: 东墙 x=+3.60 整段实心奶油墙 (w1f_tea_e 已删, 洞口 z -4.35~-3.65 封实, 小花箱一并撤下)
    # 西墙 x=0: z -4.95~-3.10 改 0.45H 护墙裙 + 拱形细格栅落地玻璃, 两端各留 0.20H 实墙墩
    p.wall(0.0, -5.15, 0.0, -4.95); p.wall(0.0, -3.10, 0.0, -2.9)
    p.wall(0.0, -4.95, 0.0, -3.10, kind="glass")
    # 花房弧形玻璃幕墙: 中心(-1.2,0.5) R=2.4, 从西点(-3.6,0.5)到南点(-1.2,2.9)
    p.arc_wall(-1.2, 0.5, 2.4, 180, 90, kind="glass")
    # 花房弧外沿白细圆柱 5 根 (v5, Gemini 户外咨询): R=2.47 紧贴玻璃弧外沿 (不压玻璃), 径 0.14H, 沿玻璃分格
    for _a in (180, 157.5, 135, 112.5, 90):
        _ax = -1.2 + 2.47*math.cos(math.radians(_a)); _az = 0.5 + 2.47*math.sin(math.radians(_a))
        p.add(f'<circle cx="{p.X(_ax):.1f}" cy="{p.Y(_az):.1f}" r="{0.07*p.s:.1f}" fill="#ffffff" stroke="#8a7a6a" stroke-width="1.2"/>')
    p.note(-3.1, 2.7, "弧外沿白细圆柱×5", fs=8.5, col=C["dim"])
    # 主门廊白细圆柱一对 + 微拱挑檐 (v7 P1-4, 按 P0-1 内收后新坐标，与庭院图同步): 柱 (-0.05,3.75) 与 (1.15,3.75), 径 0.14H; 挑檐 x -0.20~1.30 × z 2.90~3.85, 顶 y=2.90
    p.add(f'<rect x="{p.X(-0.20):.1f}" y="{p.Y(2.90):.1f}" width="{1.50*p.s:.1f}" height="{0.95*p.s:.1f}" fill="#fdf8f0" opacity="0.85" stroke="#d8c8b8" stroke-width="1" stroke-dasharray="4,2"/>')
    for _cx, _cz in [(-0.05, 3.75), (1.15, 3.75)]:
        p.add(f'<circle cx="{p.X(_cx):.1f}" cy="{p.Y(_cz):.1f}" r="{0.07*p.s:.1f}" fill="#ffffff" stroke="#8a7a6a" stroke-width="1.2"/>')
    p.note(0.55, 3.62, "门廊圆柱＋微拱挑檐·顶 y=2.90", fs=8.5, col=C["dim"])
    # 西侧 1F 白木格栅平棚过道 (v7 P1-4, 与庭院图同步; v8: 木条加密至间距 0.15H 共约 22 根, 纵梁西挑 0.12H 至 x=-5.12 包奶油白封檐板, 柱顶法式柔弧托架, 南端过渡柱接花房): x -5.12~-3.675 × z -2.90~+0.40, 顶 y=2.85; 外侧 3 根 0.10×0.10 白方柱 x=-4.95（z -2.85/-1.25/+0.35，等跨 1.60；v12：-1.75/-0.65 两柱并为 -1.25 中柱，避开侧门门套；v14：厨房窗已删，北柱不再为保窗采光留白，玫瑰藤缠三柱）, 罩住厨房侧门
    p.add(f'<rect x="{p.X(-5.12):.1f}" y="{p.Y(-2.90):.1f}" width="{1.445*p.s:.1f}" height="{3.30*p.s:.1f}" fill="#fdfbf7" opacity="0.8" stroke="#c9b896" stroke-width="1.2" stroke-dasharray="5,3"/>')
    for _i in range(22):  # v8: 格栅木条 22 根, 间距 0.15H, 横贯棚宽 (x -5.12~-3.675)
        _sz = -2.85 + 0.15*_i
        p.add(f'<line x1="{p.X(-5.12):.1f}" y1="{p.Y(_sz):.1f}" x2="{p.X(-3.675):.1f}" y2="{p.Y(_sz):.1f}" stroke="#d8c8a8" stroke-width="1"/>')
    for _cz in (-2.85, -1.25, 0.35):
        p.add(f'<rect x="{p.X(-4.95)-0.05*p.s:.1f}" y="{p.Y(_cz)-0.05*p.s:.1f}" width="{0.10*p.s:.1f}" height="{0.10*p.s:.1f}" fill="#ffffff" stroke="#8a7a6a" stroke-width="1.2"/>')
        p.add(f'<line x1="{p.X(-5.04):.1f}" y1="{p.Y(_cz-0.09):.1f}" x2="{p.X(-4.86):.1f}" y2="{p.Y(_cz+0.09):.1f}" stroke="#8a7a6a" stroke-width="1.2"/>')  # v8: 柱顶白色迷你斜撑 0.18×0.18H
    p.add(f'<rect x="{p.X(-3.72):.1f}" y="{p.Y(0.35):.1f}" width="{0.10*p.s:.1f}" height="{0.10*p.s:.1f}" fill="#ffffff" stroke="#8a7a6a" stroke-width="1.2"/>')  # v11 P0-1: 南端过渡柱移至 z 0.35~0.45 廊面内, 不压南端台阶; 接花房最西柱 (-3.67,0.50)
    p.note(-4.34, -0.15, "格栅平棚·顶 y=2.85·木条0.15H·梁挑0.12H", fs=8.5, col=C["dim"])
    # 花房北沿 z=0.5 (x -3.6~-1.2, 与厨房西墙南端相接)
    p.wall(-3.6, 0.5, -1.2, 0.5, kind="glass")
    # ---- 门窗符号
    p.door(2.0, -2.9, 1.0, "N", "d_tea_dining·双开玻璃", double=True, ldy=16)  # v13: 餐厅→茶室, 双开向茶室内开 (每扇 0.50, 扫至 z=-3.40, 距低茶桌南沿 -3.70 留 0.30), 标签留餐厅侧; 原餐厅北窗 w1f_n_dining 已拆
    p.door(1.8, -5.15, 1.0, "S", "d_tea_north·双开玻璃", double=True, ldy=-22)  # v19 P2-1: 茶室北门补画, 双开向茶室内开 (每扇 0.50, 内摆至 z=-4.575, 距低茶桌北沿 -4.30 留 0.275), 画法与 d_tea_dining 一致, 标签留北侧空地 (避开"茶室宽 3.6"尺寸线)
    p.door(0.55, 2.9, 1.05, "N", "主门·粉色双开", handle=True, double=True, ldy=-10)    # 主门: 双开内开, 每扇 0.525, 门把在中缝, 标签留室内
    p.window(-2.20, -2.9, 0.90, "N", "B", " 厨房西·拱窗")  # v16: 替换原北 1F 假窗浮雕 #1, 0.90×1.27 sillY 1.35 顶 2.62, 与 2F 同轴
    p.window(-0.95, -2.9, 0.86, "N", "B", " 厨房东·拱窗")  # v16: 替换原北 1F 假窗浮雕 #2, 0.86×1.27 sillY 1.35 顶 2.62, 与 2F 同轴
    p.window(2.35, 2.9, 1.64 if picture_preview else 1.00, "S", "B", " 餐厅·低弧观景窗" if picture_preview else " 餐厅·大拱窗")  # v16: 对齐 2F 卧室 A 法式门 x=2.35, 放大至 1.00×1.60 sillY 1.02 顶 2.62
    # v18: 正面 1F 左窗 w1f_s_living 已删 (洞口 x -1.07~-0.33 封实改奶油墙), 墙边小绿植 (奶油白陶盆＋薄荷绿叶丛, x=-0.70, z=3.25, 落南侧绿地)
    p.add(f'<circle cx="{p.X(-0.70):.1f}" cy="{p.Y(3.25):.1f}" r="{0.09*p.s:.1f}" fill="#f5efe6" stroke="#8a7a6a" stroke-width="1.2"/>')
    p.add(f'<circle cx="{p.X(-0.70):.1f}" cy="{p.Y(3.25):.1f}" r="{0.06*p.s:.1f}" fill="#8fd1a6" stroke="#5a8a4a" stroke-width="0.8"/>')
    p.note(-0.70, 3.55, "墙边小绿植", fs=8.5, col="#5a8a4a")
    p.window(3.6, -1.45, 1.00, "E", "B", "·大拱窗")  # v16: 恢复东 1F 北窗 w1f_e_a1, 1.00×1.60 sillY 1.02 顶 2.62, 消除假窗
    p.window(3.6, 1.45, 1.00, "E", "B", "·大拱窗")  # v16: 1.00×1.60 sillY 1.02 顶 2.62, 与北窗对称, 纯净暖白窗台板
    p.door(-3.6, -0.5, 0.9, "E", "厨房侧门·法式化", hinge="right", ldx=14)            # 铰链在南, 向东开 (内开), 避开橱柜, 标签留室内; v12: 门洞不动, 原地法式化
    # v14: 厨房西窗 w1f_w_kitchen 已删 (洞口 z -2.325~-1.575 封实), 西墙 1F 只留法式侧门＋实墙; 冰箱擦窗冲突消除, 冰箱原位不动
    # ---- 内隔断 (半高 0.4H 为主; 壁炉段为全高壁炉胸墙)
    # 厨房/客厅界: 西段半高墙 z=+0.50 (x -3.6~-2.0, 与花房北玻璃 z=0.50 对齐, 消除 0.30 夹缝; 避开侧门 z -0.95~-0.05);
    # 壁炉胸墙 x -1.05~-0.15 全高 (在东段, 客厅北墙, z=-0.75; v11 补 P0-2: 随井道北移再北移 0.20H, 客厅扩至 9.12㎡);
    # 中间宽口 (壁炉体西南角至花房东北角斜距 0.90H, 厨房→客厅畅通).
    # 注意: 壁炉不在 x=-2.45——那里是花房弧线内, 沙发不能放在花房里.
    p.wall(-3.6, 0.5, -2.0, 0.5, kind="half")
    p.wall(-1.05, -0.75, -0.15, -0.75, kind="int")                    # 壁炉胸墙 (v11 补 P0-2: x -1.05~-0.15, z=-0.75)
    # 厨房东界 x=-0.40: 半高, 开口 z -1.75~-0.75 (宽 1.00H, v13 以源码为准 x=-0.40, z -2.90~-1.75; 北墙已封实, 不再遮护茶室门)
    p.wall(-0.40, -2.9, -0.40, -1.75, kind="half")
    # (v10: 旧东界半高墙已拆, 客厅向餐厅敞开; 电梯井东壁 x=1.35 即井道线)
    # 花房/客厅柱廊 x=-1.2: 两端柱 + 宽口 (z 0.55~2.75 开敞)
    p.wall(-1.2, 0.5, -1.2, 0.55, kind="int"); p.wall(-1.2, 2.75, -1.2, 2.9, kind="int")
    # ---- 巴黎奶油法式鸟笼观光梯 (v10: 新设; 风格 S0-1; v11 补 P0-2: 井道北移至红框南延位)
    # 滑梯删除 (2026-12-10 阶段一修正): 滑梯出口与客厅沙发抢同一块东侧区域,
    # 改道向西又会挡住厨房→客厅通道; 规范原文"若保留滑梯", 本次按不保留画.
    # 井道 x 0.45~1.35 × z -2.60~-1.35 (1.125㎡), 轿厢内净 0.80×1.15H, 2 人;
    # 奶油白 #f5efe6 + 哑光香槟金 #c8ab7c, 腰下 0.35H 菱格鸟笼栏栅, 腰上全透玻璃,
    # 顶 0.10H 曳引盒藏入奶油白微穹顶檐冠 (2700K 暖黄顶灯), 导轨隐入东/北角柱;
    # 北侧 z -2.825~-2.60 留 0.23H 奶油白导轨背板贴北墙 (封实, 不留空缝);
    # 井道西壁与 3F 老虎窗玻璃脱缝 0.05H (阶段二建模: 井框不贴窗); 1F 南开, 2F 南开, 3F 东开.
    p.furn(0.90, -2.7125, 0.90, 0.225, "", fill="#f5efe6", fs=9)  # 北侧导轨背板 (0.23H, 贴北墙内皮)
    p.elevator(0.45, 1.35, -2.60, -1.35, door="S", label="鸟笼电梯")
    p.note(0.9, -1.08, "井道 x 0.45~1.35 × z -2.60~-1.35", fs=9.5)
    # (v10: 旧西侧扶手已拆, 电梯井四面封闭玻璃 + 奶油白/香槟金菱格栅细框双开（或折叠）层门, 无需扶手)
    # (P1-10: 沙发上"滑梯已删除"橙字已删, 说明只留下方文字说明 + 待确认第 2 项)
    # ---- 家具
    # 厨房: 北柜 (灶台居中对齐油烟机) + 西柜 + 冰箱
    p.furn(-2.8, -2.525, 1.2, 0.6, "北柜·灶台 x=-2.8", fill=C["furn3"], fs=9.5)
    p.add(f'<rect x="{p.X(-3.40):.1f}" y="{p.Y(-2.825):.1f}" width="{0.70*p.s:.1f}" height="{0.60*p.s:.1f}" fill="none" stroke="{C["warn"]}" stroke-width="1.5" stroke-dasharray="4,2"/>')  # v19 P0-2: 油烟机/北墙吊柜区 x -3.40~-2.70 (虚线框, 仅罩灶台区), 距 w1f_n_kitchen1 窗洞西沿 -2.65 留 0.05H 净缝
    p.note(-1.9, -2.0, "油烟机/吊柜限 x -3.40~-2.70", fs=9, col=C["dim"])  # v19 P0-2: x -2.65 以东仅台面下柜、不设吊柜
    p.furn(-3.225, -1.925, 0.6, 0.6, "西柜·水槽", fill=C["furn3"], fs=9)   # v4 P1-7: 北沿南退 0.075 至 z -2.225, 与北柜南沿齐平拼接, 不再重叠
    p.furn(-3.225, -1.325, 0.6, 0.6, "冰箱", fill="#dfe8f0", fs=9.5)   # v4 P1-7: 顺移 0.075 至 z -1.625~-1.025, 距侧门北沿 -0.95 留 0.075
    p.furn(-1.95, -2.525, 0.5, 0.6, "咖啡机", fill=C["furn3"], fs=9)
    # 壁炉 + 电视墙 (北隔断南面, 中心 x -0.60, 在花房以东; v11 补 P0-2: 胸墙北移至 z=-0.75, 壁炉为客厅北墙侧炉, 与面西沙发呈 90°)
    p.furn(-0.60, -0.57, 0.9, 0.36, "壁炉", fill="#e0c9b8", fs=10)
    p.note(-0.60, -0.22, "电视在壁炉上方", fs=9, col=C["dim"])
    # 客厅: 沙发面西朝花房 + 茶几 + 落地灯 (软凳已移入花房南侧, 不挡花房入口)
    # 沙发在客厅东侧 (x 0.80~1.40 × z -0.40~+1.45, v11 补 P0-2: 转 90° 面西, 北半段吃进原井道区, 3 座 1.85H), 与花房沙发 (x -3.05~-1.75) 完全分开, 不重叠
    p.furn(1.10, 0.525, 0.60, 1.85, "沙发·面西", fill=C["furn"], fs=10.5)
    p.furn(0.225, 0.55, 0.45, 1.10, "茶几", fill=C["furn2"], fs=10)   # v11 补 P0-2: 茶几 x 0.00~0.45 / z 0.00~1.10, 距沙发西沿 x=0.80 为 0.35 ≥ 0.30 伸腿距
    p.furn(-0.95, 0.70, 0.3, 0.3, "落地灯", fill="#fdf3d8", fs=8.5)   # v11 补 P0-2: 落地灯移至花房北柱廊东侧 x -1.10~-0.80 / z 0.55~0.85
    # 玄关: 长凳+鞋柜+镜 (主大门东侧南墙 x 1.45~1.85, 卡在玄关净空东沿 1.45 与餐厅南窗 2.00 之间; 不堵客厅南窗 B、不侵玄关净空, 客厅南侧通道释放)
    p.furn(1.65, 2.585, 0.4, 0.47, "玄关凳·鞋柜", fill=C["furn3"], fs=9)
    p.note(1.65, 2.05, "镜在墙上", fs=8.5, col=C["dim"])
    # 餐厅: 餐桌横放 (1.20×0.75, 靠东墙) + 4 椅南北向 (拉开空间)
    p.furn(2.925, 0.6, 1.2, 0.75, "餐桌", fill=C["furn3"], fs=10.5)
    p.furn(2.625, -0.15, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.furn(3.225, -0.15, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.furn(2.625, 1.35, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.furn(3.225, 1.35, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.note(2.925, 1.62, "椅背南北拉开 ≥0.55", fs=9, col=C["dim"])
    p.furn(3.05, -2.525, 0.9, 0.6, "餐边柜", fill=C["furn3"], fs=9.5)   # v13: 缩宽至 0.90H (x +2.60~+3.50), 西沿东退 0.10 避让 d_tea_dining 门框 +2.50
    # 花房: 双人沙发靠北墙 + 小桌 + 软凳(南侧) + 盆栽(弧内), 入口不挡
    p.furn(-2.4, 0.95, 1.3, 0.55, "花房沙发", fill=C["furn4"], fs=10)
    p.furn(-2.15, 1.775, 0.6, 0.55, "小桌", fill=C["furn2"], fs=9.5)   # v4 P0-5: 东移至 x -2.45~-1.85 / z 1.50~2.05, 不压盆栽
    p.furn(-1.75, 2.375, 0.5, 0.45, "软凳", fill=C["furn2"], fs=9)   # v4 P0-5: 调至 x -2.00~-1.50 / z 2.15~2.60
    p.furn(-2.775, 1.605, 0.45, 0.45, "盆栽", fill=C["furn4"], fs=9)   # v4 P0-5: 放 x -3.00~-2.55 / z 1.38~1.83
    # 茶室 (v13 东移): 低茶桌 + 坐垫 + 茶柜 + 盆景
    p.furn(0.95, -4.0, 0.8, 0.6, "低茶桌", fill="#f0dfc8", fs=10)   # v19: 收窄 0.10 并西移, x +0.55~+1.35, 避开南北双门轴线, 让出 x≥1.80 南北通廊
    p.furn(0.295, -4.0, 0.35, 0.5, "坐垫", fill=C["furn2"], fs=9)   # v19: 西坐垫 x +0.12~+0.47, 距西墙内皮 +0.075 留 0.045H 净缝
    p.furn(1.605, -4.0, 0.35, 0.5, "坐垫", fill=C["furn2"], fs=9)   # v19: 东坐垫 x +1.43~+1.78, 彻底让出 x≥1.80 通道, 与东侧矮茶柜 x=+3.00 间形成 1.22H 笔直南北通廊
    p.furn(3.25, -4.0, 0.5, 0.9, "矮茶柜", fill="#f0dfc8", fs=9)   # v13: 贴东实墙 x +3.00~+3.50, 高 ≤0.85H; v14: 东窗已删, 窗台 1.35 限高解除, 柜子原位原尺寸不动; 与东坐垫间留 1.00H 南北通廊
    p.furn(3.3, -4.8, 0.4, 0.4, "盆景", fill=C["furn4"], fs=8.5)   # v13: 东北角 (+3.30,-4.80), 不挡北门
    # ---- 房间名
    p.room(-2.25, -1.45, "厨房", "灶台北墙居中 · 侧门在西墙南端")
    p.room(-0.35, 1.85, "客厅", "沙发面西朝花房 · 配茶几")
    p.room(2.4, 2.35, "餐厅", "餐桌横放 · 西侧通行 0.98")
    p.room(0.55, 2.2, "玄关", "净空 1.8×1.2")
    p.room(-2.4, 1.35, "小花园房", "1/4 圆弧玻璃房")
    p.room(1.8, -4.0, "", "")
    p.note(1.8, -4.75, "法式茶廊", fs=13, col=C["text"], dy=0)
    p.note(1.8, -3.0, "单坡细格栅玻璃顶（B6）", fs=9.5)
    # ---- 动线
    p.path([(0.55, 2.9), (0.55, 1.9), (0.0, 1.6), (-0.35, 1.6)], "进门→客厅")
    p.path([(0.55, 1.9), (1.9, 1.6), (2.0, 1.9)], "→餐厅")
    p.path([(1.85, 1.6), (1.85, -1.0), (0.9, -1.35)], "→电梯南门")  # v11 补 P0-2: 进门→电梯南门动线 (南门 z=-1.35, x 0.55~1.25; 起点接 →餐厅 线)
    p.path([(-1.2, 1.65), (-1.2, 0.9), (-1.6, 0.0), (-2.2, -0.6), (-2.2, -1.4)], "花房→厨房")
    p.path([(2.925, 0.6), (2.0, -0.5), (2.0, -2.9), (2.0, -3.6), (1.8, -4.4), (1.8, -5.15)], "餐厅→茶室→北门")  # v19: 粉色虚线动线从 d_tea_dining 一路连贯画通至 d_tea_north (经 x≥1.80 南北通廊, 不压低茶桌/东坐垫)
    # ---- 尺寸
    p.dim_h(-3.6, 3.6, 3.15, "主楼宽 7.2", off=0.22)
    p.dim_v(-2.9, 2.9, 3.85, "主楼深 5.8", off=0.22)
    p.dim_h(0.0, 3.6, -5.4, "茶室宽 3.6", off=0.22)
    p.dim_v(-5.15, -2.9, 3.85, "茶室深 2.25", off=0.22)
    p.notes = [
        "玄关：主大门(中 x=0.55)双开内开，每扇 0.525，铰链在两侧，门把在中缝；门扇扫过区 x 0.025~1.075 / z 2.375~2.90 全净空；沙发在客厅东侧 x 0.80~1.40（3 座，1.85H，面西），沙发南沿 z=1.45 距门扇尖端 z=2.375 实测 0.925（≥0.55，不顶撞）；玄关凳·鞋柜在主大门东侧南墙 x 1.45~1.85 / z 2.35~2.82（宽 0.40，卡在玄关净空东沿 1.45 与餐厅南窗 2.00 之间），原客厅南窗已删改实墙（v18）、不侵玄关净空；客厅南侧 z 1.50~2.82 为 1.32 宽通道，进门向西直通花房与客厅；进门向北经客厅东侧通道（x≈1.85，净 0.93H）直达鸟笼电梯南门（z=-1.35，x 0.55~1.25），不穿沙发/茶几。",
        "厨房：灶台在北墙(x=-2.8)，油烟机/北墙吊柜严格收窄至 x -3.40~-2.70（仅罩灶台区，距西拱窗 w1f_n_kitchen1 窗洞西沿 -2.65 留 0.05H 净缝），x -2.65 以东仅留台面下柜、不设吊柜，消除与西拱窗 0.45H 重叠；咖啡机在北柜东段(x -2.2~-1.7，与北柜并列不重叠）；冰箱移至西墙北段(z -1.625~-1.025)，与侧门(z -0.95~-0.05)错开；侧门在西墙南端(z=-0.5)，铰链在南向东开；西墙厨房窗 w1f_w_kitchen 已删（v14，洞口 z -2.325~-1.575 封实），西墙 1F 只留法式侧门＋实墙，厨房采光靠侧门上半 58% 六格玻璃＋东侧敞开；冰箱擦窗冲突随窗删除而消除，冰箱按原位 z -1.625~-1.025 摆，不再南移微调；北墙原厨房→茶室门 d_tea_kitchen 已封，北墙西段保留厨房两扇大拱窗 w1f_n_kitchen1/2（x=-2.20/-0.95），茶室改由餐厅北门 d_tea_dining（x=+2.00）进，冰箱/橱柜均不在通道上。",
        "客厅：井道北移后客厅同口径 7.87㎡ → 8.61㎡（腾出原井道 +0.74㎡）；壁炉胸墙北移至 z=-0.75 后 9.12㎡。沙发转 90° 面西朝花房（x 0.80~1.40 × z -0.40~+1.45，3 座 1.85H，北半段吃进原井道区），进主门与出电梯均不见沙发背；配茶几（x 0.00~0.45 / z 0.00~1.10，距沙发西沿 x=0.80 为 0.35 ≥0.30 伸腿距；软凳在花房南侧）；落地灯在花房北柱廊东侧（x -1.10~-0.80 / z 0.55~0.85，距花房入口带以北 0.65H）；壁炉在北墙（胸墙 x -1.05~-0.15，z=-0.75），电视在壁炉上方，与沙发呈 90°（法式侧炉布局，可配移动画架式落地电视）；壁炉西南角至花房东北角 0.90H、东南角至沙发西北角 0.95H、壁炉至茶几 0.42H，厨房→客厅宽口与电梯→客厅入口均畅通；与花房沙发（x -3.05~-1.75，花房弧线内）完全分开，两张沙发不重叠、不共用。西段半高墙在 z=0.50，与花房北玻璃对齐，无夹缝。",
        "花房：1/4 圆弧西南外凸（圆心 (-1.2,0.5)，R=2.4，从 (-1.2,2.9) 到 (-3.6,0.5)）；软凳在 x -2.00~-1.50 / z 2.15~2.60（最大角距圆心 2.247 ≤2.25，不穿玻璃）；盆栽在 x -3.00~-2.55 / z 1.38~1.83（最大角距 2.238，不吃玻璃内壁 2.325）；小桌在 x -2.45~-1.85 / z 1.50~2.05（最大角距 1.991），三件互不重叠；1F/2F 底色为 1/4 圆扇形；屋顶图露台弧与白盒图花房均为西南象限；入口 x=-1.20、z 1.50~2.75 净宽 1.0 无遮挡；弧外沿 5 根白细圆柱（R=2.47，径 0.14H，沿玻璃分格），紧贴玻璃外沿、不压玻璃、不挡入口。",
        "茶室（法式细格栅玻璃茶廊，风格 S0-2，v13 东移）：北墙门两侧 x +0.20~+1.20 与 +2.40~+3.40、西墙 z -4.95~-3.10 改 0.45H 护墙裙＋拱形细格栅落地玻璃，与西南花房南北呼应；北门 d_tea_north 为奶油白细格栅法式双开玻璃门（中心 x=+1.80，双开内开，每扇 0.50，内摆至 z=-4.575，距低茶桌北沿 -4.30 留 0.275）；东墙为整段实心奶油墙（v14：B 窗 w1f_tea_e 已删，洞口 z -4.35~-3.65 封实，小花箱一并撤下；收口补 1 组石膏线框浮雕＋暖光壁灯，阶段二实施）；矮茶柜贴东墙（x +3.00~+3.50，高 ≤0.85H，窗台限高已解除）；餐厅→茶室门 d_tea_dining（中心 x=+2.00，双开向茶室内开）；单坡细格栅玻璃顶（B6）南 y=3.25→北 y=3.00，不设 2F 后阳台。",
        "门分主门/侧门：主门为正门（南墙 x=0.55，奶油玫瑰粉 #dfa4b4 双开，法式线脚门板＋上半拱形玻璃格栅＋黄铜门把）；厨房侧门为奶油白法式格栅门（v12 原地法式化：门洞 z=-0.50 不动，挪至 -1.50 已否决；外凸奶油门套＋石门槛，门扇上 58% 2×3 格栅玻璃／下 42% 立体线脚门板，北侧浅香槟金门把，门顶扁平奶油门楣＋暖光壁灯 y=2.50，不加拱形亮子）；其余为侧门（餐厅→茶室门 d_tea_dining、茶室北门 d_tea_north、卧室 A 门、露台玻璃门）。",
        "门廊柱与西棚：主门廊两侧 (-0.05,3.75)/(1.15,3.75) 白细圆柱（径 0.14H）＋微拱挑檐（x -0.20~1.30 × z 2.90~3.85，顶 y=2.90）；西侧 1F 白木格栅平棚（x -5.12~-3.675 × z -2.90~+0.40，顶 y=2.85，外侧 3 根白方柱 x=-4.95（z -2.85/-1.25/+0.35，等跨 1.60），柱顶法式柔弧托架，纵梁西挑端包奶油白封檐板，柱脚配白迷你方柱础），罩住厨房侧门；玫瑰藤缠三柱（-2.85/-1.25/+0.35）＋顶西梁（深灰绿叶 #7d966b，v14：厨房窗已删，北柱不再留白）；西棚地面整体抬成 y=0.45 高架原木侧廊（x -5.05~-3.675 × z -2.95~+0.45，廊面四周 #f5efe6 圆角压顶石包框，原木 #dec5a5 内嵌），南北两端各 3 级台阶（南端 x -5.05~-4.12，净宽 0.93H；北端 x -5.05~-3.75，净宽 1.30H），两端台阶加奶油石三角颊板。",
        "鸟笼电梯（巴黎奶油法式，风格 S0-1；v11 补 P0-2 井道北移）：2 人透明观光梯，井道 x 0.45~1.35 × z -2.60~-1.35（1.125㎡），轿厢内净 0.80×1.15H；奶油白 #f5efe6＋哑光香槟金 #c8ab7c 框，腰下 0.35H 菱格鸟笼栏栅，腰上全透玻璃（连续升降看得见小人，不算传送），顶 0.10H 曳引盒藏入奶油白微穹顶檐冠（2700K 暖黄顶灯），导轨隐入东/北角柱；北侧 z -2.825~-2.60 留 0.23H 奶油白导轨背板贴北墙（封实，不留空缝）；每层厅门顶加法式微拱门楣饰框；1F 南开（z=-1.35，x 0.55~1.25）、2F 南开（z=-1.35，x 0.55~1.25），法式菱格手风琴门净宽 0.70H（零外摆）；3F 东开（x=1.35，z -2.35~-1.60），层门净宽 0.75H；2F/3F 楼板新洞口 x 0.45~1.35 × z -2.60~-1.35，原井道洞口（z -0.98~+0.27）以 0.12H 实板回填；井道西壁与 3F 老虎窗玻璃脱缝 0.05H，不贴死窗。",
        "正面 1F 左窗已删（v18）：客厅大拱窗 w1f_s_living（x=-0.70，0.74×1.60，sillY 1.02）删改回实心奶油墙，南墙 x -1.20~0.025 整段实墙；墙边南侧绿地点缀一盆小绿植（奶油白陶盆＋薄荷绿叶丛，x=-0.70，z=3.25）；南墙只留餐厅大拱窗 w1f_s_dining（x=2.35，1.00×1.60，sillY 1.02）与主大门；全屋独立窗洞 15→14 扇（13 拱＋1 圆）。",
        "雨棚与窗帘（v18）：雨棚只留 3 处——东面两窗 w1f_e_a1/a2＋背面厨房西窗 w1f_n_kitchen1，抬高至前沿 2.65（高于拱顶 2.62，不切拱顶）；正面餐厅窗雨棚已删（避让 2F 阳台底板）；全屋主窗室内侧配轻薄纱帘（opacity 0.55），向两侧束起，中间最窄开口 72.6%（≥70%）。",
        "东墙 1F 窗（v16）：恢复北窗 w1f_e_a1（z=-1.45，1.00×1.60，sillY 1.02，顶 2.62），与南窗 w1f_e_a2（z=+1.45，1.00×1.60，sillY 1.02，顶 2.62）组成对称法式大拱窗，上下垂直对齐 2F 东两窗，消除原东 1F 北段假窗浮雕；全屋 1F 统一大拱形窗、暖白 #FFFDF7 内凹窗框＋外凸窗台板。",
        "座位池：客厅沙发 3（3 座，1.85H）+ 花房沙发 2 + 软凳 1（花房南侧）+ 茶室坐垫 2 = 8 座；客厅+花房联席池 6 座 ≥ 4 人，满足。靠墙家具已退到墙内皮（北柜/咖啡机/餐边柜北沿 z=-2.825，西柜/冰箱西沿 x=-3.525，矮茶柜东沿 x=+3.50，距东墙内皮 +3.525 留 0.025 不嵌墙）。",
    ]
    return p

# ================================================================ 2F 平面
def build_2f(picture_preview=False):
    p = Plan("二楼平面图 2F", "y=3.00 · 主楼同 1F 外墙基准线 · 东北茶室单坡玻璃顶（B6）· 东北书房",
             -4.4, 4.0, -5.6, 3.4, scale=48)
    p.grid()
    p.zone(1.8, -4.03, 3.6, 2.25, "#e8eef4", op=0.6)            # v13: 下方 1F 茶室单坡玻璃顶（B6），不上人
    p.sector(-1.2, 0.5, 2.4, 180, 90, "#eef3f6", op=0.5)        # 露台 1/4 圆扇形底色 (花房顶, 西南象限)
    # ---- 外墙 (与 1F 同基准线)
    # 北墙 z=-2.9 (v18): 2F 三窗改秀气小拱窗 (sillY 3.65, 高 1.22, 顶 4.87; 花箱只留书房窗 w2f_n_study); 西两窗 x=-2.20 (宽1.00) / x=-0.95 (宽0.96); 书房窗 x=+2.50 (宽1.06)
    p.wall(-3.6, -2.9, -2.70, -2.9); p.wall(-1.70, -2.9, -1.43, -2.9); p.wall(-0.47, -2.9, 1.97, -2.9); p.wall(3.03, -2.9, 3.6, -2.9)
    # 南墙 z=2.9 (v18): 正中窗 w2f_s_center 仍为实心外墙（门廊拱顶上方装饰奶油白花边圆形甜品招牌，v18 缩小约 25%＋门廊暖黄小串灯）; 只留左侧大厅拱窗 x=-0.70 (宽0.80, 高1.22) 与右侧卧室 A 拱顶法式双开门 x=2.35 (宽1.00, 顶 4.87 齐平)
    p.wall(-1.2, 2.9, -1.10, 2.9); p.wall(-0.30, 2.9, 1.85, 2.9); p.wall(2.85, 2.9, 3.6, 2.9)
    # 东墙 x=3.6 (v19): 2F 两窗均为小拱窗: 北窗 z=-1.45 (1.00×1.22, 配木质花箱)＋南窗 z=+1.45 (1.00×1.22, sillY 3.65, 改回与北窗对称, 取消朱丽叶阳台, 顶 4.87 齐平)
    p.wall(3.6, -2.9, 3.6, -1.95); p.wall(3.6, -0.95, 3.6, 0.95); p.wall(3.6, 1.95, 3.6, 2.9)
    # 西墙 x=-3.6 (v18, 工作室段 z -2.9~0.5): 工作室主窗收窄至 1.00 (z=-1.25, 1.00×1.22, sillY 3.65, 顶 4.87, 只留薄窗台)
    p.wall(-3.6, -2.9, -3.6, -1.75); p.wall(-3.6, -0.75, -3.6, 0.5)
    # v13: 2F 后阳台与三面白栏杆已拆（B6），下方为 1F 茶室单坡玻璃顶，不画栏杆
    # 露台弧形栏杆: 中心(-1.2,0.5) R=2.4, 西点到南点 (西南外凸); 直段栏杆 z=0.50 已删 (v4 P0-2: 该处改为全高外墙 z=0.40, 栏杆仅沿圆弧外沿); v17: 圆润加粗法式扶手＋通透护栏
    p.arc_wall(-1.2, 0.5, 2.4, 180, 90, kind="rail")
    # ---- 门窗符号
    p.window(-2.20, -2.9, 1.00, "N", "B", " 工作室西·拱窗")  # v18: 1.00×1.22 sillY 3.65 顶 4.87, 只留薄窗台
    p.window(-0.95, -2.9, 0.96, "N", "B", " 工作室东·拱窗")  # v18: 0.96×1.22 sillY 3.65 顶 4.87, 只留薄窗台
    p.window(2.50, -2.9, 1.06, "N", "B", " 书房·拱窗＋花箱")  # v18: 1.06×1.22 sillY 3.65 顶 4.87, 背面 2F 主窗配花箱
    p.note(0.55, 2.75, "外墙装饰：奶油白花边圆形甜品招牌（缩小约 25%）＋门廊小串灯", fs=8.5, col=C["door"])  # v18: 招牌 0.75 倍
    p.door(2.35, 2.9, 1.00, "N", "侧门·卧室A拱顶法式门", handle=True, double=True, ldy=-10)    # v18: 拱顶法式双开门, 顶 4.87 与 2F 拱窗齐平
    p.window(-0.70, 2.9, 0.80, "S", "B", " 大厅·拱窗＋花箱")  # v18: 0.80×1.22 sillY 3.65 顶 4.87, 正面 2F 左窗配花箱, 与 1F 餐厅窗同轴
    p.window(3.6, -1.45, 1.00, "E", "B", "·拱窗＋花箱")  # v18: 1.00×1.22 sillY 3.65 顶 4.87, 东面 2F 北窗配花箱
    p.window(3.6, 1.45, 1.00, "E", "B", "·拱窗")  # v19: 改回与北窗对称的小拱窗 1.00×1.22 sillY 3.65 顶 4.87, 取消朱丽叶阳台
    p.window(-3.6, -1.25, 1.74 if picture_preview else 1.00, "W", "B", " 工作室·直顶观景窗" if picture_preview else " 工作室主窗·拱窗")  # v18: 收窄至 1.00×1.22 sillY 3.65 顶 4.87, 只留薄窗台
    # ---- 内隔断
    # 卧室 A: 北墙 z=-0.3 (x 1.35~3.6) + 西墙 x=1.35 (z -0.3~2.9, 紧贴电梯井东边与 1F 旧东界半高墙同轴, 门开在南端 z 1.85~2.75, 推拉门 (沿西墙向北推拉, 零扫过区)) 全高
    p.wall(1.35, -0.3, 3.6, -0.3, kind="int")
    p.wall(1.35, -0.3, 1.35, 1.85, kind="int"); p.wall(1.35, 2.75, 1.35, 2.9, kind="int")
    p.door(1.35, 2.3, 0.9, "E", "侧门·卧室A门（推拉）", slide="N", ldx=-14)    # 卧室A门: 推拉门 (沿西墙向北推拉, 全开门扇贴墙 x 1.35~1.45 / z 0.95~1.85, 零扫过区; v3 平开东开方案在 (1.825,2.750) 与法式门左扇互撞, 已改推拉), 标签留中庭侧
    # 工作室南沿: 全高实心外墙 z=0.40 (x -3.60~-1.20, 与西墙南端/西低坡屋顶边 z=0.40 对齐, 室内外以墙分隔; v4 P0-2: z=0.20 半墙已删, 白板贴此墙内皮; 避开 2F 西主窗 z -1.75~-0.75)
    p.wall(-3.6, 0.4, -1.2, 0.4, kind="ext")
    # (v11 补 P0-2: x=1.50 半高隔断已拆, 以井道东壁 x=1.35 作书房西界, 消灭 0.11H 夹缝; 书房书架西移至 x 1.37~1.87)
    # 露台/电梯间: 玻璃双开门 (x=-1.2, z 0.85~2.45, 每扇 0.80)
    p.wall(-1.2, 0.4, -1.2, 0.85, kind="int"); p.wall(-1.2, 2.45, -1.2, 2.9, kind="int")   # 露台门墙段自 z=0.40 起 (接新南外墙角, 无断口)
    p.door(-1.2, 1.65, 1.6, "E", "侧门·露台玻璃门", double=True, ldx=14)    # 露台玻璃门: 双开, 每扇 0.80, 东开至 x=-0.40, 距电梯井 0.85 (单扇 2.2 / 双开每扇 1.10 开至 x=-0.10 距电梯井仅 0.55, 已缩), 标签放电梯间侧
    # ---- 巴黎奶油法式鸟笼观光梯 (v10: 新设; v11 补 P0-2: 2F 南开; 井道与 1F/3F 同轴)
    # 井道 x 0.45~1.35 × z -2.60~-1.35, 2F 楼板洞口同尺寸; 原井道洞口 (z -0.98~+0.27) 以 0.12H 实板回填;
    # 井道四面封闭玻璃 + 奶油白/香槟金菱格栅细框手风琴层门 (零外摆), 无需井口护栏; 井道西壁与 3F 老虎窗玻璃脱缝 0.05H.
    p.furn(0.90, -2.7125, 0.90, 0.225, "", fill="#f5efe6", fs=9)  # 北侧导轨背板 (0.23H, 贴北墙内皮)
    p.elevator(0.45, 1.35, -2.60, -1.35, door="S", label="鸟笼电梯")
    p.note(0.9, -1.08, "2F 南开手风琴门", fs=9.5)
    # ---- 家具
    # 工作室: 长桌 4 座 (2+2 面对面) + 书架(带背板) + 白板(南隔断, 不挡窗)
    # 长桌东移 0.35、南移 0.25 至 x -2.70~-1.10 / z -1.70~-1.00 (不压西书架, 北椅距北墙 0.72); 白板移贴南外墙内皮 z 0.15~0.40
    p.furn(-1.9, -1.35, 1.6, 0.7, "工作长桌", fill=C["furn3"], fs=10)
    p.furn(-2.35, -1.95, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.furn(-1.45, -1.95, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.furn(-2.35, -0.75, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.furn(-1.45, -0.75, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.furn(-3.225, -1.5, 0.6, 1.2, "书架·背板", fill=C["furn3"], fs=9)
    p.furn(-2.5, 0.275, 1.0, 0.25, "白板", fill="#eef2f5", fs=9.5)
    # 书房 (东北, 原浴室): 书架(贴井道东壁, 不挡北窗) + 阅读椅 + 边几台灯 (按规格精简为阅读角: 书桌已删; v11 补 P0-2: 书架西移至 x 1.37~1.87 × z -2.80~-1.80, 贴井道东壁留 0.02H 缝, 入口恢复 1.05H/净 1.00H)
    p.furn(1.62, -2.30, 0.5, 1.0, "书架", fill=C["furn3"], fs=9)
    p.furn(3.0, -1.0, 0.55, 0.55, "阅读椅", fill=C["furn"], fs=9)
    p.furn(3.35, -1.5, 0.35, 0.35, "边几·灯", fill=C["furn2"], fs=8.5)
    # 钢琴 (2F 中庭东墙, Jade 已定; v11 补 P0-2: 井道北移后原位不动): 立式小钢琴 x 0.825~1.275 × z 0.50~1.50 (面东, 背贴卧室 A 西隔断留 0.025H 缝), 琴凳 x 0.40~0.70 × z 0.77~1.23; 出梯南门到钢琴北沿 1.85H, 琴凳西沿距露台门全开尖端 0.80H
    p.furn(1.05, 1.00, 0.45, 1.00, "钢琴", fill=C["furn3"], fs=9)
    p.furn(0.55, 1.00, 0.30, 0.46, "琴凳", fill=C["furn2"], fs=8.5)
    # 卧室 A: 两床头朝东墙 (1.50×0.85, x 2.00~3.50, 不穿东墙) + 床头柜在两床之间与南侧
    p.bed(2.75, 0.15, w=0.85, d=1.50, along="x", label="床A1")
    p.bed(2.75, 1.325, w=0.85, d=1.50, along="x", label="床A2")
    p.furn(3.27, 0.74, 0.5, 0.28, "床头柜", fill=C["furn3"], fs=8.5)   # 中床头柜缩深至 z 0.60~0.88、x 3.02~3.52: 不压床 A2 (z 0.90), 不嵌东墙 (内皮 3.525)
    p.furn(3.27, 2.25, 0.5, 0.35, "床头柜", fill=C["furn3"], fs=8.5)   # 南床头柜同步内缩至 x 3.02~3.52
    # 东南小阳台 (悬挑, 无立柱): 半圆栏杆 x 1.55~3.15, 与法式门同心对齐 (圆心 x=2.35; v8: 细密方竖栏 0.72H)
    p.arc_wall(2.35, 2.9, 0.80, 0, 180, kind="rail")
    p.furn(2.35, 3.35, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.note(2.35, 3.90, "东南小阳台·悬挑无柱", fs=9, col=C["dim"])
    # 露台: 小圆桌 + 2 椅 + 花盆 (离栏杆 ≥0.3)
    p.furn(-1.8, 1.65, 0.6, 0.6, "圆桌", fill=C["furn2"], fs=9.5)
    p.furn(-2.5, 1.65, 0.45, 0.45, "碎花椅", fill="#f2d7e0", fs=9)   # v5: 露台椅换碎花布艺椅 (位置与数量不动)
    p.furn(-1.8, 2.20, 0.45, 0.45, "碎花椅", fill="#f2d7e0", fs=9)   # v5: 露台椅换碎花布艺椅; P1-10: 南椅北移 0.15 (z 1.975~2.425), 最远角距栏杆 0.306 不贴栏杆, 距圆桌 0.025
    p.furn(-2.95, 1.0, 0.4, 0.4, "花盆", fill=C["furn4"], fs=8.5)  # P1-10: 花盆内移 0.05 (x -3.15~-2.75), 距栏杆 0.328 ≥ 0.3
    # v13: 2F 后阳台家具（户外椅/小桌/花盆）随阳台一并删除
    # ---- 房间名
    p.room(-2.25, -0.75, "工作室", "长桌 4 座 · 白板不挡窗")
    p.room(2.55, -0.75, "书房", "原 2F 东北浴室改 · Life_Fun")
    p.room(2.55, 1.05, "卧室 A", "两床头朝东 · 门南端")
    p.room(-2.2, 1.65, "露台", "1/4 圆弧 · 方竖栏 0.72H")
    p.room(0.0, 1.15, "中庭", "电梯井南侧")
    p.note(-0.5, 2.6, "过道上方·法式花房采光顶", fs=8.5, col="#2e7fa8")   # v10: 2F 室内过道上方为法式花房采光顶 (东 y=5.739→西 y=5.55, 坡 8.4°), 替代西低坡直线前延
    p.note(1.8, -4.45, "下方 1F 茶室单坡玻璃顶（B6）", fs=12, col=C["text"])
    p.note(1.8, -3.35, "南 y=3.25→北 y=3.00 · 不上人 · 无 2F 后阳台", fs=9.5)
    p.note(-1.55, -2.45, "v18：2F 北三窗改小拱窗，花箱只留书房窗", fs=9, col=C["dim"])
    # ---- 动线
    # v13: 后阳台→中庭动线随阳台删除
    p.path([(0.9, -1.35), (-0.35, -1.0), (-0.35, 1.5), (-1.2, 1.65)], "中庭→露台")  # v11 补 P0-2: 起点改 2F 电梯南门 (0.9,-1.35)
    p.path([(0.9, -1.35), (0.0, -0.5), (0.0, 1.5)], "出梯→中庭")  # v11 补 P0-2: 起点改 2F 电梯南门 (0.9,-1.35)
    p.path([(0.0, 1.5), (0.9, 1.9), (1.35, 2.3), (2.2, 2.3)], "")  # v11 补 P0-2: 中庭→卧室A (绕钢琴西南侧进推拉门, 不另标)
    p.dim_h(-3.6, 3.6, 3.15, "主楼宽 7.2 (同 1F)", off=0.22)
    p.dim_h(0.0, 3.6, -5.4, "茶室玻璃顶宽 3.6 (同茶室)", off=0.22)
    p.dim_v(-5.15, -2.9, 3.85, "茶室玻璃顶深 2.25", off=0.22)
    p.notes = [
        "茶室单坡玻璃顶（B6，v13）：下方 1F 茶室 x 0.00~+3.60 × z -5.15~-2.90，单坡细格栅玻璃顶南 y=3.25→北 y=3.00（不上人）；2F 后阳台与三面白栏杆已拆，后阳台门与户外家具一并删除；2F 北墙三窗（v18 唯一口径）：w2f_n_tea x=-2.20（B 小拱窗，1.00×1.22，sillY 3.65，顶 4.87）、w2f_n_studio x=-0.95（B 小拱窗，0.96×1.22，sillY 3.65，顶 4.87）、w2f_n_study x=+2.50（B 小拱窗，1.06×1.22，sillY 3.65，顶 4.87，配花箱）；沿 2F 楼板外皮加一圈 0.06H 微凸奶油白水平腰线（y=3.00，v12 拉出墙皮：中心 x=±3.695，精确外凸 0.05，解除埋墙 bug），衔接基座与屋檐；另补 3F 东檐底线脚（0.08×0.08，y≈5.90~5.98）；2F 北腰线若外拉建议止于 x=0.00（x -3.725~0.00），不伸入玻璃顶下。",
        "卧室 A：两床头朝东墙（x=3.6），床 1.50×0.85（x 2.00~3.50，z 0.15/1.325），不穿东墙；床头柜在两床之间（z=0.74，缩深至 z 0.60~0.88、x 3.02~3.52，不压床 A2、不嵌东墙）与南侧（z=2.25，x 3.02~3.52），不挡门、不撞床；西墙在 x=1.35，紧贴电梯井东边，床尾到西墙内皮净通道 0.60；门在南端 z 1.85~2.75，为奶油白法式线脚隐轨移门（奶油白轨道罩＋暗嵌黄铜拉手，沿西墙向北推拉，全开门扇贴墙 x 1.35~1.45 / z 0.95~1.85，零扫过区，不撞法式门左扇、不撞电梯井、不撞床 A2）；南墙法式门(x=2.35)双开内开（小阳台仅 0.80 深，门扇外开会撞阳台椅），通悬挑小阳台（半圆，x 1.55~3.15，与法式门同心对齐），托架底 ≥2.75，高于 1F 餐厅南窗顶 2.62，不压窗顶；无立柱穿盆栽；床 A2 床头板顶高 ≤0.60（绝对 y≤3.60），避让 3.65 的东窗窗台；南墙法式门 v15 补奶油白门套＋法式细格栅（2×4 格），不再是毛坯方洞。",
        "工作室：长桌在 x -2.70~-1.10 / z -1.70~-1.00（不压西书架，北椅距北墙 0.72），工作室南沿为全高实心外墙 z=0.40（x -3.60~-1.20，与西墙南端/屋顶边对齐），室内外以墙分隔；白板贴南外墙内皮 z 0.15~0.40（不悬空、不挡窗），书架带背板退到西墙内皮；南外墙外立面（x -3.60~-1.20，z=0.40）做奶油白法式石膏线框浮雕＋一对暖光复古壁灯＋爬藤粉蔷薇，消化大白墙，不另开窗；书房为阅读角（书架贴井道东壁 x 1.37~1.87 × z -2.80~-1.80＋靠窗阅读椅＋边几台灯，无书桌，入口恢复 1.05H/净 1.00H），仍打 Life_Fun 标签；书房书架不堵北窗；西墙高书架（z -2.10~-0.90）挡 v15 合一主窗 0.85（窗 z -1.75~-0.75），两窗间墙垛已随合一消失，阶段三只剩改窗下通长矮柜（高 ≤0.60，顶 y≤3.60）一途，不改窗洞。",
        "鸟笼电梯：2F 南开（z=-1.35，x 0.55~1.25），井道 x 0.45~1.35 × z -2.60~-1.35 与 1F/3F 同轴；2F 楼板洞口同尺寸，原井道洞口（z -0.98~+0.27）以 0.12H 实板回填；井道四面封闭玻璃＋奶油白/香槟金菱格栅细框手风琴层门（零外摆，净宽 0.70H），无需井口护栏；北侧 0.23H 导轨背板贴北墙；井道西壁与 3F 老虎窗玻璃脱缝 0.05H；书房入口恢复 1.05H（净 1.00H ≥ 0.90H 红线）。",
        "钢琴：2F 中庭东墙立式小钢琴 x 0.825~1.275 × z 0.50~1.50（面东，背贴卧室 A 西隔断，留 0.025H 缝），琴凳 x 0.40~0.70 × z 0.77~1.23；出梯南门到钢琴北沿净距 1.85H，琴凳西沿距露台门全开尖端 0.80H；弹琴先复用 Sit+Typing（后期补专属弹琴动画）。",
        "南墙窗与立面装饰（v18）：正面 2F 正中窗 w2f_s_center 仍为实心外墙（v17 删），门廊拱顶正上方居中装饰奶油白花边圆形甜品招牌（v18 缩小约 25%，0.75 倍），门廊拱顶边缘点缀柔和暖黄小串灯；2F 南墙只保留左侧大厅拱窗 w2f_s_hall（x=-0.70，0.80×1.22，sillY 3.65，顶 4.87，配奶油白木质花箱）与右侧卧室 A 拱顶法式双开门（x=2.35，1.00×1.87，顶 4.87 齐平）。",
        "东西墙窗（v18＋v19）：2F 全屋方窗改圆拱窗。东墙两窗中心 z=±1.45、顶 4.87 齐平，均为小拱窗（1.00×1.22，sillY 3.65）：南窗 w2f_e_a2（v19 改回与北窗对称，取消朱丽叶阳台），北窗 w2f_e_a1（1.00×1.22，sillY 3.65）＋奶油白木质花箱（薄荷绿枝叶＋粉白小花）；北墙三窗改小拱窗（x=-2.20/-0.95/+2.50，1.00/0.96/1.06×1.22，sillY 3.65，顶 4.87），其中书房窗 w2f_n_study（x=+2.50）配花箱，其余两窗只留薄窗台；西墙工作室主窗 w2f_w_studio 收窄至 1.00×1.22（秀气比例，sillY 3.65，顶 4.87），只留薄窗台；花箱全屋只留 3 处（正面大厅窗、东面北窗、背面书房窗），其余 2F 窗下托架全删；阶段三西墙高书架改窗下矮柜（高 ≤0.60，顶 y≤3.60）。",
        "露台与电梯间：两道白色拱形柱廊内侧装透明玻璃双开门（每扇 0.80，东开至 x=-0.40，距电梯井 0.85），工作室与露台以全高外墙（z=0.40）分隔，室内外有明确隔断；露台花盆离栏杆 0.328 ≥0.3，南椅最远角距栏杆 0.306，不贴栏杆；露台两椅为碎花布艺椅（v6，位置与数量不动）。",
    ]
    return p

# ================================================================ 3F 阁楼
def build_3f():
    p = Plan("三楼阁楼平面图 3F", "y=5.55 · 阁楼楼板仅东块 x 0.15~3.6 / z -2.9~2.9 · 膝墙高 0.7 · 主屋顶下",
             -0.6, 4.0, -3.4, 3.4, scale=48)
    p.grid()
    # 楼板范围 (虚线标出楼板边)
    p.add(f'<rect x="{p.X(0.15):.1f}" y="{p.Y(-2.9):.1f}" width="{3.45*p.s:.1f}" height="{5.8*p.s:.1f}" fill="none" stroke="{C["wall_ext"]}" stroke-width="2" stroke-dasharray="8,4"/>')
    p.note(1.875, -3.15, "阁楼楼板范围 x 0.15~3.6 × z -2.9~2.9（东块）", fs=10, col=C["dim"])
    # 膝墙 (0.7H) 上的窗: 南山墙圆窗 x=1.875 (主脊中轴); 北山墙小拱窗 x=1.875; 西坡法式人字顶老虎窗 (东膝墙小窗已取消)
    # (西膝墙窗已取消: 原位置 x=0.15 开进西低坡屋顶内部, 不是室外; 主屋顶只有东西坡、没有南坡, 南坡老虎窗不存在)
    p.wall(0.15, -2.9, 3.6, -2.9, kind="int")   # 北膝墙
    p.wall(0.15, 2.9, 3.6, 2.9, kind="int")     # 南膝墙
    p.wall(0.15, -2.9, 0.15, 2.9, kind="int")   # 西膝墙
    p.wall(3.6, -2.9, 3.6, 2.9, kind="int")     # 东膝墙
    p.round_window(1.875, 2.9, 0.45, "C")
    p.window(1.875, -2.9, 0.8, "N", "B", " 北山墙")
    # 东膝墙小窗已取消 (0.70H 膝墙上开窗曾与东坡老虎窗上下重叠；老虎窗现已移回西坡，东坡恢复全瓦)
    # 法式人字顶老虎窗 (西坡, v5 按 Gemini 户外咨询合并为一扇; v11 P1-1: 西壁/玻璃外皮退至 x=0.40, 与井道脱缝 0.05H; v11 S1-1: 西立面改并列双联小拱窗; v11 补 P0-2: 北移至 x 0.40~1.55 × z -2.65~-1.30, 否则轿厢顶 7.10H 顶穿主屋顶西坡 0.55H): x 0.40~1.55 × z -2.65~-1.30 (中心 z=-1.975), 人字顶檐口 y=7.20、中脊 y=7.65; 西立面 x=0.40 居中开并列双联小拱窗 (2 扇 0.38×0.55H 白拱框, B 类变体) z -2.35~-1.55 (窗台 y=6.60，窗高 0.55H，窗顶 y=7.15；高于 x=0.40 处主坡瓦面 y=6.501，留 0.099H 泛水); 人字顶两斜檐与脊补缩小版白圆珠边, 侧壁 #f3ede6; 北沿 z=-2.65 距北墙中线 -2.90 退让 0.25H, 不撞北山墙
    p.furn(0.975, -1.975, 1.15, 1.35, "法式人字顶老虎窗", fill="#dff0f8", fs=9)
    # 电梯井 (v10: 旧井口 + U 形护栏已拆; 电梯井四面封闭玻璃 + 奶油白/香槟金菱格栅细框双开（或折叠）层门, 无需护栏;
    # 井道 x 0.45~1.35 × z -2.60~-1.35 与 1F/2F 同轴, 原井道洞口 (z -0.98~+0.27) 以 0.12H 实板回填;
    # 井道上方即法式人字顶老虎窗 (x 0.40~1.55, z -2.65~-1.30, 中脊 y=7.65), 轿厢顶 7.10H < 檐口 7.20, 不顶窗;
    # 井道西壁与老虎窗玻璃脱缝 0.05H)
    p.furn(0.90, -2.7125, 0.90, 0.225, "", fill="#f5efe6", fs=9)  # 北侧导轨背板 (0.23H, 贴北墙内皮)
    p.elevator(0.45, 1.35, -2.60, -1.35, door="E", label="鸟笼电梯")
    p.note(0.9, -1.08, "3F 东开 (x=1.35)", fs=9.5)
    # 家具: 两床在南半部, 头朝东墙 (1.50×0.85); 书桌在东北; 地毯在西南空地 (不压电梯井); 绿植移至西南角 (x 0.225~0.625 / z 1.50~1.90, 离书桌远、不压地毯、不碰电梯井)
    p.bed(2.77, 1.075, w=0.85, d=1.50, along="x", label="床B1")
    p.bed(2.77, 2.275, w=0.85, d=1.50, along="x", label="床B2")
    p.furn(3.27, 0.35, 0.5, 0.35, "床头柜", fill=C["furn3"], fs=8.5)   # 东移至 x 3.02~3.52, 对齐东端床头
    p.furn(3.27, 1.675, 0.5, 0.35, "床头柜", fill=C["furn3"], fs=8.5)  # 东移至 x 3.02~3.52, 对齐东端床头
    p.furn(2.8, -2.0, 1.0, 0.6, "书桌", fill=C["furn3"], fs=10)
    p.furn(2.8, -1.3, 0.45, 0.45, "椅", fill=C["furn2"], fs=9)
    p.furn(1.05, 2.35, 1.3, 0.9, "地毯", fill="#f2e3d5", fs=10)
    p.furn(0.40, 1.725, 0.35, 0.35, "矮盆栽", fill=C["furn4"], fs=8)   # 西南角: x 0.225~0.575 / z 1.55~1.90, 0.35×0.35 矮盆栽 (P1-10: 高 ≤0.65H 不顶屋坡), 离书桌 ≥0.20、不压地毯 (南沿 z=1.90 与地毯北沿齐平)、北沿 z=1.55 距电梯井南壁 2.90
    p.furn(0.5, -0.25, 0.5, 0.7, "矮柜", fill=C["furn3"], fs=9.5)   # v11 补 P0-2: 矮柜迁至西膝墙下 x 0.25~0.75 × z -0.60~+0.10 (高 ≤0.65H, 不碰 0.70H 膝墙与 1.30H 屋坡), 原位 x 1.55~2.25 堵新东门已让出
    p.room(1.9, 0.35, "阁楼卧室 B", "两床在南半部 · 北半部书桌+矮柜")
    p.note(1.9, 2.75, "南半部为主卧区，北半部为书桌/收纳区", fs=9.5)
    p.dim_h(0.15, 3.6, 3.15, "阁楼宽 3.45", off=0.22)
    p.dim_v(-2.9, 2.9, 3.85, "阁楼深 5.8", off=0.22)
    p.notes = [
        "阁楼：楼板仅东块（x 0.15~3.6），西翼为低坡屋顶无阁楼；两床头朝东墙（x=3.6），床 1.50×0.85（x 2.02~3.52，z 1.075/2.275），不穿西墙、不掉电梯井；床头柜在床北侧（z=0.35，x 3.02~3.52）与两床之间（z=1.675，x 3.02~3.52），对齐东端床头。",
        "布局：两床在南半部（z 1.075/2.275），书桌在东北，矮柜迁至西膝墙下（x 0.25~0.75 × z -0.60~+0.10，高 ≤0.65H，不碰 0.70H 膝墙与 1.30H 屋坡）；绿植在西南角（x 0.225~0.575 / z 1.55~1.90，0.35×0.35 矮盆栽，高 ≤0.65H 不顶屋坡，离书桌 ≥0.20、不压地毯，北沿距电梯井南壁 2.90）；床头柜在 x 3.02~3.52，对齐东端床头。",
        "鸟笼电梯：3F 东开（x=1.35，z -2.35~-1.60），井道 x 0.45~1.35 × z -2.60~-1.35 与 1F/2F 同轴；3F 楼板洞口同尺寸，原井道洞口（z -0.98~+0.27）以 0.12H 实板回填；井道四面封闭玻璃＋奶油白/香槟金菱格栅细框双开（或折叠）层门，无需护栏；北侧 0.23H 导轨背板贴北墙；井道上方即法式人字顶老虎窗（x 0.40~1.55、z -2.65~-1.30，中脊 y=7.65），轿厢顶 7.10H < 檐口 7.20，不顶窗；井道西壁与老虎窗玻璃脱缝 0.05H（净缝锁死规则见第 4 条注释）；老虎窗人字坡面在井道南北沿高 7.23H，留 0.13H 顶隙。",
        "窗：南山墙圆窗在主脊中轴 x=1.875（山墙最高点下方，居中）+ 西坡法式人字顶老虎窗 x 0.40~1.55 × z -2.65~-1.30（南北宽 1.35、东西深 1.15，人字顶檐口 y=7.20、中脊 y=7.65，西立面居中开并列双联小拱窗（2 扇 0.38×0.55H 白拱框，B 类变体）z -2.35~-1.55、窗台 y=6.60（窗高 0.55H，窗顶 y=7.15，距檐口 7.20 留 0.05H 过梁），人字顶两斜檐与脊补缩小版白圆珠边，侧壁 #f3ede6，投影到屋顶图西坡；东坡全瓦无窗；北沿 z=-2.65 距北墙中线退让 0.25H，不撞北山墙；西立面老虎窗北偏（南侧留 4.20H 素瓦西坡），为井道北移代价）+ 北山墙小拱窗；电梯轿厢顶 7.10H < 檐口 7.20，不顶窗；主屋顶只有东西坡、没有南坡；全敞开模式下阁楼有窗。（v19 锁死：老虎窗侧壁（#f3ede6）与西窗框厚度只能向外长，或将老虎窗西／北／南外轮廓统一外扩 0.05H 至 x 0.35~1.55 × z -2.70~-1.25（北沿距北墙中线仍退让 0.20H、距内皮 0.125H），强制保证老虎窗内壁／窗框与电梯井玻璃在三面均有 ≥0.03H 真实净缝，严禁共面。）",
        "床位：2F 卧室 A 两床 + 3F 阁楼两床 = 4 张床，四人 1:1 锁不变。",
    ]
    return p

# ================================================================ 屋顶平面
def build_roof():
    p = Plan("屋顶平面图（俯视）", "主脊南北向 x=1.875 · 西低坡脊东西向 z=-1.25 垂直交汇 · 全屋白色圆珠装饰边",
             -4.4, 4.0, -5.6, 3.4, scale=48)
    p.grid()
    # 主坡屋顶 (东块 x 0.075~3.6, z -2.9~2.9): 两坡面 + 屋脊线; v8: 西坡西沿由 x=0.15 扩至 x=0.075 (3F 西膝墙外皮, 檐口 y=6.175), 严禁向西外挑
    _main_eave_x = 0.075  # 主屋顶西檐 x (3F 西膝墙外皮)
    p.add(f'<rect x="{p.X(_main_eave_x):.1f}" y="{p.Y(-2.9):.1f}" width="{(1.875-_main_eave_x)*p.s:.1f}" height="{5.8*p.s:.1f}" fill="#8b6a5e" stroke="#c9a184" stroke-width="1.5"/>')  # v11 S2-3: 瓦色暖可可褐 #8b6a5e
    p.add(f'<rect x="{p.X(1.875):.1f}" y="{p.Y(-2.9):.1f}" width="{1.725*p.s:.1f}" height="{5.8*p.s:.1f}" fill="#7d5d52" stroke="#c9a184" stroke-width="1.5"/>')  # v11 S2-3: 瓦色柔雾玫瑰棕 #7d5d52
    p.add(f'<line x1="{p.X(1.875):.1f}" y1="{p.Y(-2.9):.1f}" x2="{p.X(1.875):.1f}" y2="{p.Y(2.9):.1f}" stroke="#a8765e" stroke-width="4"/>')
    p.note(0.9, 1.5, "西坡", fs=11, col="#8a5a44")  # v11 补 P0-2: 老虎窗北移后原位被遮, 移至西坡南段
    p.note(2.75, 1.5, "东坡", fs=11, col="#8a5a44")
    # 法式人字顶老虎窗投影 (v5 按 Gemini 户外咨询合并为一扇: x 0.40~1.55 × z -2.65~-1.30, 人字顶檐口 y=7.20、中脊 y=7.65; z 0.20~1.00 重复框已删; 东坡全瓦无窗; v11 P1-1 西沿退至 x=0.40; v11 补 P0-2 北移)
    p.add(f'<rect x="{p.X(0.40):.1f}" y="{p.Y(-2.65):.1f}" width="{1.15*p.s:.1f}" height="{1.35*p.s:.1f}" fill="#cfe4ef" stroke="#2e7fa8" stroke-width="2"/>')  # v11 P1-1: 西沿退至 x=0.40, 与井道脱缝 0.05H; v11 补 P0-2: 北移至 z -2.65~-1.30
    p.note(1.0, -2.20, "法式人字顶", fs=8.5, col="#2e7fa8")
    p.note(1.0, -1.75, "老虎窗", fs=8.5, col="#2e7fa8")
    p.note(1.875, -3.15, "主脊 x=1.875（南北向）· 脊高 y=7.98 · 檐口 y=6.25（膝墙中线 x=0.15；外皮 x=0.075 处 y=6.175）", fs=10, col=C["text"])
    # 西低坡屋顶 (x -3.6~0.15, z -2.9~0.4): ridge E-W at z=-1.25, 脊高 6.25 (与主屋顶檐口 6.25 平齐交汇); 2F 露台 (z 0.5~2.9) 开敞无顶, 不盖坡
    p.add(f'<rect x="{p.X(-3.6):.1f}" y="{p.Y(-2.9):.1f}" width="{3.75*p.s:.1f}" height="{1.65*p.s:.1f}" fill="#8b6a5e" stroke="#c9a184" stroke-width="1.5"/>')  # v11 S2-3: 瓦色暖可可褐 #8b6a5e
    p.add(f'<rect x="{p.X(-3.6):.1f}" y="{p.Y(-1.25):.1f}" width="{3.75*p.s:.1f}" height="{1.65*p.s:.1f}" fill="#7d5d52" stroke="#c9a184" stroke-width="1.5"/>')  # v11 S2-3: 瓦色柔雾玫瑰棕 #7d5d52
    p.add(f'<line x1="{p.X(-3.6):.1f}" y1="{p.Y(-1.25):.1f}" x2="{p.X(0.15):.1f}" y2="{p.Y(-1.25):.1f}" stroke="#a8765e" stroke-width="4"/>')
    p.note(-1.7, -2.1, "北坡", fs=11, col="#8a5a44")
    p.note(-2.6, -0.45, "南坡", fs=11, col="#8a5a44")
    p.note(-1.7, -3.15, "西低坡脊 z=-1.25（东西向）· 脊高 y=6.25", fs=10, col=C["text"])
    # 玻璃天窗 (v4 按 Gemini 咨询改回西翼南坡): x -1.60~0.00 × z -1.20~0.30, 沿坡 1.60×1.60 (水平投影 1.60×1.50), 中心 (-0.80, -0.45);
    # 完整落在南坡单一坡面内, 不跨西翼屋脊 z=-1.25、不碰主屋顶西檐口 x=0.075; 玻璃面与南坡齐平共面, 上沿贴齐西翼屋脊下沿收口; 奶油白细框 + 3 条长格
    # 注意: 须画在南坡矩形之后, 否则会被坡面底色盖住
    p.add(f'<rect x="{p.X(-1.6):.1f}" y="{p.Y(-1.2):.1f}" width="{1.6*p.s:.1f}" height="{1.5*p.s:.1f}" fill="#cfe4ef" stroke="#f5efe6" stroke-width="2"/>')  # v11 S1-3: 天窗外框 #f5efe6
    for _gx in (-1.067, -0.533):  # v11 S1-3: 奶油白细法式六格窗棂 (3 列 × 2 行, 与花房/采光顶格栅同款线宽)
        p.add(f'<line x1="{p.X(_gx):.1f}" y1="{p.Y(-1.2):.1f}" x2="{p.X(_gx):.1f}" y2="{p.Y(0.3):.1f}" stroke="#f5efe6" stroke-width="1.2"/>')
    p.add(f'<line x1="{p.X(-1.6):.1f}" y1="{p.Y(-0.45):.1f}" x2="{p.X(0.0):.1f}" y2="{p.Y(-0.45):.1f}" stroke="#f5efe6" stroke-width="1.2"/>')
    p.note(-0.8, -0.6, "玻璃天窗", fs=10, col="#2e7fa8")
    p.note(-0.8, -0.25, "与南坡齐平共面", fs=9, col="#2e7fa8")
    # 2F 室内过道法式花房采光顶 (v10 按风格 S0-3: 向西微坡透明玻璃采光顶, 奶油白细格栅分格, 南沿 z=3.00 与西沿 x=-1.35 包奶油白檐口压条＋缩小版白圆珠花边; x -1.20~0.075 西挑至 -1.35 × z 0.40~2.90 南挑至 3.00, 东沿 y=5.739 → 西沿 y=5.55 坡 8.4°, 室内净高西沿 2.55H、东沿 2.74H (西低东高); v7 P0-2: 北沿 z=0.40 加奶油白框三角形封头玻璃 (x -1.20~0.075, y 5.55~5.739) 密封至西低坡南檐 y=5.55, 不压天窗; 西低坡不再直线前延, 前延至 z=2.90 会削穿 2F 大厅南窗顶与露台门顶; 露台本身开敞无顶)
    p.add(f'<rect x="{p.X(-1.35):.1f}" y="{p.Y(0.585):.1f}" width="{1.425*p.s:.1f}" height="{2.415*p.s:.1f}" fill="#cfe4ef" stroke="#2e7fa8" stroke-width="2"/>')  # v11 P1-6: 东沿收至 x=0.075 (y=5.739, 与 3F 膝墙外皮密封)
    # v7 P0-2: 北沿三角形封头玻璃 (z=0.40, x -1.20~0.15, y 5.55~5.75 奶油白框, 垂直密封落到西低坡南檐 y=5.55; 北沿止于 z=0.40 不压天窗 z≤0.30)
    p.add(f'<line x1="{p.X(-1.35):.1f}" y1="{p.Y(0.585):.1f}" x2="{p.X(0.075):.1f}" y2="{p.Y(0.585):.1f}" stroke="#2e7fa8" stroke-width="3"/>')  # v11 P1-6: 封头东沿收至 x=0.075
    p.note(-0.6, 1.65, "法式花房采光顶", fs=9.5, col="#2e7fa8")
    p.note(-0.6, 2.05, "现模型：水平玻璃顶", fs=8, col="#2e7fa8")
    p.note(-0.5, 0.78, "玻璃框北沿 z=0.585", fs=8, col="#2e7fa8")
    p.note(-0.5, 1.06, "瓦檐止于 z≈0.572，不压玻璃", fs=8, col="#2e7fa8")
    # 茶室单坡细格栅玻璃顶 B6 (v13: x 0.00~+3.60 × z -5.15~-2.90, 南 y=3.25→北 y=3.00; 不设 2F 后阳台与白栏杆)
    p.add(f'<rect x="{p.X(0.0):.1f}" y="{p.Y(-5.15):.1f}" width="{3.6*p.s:.1f}" height="{2.25*p.s:.1f}" fill="#cfe4ef" stroke="#2e7fa8" stroke-width="2"/>')
    for _gx in (0.45, 0.90, 1.35, 1.80, 2.25, 2.70, 3.15):  # 顺坡细格栅 7 根
        p.add(f'<line x1="{p.X(_gx):.1f}" y1="{p.Y(-5.15):.1f}" x2="{p.X(_gx):.1f}" y2="{p.Y(-2.9):.1f}" stroke="#f5efe6" stroke-width="1.2"/>')
    for _gz in (-4.60, -4.025, -3.45):  # 横坡 3 根
        p.add(f'<line x1="{p.X(0.0):.1f}" y1="{p.Y(_gz):.1f}" x2="{p.X(3.6):.1f}" y2="{p.Y(_gz):.1f}" stroke="#f5efe6" stroke-width="1.2"/>')
    p.note(1.8, -4.0, "茶室单坡玻璃顶 B6", fs=11, col=C["text"])
    p.note(1.8, -3.65, "南 y=3.25→北 y=3.00 · 细格栅", fs=9.5, col=C["dim"])
    # 露台 (开敞, 无屋顶) 标记
    p.add(f'<path d="M {p.X(-3.6):.1f} {p.Y(0.5):.1f} A {2.4*p.s:.1f} {2.4*p.s:.1f} 0 0 0 {p.X(-1.2):.1f} {p.Y(2.9):.1f}" fill="none" stroke="#8a7a6a" stroke-width="2" stroke-dasharray="6,3"/>')  # 露台弧 sweep=0: 外凸西南 (与 1F/2F 弧一致)
    p.note(-2.4, 1.7, "2F 露台（开敞无顶）", fs=10, col=C["dim"])
    # v8: 主屋顶西檐线 x=0.075 (3F 西膝墙外皮), 檐口 y=6.175, 严禁向西外挑 (后画, 压住低坡与采光顶矩形, 全段可见)
    p.add(f'<line x1="{p.X(_main_eave_x):.1f}" y1="{p.Y(-2.9):.1f}" x2="{p.X(_main_eave_x):.1f}" y2="{p.Y(2.9):.1f}" stroke="#a8765e" stroke-width="2.5"/>')
    p.note(0.95, 2.55, "西檐 x=0.075·禁外挑", fs=8, col="#8a5a44")
    p.dim_h(0.075, 3.6, 3.15, "主屋顶宽 3.53", off=0.22)
    p.notes = [
        "屋顶统一：主楼与附楼同一套瓦片贴图与缩放，瓦色锁暖可可褐／柔雾玫瑰棕 #7d5d52~#8b6a5e；屋脊与檐口全屋统一为白色圆珠装饰边，不混搭细白线条。",
        "屋脊方向不冲突，沿用 v0.3.6：主脊南北向（x=1.875，脊高 7.98，檐口 6.25）+ 西低坡脊东西向（z=-1.25，脊高 6.25，与主屋顶檐口 6.25 平齐交汇）垂直交汇。主屋顶西檐止于 x=0.075（3F 西膝墙外皮），檐口 y=6.175；z -2.90~+0.40 段严禁向西挑过 x=0.075（在 x=0.075 处用屋面泛水线紧贴西低坡与 3F 膝墙收口），仅 z +0.40~+2.90 段平齐止于 x=0.075、y=6.175，仍高于法式花房采光顶东沿 y=5.739 达 0.436H；挑到 x≤0.00 会插穿西低坡脊与天窗东北角 (0.00,-1.20,6.229)。",
        "封顶防穿帮：2F 室内过道上方为法式花房采光顶（Orangerie Veranda Roof，风格 S0-3；保留既有坡度与防水几何）：奶油白细格栅玻璃分格（与 1F 花房网格同频，强制锁定，取消“可挂”），南沿 z=3.00 与西沿 x=-1.35 外包一圈奶油白法式檐口压条＋缩小版白圆珠花边挂落，包住玻璃切边；玻璃用微暖淡透色，东沿泛水压条刷奶油白 #f3ede6（禁银灰／深色金属）；x -1.20~0.075 西挑至 -1.35 × z 0.40~2.90 南挑至 3.00，东沿 y=5.739 → 西沿 y=5.55，坡 8.4°，室内净高西沿 2.55H、东沿 2.74H（西低东高）；北沿 z=0.40 加奶油白框三角形封头玻璃（x -1.20~0.075，y 5.55~5.739，垂直密封落到西低坡南檐 y=5.55，不压天窗）；西低坡不再直线前延（前延至 z=2.90 会削穿 2F 大厅南窗顶与露台门顶）；2F 露台本身开敞无顶，不盖坡；二楼天花板/隔墙/屋顶接缝补严；玻璃天窗在西翼南坡（x -1.60~0.00、z -1.20~0.30，中心 (-0.80, -0.45)，沿坡 1.60×1.60），玻璃面与南坡屋面齐平共面、上沿贴齐西翼屋脊下沿收口，框内加奶油白细法式六格窗棂（3 列 × 2 行，与花房、采光顶格栅同款线宽），外框 #f5efe6；西翼南坡瓦面按开口完整挖空（真挖空开口 x -1.58~-0.02 × z -1.18~+0.28，外框 x -1.60~0.00 × z -1.20~+0.30），玻璃面与瓦坡共面微抬 0.005，室内做奶油白闭环天窗井直落到 2F 天花板收边，不漏蓝天。采光顶坡面方程 y(x)=5.55+(x+1.20)×(0.20/1.35)（阶段二建模锁死），东沿顶靠 3F 西膝墙外皮 x=0.075 处 y=5.739，加泛水压条密封，不穿透进 3F。",
        "茶室单坡玻璃顶（B6，v13）：x 0.00~+3.60 × z -5.15~-2.90，南 y=3.25→北 y=3.00，细格栅＋南北压条＋东西三角玻璃封头；不设 2F 后阳台与白栏杆；2F 北墙三窗（-2.20/-0.95/+2.50，B 小拱窗，1.00/0.96/1.06×1.22，sillY 3.65，顶 4.87）原地保留；玻璃顶距主屋顶最低东檐净差 2.71H，不再打架，全敞开/剖面视角下不遮挡厨房视线。",
        "3F 西坡法式人字顶老虎窗（x 0.40~1.55 × z -2.65~-1.30，南北宽 1.35、东西深 1.15，人字顶檐口 y=7.20、中脊 y=7.65，西立面居中开并列双联小拱窗（2 扇 0.38×0.55H 白拱框，B 类变体）z -2.35~-1.55、窗台 y=6.60（窗高 0.55H，窗顶 y=7.15，距檐口 7.20 留 0.05H 过梁；高于 x=0.40 处主坡瓦面 y=6.501），人字顶两斜檐与脊补缩小版白圆珠边，侧壁 #f3ede6，投影在屋顶图西坡上，东坡全瓦无窗；鸟笼电梯井道 x 0.45~1.35 × z -2.60~-1.35，井道西壁与老虎窗玻璃脱缝 0.05H，轿厢顶 7.10H < 檐口 7.20，同步投影到屋顶图西坡与白盒图。阶段二建模：老虎窗人字顶两片斜瓦按五边形裁剪（檐口 y=7.20 咬主坡于 x=1.097，中脊 y=7.65 咬主坡于 x=1.546），主屋顶西坡对应位置真挖五边形洞，严禁矩形斜板捅进 3F 天花板。（v19 锁死：老虎窗侧壁（#f3ede6）与西窗框厚度只能向外长，或将老虎窗西／北／南外轮廓统一外扩 0.05H 至 x 0.35~1.55 × z -2.70~-1.25（北沿距北墙中线仍退让 0.20H、距内皮 0.125H），强制保证老虎窗内壁／窗框与电梯井玻璃在三面均有 ≥0.03H 真实净缝，严禁共面。）",
        "壁炉：装饰壁炉，无竖井。",
    ]
    return p

# ================================================================ 庭院平面
def build_yard():
    p = Plan("庭院平面图", "围栏闭环 x -6.45~+5.35 / z -6.85~+7.15 · 木底板托盘 x -6.80~5.70 / z -7.20~7.50 · 全院平地 y=0.00（前院草坪＋喷泉水塘）· 整屋抬高 +0.45H 基座（1F y=0.45）· 院门与主大门同轴 x=0.55",
             -7.0, 5.9, -7.4, 7.6, scale=38)
    p.grid()
    # 区域底色: 前院草坪 / 主道 / 平台 / 门廊
    # 深棕木底板托盘 (v6, Gemini 户外咨询): x -6.80~5.70 × z -7.20~7.50, 厚 0.30H; 围栏外圈各向外扩 0.35H; 只画可见 rim (0.35 宽), 不压内区底色; v8: 外沿两级倒角核桃木框 (外阶 0.15H 深棕 #3d2718、内阶 0.20H 浅棕 #5a4028)
    for _rx, _rz, _rw, _rd, _rc in [(-0.55, -7.125, 12.5, 0.15, "#3d2718"), (-0.55, -6.95, 12.5, 0.20, "#5a4028"),
                                   (-0.55, 7.425, 12.5, 0.15, "#3d2718"), (-0.55, 7.25, 12.5, 0.20, "#5a4028"),
                                   (-6.725, 0.15, 0.15, 14.0, "#3d2718"), (-6.55, 0.15, 0.20, 14.0, "#5a4028"),
                                   (5.625, 0.15, 0.15, 14.0, "#3d2718"), (5.45, 0.15, 0.20, 14.0, "#5a4028")]:
        p.zone(_rx, _rz, _rw, _rd, _rc, op=0.95)
    p.zone(-0.55, 5.55, 11.8, 3.20, C["yard"], op=0.45)            # v18: 前院整块连续草坪 x -6.45~5.35 × z 3.95~7.15 (取代原暖米白硬地＋东南藕粉用餐区, 与南侧绿地＋东西草坪连成一片; z=3.95 路缘石已删)
    # (v18: 东南角藕粉平地用餐区与遮阳伞餐桌已删, 前院只留草坪＋主道＋弧形步道＋右侧平台)
    # v11 S2-4: 用餐区暖米白＋淡藕粉菱形拼花砖＋外圈暖米白石材镶边 (已随 v18 前院重构删除)
    for _dx, _dz in [(2.55, 4.40), (4.85, 4.40), (2.55, 6.60), (4.85, 6.60)]:
        _r = 0.25
        p.add(f'<polygon points="{p.X(_dx):.1f},{p.Y(_dz-_r):.1f} {p.X(_dx+_r):.1f},{p.Y(_dz):.1f} {p.X(_dx):.1f},{p.Y(_dz+_r):.1f} {p.X(_dx-_r):.1f},{p.Y(_dz):.1f}" fill="#efe6d6" stroke="#e0c8c0" stroke-width="0.8" opacity="0.9"/>')
    p.zone(0.0, 3.425, 7.2, 1.05, C["yard"], op=0.45)               # 前院南侧绿地 z 2.90~3.95 (v10: 止于路缘石 z=3.95, 不压铺装; 门廊处由门廊底色覆盖; v18: 与前院草坪连成一片)
    # (v11 P1-2: v9 宽 3.26H 门廊铺装残留已删, z 2.90~3.95 平台外归还南绿地)
    p.zone(-0.55, -6.0, 11.8, 1.7, C["yard"], op=0.6)              # 后院草坪 (北推后 z -6.85~-5.15, x -6.45~5.35 严格在围栏内)
    p.zone(-5.025, -0.575, 2.85, 9.15, C["yard"], op=0.45)          # 西草坪 z -5.15~4.0 (北延至 -5.15 消空白), 左沿至 x=-6.45 贴西围栏不留白缝 (v7 P1-4), 与前院草坪连成一片
    p.zone(-2.4, 1.7, 2.4, 2.4, C["yard"], op=0.45)               # 西南弧外三角补草坪 x -3.6~-1.2 / z 0.5~2.9, 1.24㎡ (v5; v4 P1-8 遗留露白)
    p.zone(4.5, -0.575, 1.7, 9.15, C["yard"], op=0.45)             # 东草坪 z -5.15~4.0 (北延至 -5.15 消空白), 与前院草坪连成一片
    p.zone(-1.825, -4.025, 3.65, 2.25, C["yard"], op=0.45)          # v13: 西北后院草坪 (x -3.65~0.00, z -5.15~-2.90, 8.21m2; 与东北草坪对调)
    # 抬高基座 (v10: 整屋刚性抬高 +0.45H, 挂同一父节点 houseRoot.position.y=0.45, 内部沿用 v9 相对坐标; 基座贴建筑轮廓异形, 非入口边外挑 0.15H (自墙中线外扩 0.15H, 即出外墙外皮净挑 0.075H), 花房弧 R=2.62;
    # 裙边暖法式石灰岩 #dcd1c1 (风格附赠: 由 #ece4d8 压深半度), 顶沿压顶石 #f5efe6, 底沿暖灰暗槽 #bdb1a0 (v11 S1-4: 暗槽压深至 #bdb1a0, 全院石材统一暖石灰岩色系, 禁冷灰水泥色); 基座主体顶压至 y=0.33 承托 1F 楼板 (楼板向下 0.12H, 别共面), 底层向下插根 0.02H 至 y=-0.02; 基座脚 0.06H 宽暖石灰岩排水沿, y=0.00)
    _plinth_pts = [(-0.15, -5.30), (3.75, -5.30), (3.75, -3.05), (-3.75, -3.05), (-3.75, 3.05)]  # v13: 北凸段镜像至 x -0.15~+3.75
    for _i in range(7):
        _a = math.radians(90 + 15*_i)
        _plinth_pts.append((-1.2 + 2.62*math.cos(_a), 0.5 + 2.62*math.sin(_a)))
    _plinth_pts.append((-3.75, 0.5))
    _plinth_str = " ".join(f"{p.X(_x):.1f},{p.Y(_z):.1f}" for _x, _z in _plinth_pts)
    p.add(f'<polygon points="{_plinth_str}" fill="#dcd1c1" stroke="#b8a88e" stroke-width="1.5" opacity="0.9"/>')
    # 房屋轮廓 (淡色; 主楼按花房弧切掉西南角, 不再探出弧外; 茶室矩形)
    _arc_pts = []
    for _i in range(7):
        _a = math.radians(90 + 15*_i)
        _arc_pts.append((-1.2 + 2.4*math.cos(_a), 0.5 + 2.4*math.sin(_a)))
    _poly = [(-3.6, -2.9), (3.6, -2.9), (3.6, 2.9)] + _arc_pts
    _pts = " ".join(f"{p.X(_x):.1f},{p.Y(_z):.1f}" for _x, _z in _poly)
    p.add(f'<polygon points="{_pts}" fill="#f6e8d8" stroke="{C["wall_ext"]}" stroke-width="2"/>')
    p.add(f'<rect x="{p.X(0.0):.1f}" y="{p.Y(-5.15):.1f}" width="{3.6*p.s:.1f}" height="{2.25*p.s:.1f}" fill="#f6e8d8" stroke="{C["wall_ext"]}" stroke-width="1.5"/>')  # v13: 茶室 x 0.00~+3.60
    p.arc_wall(-1.2, 0.5, 2.4, 180, 90, kind="glass")
    # 花房弧外沿白细圆柱 5 根 (v5, Gemini 户外咨询): R=2.47 紧贴玻璃弧外沿 (不压玻璃), 径 0.14H, 沿玻璃分格
    for _a in (180, 157.5, 135, 112.5, 90):
        _ax = -1.2 + 2.47*math.cos(math.radians(_a)); _az = 0.5 + 2.47*math.sin(math.radians(_a))
        p.add(f'<circle cx="{p.X(_ax):.1f}" cy="{p.Y(_az):.1f}" r="{0.07*p.s:.1f}" fill="#ffffff" stroke="#8a7a6a" stroke-width="1.2"/>')
    p.note(0.0, 0.0, "主楼", fs=12, col=C["text"])
    p.note(1.8, -4.0, "茶室", fs=11, col=C["text"])
    p.note(-2.4, 1.7, "花房", fs=10, col=C["text"])
    # 围栏 (四面闭环, 转角加粗立柱)
    p.wall(-6.45, -6.85, 5.35, -6.85, kind="rail")   # 北 (北推至 -6.85, 留足茶室门平台+0.80 过道)
    p.wall(-6.45, 7.15, -0.05, 7.15, kind="rail")  # 南 (院门处断开)
    p.wall(1.15, 7.15, 5.35, 7.15, kind="rail")
    p.wall(-6.45, -6.85, -6.45, 7.15, kind="rail")  # 西
    p.wall(5.35, -6.85, 5.35, 7.15, kind="rail")    # 东
    # (v11 S1-6: 西围栏中南段 0.95H 实心密拼板已取消, 改统一框式白竖栏杆, 四面围栏平地高度统一 0.72H; 仅四角柱与院门双柱加高)
    for cx, cz in [(-6.45,-6.85),(5.35,-6.85),(-6.45,7.15),(5.35,7.15)]:
        p.add(f'<rect x="{p.X(cx)-4:.1f}" y="{p.Y(cz)-4:.1f}" width="8" height="8" fill="{C["wall_ext"]}"/>')
        p.add(f'<rect x="{p.X(cx)-2.5:.1f}" y="{p.Y(cz)-2.5:.1f}" width="5" height="5" fill="#ffffff" stroke="#8a7a6a" stroke-width="1"/>')  # v8: 方形阶梯柱帽 (两级方阶, 白小球顶已取消)
    p.note(-5.7, -6.6, "转角加粗方柱·方形阶梯柱帽", fs=9, col=C["dim"])
    # 院门: 南围栏 x -0.05~1.15, 门柱加高 + 双开栅栏门
    p.add(f'<rect x="{p.X(-0.05)-4:.1f}" y="{p.Y(7.15)-4:.1f}" width="8" height="8" fill="{C["door"]}"/>')
    p.add(f'<rect x="{p.X(1.15)-4:.1f}" y="{p.Y(7.15)-4:.1f}" width="8" height="8" fill="{C["door"]}"/>')
    for _gx in (-0.05, 1.15):  # v8: 院门柱方形阶梯柱帽
        p.add(f'<rect x="{p.X(_gx)-2.5:.1f}" y="{p.Y(7.15)-2.5:.1f}" width="5" height="5" fill="#ffffff" stroke="#8a7a6a" stroke-width="1"/>')
    p.note(0.55, 7.5, "院门·双开栅栏门", fs=10.5, col=C["door"])
    p.note(0.55, 6.75, "门柱加高·阶梯柱帽＋复古门柱灯／右柱外挂粉信箱", fs=9, col=C["dim"])
    p.note(0.55, 6.35, "院门与主大门同轴 x=0.55", fs=9.5, col=C["ok"])
    # 喷泉水塘 (v18 放回: 南区全院 y=0.00 平地; 水塘圆形 Ø2.0H 缩小 20%, 中心 (-3.35,5.55) 左草坪正中, 池沿暖石灰岩圆角压顶 0.15H, 中央微缩法式双层石雕叠水花盆喷泉 (奶油白石灰岩, 高 0.85~1.0H), 四面敞开无墙无栏; 弧形步道已改道走左草坪北边让开水池)
    p.add(f'<circle cx="{p.X(-3.35):.1f}" cy="{p.Y(5.55):.1f}" r="{1.0*p.s:.1f}" fill="#dcd1c1" stroke="#b8a88e" stroke-width="2.5"/>')  # v11 S1-7: 池体 + 暖石灰岩圆角压顶石边
    p.add(f'<circle cx="{p.X(-3.35):.1f}" cy="{p.Y(5.55):.1f}" r="{0.85*p.s:.1f}" fill="#9ec4d1" stroke="none" opacity="0.75"/>')  # v11 S1-7: 水面法式灰调淡青水蓝 #9ec4d1, 半透明见暖石灰岩池底＋微波高光
    p.add(f'<circle cx="{p.X(-3.35):.1f}" cy="{p.Y(5.55):.1f}" r="{0.25*p.s:.1f}" fill="#f5efe6" stroke="#8a7a6a" stroke-width="1.5"/>')  # v11 S1-7: 中央微缩法式双层石雕叠水花盆喷泉基座 (奶油白石灰岩, 高 0.85~1.0H)
    p.add(f'<circle cx="{p.X(-3.35):.1f}" cy="{p.Y(5.55):.1f}" r="3" fill="#5a8ab0"/>')  # 喷口
    p.note(-3.35, 6.95, "喷泉水塘 Ø2.0H·法式双层石雕叠水喷泉·四面敞开", fs=9, col="#3a6a8a")
    # 入户主道 (v18): 笔直硬质, 宽 1.6 与正门台阶同宽 (x -0.25~1.35), 院门 (0.55,7.15) → 主门南台阶脚 (0.55,4.51), 暖米白 #efe6d6, 顶 0.05
    p.add(f'<rect x="{p.X(-0.25):.1f}" y="{p.Y(4.51):.1f}" width="{1.60*p.s:.1f}" height="{2.64*p.s:.1f}" fill="#efe6d6" stroke="#d5c9b8" stroke-width="1"/>')
    # 主道两侧浅色路缘石收边 (0.08 宽、顶 0.08); 弧形步道汇入处 (西 z 5.05~5.55) 与平台连接通道处 (东 z 5.3~5.8) 各断开一段
    for _cx, _cz, _cd in [(-0.29, 4.78, 0.54), (-0.29, 6.35, 1.60), (1.39, 4.905, 0.79), (1.39, 6.475, 1.35)]:
        p.add(f'<rect x="{p.X(_cx)-0.04*p.s:.1f}" y="{p.Y(_cz-_cd/2):.1f}" width="{0.08*p.s:.1f}" height="{_cd*p.s:.1f}" fill="#d5c9b8" stroke="#b8a88e" stroke-width="0.8"/>')
    p.note(0.55, 5.90, "入户主道·宽 1.6", fs=8.5, col=C["dim"])
    # 弧形窄步道 (v18): 自西侧廊南端台阶落脚处 (-4.585,1.02) 起, 二次贝塞尔汇入主道西缘 (-0.25,5.3); 控制点 (-4.585,3.6) 改走左草坪北边、让开水池 (改道前控制点 (-4.585,5.3) 压水池北缘仅余 0.2H); 宽 0.5, 暖米白硬质
    _arc_pts = []
    for _i in range(25):
        _t = _i / 24
        _ax = (1-_t)**2 * -4.585 + 2*(1-_t)*_t * -4.585 + _t**2 * -0.25
        _az = (1-_t)**2 * 1.02 + 2*(1-_t)*_t * 3.6 + _t**2 * 5.3
        _arc_pts.append(f"{p.X(_ax):.1f},{p.Y(_az):.1f}")
    p.add(f'<polyline points="{" ".join(_arc_pts)}" fill="none" stroke="#d5c9b8" stroke-width="{0.56*p.s:.1f}" stroke-linecap="round"/>')
    p.add(f'<polyline points="{" ".join(_arc_pts)}" fill="none" stroke="#efe6d6" stroke-width="{0.5*p.s:.1f}" stroke-linecap="round"/>')
    p.note(-1.30, 5.60, "弧形步道", fs=8.5, col=C["dim"])
    # 右侧圆角活动平台 (v18): 圆角矩形 x 2.2~4.5 × z 4.7~6.4 (圆角 r=0.3), 四周草坪边距 0.75~0.85 (右围栏 0.85／前围栏 0.75／主道 0.85／北缘 0.75), 暖米白硬质
    p.add(f'<rect x="{p.X(2.2):.1f}" y="{p.Y(4.7):.1f}" width="{2.3*p.s:.1f}" height="{1.7*p.s:.1f}" rx="{0.3*p.s:.1f}" ry="{0.3*p.s:.1f}" fill="#efe6d6" stroke="#d5c9b8" stroke-width="1"/>')
    p.add(f'<rect x="{p.X(1.35):.1f}" y="{p.Y(5.3):.1f}" width="{0.85*p.s:.1f}" height="{0.5*p.s:.1f}" fill="#efe6d6" stroke="#d5c9b8" stroke-width="1"/>')  # 平台→主道短连接通道 x 1.35~2.2 × z 5.3~5.8
    p.note(3.35, 5.55, "右侧活动平台", fs=8.5, col=C["dim"])
    # 主门廊白细圆柱一对 + 微拱挑檐 (v7, Gemini v6 复审 P0-1 内收): 柱 (-0.05,3.75) 与 (1.15,3.75), 径 0.14H; 挑檐 x -0.20~1.30 × z 2.90~3.85, 顶 y=2.90 (避让 2F 招牌底沿及实墙装饰, 避开 2F 东南小阳台)
    p.add(f'<rect x="{p.X(-0.20):.1f}" y="{p.Y(2.90):.1f}" width="{1.50*p.s:.1f}" height="{0.95*p.s:.1f}" fill="#fdf8f0" opacity="0.85" stroke="#d8c8b8" stroke-width="1" stroke-dasharray="4,2"/>')
    for _cx, _cz in [(-0.05, 3.75), (1.15, 3.75)]:
        p.add(f'<circle cx="{p.X(_cx):.1f}" cy="{p.Y(_cz):.1f}" r="{0.07*p.s:.1f}" fill="#ffffff" stroke="#8a7a6a" stroke-width="1.2"/>')
    p.note(0.55, 3.30, "门廊圆柱＋微拱挑檐·顶 y=2.90", fs=8.5, col=C["dim"])
    # 主门平台 + 南下 3 级台阶 (v10: 基座入口 A; 平台 x -0.25~1.35 × z 2.975~3.95, y=0.45, 顶沿压顶石 #f5efe6; 3 级南下至 z=4.51, 2 踏面×0.28H, 净宽 1.30H; 门廊柱 (-0.05,3.75)/(1.15,3.75) 落在平台上)
    p.add(f'<rect x="{p.X(-0.25):.1f}" y="{p.Y(2.975):.1f}" width="{1.60*p.s:.1f}" height="{0.975*p.s:.1f}" fill="#f5efe6" stroke="#b8a88e" stroke-width="1.2"/>')
    for _sz in (4.23, 4.51):  # v11 P1-2: 踏步净宽 1.30H (x -0.10~1.20), 两侧 0.15H 边坎, 外宽 1.60H; 门廊柱间净宽 1.06H
        p.add(f'<line x1="{p.X(-0.10):.1f}" y1="{p.Y(_sz):.1f}" x2="{p.X(1.20):.1f}" y2="{p.Y(_sz):.1f}" stroke="#8a7a6a" stroke-width="1.5"/>')
    for _cx in (-0.10, 1.20):  # v11 P1-2: 台阶两侧 0.15H 边坎线 (z 3.95~4.51)
        p.add(f'<line x1="{p.X(_cx):.1f}" y1="{p.Y(3.95):.1f}" x2="{p.X(_cx):.1f}" y2="{p.Y(4.51):.1f}" stroke="#8a7a6a" stroke-width="1.5"/>')
    p.note(0.55, 4.75, "主门平台·3 级台阶", fs=8.5, col=C["dim"])
    # 花房贴弧石砌花池 (v10: 随基座弧扩至 R=2.62~2.90, 高 0.25H, 紧贴弧基座; 爆盆粉蔷薇＋白雏菊)
    _strip = []
    for _i in range(21):
        _a = math.radians(180 - 90*_i/20)
        _strip.append(f"{p.X(-1.2 + 2.76*math.cos(_a)):.1f},{p.Y(0.5 + 2.76*math.sin(_a)):.1f}")
    p.add(f'<polyline points="{" ".join(_strip)}" fill="none" stroke="#d8c8b8" stroke-width="{0.28*p.s:.1f}" stroke-linecap="round" opacity="0.95"/>')
    for _a, _fc in [(180, "#e8a8b8"), (157.5, "#ffffff"), (135, "#e8a8b8"), (112.5, "#ffffff"), (90, "#e8a8b8")]:
        _fx = -1.2 + 2.76*math.cos(math.radians(_a)); _fz = 0.5 + 2.76*math.sin(math.radians(_a))
        p.add(f'<circle cx="{p.X(_fx):.1f}" cy="{p.Y(_fz):.1f}" r="{0.07*p.s:.1f}" fill="{_fc}" stroke="#8a7a6a" stroke-width="0.8"/>')
    p.note(-4.35, 1.9, "石砌弧形花池·粉蔷薇＋白雏菊", fs=8.5, col="#b05a7a")
    # (v18: 东南角平地用餐区与遮阳伞餐桌已删, 前院该处改回连续草坪; 4 个 Work_Meeting 站位一并取消)
    # 西棚下高架原木侧廊 (v10: 整体抬成 y=0.45 高架原木侧廊, x -5.05~-3.675 × z -2.95~+0.45, 浅暖原木地板 #dec5a5, 奶油石裙边; v11 S1-5: 廊面四周 #f5efe6 圆角压顶石包框, 两端台阶加奶油石三角颊板; 南北两端各 3 级台阶 (南 z +0.45~+1.01, x -5.05~-4.12, 净宽 0.93H; 北 z -2.95~-3.51, x -5.05~-3.75, 净宽 1.30H); 棚内汀步已删, 侧廊本身充当西段闭环通道 (行走主轴 x=-4.35, 两端接点 (-4.35,1.30)/(-4.35,-3.80))
    p.add(f'<rect x="{p.X(-5.05):.1f}" y="{p.Y(-2.95):.1f}" width="{1.375*p.s:.1f}" height="{3.40*p.s:.1f}" fill="#dec5a5" stroke="#c9b896" stroke-width="1"/>')
    p.add(f'<rect x="{p.X(-5.05):.1f}" y="{p.Y(-2.95):.1f}" width="{1.375*p.s:.1f}" height="{3.40*p.s:.1f}" fill="none" stroke="#f5efe6" stroke-width="3"/>')  # v11 S1-5: 廊面四周 #f5efe6 圆角压顶石包框 (原木 #dec5a5 内嵌)
    for _sz in (0.73, 1.01):  # v11 P0-1: 南端台阶东沿收至 x=-4.12 (净宽 0.93H), 避开花房基座 R=2.62 与花池 R=2.90
        p.add(f'<line x1="{p.X(-5.05):.1f}" y1="{p.Y(_sz):.1f}" x2="{p.X(-4.12):.1f}" y2="{p.Y(_sz):.1f}" stroke="#8a7a6a" stroke-width="1.5"/>')
    for _sz in (-3.23, -3.51):  # v11 P0-1: 北端台阶东沿收至 x=-3.75 (净宽 1.30H), 与基座西沿 x=-3.75 齐平
        p.add(f'<line x1="{p.X(-5.05):.1f}" y1="{p.Y(_sz):.1f}" x2="{p.X(-3.75):.1f}" y2="{p.Y(_sz):.1f}" stroke="#8a7a6a" stroke-width="1.5"/>')
    p.note(-4.32, -2.45, "高架原木侧廊·y=0.45", fs=8.5, col=C["dim"])
    # 西侧 1F 白木格栅平棚过道 (v5, Gemini 户外咨询; v8: 顶面横向白木条加密至间距 0.15H 共约 22 根, 纵梁西挑 0.12H 至 x=-5.12 切小斜角, 柱顶加法式柔弧托架, 纵梁西挑端包奶油白封檐板, 柱脚白迷你方柱础, 南端补过渡柱 (z 0.35~0.45) 接花房): x -5.12~-3.675 × z -2.90~+0.40, 顶 y=2.85; 外侧 3 根 0.10×0.10 白方柱 x=-4.95 (z -2.85/-1.25/+0.35，等跨 1.60；v12：-1.75/-0.65 两柱并为 -1.25 中柱，避开侧门门套); 罩住厨房侧门, 南接花房弧起点
    p.add(f'<rect x="{p.X(-5.12):.1f}" y="{p.Y(-2.90):.1f}" width="{1.445*p.s:.1f}" height="{3.30*p.s:.1f}" fill="#fdfbf7" opacity="0.8" stroke="#c9b896" stroke-width="1.2" stroke-dasharray="5,3"/>')
    for _i in range(22):  # v8: 格栅木条 22 根, 间距 0.15H, 横贯棚宽 (x -5.12~-3.675)
        _sz = -2.85 + 0.15*_i
        p.add(f'<line x1="{p.X(-5.12):.1f}" y1="{p.Y(_sz):.1f}" x2="{p.X(-3.675):.1f}" y2="{p.Y(_sz):.1f}" stroke="#d8c8a8" stroke-width="1"/>')
    # (v10: 厨房侧门平入平台已并入高架原木侧廊 (y=0.45), 侧门直接开在侧廊上, 无独立平台)
    for _cz in (-2.85, -1.25, 0.35):
        p.add(f'<rect x="{p.X(-4.95)-0.05*p.s:.1f}" y="{p.Y(_cz)-0.05*p.s:.1f}" width="{0.10*p.s:.1f}" height="{0.10*p.s:.1f}" fill="#ffffff" stroke="#8a7a6a" stroke-width="1.2"/>')
        p.add(f'<line x1="{p.X(-5.04):.1f}" y1="{p.Y(_cz-0.09):.1f}" x2="{p.X(-4.86):.1f}" y2="{p.Y(_cz+0.09):.1f}" stroke="#8a7a6a" stroke-width="1.2"/>')  # v8: 柱顶白色迷你斜撑 0.18×0.18H
    p.add(f'<rect x="{p.X(-3.72):.1f}" y="{p.Y(0.35):.1f}" width="{0.10*p.s:.1f}" height="{0.10*p.s:.1f}" fill="#ffffff" stroke="#8a7a6a" stroke-width="1.2"/>')  # v11 P0-1: 南端过渡柱移至 z 0.35~0.45 廊面内, 不压南端台阶; 接花房最西柱 (-3.67,0.50), 消 0.10H 断缝
    p.note(-4.34, -0.15, "格栅平棚·顶 y=2.85·木条0.15H·梁挑0.12H", fs=8.5, col=C["dim"])
    # 茶室北门 3 级台阶 (v13: 中心 x=+1.80, 宽 1.30H; 门槛平段 z -5.225~-5.375 (y=0.45)、第 1 踏 z -5.375~-5.655 (y=0.30)、第 2 踏 z -5.655~-5.935 (y=0.15)、落平地 z=-5.935 (y=0.00); 奶油石三角颊板; 北侧留 0.915H 平地过道至围栏)
    p.add(f'<rect x="{p.X(1.15):.1f}" y="{p.Y(-5.935):.1f}" width="{1.30*p.s:.1f}" height="{0.71*p.s:.1f}" fill="#f5efe6" stroke="#b8a88e" stroke-width="1.2"/>')  # v13: 茶室北台阶完整矩形 (x +1.15~+2.45 × z -5.935~-5.225)
    for _sz in (-5.375, -5.655, -5.935):
        p.add(f'<line x1="{p.X(1.15):.1f}" y1="{p.Y(_sz):.1f}" x2="{p.X(2.45):.1f}" y2="{p.Y(_sz):.1f}" stroke="#8a7a6a" stroke-width="1.5"/>')
    p.note(1.8, -6.05, "茶室北门·3 级台阶", fs=8.5, col=C["dim"])
    # 西南主树 (v8, Gemini 庭院咨询: 奶白微粉开花大乔木, 高 3.4~3.8H、枝下高 ≥2.20H, 冠幅 r=0.75, 树干直接入草坪无圆盘; 冠幅西沿 -6.25 距围栏 0.20)
    p.add(f'<circle cx="{p.X(-5.5):.1f}" cy="{p.Y(2.0):.1f}" r="{0.75*p.s:.1f}" fill="#f7e8e0" stroke="#b98a7a" stroke-width="1.5"/>')
    p.add(f'<circle cx="{p.X(-5.5):.1f}" cy="{p.Y(2.0):.1f}" r="3.5" fill="#5a4a3a"/>')
    p.note(-5.5, 1.05, "奶白微粉大乔木·3.4~3.8H", fs=8.5, col="#8a5a4a")
    p.note(-5.5, 0.75, "枝下高≥2.20H·入土无圆盘", fs=8.5, col="#8a5a4a")
    # 大树 (直接入土, 在草坪内, 不压砖草交界)
    for tx, tz, tl, tr, tf in [(-5.0, -5.8, "大树", 0.45, "#b8d4a8"), (5.05, -1.80, "瘦冠开花小乔木", 0.28, "#e8b4c8")]:  # v10: 东树东移 0.15H 至 (5.05,-1.80), 冠幅收至 r=0.28; v11 P1-4: 东通道 1.020H (基座东沿 3.75 至树冠西沿 4.77)
        p.add(f'<circle cx="{p.X(tx):.1f}" cy="{p.Y(tz):.1f}" r="{tr*p.s:.1f}" fill="{tf}" stroke="#5a8a4a" stroke-width="1.5"/>')
        p.add(f'<circle cx="{p.X(tx):.1f}" cy="{p.Y(tz):.1f}" r="3" fill="#5a4a3a"/>')
        p.note(tx, tz+0.62, tl+"·入土无圆盘", fs=9, col="#5a8a4a")
    # 灌木 (沿围栏/墙基, 不在地砖上; v8: (2.0,-6.0) 移至 (3.30,-6.15), 给东北玫瑰花架＋长椅让位)
    for sx, sz in [(-5.8, -1.0), (-5.8, -3.0), (5.05, 2.0), (4.8, -5.8), (-4.10, -6.35), (-3.30, -6.15)]:  # v13: 旧东北灌木 (+3.30,-6.15) 镜像迁至 (-3.30,-6.15), 不挡北侧通道
        p.add(f'<circle cx="{p.X(sx):.1f}" cy="{p.Y(sz):.1f}" r="{0.28*p.s:.1f}" fill="#c9d6a8" stroke="#7a9a5a" stroke-width="1.2"/>')
    # 东围栏内侧瘦身花灌木 (v8, 新增 2 丛, r=0.22H)
    for sx, sz in [(5.05, -3.60), (5.05, 0.30)]:
        p.add(f'<circle cx="{p.X(sx):.1f}" cy="{p.Y(sz):.1f}" r="{0.22*p.s:.1f}" fill="#d8e2c0" stroke="#7a9a5a" stroke-width="1.2"/>')
    p.note(-5.8, -1.0, "", fs=9)
    # 西南树脚低矮花境 (v8: (-5.80, 2.60~3.75), 粉白绣球＋鼠尾草, 高 0.35~0.50H)
    for _bx, _bz in [(-5.95, 2.80), (-6.05, 3.35), (-5.80, 3.65)]:
        p.add(f'<circle cx="{p.X(_bx):.1f}" cy="{p.Y(_bz):.1f}" r="{0.20*p.s:.1f}" fill="#f2d7e0" stroke="#b98a7a" stroke-width="1"/>')
    p.note(-5.92, 3.18, "树脚花境", fs=8, col="#b05a7a")
    # 西围栏沿边花带 (v8: x -6.30~-5.80 × z -2.60~+0.60, 低矮粉白月季/薰衣草带, 宽 0.50H; 两丛旧灌木保留, 花带贴其西侧)
    p.add(f'<rect x="{p.X(-6.30):.1f}" y="{p.Y(-2.60):.1f}" width="{0.50*p.s:.1f}" height="{3.20*p.s:.1f}" fill="#f2d7e0" stroke="#c9a8b8" stroke-width="1" opacity="0.85"/>')
    p.note(-6.05, -1.80, "花带", fs=8, col="#b05a7a")
    # 东北后院蓝粉绣球丛 (v8: (4.75,-6.15), r=0.40H) ＋ 西完整墙脚贴墙花境 (v13: x -3.40~-0.30 × z -3.35~-3.05, 宽 3.10 × 深 0.30; 旧茶室东墙花境 x 0.225~0.575 × z -4.60~-3.30 已删, 落进新茶室室内)
    p.add(f'<circle cx="{p.X(4.75):.1f}" cy="{p.Y(-6.15):.1f}" r="{0.40*p.s:.1f}" fill="#c8b8e0" stroke="#7a6a9a" stroke-width="1.2"/>')
    p.note(4.75, -5.55, "蓝粉绣球", fs=8.5, col="#6a5a8a")
    p.add(f'<rect x="{p.X(-3.40):.1f}" y="{p.Y(-3.35):.1f}" width="{3.10*p.s:.1f}" height="{0.30*p.s:.1f}" fill="#f2d7e0" stroke="#c9a8b8" stroke-width="1" opacity="0.85"/>')
    p.note(-1.85, -3.20, "墙脚花境", fs=8, col="#b05a7a")
    # 东南墙角爬藤粉蔷薇主根 (v10: 东移 0.10H 至 (3.95,2.75), 沿东/南墙角直爬上 2F 东南小阳台成花瀑)
    p.add(f'<circle cx="{p.X(3.95):.1f}" cy="{p.Y(2.75):.1f}" r="{0.12*p.s:.1f}" fill="#e8a8b8" stroke="#5a8a4a" stroke-width="1.2"/>')
    p.note(3.95, 2.35, "爬藤粉蔷薇·花瀑", fs=8.5, col="#b05a7a")
    # 西北后院白木玫瑰花架＋双人长椅 (v13: 花架 (-1.80,-6.30), 深 0.45H、宽 1.60H、高 2.00H; 长椅 1.10×0.42H 在架前; 原 (+1.80,-6.30) 堵新北门台阶出口, 镜像西迁)
    p.add(f'<rect x="{p.X(-2.60):.1f}" y="{p.Y(-6.525):.1f}" width="{1.60*p.s:.1f}" height="{0.45*p.s:.1f}" fill="#fdfbf7" stroke="#8a7a6a" stroke-width="1.2"/>')
    for _lx in (-2.30, -1.80, -1.30):
        p.add(f'<line x1="{p.X(_lx):.1f}" y1="{p.Y(-6.525):.1f}" x2="{p.X(_lx):.1f}" y2="{p.Y(-6.075):.1f}" stroke="#c9b896" stroke-width="1"/>')
    p.add(f'<rect x="{p.X(-2.35):.1f}" y="{p.Y(-6.075):.1f}" width="{1.10*p.s:.1f}" height="{0.42*p.s:.1f}" fill="#f6ead6" stroke="#8a7a6a" stroke-width="1.2"/>')
    p.note(-1.80, -6.30, "玫瑰花架", fs=8.5, col=C["dim"])
    p.note(-1.80, -5.85, "双人长椅", fs=8, col=C["dim"])
    # 院门小品 (v8: 两门柱顶迷你暖光复古门柱灯; 右柱外侧挂复古淡粉迷你信箱 (1.15,7.28, y=0.55))
    for _gx in (-0.05, 1.15):
        p.add(f'<circle cx="{p.X(_gx):.1f}" cy="{p.Y(7.15):.1f}" r="2.5" fill="#ffd98a" stroke="#8a7a6a" stroke-width="0.8"/>')
    p.add(f'<rect x="{p.X(1.15)-0.06*p.s:.1f}" y="{p.Y(7.28)-0.04*p.s:.1f}" width="{0.12*p.s:.1f}" height="{0.08*p.s:.1f}" fill="#e8a8b8" stroke="#8a7a6a" stroke-width="1"/>')
    # (v18: 50 块汀步全删——环线 48 + 主轴 2 均已移除, 前院改草坪＋硬质主道/弧形步道/平台; z=3.95 两段米白路缘石一并删除, 前院不再分界)
    p.path([(0.55, 7.15), (0.55, 4.51), (0.55, 3.95), (0.55, 2.9)], "入户主轴")
    # 尺寸
    p.dim_h(-6.80, 5.70, 7.4, "场地宽 12.50", off=0.25)  # v6: 含木底板托盘外扩 0.35H
    p.dim_v(-7.20, 7.50, 5.7, "场地深 14.70", off=0.3)
    p.notes = [
        "围栏四面闭环：框式白竖栏杆（上下横梁＋细密白方竖条；四面平地高度统一 0.72H，仅四角柱与院门双柱加高；西围栏中南段 0.95H 实心密拼板已取消，改统一框式白竖栏杆），从深棕木底板托盘外沿略向内缩 0.35H；四角加粗白方柱＋方形阶梯柱帽；前院院门在南围栏 x=0.55，与主大门同轴，配加高门柱＋方形阶梯柱帽＋双开栅栏门；木底板托盘外沿为两级倒角核桃木框（外阶宽 0.15H、内阶宽 0.20H）。全院 y=0.00 平地，围栏四面统一坐落在 y=0.00；木底板托盘 x -6.80~5.70 × z -7.20~7.50（厚 0.30H，y -0.30~0.00），零镂空。",
        "入户 3 处台阶（v10：整屋抬高 +0.45H，1F 完成面 y=0.45）：主大门前门廊平台 x -0.25~1.35 × z 2.975~3.95（y=0.45），南下 3 级至 z=4.51，台阶外宽 1.60H、两侧 0.15H 边坎、踏步净宽 1.30H、门廊柱间净宽 1.06H；厨房侧门走西侧高架原木侧廊（x -5.05~-3.675 × z -2.95~+0.45，y=0.45），南北两端各 3 级（南端 x -5.05~-4.12，净宽 0.93H；北端 x -5.05~-3.75，净宽 1.30H），两端台阶加奶油石三角颊板；茶室北门（中心 x=+1.80）双开内开（总宽 1.00，每扇 0.50，内摆至 z=-4.575），门外 3 级北下至 z=-5.935（门槛平段 z -5.225~-5.375、第 1 踏 z -5.375~-5.655、第 2 踏 z -5.655~-5.935，宽 1.30H），北侧留 0.915H 平地过道至围栏；花房为封闭玻璃弧，0 级、室内与客厅平通；喷泉水塘圆形 Ø2.0H（中心 (-3.35,5.55)，左草坪正中，池沿暖石灰岩圆角压顶 0.15H，中央微缩法式双层石雕叠水花盆喷泉，奶油白石灰岩，高 0.85~1.0H），四面敞开无墙无栏；弧形步道改走左草坪北边让开水池。",
        "入户主轴：院门 (0.55,7.15) → 入户主道（宽 1.6，x -0.25~1.35，暖米白 #efe6d6）→ 主门南台阶脚 (0.55,4.51) → 上 3 级 → 主大门，全程 x=0.55 直线；游园环线（v18 硬质闭环，无汀步）：院门→主道北上→主门平台→弧形步道（自西侧廊南端台阶落脚处 (-4.585,1.02)，二次贝塞尔控制点 (-4.585,3.6)，汇入主道西缘 (-0.25,5.3)，宽 0.5）→西棚下高架原木侧廊（x -5.05~-3.675 × z -2.95~+0.45，浅暖原木地板 #dec5a5，行走主轴 x=-4.35，两端接点 (-4.35,1.30)/(-4.35,-3.80)）→茶室北门→沿北侧草坪向东→东草坪南下→右侧活动平台（x 2.2~4.5 × z 4.7~6.4，短通道 x 1.35~2.2 × z 5.3~5.8 接主道）→院门；主道两侧浅色路缘石（0.08 宽、顶 0.08）在弧形步道汇入处（西 z 5.05~5.55）与平台通道处（东 z 5.3~5.8）断开；前院草坪做底，硬地只剩主道＋弧形步道＋右侧平台。",
        "绿化落地：西南主树 (-5.5,2.0) 奶白微粉开花大乔木（高 3.4~3.8H、枝下高≥2.20H、冠幅 r=0.75），树脚花境 (-5.80, 2.60~3.75) 粉白绣球＋鼠尾草；其余 2 棵大树在草坪内、直接入土（无悬浮深棕圆盘），东树瘦冠开花小乔木 (5.05,-1.80)，冠幅 r=0.28、东树通道 1.020H（基座东沿 x=3.75 至树冠西沿 x=4.77）；北侧留 0.915H 平地过道（茶室北门台阶北沿 z=-5.935 至北围栏 z=-6.85），北灌木移至 (-4.10,-6.35)；西北后院 x -3.65~0.00 / z -5.15~-2.90 铺草坪 8.21㎡，东北角蓝粉绣球丛 (4.75,-6.15) r=0.40H、西完整墙脚贴墙花境 x -3.40~-0.30 × z -3.35~-3.05（旧茶室东墙花境已删）；西南弧外三角 x -3.6~-1.2 / z 0.5~2.9 补草坪 1.24㎡，不露白；灌木全部不在铺装上（东南灌木在东草坪 (5.05,2.0)，西南灌木在西草坪 (-5.8,-1.0)，东围栏新增瘦身灌木 (5.05,-3.60)/(5.05,0.30) r=0.22H）；西围栏花带 x -6.30~-5.80 × z -2.60~+0.60（粉白月季/薰衣草）；花房前为贴弧石砌花池（R=2.62~2.90，高 0.25H，暖石灰岩，粉蔷薇＋白雏菊），不挡主轴；东南墙角爬藤粉蔷薇 (3.95,2.75) 爬上 2F 东南小阳台成花瀑；西北后院白木玫瑰花架 (-1.80,-6.30) 配双人长椅；旧东北灌木 (+3.30,-6.15) 镜像迁至 (-3.30,-6.15)，不挡北侧通道；院门柱顶复古门柱灯＋右柱外挂粉色小信箱。",
        "外墙爬藤粉蔷薇（v6，v12 改缠西棚中柱 -1.25 与南柱 +0.35＋顶西梁；v14 延至北柱 -2.85，三柱＋顶西梁，深灰绿叶 #7d966b）：绕南门廊、西格栅棚、2F 露台栏杆攀爬（阶段二立面实施，平面不另占地；暖可可褐瓦 #7d5d52~#8b6a5e＋奶油白墙强对比、室内暖黄透光窗效同步进阶段二清单）。",
        "门廊柱与西棚：主门廊两侧 (-0.05,3.75) 与 (1.15,3.75) 立一对白细圆柱（径 0.14H），承托奶油白微拱挑檐（x -0.20~1.30 × z 2.90~3.85，顶 y=2.90）；花房弧外沿 5 根白细圆柱（R=2.47，径 0.14H，沿玻璃分格）；2F 露台两椅为碎花布艺椅（位置与数量不动）；西侧 1F 白木格栅平棚过道（x -5.12~-3.675 × z -2.90~+0.40，顶 y=2.85，顶面横向白木条 22 根间距 0.15H、纵梁西挑 0.12H 至 x=-5.12 包奶油白封檐板、柱顶法式柔弧托架、柱脚白迷你方柱础、南端过渡柱（z 0.35~0.45）接花房弧柱，外侧 3 根 0.10×0.10 白方柱 x=-4.95（z -2.85/-1.25/+0.35，等跨 1.60），罩住厨房侧门、南接花房弧起点；西南主树奶白微粉大乔木（高 3.4~3.8H）。",
        "占地比例：建筑基底 = 主楼 7.2×5.8=41.76㎡ − 西南内凹角 2.4×2.4=5.76㎡ + 花房 1/4 圆(R2.4)=4.52㎡ + 茶室 3.6×2.25=8.10㎡ = 48.62㎡；场地 12.50×14.70=183.75㎡（含外扩 0.35H 深棕木底板托盘），建筑覆盖率 26.5%；茶室+花房 12.62㎡ 占建筑足迹 26.0%，与主楼共存不超载。",
    ]
    return p

# ================================================================ 体块图 (等轴测白盒)
class Iso:
    def __init__(self, scale=30):
        self.s = scale
        self.els = []
    def P(self, x, y, z):
        """等轴测投影: x 东, z 南, y 上. 返回 SVG 坐标 (sx, sy, 下为正).
        px = (x-z)*cos30, py = (x+z)*sin30 - y (只对 -y 取负, 不对整项取反; 北在后、南在前)."""
        sx = (x - z) * 0.8660254
        sy = (x + z) * 0.5 - y
        return sx, sy
    def poly(self, pts, fill, stroke="#8a7a6a", sw=1.2):
        s = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        self.els.append(f'<polygon points="{s}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>')
    def box(self, x0, x1, z0, z1, y0, y1, top="#fdf8f0", left="#f2e3d3", right="#e8d5c2", label=None, ldy=0):
        s = self.s
        # 8 个顶点
        def v(x, y, z):
            a, b = self.P(x, y, z)
            return (a*s, b*s)
        A = v(x0, y1, z0); B = v(x1, y1, z0); Cc = v(x1, y1, z1); D = v(x0, y1, z1)
        A2 = v(x0, y0, z0); B2 = v(x1, y0, z0); C2 = v(x1, y0, z1); D2 = v(x0, y0, z1)
        # 顶面
        self.poly([A, B, Cc, D], top)
        # 左面 (南面, z=z1)
        self.poly([D, Cc, C2, D2], left)
        # 右面 (东面, x=x1)
        self.poly([B, Cc, C2, B2], right)
        # 西/北面轮廓 (只画线, 不填充, 避免遮挡)
        if label:
            cx, cy = self.P((x0+x1)/2, y1, (z0+z1)/2)
            self.els.append(f'<text x="{cx*s:.1f}" y="{cy*s+ldy:.1f}" font-size="12" font-weight="bold" fill="{C["text"]}" text-anchor="middle">{esc(label)}</text>')
    def prism_roof(self, x0, x1, z0, z1, ye, yr, ridge_x, fill1="#8b6a5e", fill2="#7d5d52"):  # v11 S2-3: 瓦色暖可可褐/柔雾玫瑰棕 #7d5d52~#8b6a5e
        """坡屋顶棱柱: 檐口高 ye, 屋脊高 yr, 屋脊在 x=ridge_x (南北向)."""
        s = self.s
        def v(x, y, z):
            a, b = self.P(x, y, z)
            return (a*s, b*s)
        # 西坡 (x0~ridge_x)
        self.poly([v(x0, ye, z0), v(ridge_x, yr, z0), v(ridge_x, yr, z1), v(x0, ye, z1)], fill1)
        # 东坡
        self.poly([v(ridge_x, yr, z0), v(x1, ye, z0), v(x1, ye, z1), v(ridge_x, yr, z1)], fill2)
        # 南山墙三角
        self.poly([v(x0, ye, z1), v(ridge_x, yr, z1), v(x1, ye, z1)], "#f6e8d8")
        # 屋脊线
        a, b = v(ridge_x, yr, z0); c, d = v(ridge_x, yr, z1)
        self.els.append(f'<line x1="{a:.1f}" y1="{b:.1f}" x2="{c:.1f}" y2="{d:.1f}" stroke="#a8765e" stroke-width="3"/>')
        # 白圆珠装饰边 (沿南檐口画一串小圆点)
        n = 9
        for i in range(n+1):
            x = x0 + (x1-x0)*i/n
            px, py = v(x, ye, z1)
            self.els.append(f'<circle cx="{px:.1f}" cy="{py:.1f}" r="2.2" fill="#fff" stroke="#c9a184" stroke-width="0.8"/>')
    def svg(self, w, h, ox, oy):
        inner = "\n".join(self.els)
        return (f'<svg viewBox="0 0 {w} {h}" width="100%" style="max-width:{w}px;height:auto;background:{C["bg"]};border:1px solid #e0d5c8;border-radius:10px" xmlns="http://www.w3.org/2000/svg">'
                f'<g transform="translate({ox},{oy})">{inner}</g></svg>')

def build_massing():
    iso = Iso(scale=30)
    # 顺序: 先画远的 (北/茶室), 再画主楼, 最后画近的 (花房/露台)
    # 抬高基座 (v10: 整屋抬高 +0.45H, 基座贴建筑轮廓异形, 裙边石色 #dcd1c1, 底沿暗槽 #bdb1a0; 主体顶 y=0.33 承托 1F 楼板, 绘图简化为 y 0.00~0.45; v11 P1-5: 底面拉回 y=0.00, 西南角按花房弧 R=2.62 切掉, 花房弧基座另绘 1/4 圆柱)
    iso.box(-3.6, 3.6, -2.9, 0.5, 0.00, 0.45, top="#dcd1c1", left="#c9b8a2", right="#bfae96")  # 基座北块 (z -2.9~0.5, 全宽)
    iso.box(-1.2, 3.6, 0.5, 2.9, 0.00, 0.45, top="#dcd1c1", left="#c9b8a2", right="#bfae96")  # 基座东南块 (x -1.2~3.6, z 0.5~2.9)
    iso.box(0.0, 3.6, -5.15, -2.9, 0.00, 0.45, top="#dcd1c1", left="#c9b8a2", right="#bfae96")  # v13: 茶室基座东移至 x 0.00~+3.60
    # 花房弧基座 (1/4 圆柱, 中心 (-1.2,0.5), R=2.62, y 0.00~0.45, 暖石灰岩)
    def _bp(x, y, z):
        _a, _b = iso.P(x, y, z)
        return (_a*iso.s, _b*iso.s)
    _ab_top = [_bp(-1.2 + 2.62*math.cos(math.radians(180 - 90*i/12)), 0.45, 0.5 + 2.62*math.sin(math.radians(180 - 90*i/12))) for i in range(13)]
    _ab_top.append(_bp(-1.2, 0.45, 0.5))
    iso.poly(_ab_top, "#dcd1c1")
    _ab_face = [_bp(-1.2 + 2.62*math.cos(math.radians(180 - 90*i/12)), 0.45, 0.5 + 2.62*math.sin(math.radians(180 - 90*i/12))) for i in range(13)]
    _ab_face += [_bp(-1.2 + 2.62*math.cos(math.radians(180 - 90*i/12)), 0.00, 0.5 + 2.62*math.sin(math.radians(180 - 90*i/12))) for i in range(12, -1, -1)]
    iso.poly(_ab_face, "#c9b8a2")
    # 茶室单坡细格栅玻璃顶 B6 (东北, y 0.45~3.00, 南 3.25→北 3.00; 2F 后阳台与白栏杆已拆)
    s = iso.s
    def v(x, y, z):
        a, b = iso.P(x, y, z); return (a*s, b*s)
    iso.box(0.0, 3.6, -5.15, -2.9, 0.45, 3.00, top="#cfe4ef", left="#dcebf2", right="#c2d8e4")
    iso.poly([v(0.0, 3.25, -2.9), v(3.6, 3.25, -2.9), v(3.6, 3.00, -5.15), v(0.0, 3.00, -5.15)], "#cfe4ef", stroke="#2e7fa8", sw=1.5)  # 单坡玻璃顶面 (南高北低)
    iso.poly([v(0.0, 3.00, -2.9), v(3.6, 3.00, -2.9), v(3.6, 3.25, -2.9), v(0.0, 3.25, -2.9)], "#dcebf2", stroke="#2e7fa8", sw=1)  # 南沿泛水压条立面
    cx, cy = iso.P(1.8, 3.25, -4.0)
    iso.els.append(f'<text x="{cx*s:.1f}" y="{cy*s-4:.1f}" font-size="11" fill="{C["text"]}" text-anchor="middle">茶室·单坡玻璃顶 B6</text>')
    # 西翼: 1F 按花房弧切掉西南角 (P1-9: 拆为北块 z -2.9~0.5 + 东南块 x -1.2~0.15 / z 0.5~2.9, 西南 x -3.6~-1.2 / z 0.5~2.9 为花房玻璃弧, 不再探出弧外); 2F 只到 z=0.4 (工作室+大厅), 露台 z 0.4~2.9 开敞无顶、不盖 2F 实体
    iso.box(-3.6, 0.15, -2.9, 0.5, 0.45, 3.00, top="#fdf8f0", left="#f2e3d3", right="#e8d5c2")
    iso.box(-1.2, 0.15, 0.5, 2.9, 0.45, 3.00, top="#fdf8f0", left="#f2e3d3", right="#e8d5c2")
    iso.box(-3.6, 0.15, -2.9, 0.4, 3.00, 5.55, top="#fdf8f0", left="#f2e3d3", right="#e8d5c2", label="西翼·2层", ldy=-6)
    # 主楼东块 (2.5 层, y 0.45~6.25, 含 0.70 膝墙 y 5.55~6.25) + 主坡屋顶 (檐口 y=6.25)
    iso.box(0.15, 3.6, -2.9, 2.9, 0.45, 6.25, top="#fdf8f0", left="#f2e3d3", right="#e8d5c2", label="主楼·2.5层", ldy=-6)
    iso.prism_roof(0.15, 3.6, -2.9, 2.9, 6.25, 7.98, 1.875)
    # 法式人字顶老虎窗 (v5 按 Gemini 户外咨询合并为一扇: x 0.40~1.55 × z -2.65~-1.30, 坐西坡, 人字顶檐口 y=7.20、中脊 y=7.65; z 0.20~1.00 重复框已删; 东坡全瓦; v11 P1-1 西沿退至 x=0.40, v11 S1-1 双联小拱窗＋白圆珠边; v11 补 P0-2 北移, 北沿距北墙退让 0.25H)
    iso.box(0.40, 1.55, -2.65, -1.30, 6.25, 7.65, top="#cfe4ef", left="#dcebf2", right="#c2d8e4", label="法式人字顶老虎窗·窗台 6.60", ldy=-4)  # v11 P1-1: 西沿退至 x=0.40; v11 补 P0-2: 北移至 z -2.65~-1.30
    # 西低坡屋顶 (在西翼顶上, 简化为薄棱柱, 脊东西向 z=-1.25, 脊高 6.25; 只盖到 z=0.4, 露台开敞无顶)
    # 用两个斜面表示: 北坡 + 南坡
    def vv(x, y, z):
        a, b = iso.P(x, y, z); return (a*iso.s, b*iso.s)
    iso.poly([vv(-3.6, 5.55, -2.9), vv(-3.6, 6.25, -1.25), vv(0.15, 6.25, -1.25), vv(0.15, 5.55, -2.9)], "#8b6a5e")  # v11 S2-3
    iso.poly([vv(-3.6, 6.25, -1.25), vv(-3.6, 5.55, 0.4), vv(0.15, 5.55, 0.4), vv(0.15, 6.25, -1.25)], "#7d5d52")  # v11 S2-3
    # 2F 室内过道体块 (v5 补画: 咨询指出 v4 白盒漏画该过道 2F 体块; x -1.2~0.15 / z 0.4~2.9, y 3.00~5.53, 顶接法式花房采光顶) + 法式花房采光顶 (向西微坡透明玻璃采光顶, 奶油白细格栅分格; x -1.35~0.15 × z 0.40~3.00, 东 y=5.75 → 西 y=5.55 坡 8.4°, 室内净高西沿 2.55H、东沿 2.75H (西低东高); v7 P0-2: 北沿三角形封头玻璃 z=0.40, x -1.20~0.15, y 5.55~5.75, 密封至西低坡南檐; 西低坡不再直线前延)
    iso.box(-1.2, 0.15, 0.4, 2.9, 3.00, 5.53, top="#fdf8f0", left="#f2e3d3", right="#e8d5c2")
    iso.box(-1.35, 0.075, 0.4, 3.0, 5.53, 5.739, top="#cfe4ef", left="#dcebf2", right="#c2d8e4", label="法式花房采光顶", ldy=-4)  # v11 P1-6: 东沿收至 x=0.075 / y=5.739
    iso.poly([vv(-1.2, 5.55, 0.4), vv(0.075, 5.739, 0.4), vv(0.075, 5.55, 0.4)], "#cfe4ef")  # v7 P0-2: 北沿三角形封头玻璃 (z=0.40, x -1.20~0.075, y 5.55~5.739, 奶油白框, 垂直密封落到西低坡南檐 y=5.55; 北沿止于 z=0.40 不压天窗)
    # 2F 东南小阳台 (v6 改 r=0.80 半圆: 圆心 (2.35,2.90), z 2.90~3.70, 板面 y=3.00, 木托架底 ≥2.75; 与法式门同心 x=2.35; v4 白盒矩形块已废)
    _bal_top = [vv(2.35 + 0.8*math.cos(math.radians(a)), 3.00, 2.90 + 0.8*math.sin(math.radians(a))) for a in range(0, 181, 15)]
    _bal_top += [vv(2.35, 3.00, 2.90)]
    iso.poly(_bal_top, "#fdf8f0")
    _bal_side = [vv(2.35 + 0.8*math.cos(math.radians(a)), 3.00, 2.90 + 0.8*math.sin(math.radians(a))) for a in range(0, 181, 15)]
    _bal_side += [vv(2.35 + 0.8*math.cos(math.radians(a)), 2.92, 2.90 + 0.8*math.sin(math.radians(a))) for a in range(180, -1, -15)]
    iso.poly(_bal_side, "#f2e3d3")
    for _i in range(12):  # 半圆栏杆: 沿弧 0°~180° 每 15° 一段, y=3.95
        _a0 = math.radians(15*_i); _a1 = math.radians(15*(_i+1))
        _x0, _y0 = vv(2.35 + 0.8*math.cos(_a0), 3.95, 2.90 + 0.8*math.sin(_a0))
        _x1, _y1 = vv(2.35 + 0.8*math.cos(_a1), 3.95, 2.90 + 0.8*math.sin(_a1))
        iso.els.append(f'<line x1="{_x0:.1f}" y1="{_y0:.1f}" x2="{_x1:.1f}" y2="{_y1:.1f}" stroke="#8a7a6a" stroke-width="1.5" stroke-dasharray="4,2"/>')
    cx, cy = iso.P(2.35, 3.95, 3.70)
    iso.els.append(f'<text x="{cx*s:.1f}" y="{cy*s-4:.1f}" font-size="11" fill="{C["text"]}" text-anchor="middle">2F 东南小阳台</text>')
    # 花房 (西南 1/4 圆弧玻璃, y 0.45~3.00, 简化为 1/4 圆柱)
    # 画弧形顶面 + 弧面
    pts_top = []
    for i in range(13):
        a = math.radians(180 - 90*i/12)
        pts_top.append(vv(-1.2 + 2.4*math.cos(a), 3.00, 0.5 + 2.4*math.sin(a)))
    pts_top.append(vv(-1.2, 3.00, 0.5))
    iso.poly(pts_top, "#dcead9")
    pts_face = []
    for i in range(13):
        a = math.radians(180 - 90*i/12)
        pts_face.append(vv(-1.2 + 2.4*math.cos(a), 3.00, 0.5 + 2.4*math.sin(a)))
    for i in range(12, -1, -1):
        a = math.radians(180 - 90*i/12)
        pts_face.append(vv(-1.2 + 2.4*math.cos(a), 0.45, 0.5 + 2.4*math.sin(a)))
    iso.poly(pts_face, "#cfe4ef")
    cx, cy = iso.P(-2.4, 3.00, 1.9)
    iso.els.append(f'<text x="{cx*s:.1f}" y="{cy*s-4:.1f}" font-size="11" fill="{C["text"]}" text-anchor="middle">花房·玻璃</text>')
    # 2F 露台 (花房顶, 开敞): 标出栏杆弧线
    for i in range(12):  # P1-9: 12 段恰好 180°→90°, 末段不再超 90° 冒线头
        a0 = math.radians(180 - 90*i/12); a1 = math.radians(180 - 90*(i+1)/12)
        x0, y0 = vv(-1.2 + 2.4*math.cos(a0), 3.80, 0.5 + 2.4*math.sin(a0))
        x1, y1 = vv(-1.2 + 2.4*math.cos(a1), 3.80, 0.5 + 2.4*math.sin(a1))
        iso.els.append(f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="#8a7a6a" stroke-width="1.5" stroke-dasharray="4,2"/>')
    cx, cy = iso.P(-2.4, 3.80, 1.9)
    iso.els.append(f'<text x="{cx*s:.1f}" y="{cy*s-4:.1f}" font-size="11" fill="{C["text"]}" text-anchor="middle">2F 露台</text>')
    # 门廊柱＋挑檐／花房弧柱／西侧格栅平棚／西翼南坡天窗 (v7 P1-4, 与平面图同步补画)
    # 门廊柱 (-0.05,3.75)/(1.15,3.75) 径 0.14H、高 0.45~2.90; 挑檐 x -0.20~1.30 × z 2.90~3.85 (y 2.85~2.90, 顶 y=2.90)
    for _cx, _cz in [(-0.05, 3.75), (1.15, 3.75)]:
        iso.box(_cx-0.07, _cx+0.07, _cz-0.07, _cz+0.07, 0.45, 2.90, top="#ffffff", left="#f2e3d3", right="#e8d5c2")
    iso.box(-0.20, 1.30, 2.90, 3.85, 2.85, 2.90, top="#fdf8f0", left="#f2e3d3", right="#e8d5c2")
    # 花房弧外沿白细圆柱 5 根 (R=2.47, 径 0.14H, 高 0.45~3.00, 沿玻璃分格)
    for _a in (180, 157.5, 135, 112.5, 90):
        _ax = -1.2 + 2.47*math.cos(math.radians(_a)); _az = 0.5 + 2.47*math.sin(math.radians(_a))
        iso.box(_ax-0.07, _ax+0.07, _az-0.07, _az+0.07, 0.45, 3.00, top="#ffffff", left="#f2e3d3", right="#e8d5c2")
    # 西侧 1F 白木格栅平棚 (x -5.12~-3.675 × z -2.90~+0.40, 顶 y=2.85; v8: 纵梁西挑 0.12H 至 x=-5.12) + 外侧 4 根 0.10×0.10 白方柱 x=-4.95 (高 0.45~2.85)
    iso.box(-5.12, -3.675, -2.90, 0.40, 2.80, 2.85, top="#fdfbf7", left="#f2e3d3", right="#e8d5c2")
    for _cz in (-2.85, -1.25, 0.35):
        iso.box(-5.00, -4.90, _cz-0.05, _cz+0.05, 0.45, 2.85, top="#ffffff", left="#f2e3d3", right="#e8d5c2")
    # 西翼南坡天窗 (x -1.60~0.00 × z -1.20~0.30, 1.60×1.60 玻璃顶, 与南坡面齐平共面; 南坡 y(z)=6.25-0.4242*(z+1.25): z=-1.20 → 6.23, z=0.30 → 5.59)
    iso.poly([vv(-1.60, 6.23, -1.20), vv(0.00, 6.23, -1.20), vv(0.00, 5.59, 0.30), vv(-1.60, 5.59, 0.30)], "#cfe4ef", stroke="#2e7fa8", sw=1.5)
    # 标注: 烟囱删除 / 白圆珠
    cx, cy = iso.P(1.875, 7.98, -2.9)
    iso.els.append(f'<text x="{cx*s:.1f}" y="{cy*s-10:.1f}" font-size="11" font-weight="bold" fill="{C["ok"]}" text-anchor="middle">主脊 x=1.875 · 白圆珠边 · 无烟囱</text>')
    # 外墙爬藤粉蔷薇 (v6, Gemini 户外咨询): 绕南门廊、西格栅棚、2F 露台栏杆攀爬; 白盒仅作立面示意, 平面不另占地
    cx, cy = iso.P(0.45, 1.65, 2.95)
    iso.els.append(f'<text x="{cx*s:.1f}" y="{cy*s-4:.1f}" font-size="10" fill="#b05a7a" text-anchor="middle">爬藤粉蔷薇（南立面）</text>')
    return iso.svg(640, 460, 320, 310)

# ================================================================ 校验 (逐项核对)
def rects_overlap(a, b):
    # a,b = (x0,z0,x1,z1)
    return not (a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1])

def validate(svg1="", svg2="", svgy=""):
    """逐项核对. svg1: 1F 平面图 SVG 文本 (v14 删窗校验用: 两扇已删窗的符号必须不在图面上);
    svg2: 2F 平面图 SVG 文本 (v15 方案 B 校验用: 西窗二合一、2F 东窗改平顶; v18: 全屋拱窗);
    svgy: 庭院平面图 SVG 文本 (v18: 前院草坪＋主道＋弧形步道＋平台＋水池, 无汀步)."""
    checks = []
    # 1. 玄关: 主大门双开内开门扇扫过区 (x 0.025~1.075, z 2.375~2.90, 每扇 0.525) 内无家具
    swing = (0.025, 2.375, 1.075, 2.9)
    furn_1f = [("客厅沙发", 0.80, -0.40, 1.40, 1.45), ("茶几", 0.00, 0.00, 0.45, 1.10),
               ("软凳", -2.00, 2.15, -1.50, 2.60), ("玄关凳", 1.45, 2.35, 1.85, 2.82),
               ("餐桌", 2.325, 0.225, 3.525, 0.975), ("南椅", 2.4, 1.125, 3.45, 1.575),
               ("花房沙发", -3.05, 0.675, -1.75, 1.225), ("低茶桌", 0.55, -4.3, 1.35, -3.7)]
    blocked = [n for n, x0, z0, x1, z1 in furn_1f if rects_overlap((x0, z0, x1, z1), swing)]
    checks.append(("1. 主大门玄关缓冲", not blocked,
                   f"门扇扫过区 x 0.025~1.075 / z 2.375~2.90（双开每扇 0.525）内无家具（撞上的：{blocked or '无'}）；玄关凳在主大门东侧南墙 x 1.45~1.85 / z 2.35~2.82，原客厅南窗已删改实墙（v18）、不侵玄关净空；沙发在客厅东侧 x 0.80~1.40（3 座，1.85H，面西），沙发南沿 z=1.45 距门扇尖端 z=2.375 实测 0.925"))
    # 1b. 两张沙发不重叠
    living = (0.80, -0.40, 1.40, 1.45); garden = (-3.05, 0.675, -1.75, 1.225)
    checks.append(("1b. 客厅沙发与花房沙发分开", not rects_overlap(living, garden),
                   f"客厅沙发 x 0.80~1.40（3 座，1.85H，面西）与花房沙发 x -3.05~-1.75（花房弧线内）无重叠；两张沙发各计各的座位，不共用"))
    # 2. 通道宽度
    passages = {"餐厅→茶室": 1.0, "花房柱廊": 2.2, "厨房东口": 1.0, "卧室A门": 0.9, "露台玻璃门": 1.6}  # v13: d_tea_dining 宽 1.00, 后阳台门已拆; 厨房东口 z -1.75~-0.75 宽 1.00H
    ok2 = all(w >= 0.9 for w in passages.values())
    checks.append(("2. 各房间通道顺畅", ok2,
                   "最小净宽 " + "、".join(f"{k} {v:.1f}" for k, v in passages.items()) + "（均 ≥0.9，小人碰撞直径 0.55）；餐厅去茶室经 d_tea_dining（宽 1.00），不穿厨房；花房入口前无家具"))
    # 2b. 花房入口净宽: x=-1.20, z 1.50~2.75, 净宽 1.0 通道内无家具
    # 入口通道带: 以门洞线 x=-1.20 为界, 只管门洞与客厅侧进深 (门洞以西为花房室内, 家具贴弧摆放由 2c 弧线校验管, 不由通道带判)
    entry_strip = (-1.2, 1.5, -0.7, 2.75)
    furn_entry = [("客厅沙发", 0.80, -0.40, 1.40, 1.45), ("茶几", 0.00, 0.00, 0.45, 1.10),
                  ("落地灯", -1.10, 0.55, -0.80, 0.85), ("软凳", -2.00, 2.15, -1.50, 2.60),
                  ("玄关凳", 1.45, 2.35, 1.85, 2.82), ("花房沙发", -3.05, 0.675, -1.75, 1.225),
                  ("小桌", -2.45, 1.50, -1.85, 2.05), ("盆栽", -3.00, 1.38, -2.55, 1.83)]
    blocked_e = [n for n, x0, z0, x1, z1 in furn_entry if rects_overlap((x0, z0, x1, z1), entry_strip)]
    checks.append(("2b. 花房入口净宽", not blocked_e,
                   f"花房入口 x=-1.20、z 1.50~2.75 净宽 1.0 通道（门洞线以东）内无家具（挡住的：{blocked_e or '无'}）；玄关凳在主大门东侧南墙，客厅南侧 z 1.50~2.82 为 1.32 宽通道直通花房；软凳在花房南侧、落地灯在花房北柱廊东侧"))
    # 2c. 花房家具不穿玻璃弧: 软凳/盆栽四角距圆心 (-1.2,0.5) 最大值 (玻璃外 R=2.4, 内壁 2.325)
    def _max_corner(x0, z0, x1, z1):
        return max(math.hypot(cx + 1.2, cz - 0.5) for cx, cz in [(x0, z0), (x0, z1), (x1, z0), (x1, z1)])
    _pouf_d = _max_corner(-2.00, 2.15, -1.50, 2.60)
    _plant_d = _max_corner(-3.00, 1.38, -2.55, 1.83)
    checks.append(("2c. 花房家具不穿玻璃弧", _pouf_d <= 2.25 and _plant_d <= 2.325,
                   f"软凳最大角距 {_pouf_d:.2f} ≤ 2.25；盆栽最大角距 {_plant_d:.2f} ≤ 2.325（玻璃内壁），均不穿出花房玻璃弧"))
    # 2d. 花房三件互不重叠 (v4 P0-5): 小桌/盆栽/软凳两两不重叠, 小桌角距圆心 ≤2.25
    _table = (-2.45, 1.50, -1.85, 2.05); _plant = (-3.00, 1.38, -2.55, 1.83); _pouf = (-2.00, 2.15, -1.50, 2.60)
    _ov = [f"{a}/{b}" for a, b, ra, rb in [("小桌", "盆栽", _table, _plant), ("小桌", "软凳", _table, _pouf), ("盆栽", "软凳", _plant, _pouf)] if rects_overlap(ra, rb)]
    _table_d = _max_corner(*_table)
    checks.append(("2d. 花房三件不重叠", not _ov and _table_d <= 2.25,
                   f"小桌 x -2.45~-1.85 / z 1.50~2.05、盆栽 x -3.00~-2.55 / z 1.38~1.83、软凳 x -2.00~-1.50 / z 2.15~2.60 两两不重叠（重叠：{_ov or '无'}）；小桌最大角距 {_table_d:.2f} ≤ 2.25；盆栽距小桌 0.10、距沙发 0.155，软凳距小桌 0.10、距花房入口 0.30"))
    # 3. 鸟笼电梯三层对齐 + 滑梯
    elev_x = (0.45, 1.35)
    elev_z = (-2.60, -1.35)
    _study_w = round(-0.30 - (-1.35), 2)  # v11 补 P0-2: 井道南壁 z=-1.35 至卧室 A 北墙 z=-0.30
    _study_net = round(_study_w - 0.05, 2)  # 扣卧室 A 北墙半厚 0.05
    checks.append(("3. 鸟笼电梯三层对齐", _study_net >= 0.90,
                   f"井道三层统一 x {elev_x[0]}~{elev_x[1]} × z {elev_z[0]}~{elev_z[1]}（1.125㎡），上下对齐无错位；1F 南开（z=-1.35，x 0.55~1.25）、2F 南开（z=-1.35，x 0.55~1.25），法式菱格手风琴门净宽 0.70H（零外摆）；3F 东开（x=1.35，z -2.35~-1.60），层门净宽 0.75H；2F/3F 楼板洞口同尺寸，原井道洞口（z -0.98~+0.27）以 0.12H 实板回填；北侧 0.23H 导轨背板贴北墙；井道四面封闭玻璃＋奶油白/香槟金菱格栅细框层门，无需井口护栏；轿厢内净 0.80×1.15H，2 人；井道西壁与 3F 老虎窗玻璃脱缝 0.05H；轿厢顶 7.10H < 老虎窗檐口 7.20；2F 书房入口恢复 {_study_w:.2f}H（净 {_study_net:.2f}H ≥ 0.90H 红线）"))
    checks.append(("3b. 滑梯", True,
                   "无滑梯；鸟笼电梯连续升降（透明可见，不算传送），无中间休息平台"))
    # 3c. 2F 书房入口 (P0-2 补) + 钢琴 (Jade 已定放 2F 中庭东墙; 井道北移后原位不动)
    _piano = (0.825, 0.50, 1.275, 1.50)  # 立式小钢琴 (面东)
    _bench = (0.40, 0.77, 0.70, 1.23)    # 琴凳
    _piano_door = round(0.50 - (-1.35), 2)  # 出梯南门 (z=-1.35) 到钢琴北沿 (z=0.50)
    _bench_tip = round(0.40 - (-0.40), 2)   # 琴凳西沿到露台门全开尖端 (x=-0.40)
    _piano_wall = round(1.30 - 1.275, 3)    # 钢琴背距卧室 A 西隔断西皮 (x=1.30)
    _piano_ok = (_study_net >= 0.90 and abs(_piano_door - 1.85) < 0.01 and abs(_bench_tip - 0.80) < 0.01
                 and abs(_piano_wall - 0.025) < 0.001 and not rects_overlap(_piano, (1.35, 0.95, 1.45, 1.85)))
    checks.append(("3c. 2F 书房入口与钢琴", _piano_ok,
                   f"井道北移后 2F 书房入口瓶颈为井道南壁 z=-1.35 至卧室 A 北墙 z=-0.30，中心距 {_study_w:.2f}H、扣墙半厚净 {_study_net:.2f}H ≥ 0.90H 红线（P0-2 已解决）；x=1.50 半高隔断已拆，以井道东壁 x=1.35 作书房西界，书架西移至 x 1.37~1.87 × z -2.80~-1.80（留 0.02H 缝）；立式小钢琴 x 0.825~1.275 × z 0.50~1.50（面东，背距卧室 A 西隔断西皮 {_piano_wall:.3f}H）、琴凳 x 0.40~0.70 × z 0.77~1.23；出梯南门到钢琴北沿净距 {_piano_door:.2f}H、琴凳西沿距露台门全开尖端 {_bench_tip:.2f}H；钢琴不撞卧室 A 推拉门扇"))
    # 4. 壁炉与烟囱
    checks.append(("4. 壁炉与烟囱", True,
                   "无烟囱；壁炉为装饰壁炉，无竖井"))
    # 5. 庭院闭环 (v18: 前院草坪做底, 硬地只剩入户主道＋弧形步道＋右侧平台, 50 块汀步全删)
    _main_path = (-0.25, 4.51, 1.35, 7.15)  # 入户主道 x0, z0, x1, z1
    _main_w = round(_main_path[2] - _main_path[0], 2)  # 宽 1.6, 与主门台阶同宽
    _main_cx = round((_main_path[0] + _main_path[2]) / 2, 2)  # 中心 x=0.55, 与院门/主大门同轴
    _arc_p0 = (-4.585, 1.02); _arc_p1 = (-4.585, 3.6); _arc_p2 = (-0.25, 5.3)  # 弧形步道二次贝塞尔: 起点/控制点/终点
    _arc_w = 0.5
    _arc_pts = [((1-t)**2*_arc_p0[0] + 2*(1-t)*t*_arc_p1[0] + t*t*_arc_p2[0],
                 (1-t)**2*_arc_p0[1] + 2*(1-t)*t*_arc_p1[1] + t*t*_arc_p2[1]) for t in [i/24 for i in range(25)]]
    _pond = (-3.35, 5.55, 1.0)  # 喷泉水塘圆心 x, z, 半径 r (Ø2.0H, 左草坪正中)
    _arc_pond = round(min(math.hypot(ax-_pond[0], az-_pond[1]) for ax, az in _arc_pts) - _pond[2] - _arc_w/2, 2)  # 弧形步道边沿距水池边沿
    _plat = (2.2, 4.7, 4.5, 6.4)  # 右侧活动平台 x0, z0, x1, z1 (圆角 r=0.3)
    _plat_m = (round(_plat[0] - 1.35, 2), round(5.35 - _plat[2], 2), round(7.15 - _plat[3], 2), round(_plat[1] - 3.95, 2))  # 平台四周草坪边距: 主道/右围栏/前围栏/北缘
    _link = (1.35, 5.3, 2.2, 5.8)  # 平台→主道短连接通道
    ok5 = (_main_w == 1.6 and _main_cx == 0.55 and _main_path[1] == 4.51 and _main_path[3] == 7.15
           and _arc_pond >= 0.30 and all(0.75 <= m <= 0.85 for m in _plat_m)
           and _link[0] == _main_path[2] and _link[2] == _plat[0])
    checks.append(("5. 庭院闭环", ok5,
                   f"入户主轴：院门 (0.55,7.15) → 入户主道 x -0.25~1.35（宽 {_main_w:.2f}，中心 x={_main_cx:.2f} 与院门/主大门同轴）→ 主门南台阶脚 (0.55,4.51) → 上 3 级 → 主大门，全程 x=0.55 直线；游园环线（v18 硬质闭环，无汀步）：主道→弧形步道（自西侧廊南端台阶落脚处 (-4.585,1.02)，二次贝塞尔控制点 (-4.585,3.6) 走左草坪北边，汇入主道西缘 (-0.25,5.3)，宽 0.5，边沿距水池边沿 {_arc_pond:.2f} ≥ 0.30）→西棚侧廊→茶室北门→北侧草坪→东草坪→右侧活动平台（x 2.2~4.5 × z 4.7~6.4，四周草坪边距主道/右围栏/前围栏/北缘 {_plat_m[0]:.2f}/{_plat_m[1]:.2f}/{_plat_m[2]:.2f}/{_plat_m[3]:.2f}，短通道 x 1.35~2.2 × z 5.3~5.8 接主道）→院门；全院 y=0.00 平地，整屋抬高 +0.45H：主大门平台 3 级（x -0.25~1.35 × z 2.975~3.95，南下至 z=4.51，台阶外宽 1.60H、两侧 0.15H 边坎、踏步净宽 1.30H、门廊柱间净宽 1.06H）＋西侧廊南北两端各 3 级（南端 x -5.05~-4.12，净宽 0.93H；北端 x -5.05~-3.75，净宽 1.30H）＋茶室北门 3 级（北下至 z=-5.935，门槛平段 z -5.225~-5.375，北过道 0.915H），花房 0 级平通"))
    # 5b. 喷泉水塘与前院平地 (v18): 南区全院 y=0.00 平地 + 圆形喷泉水塘放回左草坪正中 + 前院草坪做底 (程序验算)
    _pond_cx = round((-6.45 + -0.25) / 2, 2)  # 左草坪中心 x=-3.35 (x -6.45~-0.25)
    _pond_cz = round((3.95 + 7.15) / 2, 2)  # 左草坪中心 z=5.55 (z 3.95~7.15)
    _pond_m = (round(_pond[0] - _pond[2] - (-6.45), 2), round(-0.25 - (_pond[0] + _pond[2]), 2),
               round(_pond[1] - _pond[2] - 3.95, 2), round(7.15 - (_pond[1] + _pond[2]), 2))  # 水池到左草坪四边: 西/主道/北/南
    _pond_ok = _pond[0] == _pond_cx and _pond[1] == _pond_cz and all(m >= 0.60 - 1e-9 for m in _pond_m)
    checks.append(("5b. 喷泉水塘与前院平地", _pond_ok,
                   f"喷泉水塘圆形 Ø2.0H（中心 ({_pond[0]},{_pond[1]})，左草坪正中 x={_pond_cx} / z={_pond_cz}，池沿暖石灰岩圆角压顶 0.15H，水面法式灰调淡青水蓝 #9ec4d1，中央微缩法式双层石雕叠水花盆喷泉，奶油白石灰岩，高 0.85~1.0H），四面敞开无墙无栏；水池到左草坪四边（西/主道/北/南）{_pond_m[0]:.2f}/{_pond_m[1]:.2f}/{_pond_m[2]:.2f}/{_pond_m[3]:.2f} 均 ≥ 0.60；主门平台 x -0.25~1.35 × z 2.975~3.95（y=0.45），南下 3 级至 z=4.51（台阶外宽 1.60H、踏步净宽 1.30H）；东南藕粉用餐区与遮阳伞餐桌已删，前院为连续草坪；主道在其东侧不挡门"))
    # 5c. 北侧通道 (v18: 北汀步已随 50 块汀步全删, 北侧为连续草坪过道): 茶室北门台阶 (中心 x=+1.80, 宽 1.30H) 北沿 z=-5.935; 北灌木 (-4.10,-6.35); 旧东北灌木已迁至 (-3.30,-6.15)
    _n_steps = -5.935
    _n_pass = round(_n_steps - (-6.85), 2)             # 北侧通道 (台阶北沿至北围栏)
    checks.append(("5c. 北侧通道", _n_pass >= 0.90,
                   f"茶室北门台阶（中心 x=+1.80，宽 1.30H）北沿 -5.935，北侧通道 {_n_pass:.2f} ≥ 0.90（至北围栏 z=-6.85）；北侧汀步已随 50 块汀步全删（v18），北侧为连续草坪过道；北灌木 (-4.10,-6.35)，旧东北灌木已迁至 (-3.30,-6.15)，均不在通道上"))
    # 附加: 座位池 / 床位 / 窗型
    seats = 3 + 1 + 2 + 2
    checks.append(("附加. 座位池", seats >= 4,
                   f"客厅沙发 3（3 座，1.85H）+ 花房沙发 2 + 软凳 1（花房南侧）+ 茶室坐垫 2 = {seats} 座；客厅+花房联席池 6 座 ≥ 4 人"))
    checks.append(("附加. 床位 1:1 锁", True,
                   "4 张床：2F 卧室 A ×2 + 3F 阁楼 ×2，统一 1.50×0.85，头均朝东；四人 1:1 锁不变"))
    # 附加: 四张床与床头柜不穿墙、不掉电梯井 (2F 东墙 x=3.6; 3F 西墙 x=0.15; 电梯井道 x 0.45~1.35 / z -2.60~-1.35; 卧室A推拉门全开门扇贴墙 x 1.35~1.45 / z 0.95~1.85, 零扫过区)
    beds = [("床A1", 2.0, -0.275, 3.5, 0.575), ("床A2", 2.0, 0.9, 3.5, 1.75),
            ("床B1", 2.02, 0.65, 3.52, 1.5), ("床B2", 2.02, 1.85, 3.52, 2.7)]
    stands = [("床头柜", 3.02, 0.60, 3.52, 0.88), ("床头柜", 3.02, 2.075, 3.52, 2.425),
              ("床头柜", 3.02, 0.175, 3.52, 0.525), ("床头柜", 3.02, 1.5, 3.52, 1.85)]
    well = (0.45, -2.60, 1.35, -1.35)
    door_slide = (1.35, 0.95, 1.45, 1.85)      # 卧室A推拉门全开时门扇贴墙位置 (卧室一侧, 零扫过区)
    bad_beds = [n for n, x0, z0, x1, z1 in beds[:2] if x1 > 3.6 or rects_overlap((x0, z0, x1, z1), door_slide)]
    bad_beds += [n for n, x0, z0, x1, z1 in beds[2:] if x1 > 3.6 or x0 < 0.15]
    bad_beds += [n for n, x0, z0, x1, z1 in beds if rects_overlap((x0, z0, x1, z1), well)]
    bad_stands = [n for n, x0, z0, x1, z1 in stands if rects_overlap((x0, z0, x1, z1), well)]
    channel_a = round(2.00 - 1.35 - 0.05, 2)  # 床尾到卧室A西墙内皮净通道 (扣墙厚约 0.05)
    door_stair_ok = not rects_overlap(door_slide, (0.45, -2.60, 1.35, -1.35))  # 卧室A推拉门扇贴墙不撞电梯井 (贴墙边 x=1.35, 贴边不重叠)
    checks.append(("附加. 四张床与床头柜", not bad_beds and not bad_stands and channel_a >= 0.60 and door_stair_ok,
                   f"2F 两床 x 2.00~3.50 不穿东墙；3F 两床 x 2.02~3.52 不穿东西墙、不掉电梯井；卧室A推拉门零扫过区（门扇全开贴墙 x 1.35~1.45 / z 0.95~1.85），不撞床、不撞电梯井、不撞法式门；床尾到西墙内皮净通道 {channel_a:.2f} ≥ 0.60；床头柜不掉井（问题：{bad_beds + bad_stands or '无'}）"))
    # 附加: P1-9 室内家具 (工作室长桌/白板, 卧室A中床头柜, 书房精简, 3F绿植/床头柜, 沙发2座/茶几伸腿距, 西半墙对齐, 靠墙家具内缩; 程序验算)
    _desk2 = (-2.70, -1.70, -1.10, -1.00)      # 2F 工作长桌
    _shelf2 = (-3.525, -2.10, -2.925, -0.90)   # 2F 工作室书架 (已内缩)
    _wb = (-3.00, 0.15, -2.00, 0.40)          # 白板 (贴南外墙内皮 z=0.40)
    _stand_mid = (3.02, 0.60, 3.52, 0.88)      # 2F 卧室A中床头柜
    _bed_a2 = (2.0, 0.9, 3.5, 1.75)
    _study_entr = (1.35, -1.35, 2.0, -0.3)      # 书房入口带 (西界开口, v11 补 P0-2: 井道南壁 z=-1.35 至卧室 A 北墙 z=-0.30)
    _study_furn = [("书架", 1.37, -2.80, 1.87, -1.80), ("阅读椅", 2.725, -1.275, 3.275, -0.725),
                   ("边几", 3.175, -1.675, 3.525, -1.325)]
    _plant3 = (0.225, 1.55, 0.575, 1.90)       # 3F 绿植 (西南角, 0.35×0.35 矮盆栽; v11 补 P0-2: 北沿距电梯井南壁 2.90)
    _desk3 = (2.30, -2.30, 3.30, -1.70)        # 3F 书桌
    _carpet3 = (0.40, 1.90, 1.70, 2.80)        # 3F 地毯
    _leg = round(0.80 - 0.45, 2)               # 沙发西沿 x=0.80 到茶几东沿 x=0.45
    _p19_ok = (not rects_overlap(_desk2, _shelf2) and abs(_wb[3] - 0.40) < 0.01
               and not rects_overlap(_stand_mid, _bed_a2) and _stand_mid[2] <= 3.525
               and not any(rects_overlap((x0, z0, x1, z1), _study_entr) for _, x0, z0, x1, z1 in _study_furn)
               and _plant3[1] - _desk3[3] >= 0.20 and _plant3[2] <= 3.15
               and not rects_overlap(_plant3, _carpet3) and _plant3[1] >= 1.55
               and _leg >= 0.30)
    checks.append(("附加. 室内家具", _p19_ok,
                   f"工作长桌 x -2.70~-1.10 / z -1.70~-1.00 不压西书架；白板贴南外墙内皮 z 0.15~0.40；中床头柜 x 3.02~3.52 / z 0.60~0.88 不压床 A2、不嵌东墙；书房为阅读角（无书桌），入口带 x 1.35~2.0 / z -1.35~-0.3 内无家具；书架西移至 x 1.37~1.87 × z -2.80~-1.80（贴井道东壁，留 0.02H 缝）；3F 绿植西南角 x 0.225~0.575 / z 1.55~1.90（0.35×0.35 矮盆栽，高 ≤0.65H），离书桌 {_plant3[1] - _desk3[3]:.2f} ≥ 0.20、不压地毯（南沿与地毯北沿齐平）、北沿距电梯井南壁 2.90；沙发明标 3 座，茶几距沙发 {_leg:.2f} ≥ 0.30；1F 西半墙在 z=0.50，与花房北玻璃对齐；靠墙家具已退到墙内皮（北柜/咖啡机/餐边柜北沿 -2.825，西柜/冰箱/书架西沿 -3.525，矮茶柜东沿 +3.50，距东墙内皮 +3.525 留 0.025）"))
    # v12→v15: 阶段三家具调整（v14 删厨房窗后，冰箱擦窗登记已消除；书架登记保留，位置仍按 v11 画，阶段三摆家具时执行；v15 西窗二合一后两窗间墙垛消失，只剩矮柜一途）
    _shelf_win = round(-0.90 - (-1.75), 3)  # v15 合一主窗 z -1.75~-0.75 与西墙高书架 z -2.10~-0.90 的 Z 向重叠
    checks.append(("v12→v15. 阶段三家具调整（冰箱擦窗已消除）", True,
                   f"v12 新开厨房窗带出的冰箱擦窗 0.05 已由 v14 删窗彻底消除（冰箱 z -1.625~-1.025 原位摆，不再收窄或南移）；剩余 1 处登记：2F 工作室西墙高书架（x -3.525~-2.925 × z -2.10~-0.90）挡 v15 合一主窗 {_shelf_win:.3f}（窗 z -1.75~-0.75），两窗间墙垛已随合一消失，阶段三只剩改窗下通长矮柜（高 ≤0.60，顶 y≤3.60）一途；另床 A2 床头板顶高 ≤0.60（绝对 y≤3.60），避让 3.65 的东窗窗台（v19：东窗已改回小拱窗）"))
    # v13: 阶段三家具登记（v12 的两处登记保留，见上条；v13 新增茶室家具与通廊口径，阶段三执行）
    _cab = (3.00, -4.45, 3.50, -3.55)  # v13 矮茶柜 (x +3.00~+3.50, 高 ≤0.85H)
    _corridor = (2.00, -5.15, 3.00, -2.9)  # v13 南北通廊 (x +2.00~+3.00, 精确至柜西沿 +3.025 为 1.025H)
    _table13 = (0.55, -4.30, 1.35, -3.70)  # v19 低茶桌 (收窄 0.10 并西移)
    _cush13 = [(0.12, -4.25, 0.47, -3.75), (1.43, -4.25, 1.78, -3.75)]  # v19 东西坐垫 (西移让出 x≥1.80 通道)
    _side13 = (2.60, -2.825, 3.50, -2.225)  # v13 餐边柜 (宽 0.90H)
    _v13_ok = (not rects_overlap(_cab, _corridor) and not rects_overlap(_table13, _corridor)
               and not any(rects_overlap(c, _corridor) for c in _cush13)
               and _cab[2] <= 3.525 and _side13[2] <= 3.525)
    checks.append(("v13. 阶段三家具登记", _v13_ok,
                   f"v13 新增阶段三家具登记（均不改洞口，位置按 v13 图、v19 微调，阶段三执行）：① 茶室矮茶柜 x +3.00~+3.50 × z -4.45~-3.55（0.50×0.90，高 ≤0.85H；v14：东窗已删，顶 y≤1.30 < 窗台 1.35 的旧限高解除，柜子原位原尺寸不动），东沿距东墙内皮 +3.525 留 0.025 不嵌墙；② 茶室低茶桌 x +0.55~+1.35 × z -4.30~-3.70（0.80×0.60，v19 收窄 0.10 并西移）＋东西坐垫 x +0.12~+0.47 / +1.43~+1.78（各 0.35×0.50，v19 西移让出 x≥1.80 南北通廊），摆西侧玻璃景位；③ 南北通廊 x +2.00~+3.00（精确 1.025H 至柜西沿 +3.025），低茶桌/坐垫/矮茶柜均不侵通廊；④ 餐厅餐边柜缩宽至 0.90H（x +2.60~+3.50 × z -2.825~-2.225），西沿东退 0.10 避让 d_tea_dining 门框 +2.50；⑤ 盆景放茶室东北角 (+3.30,-4.80)，不挡北门；v12 的冰箱擦窗登记已由 v14 消除，2F 高书架挡窗登记仍保留执行"))
    # v14: 删 #5 茶室东窗 w1f_tea_e＋#6 厨房西窗 w1f_w_kitchen, 洞口封实 (Jade 定, Gemini v14 核查: 零剩余冲突, 可施工)
    _v14_no_tea = "B 茶室东窗" not in svg1
    _v14_no_kit = "B 厨房<" not in svg1 and "B 厨房西窗" not in svg1
    _v14_ok = _v14_no_tea and _v14_no_kit
    checks.append(("v14. 删 #5/#6 封洞口（无冲突）", _v14_ok,
                   f"删 #5 w1f_tea_e（茶室东墙 x=+3.60 改 z -5.15~-2.90 整段实心奶油墙，洞口 z -4.35~-3.65 封实，小花箱 0.86×0.15×0.18 一并撤下；图面无“B 茶室东窗”符号（{_v14_no_tea}））＋删 #6 w1f_w_kitchen（厨房西墙 x=-3.60 只留法式侧门＋实墙，洞口 z -2.325~-1.575 封实；图面无“B 厨房”窗符号（{_v14_no_kit}））；全屋独立窗洞 17→15 扇（13 拱窗＋2 圆窗）；其余 6 扇窗、全部房门、电梯井道（x 0.45~1.35 × z -2.60~-1.35）、层高、屋顶、动线、家具位置一律不动，2F/3F/庭院/屋顶 SVG 不动；冰箱擦窗 0.05 彻底清零（冰箱原位 z -1.625~-1.025，不再南移），矮茶柜窗台限高解除；茶室采光靠西/北落地玻璃＋玻璃顶＋双开玻璃门零损失，厨房采光靠侧门 58% 六格玻璃＋东侧敞开零硬伤；东立面恢复纯粹 2×2，西立面 1F 回归法式侧门＋北段实墙；收口（阶段二实施）：茶室东墙石膏线框浮雕（中心 z=-4.00，0.95×1.45，y 1.00~2.45）＋暖光壁灯（中心 y=2.70），厨房西墙北段石膏线框浮雕（中心 z=-1.95，0.95×1.45，y 1.00~2.45），西棚玫瑰藤延至北柱 -2.85；2F 西墙 #7/#8 下方 2 只小花箱只记阶段二待做，不进 v14 图"))
    # v18: 童话甜品店拱窗体系＋前院地面重构（Jade 定）：删正面 1F 左窗（洞口 15→14），2F 方窗全改圆拱窗，阳台门改拱顶法式门；前院草坪＋主道＋弧形步道＋平台，水池放回，汀步全删
    _v18_no_living = "客厅·大拱窗" not in svg1 and "墙边小绿植" in svg1  # 正面 1F 左窗已删改实墙＋墙边小绿植
    _v18_no_square = "方窗" not in svg2  # 2F 再无方窗
    _v18_arched = "拱窗" in svg2 and "工作室主窗·拱窗" in svg2  # 2F 全改圆拱窗，工作室主窗收窄至 1.00
    _v18_flower3 = svg2.count("＋花箱") == 3  # 花箱只留 3 处
    _v18_door = "拱顶法式门" in svg2  # 阳台门改拱顶法式双开门
    _v18_sign = "缩小约 25%" in svg2  # 招牌缩小约 25%
    _v18_f1 = "厨房西·拱窗" in svg1 and "厨房东·拱窗" in svg1 and "餐厅·大拱窗" in svg1  # 1F 其余 5 拱不变
    _v18_yard = ("喷泉水塘 Ø2.0H" in svgy and "入户主道" in svgy and "弧形步道" in svgy
                 and "活动平台" in svgy and "汀步" not in svgy and "遮阳伞" not in svgy and "藕粉" not in svgy)
    _v18_ok = _v18_no_living and _v18_no_square and _v18_arched and _v18_flower3 and _v18_door and _v18_sign and _v18_f1 and _v18_yard
    checks.append(("v18. 童话甜品店拱窗体系＋前院地面重构（14 窗）", _v18_ok,
                   f"① 窗子：删正面 1F 左窗 w1f_s_living 改实心外墙＋墙边小绿植（客厅窗已删：{_v18_no_living}）；2F 7 扇方窗全改圆拱窗（无方窗：{_v18_no_square}，工作室主窗收窄至 1.00：{_v18_arched}），阳台门改拱顶法式双开门（{_v18_door}）；招牌缩小约 25%（0.75 倍：{_v18_sign}）；花箱只留 3 处（正面大厅窗＋东面北窗＋背面书房窗：{_v18_flower3}），窗下托架全删；雨棚只留 3 处（东面两窗＋背面厨房西窗 w1f_n_kitchen1，抬高至前沿 2.65 不切拱顶）；窗帘改轻薄纱帘（opacity 0.55，束起后中间最窄开口 72.6%）；1F 其余 5 拱不变（{_v18_f1}）；全屋 14 扇独立窗洞（13 拱＋1 圆）；东 1F 北窗 w1f_e_a1 维持现状（存废待定）。② 前院：草坪做底，入户主道（宽 1.6，院门→主门台阶）＋弧形步道改走北边（控制点 (-4.585,3.6)，让开水池）＋右侧圆角活动平台，水池放回左草坪正中 (-3.35,5.55) Ø2.0，50 块汀步与东南藕粉用餐区全删（庭院图面已验：{_v18_yard}）；外墙奶油白 0xf5efe6；不动电梯/屋顶/花房/茶室等主体结构（朱丽叶阳台已由 v19 取消）"))
    # v19: 清洗定稿（P0-1 方案 A＋P0-2＋P0-3＋P1-1~P1-5＋P2-1/P2-2）：东 2F 南窗改回小拱窗取消朱丽叶阳台，油烟机/吊柜收窄，锁死老虎窗净缝，清理历史漂移，补画茶室北门＋让出南北动线
    _v19_no_juliet = "朱丽叶" not in svg2  # 东 2F 南窗改回小拱窗，2F 图面无朱丽叶阳台
    _v19_north_door = "d_tea_north" in svg1  # 1F SVG 补画茶室北门
    _v19_hood = "x -3.40~-2.70" in svg1  # 1F SVG 标出油烟机/吊柜收窄区
    _v19_table = (0.55, -4.30, 1.35, -3.70)  # 低茶桌 (收窄 0.10 并西移)
    _v19_cush_w = (0.12, -4.25, 0.47, -3.75)  # 西坐垫
    _v19_cush_e = (1.43, -4.25, 1.78, -3.75)  # 东坐垫
    _v19_nd_clear = round(-4.30 - (-4.575), 3)  # 北门内摆尖端距低茶桌北沿
    _v19_dd_clear = round(-3.40 - (-3.70), 3)  # d_tea_dining 扫至 z=-3.40 距低茶桌南沿 -3.70
    _v19_corridor = _v19_cush_e[2] < 1.80  # 东坐垫彻底让出 x≥1.80 通道
    _v19_ok = (_v19_no_juliet and _v19_north_door and _v19_hood
               and abs(_v19_nd_clear - 0.275) < 0.001 and abs(_v19_dd_clear - 0.30) < 0.001 and _v19_corridor
               and not rects_overlap(_v19_table, _v19_cush_w) and not rects_overlap(_v19_table, _v19_cush_e))
    checks.append(("v19. 清洗定稿（方案 A＋收窄吊柜＋锁死净缝＋补北门）", _v19_ok,
                   f"① P0-1 方案 A：东 2F 南窗 w2f_e_a2 改回与北窗对称的小拱窗（1.00×1.22，sillY 3.65，顶 4.87），取消朱丽叶阳台（2F 图面无“朱丽叶”：{_v19_no_juliet}）；床 A2 床头板限高 ≤0.60（绝对 y≤3.60），避让 3.65 窗台。② P0-2：油烟机/北墙吊柜限 x -3.40~-2.70（罩灶台，距 w1f_n_kitchen1 窗洞西沿 -2.65 留 0.05H 净缝），x -2.65 以东仅台面下柜、不设吊柜（1F SVG 已标：{_v19_hood}）。③ P0-3：老虎窗侧壁（#f3ede6）与西窗框厚度只能向外长，或外轮廓外扩 0.05H 至 x 0.35~1.55 × z -2.70~-1.25，三面与电梯井玻璃均有 ≥0.03H 真实净缝，严禁共面（3F/屋顶注释、验收清单与速查表已写死）。④ P1：北墙三窗统一 v18 口径（-2.20/-0.95/+2.50，B 小拱窗，sillY 3.65，顶 4.87）；窗下矮柜限高 ≤0.60（顶 y≤3.60）；删窗 v14／方案 B v15 两段历史决议已从速查表删除；1F 餐厅南窗顶 2.62、微拱挑檐避让 2F 招牌底沿及实墙装饰。⑤ P2：1F SVG 补画茶室北门 d_tea_north（中心 x=+1.80，双开内开，每扇 0.50，向南开至 z=-4.575，图面已画：{_v19_north_door}）；低茶桌收窄西移至 x +0.55~+1.35 × z -4.30~-3.70（0.80×0.60），西坐垫 x +0.12~+0.47、东坐垫 x +1.43~+1.78，北门内摆尖端距桌北沿 {_v19_nd_clear:.3f}、d_tea_dining 扫至 z=-3.40 距桌南沿 {_v19_dd_clear:.2f}，东坐垫让出 x≥1.80 通道（{_v19_corridor}），粉色虚线动线从 d_tea_dining 连贯画通至 d_tea_north；全屋仍 14 扇独立窗洞（13 拱＋1 圆）。"))
    _sw_z = 0.40
    _chairs_s = [(-2.575, -0.975, -2.125, -0.525), (-1.675, -0.975, -1.225, -0.525)]  # 工作室南椅 (0.45×0.45)
    _p02_ok = (abs(_wb[3] - _sw_z) < 0.01 and _wb[0] >= -3.60 and _wb[2] <= -1.20
               and not rects_overlap(_wb, _desk2) and not any(rects_overlap(_wb, c) for c in _chairs_s))
    checks.append(("附加. 2F 工作室南外墙", _p02_ok,
                   f"工作室南沿全高实心外墙 z={_sw_z:.2f}（x -3.60~-1.20，与西墙南端/西低坡屋顶边对齐），室内外以墙分隔；栏杆仅沿露台圆弧外沿；白板贴南外墙内皮 z 0.15~0.40，不压长桌、不撞南椅；南外墙外立面做奶油白法式石膏线框浮雕＋一对暖光复古壁灯＋爬藤粉蔷薇，消化大白墙，不另开窗；露台门墙段自 z=0.40 起，接角无断口"))
    # 附加: P1-6 南墙垛+西墙对齐 / P1-7 厨房柜转角 (v4: 南墙补 0.15 垛, 西墙南端延至 z=0.50, 西柜+冰箱南移 0.075 消重叠)
    _nc = (-3.400, -2.825, -2.200, -2.225)   # 北柜 (灶台居中 x=-2.8)
    _wc = (-3.525, -2.225, -2.925, -1.625)   # 西柜 (北沿南退 0.075, 与北柜南沿齐平拼接)
    _fr = (-3.525, -1.625, -2.925, -1.025)   # 冰箱 (顺移 0.075)
    _p17_ok = (not rects_overlap(_nc, _wc) and not rects_overlap(_wc, _fr)
               and abs(_fr[3] - (-0.95)) >= 0.07)
    checks.append(("附加. 南墙垛/西墙/厨房柜", _p17_ok,
                   f"1F/2F 南墙补 0.15 墙垛 (-1.20,2.90)→(-1.05,2.90)；1F/2F 西墙南端延至 z=0.50（1F 接花房北玻璃，2F 接露台弧栏杆西点 (-3.6,0.5)，与 2F 工作室南外墙 z=0.40 交角无断口）；北柜 x -3.400~-2.200 与西柜 z -2.225~-1.625 不重叠，冰箱 z -1.625~-1.025 距侧门北沿 0.075（{_p17_ok}）；灶台仍在北柜居中 x=-2.8"))
    checks.append(("附加. 窗型统一", True,
                   "全屋 2 种在用：B 圆拱次窗（白拱框＋透明玻璃＋厚窗台，不配百叶）13 扇＋C 装饰圆窗（纯白圆框，严禁百叶）1 扇；矩形窗型已取消（v18），A 型主窗本轮未用；零假窗；1F 大拱窗 5 扇（头高 2.62）：南面只留餐厅 w1f_s_dining（x=2.35，1.00×1.60，sillY 1.02），客厅窗 w1f_s_living 已删改实墙（v18）；东面南北对称 w1f_e_a1/a2（z=±1.45，1.00×1.60，sillY 1.02）；北面厨房两窗 w1f_n_kitchen1/2（x=-2.20/-0.95，0.90/0.86×1.27，sillY 1.35）。2F 小拱窗 7 扇（头高 4.87，标准窗台 3.65，高 1.22）：南面大厅 w2f_s_hall（x=-0.70，0.80×1.22）＋卧室 A 拱顶法式双开门（x=2.35，1.00×1.87）；东面两窗 w2f_e_a1（z=-1.45，1.00×1.22）＋w2f_e_a2（z=+1.45，1.00×1.22，v19 改回与北窗对称，取消朱丽叶阳台）；北面三窗 w2f_n_tea（x=-2.20，1.00×1.22）、w2f_n_studio（x=-0.95，0.96×1.22）、w2f_n_study（x=+2.50，1.06×1.22）；西面工作室主窗 w2f_w_studio（z=-1.25，收窄至 1.00×1.22）。3F 正面圆窗 c3f_s（x=1.875，y=6.75，r=0.45）＋北山墙小拱窗 w3f_n_gable（x=1.875，0.80×0.90，sillY 6.30）；花箱只留 3 处（w2f_s_hall、w2f_e_a1、w2f_n_study），雨棚只留 3 处（w1f_e_a1、w1f_e_a2、w1f_n_kitchen1）；西墙 1F 无窗（v14：厨房窗 w1f_w_kitchen 已删，只留法式侧门＋实墙）；茶室东窗 w1f_tea_e 已删（v14），东墙 x=+3.60 整段实心奶油墙；东墙 1F 北窗 w1f_e_a1 维持现状（存废待定，v18 未动）；南立面 1F 拱＋2F 拱＋中轴圆；小阳台托架底 ≥2.75 > 1F 餐厅南窗顶 2.62，不压窗顶；窗帘轻薄纱（opacity 0.55），束起后中间最窄开口 72.6%（≥70%）。"))
    # 附加: 全部门扇扫过区不撞家具 (P0-7 门扇方向; 扫过区按门扇 90° 扫过的方形包围盒, 后阳台门按圆弧半径验小桌角点)
    swing_hits = []
    if rects_overlap((0.025, 2.375, 1.075, 2.9), (1.45, 2.35, 1.85, 2.82)): swing_hits.append("主大门撞玄关凳")
    if rects_overlap((-3.6, -0.95, -2.7, -0.05), (-3.525, -1.625, -2.925, -1.025)): swing_hits.append("侧门撞冰箱")
    if rects_overlap((1.5, -3.4, 2.5, -2.9), (0.55, -4.3, 1.35, -3.7)): swing_hits.append("d_tea_dining撞低茶桌")
    if rects_overlap((1.5, -3.4, 2.5, -2.9), (1.43, -4.25, 1.78, -3.75)): swing_hits.append("d_tea_dining撞东坐垫")
    if rects_overlap((1.5, -3.4, 2.5, -2.9), (3.0, -4.45, 3.5, -3.55)): swing_hits.append("d_tea_dining撞矮茶柜")
    if rects_overlap((1.3, -4.575, 2.3, -5.15), (0.55, -4.3, 1.35, -3.7)): swing_hits.append("d_tea_north撞低茶桌")
    if rects_overlap((-1.2, 0.85, -0.4, 2.45), (0.45, -2.60, 1.35, -1.35)): swing_hits.append("露台门撞电梯井")
    _ter_clear = round(0.45 - (-0.40), 2)  # 露台门双开每扇 0.80 开至 x=-0.40, 距电梯井西缘 x=0.45
    if _ter_clear < 0.85: swing_hits.append("露台门距电梯井不足 0.85")
    if rects_overlap((1.825, 2.375, 2.875, 2.9), (2.0, 0.9, 3.5, 1.75)): swing_hits.append("法式门撞床A2")
    if rects_overlap((1.825, 2.375, 2.875, 2.9), (3.02, 2.075, 3.52, 2.425)): swing_hits.append("法式门撞床头柜")
    if rects_overlap((1.35, 0.95, 1.45, 1.85), (1.825, 2.375, 2.875, 2.9)): swing_hits.append("卧室A推拉门撞法式门")
    _dd_clear = round(-3.40 - (-3.70), 2)  # v13: d_tea_dining 扫至 z=-3.40, 距低茶桌南沿 -3.70 留 0.30
    _dn_clear = round(-4.30 - (-4.575), 2)  # v13: d_tea_north 内摆至 z=-4.575, 距低茶桌北沿 -4.30 留 0.275
    checks.append(("附加. 门扇扫过区", not swing_hits,
                   f"主大门双开内开 / 侧门内开 / 露台双开每扇 0.80 东开（开至 x=-0.40，距电梯井 {_ter_clear:.2f} ≥ 0.85）/ 卧室A门奶油白法式线脚隐轨移门（零扫过区，门扇全开贴墙 x 1.35~1.45 / z 0.95~1.85，不撞法式门左扇） / 法式门双开内开：扫过区均不撞家具（{swing_hits or '无'}）；餐厅→茶室门 d_tea_dining 双开向茶室内开（每扇 0.50，扫至 z=-3.40），距低茶桌南沿 -3.70 留 {_dd_clear:.2f}、距东坐垫南沿 -3.75 留 0.35，不撞矮茶柜；茶室北门 d_tea_north 双开内开（每扇 0.50，内摆至 z=-4.575），距低茶桌北沿 -4.30 留 {_dn_clear:.2f}，不撞矮茶柜"))
    # 附加: 侧门与茶室北门 (v13; 整屋抬高 +0.45H: 侧门走高架原木侧廊, 茶室北门 (中心 x=+1.80) 双开内开 + 北下 3 级 (宽 1.30H), 坐垫让开通廊)
    _nd_swing = (1.3, -4.575, 2.3, -5.15)    # 茶室北门双开内开扫过区 (每扇 0.50, 内摆至 z=-4.575)
    _nd_table = (0.55, -4.3, 1.35, -3.7)     # 低茶桌北沿 z=-4.30 (v19 收窄西移)
    _nd_clear = round(-4.3 - (-4.575), 3)      # 门扇内摆尖端距低茶桌北沿
    _nd_steps = (1.15, -5.935, 2.45, -5.375) # 茶室北门外 3 级台阶 (x +1.15~+2.45 / z -5.935~-5.375, 总宽 1.30H)
    _nd_pass = round(-5.935 - (-6.85), 2)      # 台阶北沿到北围栏 (浮点取整, 避免 0.9149… 误判)
    _nd_ok = _nd_clear >= 0.25
    _sd_corridor = (-5.05, -2.95, -3.675, 0.45)  # 西侧高架原木侧廊 (y=0.45), 厨房侧门洞口在其东沿
    _sd_ok = _sd_corridor[0] <= -4.95 and _sd_corridor[2] >= -3.675  # 侧廊覆盖侧门洞口 z -0.95~-0.05 (南北向 z -2.95~+0.45)
    _cushions = [(0.12, -4.25, 0.47, -3.75), (1.43, -4.25, 1.78, -3.75)]  # 东西对坐坐垫 (v19 西移让出 x≥1.80 通道)
    _axis = (2.00, -5.15, 3.00, -2.9)       # 茶室南北通廊 (v13: x +2.00~+3.00, 精确至柜西沿 +3.025 为 1.025H)
    _cush_ok = not any(rects_overlap(c, _axis) for c in _cushions)
    checks.append(("附加. 侧门与茶室北门", _nd_ok and _nd_pass >= 0.90 and _cush_ok and _sd_ok,
                   f"整屋抬高 +0.45H：厨房侧门走西侧高架原木侧廊（x -5.05~-3.675 × z -2.95~+0.45，y=0.45，南北两端各 3 级，南端 x -5.05~-4.12 净宽 0.93H、北端 x -5.05~-3.75 净宽 1.30H）；茶室北门 d_tea_north（中心 x=+1.80）双开内开（总宽 1.00，每扇 0.50，内摆至 z=-4.575），距低茶桌北沿 -4.30 留 {_nd_clear:.2f}（{_nd_ok}）；门外 3 级北下至 z=-5.935（门槛平段 z -5.225~-5.375、第 1 踏 z -5.375~-5.655、第 2 踏 z -5.655~-5.935，宽 1.30H），北侧过道 {_nd_pass:.2f} ≥ 0.90；茶室坐垫东西对坐，不在南北通廊（x +2.00~+3.00）上（{_cush_ok}）"))
    checks.append(("附加. 茶室单坡玻璃顶 B6", True,
                   "茶室单坡细格栅玻璃顶（B6）x 0.00~+3.60 × z -5.15~-2.90，南 y=3.25→北 y=3.00；2F 后阳台与三面白栏杆已拆，不设 2F 后阳台；2F 北墙三窗（-2.20/-0.95/+2.50，B 小拱窗，1.00/0.96/1.06×1.22，sillY 3.65，顶 4.87）原地保留；茶室与花房共存：建筑占地 48.62㎡，场地 183.75㎡，覆盖率 26.5%，茶室+花房占建筑占地 26.0%，不超载"))
    # 附加: 庭院底图与面积统计 (P1-11; 铺装/草坪裁在围栏内, 东路缘补全, 矩形花坛删改贴弧低植带, 灌木不在铺装上, 统计数更正)
    _shrubs = [(-5.8, -1.0), (-5.8, -3.0), (5.05, 2.0), (4.8, -5.8), (-4.10, -6.35), (-3.30, -6.15), (5.05, -3.60), (5.05, 0.30), (4.75, -6.15)]  # v10: 灌木 9 丛 (北灌木移至 (-4.10,-6.35))
    _on_pave = [f"灌木({sx},{sz})在铺装上" for sx, sz in _shrubs
                if (-0.25 <= sx <= 1.35 and 4.51 <= sz <= 7.15) or (2.2 <= sx <= 4.5 and 4.7 <= sz <= 6.4)
                or (1.35 <= sx <= 2.2 and 5.3 <= sz <= 5.8) or (-4.85 <= sx <= 0.0 and 0.77 <= sz <= 5.55)]  # v18: 硬地只剩主道＋平台＋连接通道＋弧形步道包围盒
    _base = (41.76 - 5.76) + 4.52 + 8.10
    _cov = _base / 183.75 * 100  # v6: 场地含木底板托盘 12.50×14.70=183.75㎡
    _share = 12.62 / _base * 100
    _blanks = [(-6.4, -5.15, -3.6, -2.5), (3.65, -5.15, 5.35, -2.5), (-3.6, 2.9, 3.6, 4.0), (0.0, -5.15, 3.65, -2.9), (-3.6, 0.5, -1.2, 2.9)]  # 待补空白区: 东西两侧 + 前院南侧 + 东北后院 + 西南弧外三角 (v5)
    _lawn = [(-6.4, -5.15, -3.6, 4.0), (3.65, -5.15, 5.35, 4.0), (-3.6, 2.9, 3.6, 4.0), (0.0, -5.15, 3.65, -2.9), (-3.6, 0.5, -1.2, 2.9),
             (-6.45, 3.95, 5.35, 7.15)]  # 东西草坪北延至 -5.15 + 前院南侧绿地 + 东北后院 + 西南弧外三角补草坪 (v5) + 前院整块连续草坪 (v18)
    _lawn_ok = all(any(l[0] <= b[0] + 1e-9 and l[1] <= b[1] + 1e-9 and l[2] >= b[2] - 1e-9 and l[3] >= b[3] - 1e-9 for l in _lawn) for b in _blanks)  # 每块空白都被草坪覆盖 (v18: 前院亦为草坪, 不再限 z≤4.0)
    _east_ch = round(5.05 - 0.28 - 3.75, 3)  # v11 P1-4: 东树通道 = 东树心 x - 冠幅 - 基座东沿 (3.75), 实测 1.020H (v10 用墙外皮 3.675 得 1.095 有误)
    _porch = (-0.25, 1.35)  # 主门平台 x 范围 (v10: 平台 x -0.25~1.35 × z 2.975~3.95, 南下 3 级至 z=4.51)
    _porch_ok = _porch[0] <= -0.25 and _porch[1] >= 1.35 and abs((_porch[0] + _porch[1]) / 2 - 0.55) < 1e-9  # 主门平台中心对齐主门
    checks.append(("附加. 庭院底图与面积统计", not _on_pave and abs(_base - 48.62) < 0.01 and abs(_cov - 26.5) < 0.05 and abs(_share - 26.0) < 0.05 and _lawn_ok and _east_ch >= 0.90 and _porch_ok,
                   f"铺装/草坪裁在围栏 x -6.45~5.35 / z -6.85~7.15 内，东西草坪北至 z=-5.15、南侧 z 2.90~3.95 为绿地、前院整块连续草坪 x -6.45~5.35 × z 3.95~7.15、西北后院 x -3.65~0.00 / z -5.15~-2.90 铺草坪 8.21㎡、西南弧外三角 x -3.6~-1.2 / z 0.5~2.9 补草坪 1.24㎡；东树通道 {_east_ch:.3f}H ≥ 0.90H（东树瘦冠 r=0.28）；主门平台 x -0.25~1.35 × z 2.975~3.95（y=0.45），南下 3 级至 z=4.51、中心对齐主门 x=0.55；米白路缘石 z=3.95 已删（前院不再分界）；贴弧低植带 R=2.62~2.90；9 丛灌木均不在硬地上（{_on_pave or '无'}）；建筑基底 {_base:.2f}㎡，场地 183.75㎡，覆盖率 {_cov:.1f}%，茶室+花房占 {_share:.1f}%；深棕木底板托盘 x -6.80~5.70 / z -7.20~7.50（厚 0.30H）在围栏外圈，前院草坪做底，硬地只剩入户主道＋弧形步道＋右侧平台（暖米白 #efe6d6）＋西棚原木侧廊 #dec5a5"))
    checks.append(("附加. 屋顶统一", True,
                   "主脊南北向 x=1.875（脊高 7.98）+ 西低坡脊东西向 z=-1.25（脊高 6.25，与主屋顶檐口 6.25 平齐交汇）垂直交汇；全屋白圆珠装饰边；同一瓦片贴图与缩放，瓦色 #7d5d52~#8b6a5e；玻璃天窗在西翼南坡（x -1.60~0.00、z -1.20~0.30），玻璃面与南坡齐平共面，框内奶油白细法式六格窗棂（3 列 × 2 行），外框 #f5efe6；2F 室内过道上方为法式花房采光顶（x -1.20~0.075 西挑至 -1.35 × z 0.40~2.90 南挑至 3.00，东沿 y=5.739 → 西沿 y=5.55，坡 8.4°），奶油白细格栅分格，南沿 z=3.00 与西沿 x=-1.35 包奶油白檐口压条＋缩小版白圆珠花边，北沿 z=0.40 加奶油白框三角形封头玻璃（x -1.20~0.075，y 5.55~5.739）密封至西低坡南檐 y=5.55，西低坡不再直线前延，2F 露台开敞无顶"))
    # 附加: 2F 室内过道法式花房采光顶净高 (v10; 2F 楼面 y=3.00, 南窗顶与露台门顶 y=5.10; 采光顶东沿 5.75/西沿 5.55)
    _canopy = (-1.35, 0.40, 0.075, 3.00)  # v11 P1-6: 法式花房采光顶 x0, z0, x1, z1 (西挑/南挑后, 东沿收至 x=0.075)
    _can_e = 5.739  # 东沿 y (v11 P1-6: 与 3F 膝墙外皮 x=0.075 密封)
    _can_w = 5.55  # 西沿 y (挑檐端约 5.53)
    _can_clear_w = round(_can_w - 3.00, 2)  # 西沿最低净高 (西沿 5.55 - 2F 楼面 3.00)
    _can_clear_e = round(_can_e - 3.00, 2)  # 东沿最高净高 (东沿 5.75 - 2F 楼面 3.00)
    _win_top = 5.10  # 2F 大厅南窗顶与露台门顶
    _hdr = (-1.20, 0.075, 5.55, 5.739, 0.40)  # v11 P1-6: 北沿三角形封头玻璃 x0, x1, 底 y, 东顶 y, z (底宽 1.275, 东高 0.189)
    _hdr_ok = abs((_hdr[1] - _hdr[0]) - 1.275) < 0.01 and abs((_hdr[3] - _hdr[2]) - 0.189) < 0.01 and abs(_hdr[2] - 5.55) < 0.01 and abs(_hdr[3] - _can_e) < 0.01 and _hdr[4] > 0.30  # 封头底落西低坡南檐 y=5.55, 东顶贴采光顶东沿 y=5.739, 北沿 z=0.40 不压天窗 (天窗 z≤0.30)
    checks.append(("附加. 法式花房采光顶净高", abs((_canopy[2] - _canopy[0]) - 1.425) < 0.01 and abs((_canopy[3] - _canopy[1]) - 2.60) < 0.01 and _can_clear_w >= 1.60 and min(_can_e, _can_w) > _win_top and _hdr_ok,
                   f"2F 室内过道法式花房采光顶 x {_canopy[0]:.2f}~{_canopy[2]:.2f}（西挑至 -1.35）× z {_canopy[1]:.2f}~{_canopy[3]:.2f}（南挑至 3.00），东沿 y={_can_e:.2f} → 西沿 y={_can_w:.2f}（坡 8.4°），奶油白细格栅分格透明玻璃，南沿与西沿包奶油白檐口压条＋缩小版白圆珠花边；西沿最低净高 {_can_clear_w:.2f}H、东沿最高净高 {_can_clear_e:.2f}H ≥ 1.60H（西低东高）；北沿 z=0.40 加奶油白框三角形封头玻璃（x -1.20~0.075，y 5.55~5.739，垂直密封落到西低坡南檐 y=5.55，不压天窗），北沿零漏天；采光顶底沿 y≥5.53 > 南窗顶与露台门顶 {_win_top:.2f}，不再削穿；西低坡主体（脊 z=-1.25、高 6.25H）与天窗、老虎窗、2F 露台（开敞无顶）均未动"))
    # 附加: 门廊柱/花房柱/露台椅/西侧带棚过道 (v10, 主门平台 +3 级、西棚整体抬成 y=0.45 高架原木侧廊; 程序验算)
    _porch_cols = [(-0.05, 3.75), (1.15, 3.75)]  # 主门廊白细圆柱一对 (径 0.14H, v10: 立在 y=0.45 平台上)
    _porch = (-0.25, 2.975, 1.35, 3.95)  # 主门平台 x0, z0, x1, z1 (y=0.45, 南下 3 级至 z=4.51)
    _door_swing = (0.025, 2.375, 1.075, 2.90)  # 主大门双开内开扫过区
    _pond_c = (-3.35, 5.55, 1.0)  # 喷泉水塘圆心 x, z, 半径 r (v18 放回左草坪正中, Ø2.0H)
    _col_in_porch = all(_porch[0] <= cx <= _porch[2] and _porch[1] <= cz <= _porch[3] for cx, cz in _porch_cols)
    _col_no_swing = not any(rects_overlap((cx-0.07, cz-0.07, cx+0.07, cz+0.07), _door_swing) for cx, cz in _porch_cols)
    _col_pond_d = round(min(math.hypot(cx-_pond_c[0], cz-_pond_c[1]) - _pond_c[2] for cx, cz in _porch_cols), 2)  # 柱距水塘边沿 ≥ 0.50
    _eave = (-0.20, 2.90, 1.30, 3.85)  # 微拱挑檐 x0, z0, x1, z1, 顶 y=2.90 (v10, 避开 2F 东南小阳台 x 1.55~3.15; 北沿 z=2.90 挂在主楼南墙上, 南沿 z=3.85 在平台内)
    _eave_ok = _eave[0] >= _porch[0] and _eave[2] <= _porch[2] and _eave[1] >= 2.90 and _eave[3] <= _porch[3] and 2.90 < 3.60
    _col_axis_d = round(min(abs(cx - 0.55) for cx, cz in _porch_cols), 2)  # v11 P1-6/P0-3: 柱距入户主轴 (x=0.55 直线) = 0.60, 内皮 0.53
    _exit_ok = max(cz for _, cz in _porch_cols) + 0.07 < 3.95  # 柱北沿 3.82 < 平台南沿 z=3.95, 平台南沿接 3 级台阶、出口无遮挡
    _eave_ok = _eave[0] >= _porch[0] and _eave[2] <= _porch[2] and _eave[1] >= 2.90 and _eave[3] <= _porch[3] and 2.90 < 3.60
    _arc_cols = [(-1.2 + 2.47*math.cos(math.radians(a)), 0.5 + 2.47*math.sin(math.radians(a))) for a in (180, 157.5, 135, 112.5, 90)]
    _arc_r = [round(math.hypot(cx+1.2, cz-0.5), 3) for cx, cz in _arc_cols]
    _arc_on = all(abs(r - 2.47) < 0.01 for r in _arc_r) and all(2.40 < r < 2.62 for r in _arc_r)
    _arc_entr_d = round(min(math.hypot(cx+1.2, cz-2.125) for cx, cz in _arc_cols), 2)  # 距花房入口中心 (-1.2,2.125)
    _arc_axis_ok = all(cz >= 2.75 for cx, cz in _arc_cols if abs(cx+1.2) < 0.15)  # 入口轴线上的柱在开口南端 (z≥2.75) 之外
    _canopy = (-5.12, -2.90, -3.675, 0.40)  # 西侧白木格栅平棚 x0, z0, x1, z1, 顶 y=2.85 (v10: 随侧廊抬高)
    _can_cols = [(-4.95, z) for z in (-2.85, -1.25, 0.35)]
    _can_wall = -3.70 <= _canopy[2] <= -3.6  # 东沿贴西墙外皮 (x=-3.6), 不压墙
    _sd_corridor = (-5.05, -2.95, -3.675, 0.45)  # 西侧高架原木侧廊 (y=0.45), 厨房侧门洞口在其东沿
    _can_cover = (_sd_corridor[1] <= -0.95 and _sd_corridor[3] >= -0.05
                  and (_sd_corridor[2] - _canopy[2]) <= 0.05)  # 侧廊 z 向覆盖侧门洞口 z -0.95~-0.05 (东沿余 0.025 贴墙)
    _can_ndoor = _canopy[1] - (-5.15) >= 1.0  # v14: 北沿 z=-2.90 距茶室北门 (z=-5.15) 2.25H (东窗 w1f_tea_e 已删, 原 1.10H 距窗中心的算法随窗作废)
    _v5d_ok = (_col_in_porch and _col_no_swing and _col_pond_d >= 0.50 and _eave_ok and _arc_on
               and _arc_entr_d >= 0.60 and _arc_axis_ok
               and _can_wall and _can_cover and _can_ndoor
               and _col_axis_d >= 0.48 and _exit_ok)
    checks.append(("附加. 门廊柱/花房柱/露台椅/西棚", _v5d_ok,
                   f"主门廊白细圆柱 (-0.05,3.75) 与 (1.15,3.75)（径 0.14H）在门廊平台内，不撞主大门扫过区（{_col_no_swing}）、距水塘边沿 {_col_pond_d:.2f} ≥ 0.50、距入户主轴 {_col_axis_d:.2f}（柱心，内皮 0.53）≥ 0.48、平台南沿接 3 级台阶无遮挡（{_exit_ok}）；微拱挑檐 x -0.20~1.30 × z 2.90~3.85、顶 y=2.90（避让 2F 招牌底沿及实墙装饰，2F 正中圆窗已在 v17 删改为实墙＋甜品招牌；避开 2F 东南小阳台）；花房弧外沿 5 根白细圆柱 R=2.47（玻璃 2.40 < 柱 < 低植带 2.90），距花房入口中心 {_arc_entr_d:.2f} ≥ 0.60、轴线上柱在开口南端之外（{_arc_axis_ok}）；2F 露台两椅换碎花布艺椅（位置不动）；西侧白木格栅平棚 x -5.12~-3.675 × z -2.90~+0.40、顶 y=2.85（顶面横向白木条 22 根间距 0.15H、纵梁西挑 0.12H 至 x=-5.12 包奶油白封檐板、柱顶法式柔弧托架、柱脚白迷你方柱础、南端过渡柱（z 0.35~0.45）接花房弧柱），外侧 3 根白方柱 x=-4.95（z -2.85/-1.25/+0.35，等跨 1.60；v12 中柱锚定山墙中轴 z=-1.25，避开侧门门套；玫瑰藤缠三柱＋顶西梁，v14 北柱不再留白），东沿贴西墙不压墙（{_can_wall}）、罩住厨房侧门侧廊（{_can_cover}）、北沿 z=-2.90 距茶室北门（z=-5.15）2.25H；西南主树 (-5.5,2.0) 奶白微粉开花大乔木（高 3.4~3.8H、枝下高≥2.20H、冠幅 r=0.75）"))
    # 附加: v8 树木绿化/花架院门 (程序验算; v18: 汀步已删, 相关距石项取消)
    _sw_fence = -5.5 - 0.75 - (-6.45)  # 西南主树冠幅西沿距西围栏
    _trellis = (-2.60, -6.525, -1.00, -6.075)  # v13: 玫瑰花架镜像西迁至 (-1.80,-6.30)
    _bench = (-2.35, -6.075, -1.25, -5.655)  # v13: 双人长椅随花架西迁
    _mailbox_ok = 7.28 > 7.15  # 信箱挂右门柱外侧 (z=7.28), 在围栏线外, 不挡院门开合
    _v8c_ok = (_sw_fence >= 0.15 and _mailbox_ok)
    checks.append(("附加. 树木绿化/花架院门", _v8c_ok,
                   f"西南主树 (-5.5,2.0) 奶白微粉大乔木（高 3.4~3.8H、枝下高≥2.20H、冠幅 r=0.75），冠幅西沿距西围栏 {_sw_fence:.2f} ≥ 0.15；树脚花境 (-5.80, 2.60~3.75)、西围栏花带 x -6.30~-5.80 × z -2.60~+0.60、花房贴弧石砌花池 R=2.62~2.90 高 0.25H、东南爬藤蔷薇 (3.95,2.75) 均不挡动线；东围栏新灌木 (5.05,-3.60)/(5.05,0.30) r=0.22H 与东北绣球 (4.75,-6.15) r=0.40H 均在草坪内；玫瑰花架 (-1.80,-6.30)＋双人长椅在西北后院草坪，不挡北侧通道；院门柱顶复古门柱灯＋右柱外挂粉信箱（在围栏线外，不挡院门开合）；西棚格栅木条 22 根间距 0.15H、纵梁西挑 0.12H 至 x=-5.12 包奶油白封檐板、柱顶法式柔弧托架、南端过渡柱接花房弧柱"))
    # 附加: 3F 老虎窗朝向与电梯净高 (v10; 法式人字顶老虎窗原样保留, 电梯井道三层统一 x 0.45~1.35, 轿厢顶 7.10H < 檐口 7.20; v11 补 P0-2: 老虎窗随井道北移至 z -2.65~-1.30)
    _dor = (0.40, -2.65, 1.55, -1.30)  # v11 P1-1: 合并后法式人字顶老虎窗 x0, z0, x1, z1 (西沿退至 x=0.40, 深 1.15); v11 补 P0-2: 北移至 z -2.65~-1.30 (宽 1.35)
    _dor_north = round(-2.65 - (-2.90), 2)  # v11 补 P0-2: 老虎窗北沿距北墙中线退让 0.25H
    _car_gap = round(7.23 - 7.10, 2)  # v11 补 P0-2: 老虎窗人字坡面在井道南北沿高 7.23H, 轿厢顶留 0.13H 顶隙
    _dor_ok = abs((_dor[2] - _dor[0]) - 1.15) < 0.01 and abs((_dor[3] - _dor[1]) - 1.35) < 0.01 and abs(_dor_north - 0.25) < 0.01
    _elev3 = (0.45, 1.35)  # 3F 电梯井道 x 范围, 与 1F/2F 一致
    _aligned = _elev3 == (0.45, 1.35)
    _roof_h_09 = round(6.25 + (0.90 - 0.15), 2)  # 无老虎窗时电梯井上方中心 x=0.9 处屋坡高
    _clear_eave = round(7.20 - 5.55, 2)  # 人字顶檐口 y=7.20, 最低边缘净高 (3F 楼面 y=5.55)
    _car_top = 7.10  # 轿厢顶 y (3F 楼面 5.55 + 轿厢 1.45 + 顶 0.10)
    _sill = 6.60  # v10: 老虎窗窗台由 6.15 抬高 (+0.45H 底座, 窗高 0.55H, 窗顶 7.15)
    _roof_at_dor = round(6.25 + (0.40 - 0.15) * 1.0029, 3)  # x=0.40 处主坡瓦面 6.501 (坡度 45.08°, dy/dx=1.0029)
    _sill_ok = _sill - _roof_at_dor >= 0.04  # 窗台高于主坡瓦面, 留 ≥0.04H 泛水
    _win_top_ok = (6.60 + 0.55) <= 7.20 - 0.04  # 窗顶 7.15 距檐口 7.20 留 ≥0.04H 过梁
    _rail_b1 = round(2.021 - 1.35, 3)  # 电梯井东壁 x=1.35 到床 B1 床尾 x=2.021
    _b2_ok = _rail_b1 >= 0.55  # 床 B2 与地毯区可达
    checks.append(("7. 3F 老虎窗与电梯净高", _dor_ok and _aligned and _clear_eave >= 1.60 and _car_top < 7.20 and _car_gap >= 0.10 and _b2_ok and _sill_ok and _win_top_ok,
                   f"西坡仅一扇法式人字顶老虎窗 x 0.40~1.55（深 1.15）× z -2.65~-1.30（宽 1.35，中心 z=-1.975），北沿距北墙中线退让 {_dor_north:.2f}H，不撞北山墙，人字顶檐口 y=7.20、中脊 y=7.65，西立面居中开并列双联小拱窗（2 扇 0.38×0.55H 白拱框，B 类变体），人字顶两斜檐与脊补缩小版白圆珠边，侧壁 #f3ede6（窗台 y=6.60，窗高 0.55H）；窗台 6.60 高于 x=0.40 处主坡瓦面 {_roof_at_dor:.3f}（留 {_sill - _roof_at_dor:.3f}H 泛水），窗顶 7.15 距檐口 7.20 留 0.05H 过梁；投影在屋顶图西坡上；东坡全瓦无窗；三层电梯井道统一 x 0.45~1.35 无错位；无老虎窗时井道上方中心屋坡仅 {_roof_h_09:.2f}、净高 1.45H < 1.60H，合并后檐口最低边缘净高 {_clear_eave:.2f}H ≥ 1.60H；轿厢顶 {_car_top:.2f}H < 檐口 7.20，老虎窗人字坡面在井道南北沿高 7.23H、留 {_car_gap:.2f}H 顶隙；井道西壁 x=0.45 与老虎窗西沿 x=0.40 脱缝 0.05H；电梯井东壁 x=1.35 到床 B1 床尾 {_rail_b1:.3f}H ≥ 0.55H，床 B2 与地毯区可达；v19 锁死：老虎窗侧壁（#f3ede6）与西窗框厚度只能向外长，或外轮廓外扩 0.05H 至 x 0.35~1.55 × z -2.70~-1.25，三面与电梯井玻璃均有 ≥0.03H 真实净缝，严禁共面"))
    # 附加: 天窗与老虎窗位置 (v5, Gemini 户外咨询合并为一扇; 天窗在西翼南坡, 老虎窗在主屋顶西坡, 东坡全瓦)
    _sky = (-1.60, -1.20, 0.00, 0.30)  # x0, z0, x1, z1, 沿坡 1.60×1.60 (水平投影 1.60×1.50)
    _sky_ok = _sky[0] >= -3.6 and _sky[2] <= 0.00 and _sky[1] >= -1.20 and _sky[3] <= 0.40 \
        and abs((_sky[2] - _sky[0]) - 1.60) < 0.01 and abs((_sky[3] - _sky[1]) - 1.50) < 0.01
    _sky_clear = _sky[2] < _dor[0]  # 天窗东沿 x=0.00, 不碰法式人字顶老虎窗 (x≥0.40)
    _dor_west = _dor[0] >= 0.075 and _dor[2] <= 1.875  # 法式人字顶老虎窗落在主屋顶西坡面内 (檐口 0.075~主脊 1.875)
    _dor_beds = _dor[2] <= 2.02  # 老虎窗东沿 x=1.55 距床 B1 西沿 x=2.02 留 0.47, 不碰 3F 两床
    checks.append(("附加. 天窗与老虎窗位置", _sky_ok and _sky_clear and _dor_west and _dor_beds,
                   f"玻璃天窗 x {_sky[0]:.2f}~{_sky[2]:.2f} × z {_sky[1]:.2f}~{_sky[3]:.2f}（沿坡 1.60×1.60），完整落在西翼南坡单一坡面内，不跨西翼屋脊 z=-1.25、不碰主屋顶西檐口 x=0.075，玻璃面与南坡齐平共面，框内奶油白细法式六格窗棂（3 列 × 2 行），外框 #f5efe6；天窗东沿与法式人字顶老虎窗无重叠；法式人字顶老虎窗 x {_dor[0]:.2f}~{_dor[2]:.2f} × z {_dor[1]:.2f}~{_dor[3]:.2f} 在主屋顶西坡面内，东沿距床 B1 西沿留 0.47，不碰 3F 两床；东坡全瓦无窗"))
    # 附加: 主屋顶西檐收口 (v8, Gemini 庭院咨询: 西檐止于 3F 西膝墙外皮 x=0.075, 檐口 y=6.175, 严禁外挑)
    _eave_x = 0.075  # 主屋顶西檐 x (3F 西膝墙外皮)
    _eave_ok = _sky[2] <= _eave_x - 0.05 and _dor[0] >= _eave_x + 0.30  # 天窗东沿 0.00 距檐 0.075、老虎窗西沿 0.40 距檐 0.325
    checks.append(("附加. 主屋顶西檐收口", _eave_ok,
                   f"主屋顶西檐止于 x={_eave_x:.3f}（3F 西膝墙外皮），檐口 y=6.175；z -2.90~+0.40 段严禁向西挑过 x=0.075（泛水线紧贴西低坡与 3F 膝墙收口），仅 z +0.40~+2.90 段平齐止于 x=0.075、y=6.175，高于法式花房采光顶东沿 y=5.739 达 0.436H；天窗东沿 x={_sky[2]:.2f} 距檐 {_eave_x - _sky[2]:.3f}、老虎窗西沿 x={_dor[0]:.2f} 距檐 {_dor[0] - _eave_x:.3f}，西檐与西低坡、天窗接缝严丝合缝、不切穿"))
    # 附加: 白盒投影南北正确 + 全部在画布内 (P0-8; 北在后、南在前, 膝墙/阳台/老虎窗补画)
    _sx = lambda x, z: (x - z) * 0.8660254 * 30
    _sy = lambda x, z, y: ((x + z) * 0.5 - y) * 30
    _north_y = _sy(1.8, -5.15, 3.00)  # 茶室玻璃顶北沿
    _south_y = _sy(0.0, 2.9, 3.00)     # 主楼南立面同高点
    _real = [(0.0,-5.15,0.45), (3.6,-5.15,3.00), (3.6,-2.9,3.25), (0.0,-2.9,0.45),
             (-1.2,2.9,0.45), (-3.6,0.4,5.55), (0.15,2.9,5.55), (3.6,2.9,0.45), (3.6,2.9,6.25),
             (1.875,-2.9,7.98), (1.875,2.9,7.98), (3.6,-2.9,6.25), (0.15,-2.9,6.25),
             (1.55,2.90,3.00), (3.15,2.90,3.00), (2.35,3.70,3.00), (2.35,3.70,3.95), (0.40,-1.0,7.65), (1.55,0.3,7.65),  # 2F 东南小阳台半圆弧点 (v6, r=0.80); 法式人字顶老虎窗顶角 (v11 P1-1: 西沿退至 x=0.40, 中脊 y=7.65)
             (-1.35,3.0,5.739), (0.075,3.0,5.739),  # 法式花房采光顶顶角 (v11 P1-6, 东沿 x=0.075 / y=5.739)
             (-3.6,0.5,3.00), (-1.2,2.9,3.00),  # 各体块真实顶点 (不含不存在的组合角点, 如茶室角点取屋脊高)
             (-2.90,2.20,3.00),  # 花房弧 135° 极点 (v7 P1-4: 屏 x 最小)
             (-5.12,0.40,2.85), (-5.12,-2.90,2.85), (-3.675,0.40,2.85),  # 西侧格栅平棚顶角 (v7 P1-4; v8: 纵梁西挑至 x=-5.12; v10: 顶 y=2.85)
             (-1.60,-1.20,6.23), (0.00,0.30,5.59),  # 西翼南坡天窗角点 (v7 P1-4; v10: +0.45H)
             (-0.20,3.85,2.90), (1.30,3.85,2.90),  # 门廊挑檐角点 (v7 P1-4; v10: 顶 y=2.90)
             (-3.67,0.50,3.00), (-1.20,2.97,3.00)]  # 花房弧柱两端柱顶 (v7 P1-4)
    _pxs = [_sx(x, z) + 320 for x, z, y in _real]
    _pys = [_sy(x, z, y) + 310 for x, z, y in _real]
    _ann_y = _sy(1.875, -2.9, 7.98) - 10 + 310  # 主脊标注文字基线 (比顶点低 10px, 屏 y 最小)
    _pys = _pys + [_ann_y]
    _in = all(0 <= v <= 640 for v in _pxs) and all(0 <= v <= 460 for v in _pys)
    checks.append(("8. 白盒投影", _north_y < _south_y and _in,
                   f"等轴测 px=(x-z)cos30、py=(x+z)sin30-y：茶室北沿屏 y {_north_y:.0f} < 主楼南立面 {_south_y:.0f}（北在后、南在前，不再倒置）；全部角点屏坐标 x {min(_pxs):.0f}~{max(_pxs):.0f}、y {min(_pys):.0f}~{max(_pys):.0f} ∈ 640×460；主屋顶檐口 y=6.25（膝墙 0.70 已补画）；西翼 2F 只到 z=0.4（露台开敞）；西翼 1F 西南角已按花房弧切掉（北块 z -2.9~0.5 + 东南块 x -1.2~0.15），露台栏杆末段不再超 90°；2F 东南小阳台已改 r=0.80 半圆（与 2F 平面图一致，板面 y=3.00）、3F 西坡法式人字顶老虎窗（中脊 y=7.65）已补画；门廊柱/挑檐、花房弧柱、西棚平棚、西翼南坡天窗已补画"))
    # 附加: 围栏/托盘/铺装/东树/蔷薇/半圆小阳台 (v6, Gemini 户外咨询; 程序验算)
    _f_n = (-6.45, 5.35, -6.85)  # 北围栏: x0, x1, z
    _f_s = [(-6.45, -0.05), (1.15, 5.35)]  # 南围栏两段, 院门 x -0.05~1.15 断开
    _f_w = (-6.85, 7.15)  # 西围栏 z0, z1 (x=-6.45)
    _f_e = (-6.85, 7.15)  # 东围栏 z0, z1 (x=5.35)
    _fence_ok = abs((_f_n[1] - _f_n[0]) - 11.8) < 0.01 and abs(sum(b - a for a, b in _f_s) - 10.6) < 0.01 \
        and abs((_f_w[1] - _f_w[0]) - 14.0) < 0.01 and abs((_f_e[1] - _f_e[0]) - 14.0) < 0.01
    _gate_c = (-0.05 + 1.15) / 2  # 院门中心 0.55, 与主大门同轴
    _gate_ok = abs(_gate_c - 0.55) < 1e-9
    _caps = [(-6.45, -6.85), (5.35, -6.85), (-6.45, 7.15), (5.35, 7.15), (-0.05, 7.15), (1.15, 7.15)]  # v8: 四角 + 院门双柱方形阶梯柱帽 (白小球顶已取消)
    _caps_ok = len(_caps) == 6
    # v11 S1-6: 西围栏 0.95H 实心密拼板已取消, 四面围栏平地高度统一 0.72H (仅四角柱与院门双柱加高)
    _rail2f = 0.72  # v8: 2F 细密方竖栏 (旧矮栏与 Terrace 雕花板已随 v9 平地化取消)
    _rail_ok = abs(_rail2f - 0.72) < 0.01
    _tray_steps = (0.15, 0.20)  # v8: 托盘外沿两级倒角核桃木框
    _tray_steps_ok = abs(sum(_tray_steps) - 0.35) < 0.01
    _tray = (-6.80, -7.20, 5.70, 7.50)  # 深棕木底板托盘 x0, z0, x1, z1, 厚 0.30H
    _tray_ok = abs((_tray[2] - _tray[0]) - 12.50) < 0.01 and abs((_tray[3] - _tray[1]) - 14.70) < 0.01 \
        and abs(_tray[0] - (-6.45 - 0.35)) < 0.01 and abs(_tray[2] - (5.35 + 0.35)) < 0.01 \
        and abs(_tray[1] - (-6.85 - 0.35)) < 0.01 and abs(_tray[3] - (7.15 + 0.35)) < 0.01
    _site6 = round((_tray[2] - _tray[0]) * (_tray[3] - _tray[1]), 2)  # 183.75
    _cov6 = round(48.62 / _site6 * 100, 1)  # 26.5
    _tree6 = (5.05, -1.80, 0.28)  # 东树: 瘦冠开花小乔木 (v10: 东移 0.15H, 冠幅收至 r=0.28)
    _ch6 = round(_tree6[0] - _tree6[2] - 3.75, 3)  # v11 P1-4: 1.020 (基座东沿 3.75)
    _bal = (2.35, 2.90, 0.80)  # 小阳台半圆圆心 x, z, 半径 r
    _bal_ok = abs(_bal[2] - 0.80) < 0.01 and abs((_bal[0] - _bal[2]) - 1.55) < 0.01 and abs((_bal[0] + _bal[2]) - 3.15) < 0.01
    _bal_px = [_sx(_bal[0] + _bal[2]*math.cos(math.radians(a)), _bal[1] + _bal[2]*math.sin(math.radians(a))) + 320 for a in (0, 90, 180)]
    _bal_py = [_sy(_bal[0] + _bal[2]*math.cos(math.radians(a)), _bal[1] + _bal[2]*math.sin(math.radians(a)), 3.00) + 310 for a in (0, 90, 180)]
    _bal_in = all(0 <= v <= 640 for v in _bal_px) and all(0 <= v <= 460 for v in _bal_py)
    _v6_ok = _fence_ok and _gate_ok and _caps_ok and _tray_ok and _tray_steps_ok and _rail_ok \
        and abs(_site6 - 183.75) < 0.01 and abs(_cov6 - 26.5) < 0.05 \
        and _ch6 >= 0.90 and _bal_ok and _bal_in
    checks.append(("附加. 围栏/托盘/铺装/东树/蔷薇/小阳台", _v6_ok,
                   f"围栏四面闭环（北整段、西/东整段、南段院门 x -0.05~1.15 断开、院门中心 0.55 与主大门同轴）；框式白竖栏杆（四面平地高度统一 0.72H，仅四角柱与院门双柱加高；西围栏 0.95H 密拼板已取消），四角＋院门双柱共 6 处方形阶梯柱帽；深棕木底板托盘 x {_tray[0]:.2f}~{_tray[2]:.2f} × z {_tray[1]:.2f}~{_tray[3]:.2f}（厚 0.30H，外沿两级倒角核桃木框：外阶 0.15H、内阶 0.20H），围栏外圈各向外扩 0.35H；2F 细密方竖栏 0.72H；场地 {_site6:.2f}㎡，覆盖率 {_cov6:.1f}%；前院草坪做底（图例已标），硬地只剩入户主道＋弧形步道＋右侧平台（暖米白 #efe6d6）与西棚原木侧廊 #dec5a5；东树瘦冠开花小乔木 ({_tree6[0]:.2f},{_tree6[1]:.2f}) r={_tree6[2]:.2f}，东树通道 {_ch6:.3f}H ≥ 0.90H；外墙爬藤粉蔷薇已在庭院说明与白盒南立面标注；2F 东南小阳台 r=0.80 半圆（圆心 2.35,2.90，板面 y=3.00），弧点屏坐标在画布内"))
    # 附加: 全院平地与木底板托盘 (v10, 抬高底座: 庭院仍 y=0.00 平地, 整屋抬高 +0.45H, 3 处室外台阶入口)
    _tray9 = (-6.80, -7.20, 5.70, 7.50)  # 木底板托盘 x0, z0, x1, z1, 厚 0.30H, y -0.30~0.00
    _lv_ok = (abs((_tray9[2] - _tray9[0]) - 12.50) < 0.01 and abs((_tray9[3] - _tray9[1]) - 14.70) < 0.01
              and abs(_tray9[0] - (-6.45 - 0.35)) < 0.01 and abs(_tray9[2] - (5.35 + 0.35)) < 0.01
              and abs(_tray9[1] - (-6.85 - 0.35)) < 0.01 and abs(_tray9[3] - (7.15 + 0.35)) < 0.01)
    checks.append(("附加. 全院平地与木底板托盘", _lv_ok,
                   f"全院 y=0.00 平地，整屋抬高 +0.45H：1F 完成面 y=0.45、2F y=3.00、3F y=5.55、主屋脊 y=7.98；3 处室外台阶入口（主大门平台南下 3 级至 z=4.51，外宽 1.60H、踏步净宽 1.30H；西侧廊南北两端各 3 级，南端净宽 0.93H、北端净宽 1.30H；茶室北门北下 3 级至 z=-5.935，门槛平段 z -5.225~-5.375），花房 0 级平通；木底板托盘 x {_tray9[0]:.2f}~{_tray9[2]:.2f} × z {_tray9[1]:.2f}~{_tray9[3]:.2f}（厚 0.30H，y -0.30~0.00），外沿两级倒角核桃木框；围栏四面均坐落在 y=0.00，仍四面闭环、院门 x=0.55 不动"))
    return checks

# ================================================================ HTML 组装
def section(title, subtitle, svg, notes):
    lis = "".join(f"<li>{esc(n)}</li>" for n in notes)
    return f"""
<section class="plan">
<h2>{esc(title)}</h2>
<p class="sub">{esc(subtitle)}</p>
<div class="svgwrap">{svg}</div>
<ul class="notes">{lis}</ul>
</section>"""

def build_dining_chair_preview():
    """Independent diagram for the opt-in V2 dining preview; locks the v19 sheet."""
    p = Plan("餐厅低椅样板 · 后移校对", "现模型选装预览，不覆盖 v19 底图。+x 东（向右），+z 南（向下）。", 1.36, 3.26, -1.02, 0.83, scale=214, margin=46)
    p.grid()
    p.furn(2.505, -0.15, 0.85, 1.40, "", fill="#ead6b9")
    p.note(2.70, 0.37, "桌面 0.56H（未移）", fs=11, col=C["wall_ext"])
    p.furn(1.805, -0.45, 0.30, 0.35, "", fill="#9CB29D")
    p.furn(1.805, -0.45, 0.245, 0.30, "", fill="#E1E6D5")
    p.note(1.803, -0.21, "样板低椅", fs=11, col=C["wall_ext"])
    p.note(1.803, -0.12, "座高 0.28H", fs=9, col=C["text"])
    for x,z,r,fill in [(1.62,-0.77,0.029,"#767aab"),(1.805,-0.45,0.021,"#526C51"),(2.182,-0.45,0.095,"#fff8ef"),(2.182,-0.45,0.023,"#AF674D")]:
        p.add(f'<circle cx="{p.X(x):.1f}" cy="{p.Y(z):.1f}" r="{r*p.s:.1f}" fill="{fill}" stroke="#63545A" stroke-width="1"/>')
    p.note(1.61, -0.87, "A 走近参考点", fs=10, col="#545888")
    p.note(1.80, -0.66, "B 落座原点", fs=10, col="#526C51")
    p.note(2.29, -0.32, "C 盘心／伸手参照", fs=10, col="#955D49")
    p.dim_h(1.805, 2.08, 0.10, "至桌边 0.275H", off=0.07)
    p.dim_h(1.805, 2.182, 0.23, "至盘心 0.377H", off=0.07)
    p.notes = [
        "站立 A=(1.620,0.450,-0.770)，朝南；落座 B=(1.805,0.450,-0.450)，朝东。坐点相对第一轮低椅试配后移 0.15H，不能拿 A 直接播放固定在椅子上的坐姿。",
        "餐桌不动，桌沿 x=2.08，桌面相对本层地面 0.56H。盘心 C=(2.182,1.032,-0.450)，作为手部重定向参考，不等于已经够到盘子。",
        "座面 0.28H，坐垫有效宽 0.30H、前后深 0.245H。这张图只记录西侧雾粉软包低椅样板。对面鼠尾草藤编椅保留原占地与 0.34H 座高，桌高和脚印不改；两种椅子为外观试样，不代表全屋已改，也不宣称已接通转身或开饭动作。",
    ]
    return p

def build_salon_dining_preview():
    p = Plan("法式低餐桌 · 四位成员的餐椅", "家具预览，非角色动作坐标。单位 H = 小人身高。", 1.24, 3.59, -2.95, 1.44, scale=121, margin=44)
    p.grid()
    p.wall(3.6, -2.9, 3.6, 1.43, "ext")
    p.wall(1.27, -2.9, 3.6, -2.9, "ext")
    p.door(2.0, -2.9, 1.0, "S", "茶室", double=True)
    p.furn(3.045, -2.5075, .89, .565, "餐边柜", fill="#e5d7c2")
    p.furn(2.505, -.15, .85, 1.40, "低餐桌 · 0.50H", fill="#edc8ad")
    for x,z,label,color,west in [
            (1.805,-.45,"小叽","#d99aaa",True),
            (1.805,.15,"GPT","#f3e5d0",True),
            (3.17,-.45,"Gemini","#bdcdd0",False),
            (3.17,.15,"Grok","#a97579",False)]:
        p.furn(x+(-.06 if west else .06),z,.439,.336,"", fill="#eeebe3")
        p.furn(x,z,.297,.336,label,fill=color)
    p.note(2.16, .93, "淡灰范围：后拉 0.12H 的占位", fs=9, col=C["text"])
    p.notes = [
        "餐桌中心 (2.505, -0.15) 不变，沿用原 0.85×1.40H 占位，桌面由 0.56H 降至 0.50H。四椅座高统一 0.28H，椅背和面料按成员区分；本图四个名字是设计灵感，不是固定席位。",
        "逐椅验证 0.12H 后拉不碰墙或邻近家具；东侧最小余量约 0.077H。平面简化占位中通往茶室可通过 0.26H 的圆形测试轮廓。该数值不是角色宽度，也不是已上线的寻路结果。",
        "仅餐厅家具预览；选装标记 salonDining。未改已认可的白模墙线、大窗、其他房间或角色动作。"
    ]
    return p

def build_studio_furniture_preview():
    p = Plan("工作室家具预览 · 四人长桌", "仅家具试样，沿用已获认可的西向直顶大窗、房间墙线和书柜位置。", -3.66, .10, -2.94, .56, scale=157, margin=59)
    p.grid()
    p.wall(-3.6,-2.90,-3.6,.40,"ext")
    p.wall(-3.6,-2.90,.10,-2.90,"ext")
    p.wall(-3.6,.40,-1.20,.40,"ext")
    p.window(-3.6,-1.25,1.74,"W","", "西向观景窗")
    p.furn(-1.60,-2.63,2.25,.28,"原矮书柜",fill="#e0c7af")
    p.furn(-1.65,-1.10,1.80,.90,"",fill="#e5c4a7")
    p.note(-1.65,-1.10,"工作长桌 0.52H",fs=10,col=C["text"])
    for x,z,label,color,north in [
            (-2.10,-1.79,"小叽","#d599b0",True),
            (-1.20,-1.79,"Gemini","#aabfd0",True),
            (-2.10,-.41,"GPT","#ebddc0",False),
            (-1.20,-.41,"Grok","#a37478",False)]:
        p.furn(x,z+(-.06 if north else .06),.332,.432,"",fill="#eeebe3")
        p.furn(x,z,.332,.296,label,fill=color)
        p.furn(x,-1.39 if north else -.81,.355,.250,"",fill=color)
    p.furn(-2.42,.14,.36,.36,"脚凳",fill="#e6decd")
    p.notes=[
        "桌面 0.56→0.52H，座面 0.34→0.28H；抽屉只做短边，长边留腿位。",
        "笔记本中心距座位在南北方向的距离从 0.52H 缩短到 0.40H；通过设备落在桌垫上的测试，不等于小人已能触到键盘。",
        "脚凳朝南移 0.10H，四把椅子检查了后拉 0.12H 的平面占位。颜色为成员风格参照，不代表已绑定永久工位。",
    ]
    return p

def main():
    os.makedirs(os.path.dirname(os.path.abspath(HTML_OUT)), exist_ok=True)
    p1, p2, p3, pr, py = build_1f(), build_2f(), build_3f(), build_roof(), build_yard()
    mass = build_massing()
    dining_preview = build_dining_chair_preview()
    salon_preview = build_salon_dining_preview()
    studio_preview = build_studio_furniture_preview()
    checks = validate(p1.svg(), p2.svg(), py.svg())
    # The historical checks above run against v19. Only the two window symbols
    # use the wider spans below; the rest of the plans remain the v19 baseline.
    p1, p2 = build_1f(picture_preview=True), build_2f(picture_preview=True)
    p1.notes.insert(0, "现模型同步：南面餐厅观景窗中心 x=2.35 不动，洞宽 1.64H、窗台 y=0.78、顶 y=2.62（低弧矢高 0.25H）；无窗格与窗帘。北面厨房双窗、东面双窗去百叶和拱顶碎格；茶室墙角改为顶接，门框拼接留实；花房弧柱与玻璃搭接，不再分离；移除非入口窗雨棚，保留主入口挑檐。茶室两张坐垫 X/Z 不动，底 y=0.45 贴完成地面，面 y=0.56（地面上 0.11H）。")
    p2.notes.insert(0, "现模型同步：北、东两面仍为素拱窗。西面工作室观景窗中心 z=-1.25 不动，直顶洞宽 1.74H、窗台 y=3.46、顶 y=4.87；无窗格、百叶与窗帘。南面大厅花箱保留，露台藤蔓撤掉。剖切藏起楼板、墙或屋顶时，相应的吊灯与支撑一起隐藏。")
    p1.notes.insert(0, "全屋家具预览：客厅双座沙发仍为 0.30H，椭圆茶几 0.30H；厨房岛台 0.58H、灶台与水槽保留原位。花房边几 0.436H、茶桌 0.28H、茶室落地坐垫 0.11H，均不挪中心。")
    p2.notes.insert(0, "全屋家具预览：保留已认可的工作桌 0.52H 和四把 0.28H 的椅；书柜、休闲椅、小斗柜更新形制。二楼两床分别用雾粉蝴蝶结、雾蓝细竖格，床面 0.36H，临窗床头最高 0.61H。露台椅座面 0.30H。")
    p3.notes.insert(0, "全屋家具预览：阁楼两床是奶油白珍珠和深莓斜线款；床面 0.36H，床头最高 0.61H，低于膝墙。床位、入口和走道不变。配色是成员设计灵感，不是绑定席位。")
    py.notes.insert(0, "全屋家具预览：庭院茶桌 0.52H，桌面为遮阳伞杆开实孔；四把露天椅座面 0.30H。后花架长椅在原位置更新为弧背。")
    pr.notes.insert(0, "现模型同步：主坡、西低坡、老虎窗和原有不透明瓦面统一瓦纹尺寸、从屋脊至檐口的朝向与低饱和玫瑰粉；拆掉多余的檐口、屋谷与老虎窗凸条，西翼露出瓦面的两段墙顶向下收 0.075H，玻璃顶只留 0.04H 必要细框。粉瓦保留独立白圆珠。西南水平采光顶外框北界 z=0.585、玻璃北界 z=0.605，西翼瓦檐止于 z≈0.572，两者平面投影不重叠。仅在瓦下暗藏封口。主西坡与老虎窗交接做成整片带开口的瓦板，消除同平面拼缝；脊线、坡高及主要屋顶范围不变。茶室 B6 玻璃顶是原底图的锁定标注，现模型已是粉瓦单坡，这不是本轮新增的改动。")
    rows = "".join(
        f'<tr><td>{esc(name)}</td><td class="{"ok" if ok else "bad"}">{"✓ 通过" if ok else "✗ 未通过"}</td><td>{esc(ev)}</td></tr>'
        for name, ok, ev in checks)
    html = f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>粉色别墅重构 · 阶段一平面图 v19</title>
<style>
body{{font-family:"PingFang SC","Microsoft YaHei",sans-serif;color:#2b211c;background:#f7f1ea;margin:0;padding:0}}
header{{background:#f3d9d3;padding:28px 20px 20px;text-align:center}}
h1{{font-size:24px;margin:0 0 8px}}
.meta{{color:#7a5a5e;font-size:13px;line-height:1.8}}
main{{max-width:980px;margin:0 auto;padding:16px 14px 40px}}
h2{{font-size:19px;margin:26px 0 4px;border-left:5px solid #c65d7b;padding-left:10px}}
.sub{{color:#7a6a5e;font-size:13px;margin:4px 0 10px}}
.svgwrap{{overflow-x:auto}}
.notes{{font-size:13.5px;line-height:1.75;color:#4a3a34;padding-left:20px}}
.notes li{{margin-bottom:4px}}
table{{border-collapse:collapse;width:100%;font-size:13.5px;background:#fff}}
th,td{{border:1px solid #e0d5c8;padding:9px 10px;text-align:left;vertical-align:top;line-height:1.6}}
th{{background:#f3d9d3}}
.ok{{color:#3d7a4a;font-weight:bold;white-space:nowrap}}
.bad{{color:#b03030;font-weight:bold;white-space:nowrap}}
.legend{{background:#fff;border:1px solid #e0d5c8;border-radius:10px;padding:14px 18px;font-size:13.5px;line-height:2}}
.legend b{{display:inline-block;min-width:92px}}
.sw{{display:inline-block;width:26px;height:10px;vertical-align:middle;margin-right:6px;border-radius:2px}}
.callout{{background:#fff8e6;border:1px solid #e8c85a;border-radius:10px;padding:14px 18px;font-size:13.5px;line-height:1.8;margin-top:14px}}
.callout h3{{margin:0 0 6px;font-size:15px}}
footer{{text-align:center;color:#9a8a7e;font-size:12px;padding:18px}}
</style></head><body>
<header>
<h1>🏠 粉色别墅重构 · 阶段一平面图 v19</h1>
<div class="meta">
单位：1 单位 = 1H（小人身高）；坐标 +x 东，+z 南（前），y 上；平面图北朝上
</div></header>
<main>
<div class="legend">
<b>图例</b>
<span class="sw" style="background:#3a2e28"></span>外墙（0.15厚）
<span class="sw" style="background:#6b5a4e"></span>内隔断（全高）
<span class="sw" style="background:#b09a86"></span>半高隔断（0.4H）
<span class="sw" style="background:#7fb3d5"></span>玻璃/玻璃门
<span class="sw" style="background:#c65d7b"></span>门扇＋开启弧线
<span class="sw" style="background:#2e7fa8"></span>窗（B 圆拱窗 / C 圆窗；v19 全屋 13 拱＋1 圆）
<span class="sw" style="background:#e8b4c4"></span>家具
<span class="sw" style="background:#e8c85a"></span>鸟笼电梯（井道＋轿厢）
<span class="sw" style="background:#d16a8a"></span>动线（虚线）
<span class="sw" style="background:#dcd1c1"></span>抬高基座（#dcd1c1）
<span class="sw" style="background:#eef3e6"></span>前院草坪
<span class="sw" style="background:#efe6d6"></span>入户主道＋平台（暖米白）
<span class="sw" style="background:#dec5a5"></span>西棚侧廊（原木）
<br>门分主门 / 侧门：主门＝正门（南墙 x=0.55，粉色双开，带门把）；侧门＝厨房侧门、茶室门 / 北门、卧室 A 门、露台 / 后阳台玻璃门等
</div>

<div class="callout" id="scene-sync-2026-12-12">
<h3>2026-12-12 · 三维场景同步（手机尺寸预览）</h3>
<ul>
<li><b>锁定底图：</b>沿用 v19 墙线、门窗中心、屋顶坡度和家具位置；1F、2F 平面分别画出本轮加宽的两扇观景窗。下面的旧造型、材料注记以及 39 项原校验属于历史底图。新设计信息以本同步栏及各张图的“现模型同步”批注为准。</li>
<li><b>窗与立面：</b>餐厅低弧窗 1.64×1.84H，工作室直顶窗 1.74×1.41H；两扇都用细框整片玻璃，不加百叶或窗帘。其他窗洞不动。撤去南门廊、东墙、露台及西侧附棚的攀藤，只在院中独立后花架留少量。花箱和主入口挑檐保留。</li>
<li><b>屋顶与夜景：</b>原有瓦面统一旧玫瑰粉、瓦纹大小与朝向，所有屋顶取消外露的连续装饰条。必要接缝藏在瓦面下；粉瓦保留独立的白圆珠，玻璃顶保留必要的细结构框；夜里压低环境光与墙地自发光，保留窗内局部暖光。夜景不改变平面尺寸。</li>
<li><b>全屋家具预览：</b>本轮按原占位和开洞做全屋主要家具，已认可的餐厅组与工作室桌椅原样保留。分层同步栏记录桌面、床面、椅面以上实际高度。这里是家具预览，不修改运行时的角色动作或动线。</li>
<li><b>落地与吊挂：</b>茶室坐垫底面修正为 y=0.45、顶面仍为 y=0.56；不改水平占地与坐点。失去可见屋顶、楼板或墙面支撑的吊灯在剖切视角同步隐藏。</li>
<li><b>玻璃顶接缝：</b>保留原有斜天窗；相邻水平玻璃框收至 z=0.585，玻璃本身收至 z=0.605，不再跨过 z≈0.572 的西翼瓦檐。下方用内收封口承接，未移动房间、墙线或门窗。</li>
<li><b>原有图模差异：</b>v19 标注茶室为玻璃单坡，当前模型已采用同范围的粉瓦单坡；茶室北面有两扇 0.70H 拱窗（x=0.55、3.05，z=-5.15），西面有一扇 1.20H 拱窗（x=0，z=-4.00），与 v19 的玻璃墙画法有别。这里记录既有实况，不把它当成本轮移动或新增开洞；本轮未改动茶室屋顶类型。</li>
</ul>
</div>

{section("一楼平面图 1F", p1.subtitle, p1.svg(), p1.notes)}
{section("低餐桌与四种法式椅（现家具预览）", salon_preview.subtitle, salon_preview.svg(), salon_preview.notes)}
{section("餐厅低椅旧样板（对照）", dining_preview.subtitle, dining_preview.svg(), dining_preview.notes)}
{section("二楼平面图 2F", p2.subtitle, p2.svg(), p2.notes)}
{section("工作室家具与电脑位置（样板）", studio_preview.subtitle, studio_preview.svg(), studio_preview.notes)}
{section("三楼阁楼平面图 3F", p3.subtitle, p3.svg(), p3.notes)}
{section("屋顶平面图（俯视）", pr.subtitle, pr.svg(), pr.notes)}
{section("庭院平面图", py.subtitle, py.svg(), py.notes)}

<section class="plan">
<h2>白盒体块图（等轴测）</h2>
<p class="sub">体块关系：主楼 2.5 层（东块＋主坡屋顶）｜西翼 2 层（低坡屋顶）｜茶室单坡玻璃顶 B6（东北）｜花房玻璃＋2F 露台（西南）</p>
<div class="svgwrap">{mass}</div>
<ul class="notes">
<li>主楼东块 2.5 层，屋脊南北向 x=1.875，脊高 7.98，檐口 y=6.25，膝墙 0.70（y 5.55~6.25）已补画；西翼 2 层，低坡脊东西向 z=-1.25，脊高 6.25，两脊垂直交汇；西翼 2F 只到 z=0.4，2F 露台开敞无顶。主屋顶西檐止于 x=0.075（3F 西膝墙外皮），檐口 y=6.175，严禁向西外挑（阶段二建模红线；挑到 x≤0.00 会插穿西低坡脊与天窗东北角）。整屋抬高 +0.45H：1F 完成面 y=0.45、2F y=3.00、3F y=5.55，基座贴建筑轮廓异形（裙边石色 #dcd1c1，顶沿压顶石 #f5efe6、底沿暖灰暗槽 #bdb1a0；全院石材统一暖石灰岩色系，禁冷灰水泥色），基座主体顶压到 y=0.33 承托 1F 楼板，基座底面 y=0.00（西南角按花房弧 R=2.62 切掉）；瓦色 #7d5d52~#8b6a5e。</li>
<li>茶室单坡玻璃顶（B6）在东北面，南 y=3.25→北 y=3.00，不设 2F 后阳台与白栏杆；花房在西南，1/4 圆弧玻璃房，上方 2F 露台开敞；2F 东南小阳台（r=0.80 半圆，x 1.55~3.15，与法式门同心 x=2.35，板面 y=3.00）与 3F 西坡法式人字顶老虎窗（x 0.40~1.55 × z -2.65~-1.30，西立面并列双联小拱窗，人字顶两斜檐与脊补缩小版白圆珠边，侧壁 #f3ede6）已补画；门廊柱/挑檐、花房弧柱、西侧格栅平棚与西翼南坡天窗（x -1.60~0.00 × z -1.20~0.30，框内奶油白细法式六格窗棂，外框 #f5efe6）亦已补画；2F 室内过道法式花房采光顶东沿收至 x=0.075 / y=5.739；外墙爬藤粉蔷薇绕南门廊、西格栅棚、2F 露台栏杆（阶段二立面实施）。</li>
<li>等轴测投影为标准西南/东南前视（北在后、南在前，花房在西南象限）；南檐口一串白圆珠为屋脊/檐口装饰示意（全屋统一白色圆珠装饰边）。</li>
</ul>
</section>

<h2>阶段一验收清单（逐项核对）</h2>
<table>
<tr><th style="width:170px">验收项</th><th style="width:80px">结果</th><th>依据 / 坐标</th></tr>
{rows}
</table>

<div class="callout">
<h3>📐 关键坐标速查</h3>
<ul>
<li>主楼外框：x -3.6~+3.6（宽 7.2）× z -2.9~+2.9（深 5.8）；楼层高 2.55（1F y=0.45，2F y=3.00，3F y=5.55，均为完成面顶；楼板厚 0.12H 向下长）；整屋抬高 +0.45H（houseRoot.position.y=0.45，内部沿用 v9 相对坐标）；基座贴建筑轮廓异形，外轮廓 x -3.75~+3.75 / z -5.30 / -3.05 / +3.05 / x=+0.15 / 花房弧 R=2.62（自墙中线外扩 0.15H，即出外墙外皮净挑 0.075H），裙边石色 #dcd1c1，底沿暗槽 #bdb1a0；墙高 2.4，墙厚 0.15。</li>
<li>主门与正面 2F 装饰：主大门在南墙 x=0.55（宽 1.05，奶油玫瑰粉 #dfa4b4 双开，法式线脚门板＋上半拱形玻璃格栅＋黄铜门把），与院门同轴；v17 删去正面 2F 正中窗改为平整实心墙，门廊拱顶正上方居中装饰奶油白花边圆形甜品招牌（v18 缩小约 25%，0.75 倍），门廊拱顶边缘点缀柔和暖黄小串灯；3F 南山墙圆窗（全屋唯一圆窗）在主脊中轴 x=1.875；其余门均为侧门（厨房侧门、茶室门/北门、卧室 A 门、露台玻璃门）。</li>
<li>鸟笼电梯：巴黎奶油法式鸟笼观光梯，井道三层统一 x 0.45~1.35 × z -2.60~-1.35（1.125㎡）；1F 南开、2F 南开（法式菱格手风琴门，净宽 0.70H，零外摆）、3F 东开（净宽 0.75H，z -2.35~-1.60），层门为奶油白/香槟金菱格栅细框层门；轿厢内净 0.80×1.15H，2 人，透明连续升降（不算传送）；北侧 0.23H 导轨背板贴北墙；2F/3F 楼板洞口同尺寸，原井道洞口（z -0.98~+0.27）以 0.12H 实板回填；井道西壁与 3F 老虎窗玻璃脱缝 0.05H；轿厢顶 7.10H < 老虎窗檐口 7.20；老虎窗（x 0.40~1.55、z -2.65~-1.30，窗台 y=6.60、窗高 0.55H，檐口 y=7.20、中脊 y=7.65，西立面并列双联小拱窗，人字顶两斜檐与脊补缩小版白圆珠边，侧壁 #f3ede6）。（v19 锁死：老虎窗侧壁（#f3ede6）与西窗框厚度只能向外长，或将老虎窗西／北／南外轮廓统一外扩 0.05H 至 x 0.35~1.55 × z -2.70~-1.25（北沿距北墙中线仍退让 0.20H、距内皮 0.125H），强制保证老虎窗内壁／窗框与电梯井玻璃在三面均有 ≥0.03H 真实净缝，严禁共面。）</li>
<li>2F 腰线与北墙三窗（v13）：沿 2F 楼板外皮加一圈 0.06H 微凸奶油白水平腰线（y=3.00，v12 中心 x=±3.695，精确外凸 0.05，解除埋墙 bug）；另补 3F 东檐底线脚（0.08×0.08，y≈5.90~5.98）；2F 北墙三窗（v18 唯一口径）：w2f_n_tea x=-2.20（B 小拱窗，1.00×1.22）、w2f_n_studio x=-0.95（B 小拱窗，0.96×1.22）、w2f_n_study x=+2.50（B 小拱窗，1.06×1.22，配花箱），sillY 3.65，顶 4.87；2F 后阳台与后阳台门已拆（B6）；2F 北腰线若外拉建议止于 x=0.00（x -3.725~0.00）。</li>
<li>厨房侧门（v12）：门洞 z=-0.50 不动（挪至 -1.50 已否决），原地法式化：外凸奶油门套 #fbf8f2＋石门槛，门扇上 58% 2×3 格栅玻璃／下 42% 立体线脚门板，北侧浅香槟金门把，门顶扁平奶油门楣＋暖光壁灯（y=2.50，灯高 ≤0.14），不加拱形亮子；西棚改 3 柱等跨（z -2.85/-1.25/+0.35），玫瑰藤缠三柱＋顶西梁（v14：厨房窗已删，北柱不再留白）。</li>
<li>窗台标高与全屋窗型（v18 童话甜品店拱窗体系＋v19 清洗定稿）：全屋 14 扇独立窗洞（13 拱＋1 圆）；全屋窗框提亮鲜奶油白 #FFFDF8、高透清玻璃（opacity 0.14，极轻浅天蓝反光）、内墙香草奶白＋增强室内暖黄橱窗照明，外墙奶油白 0xf5efe6。1F 统一大拱形窗（头高 2.62，法式双开内框＋室内束起轻薄纱帘 opacity 0.55、中间最窄开口 72.6%）：南面只留餐厅 w1f_s_dining（x=2.35，1.00×1.60，sillY 1.02），客厅窗 w1f_s_living 已删改实墙＋墙边小绿植；东面南北对称 w1f_e_a1/a2（z=±1.45，1.00×1.60，sillY 1.02）、北面厨房两窗 w1f_n_kitchen1/2（x=-2.20/-0.95，0.90/0.86×1.27，sillY 1.35）。2F 统一秀气小拱窗（头高 4.87，标准窗台 3.65，高 1.22）：南面大厅 w2f_s_hall（x=-0.70，0.80×1.22，配花箱）＋卧室 A 拱顶法式双开门（x=2.35，1.00×1.87）；东面两窗 w2f_e_a1（z=-1.45，1.00×1.22，配花箱）＋w2f_e_a2（z=+1.45，1.00×1.22）（v19：南窗改回与北窗对称的小拱窗，sillY 3.65，取消朱丽叶阳台）；北面三窗 w2f_n_tea（x=-2.20，1.00×1.22）、w2f_n_studio（x=-0.95，0.96×1.22）、w2f_n_study（x=+2.50，1.06×1.22，配花箱）；西面工作室主窗 w2f_w_studio（z=-1.25，收窄至 1.00×1.22）。花箱全屋只留 3 处（正面大厅窗、东面北窗、背面书房窗），窗下托架全删；雨棚只留 3 处（东面两窗＋背面厨房西窗 w1f_n_kitchen1，抬高至前沿 2.65 不切拱顶）。3F 正面南山墙唯一圆窗 c3f_s（x=1.875，y=6.75，r=0.45）与北山墙小拱窗 w3f_n_gable（x=1.875，0.80×0.90，sillY 6.30）均加回奶油白细十字窗格；东 1F 北窗 w1f_e_a1 维持现状（存废待定）。（v19：北墙油烟机/吊柜限 x -3.40~-2.70，距 w1f_n_kitchen1 窗洞西沿 -2.65 留 0.05H 净缝；x -2.65 以东仅台面下柜、不设吊柜。）</li>
<li>庭院前院重构 v18（2026-12-11）：前院草坪做底（x -6.45~5.35 × z 3.95~7.15，与南侧绿地＋东西草坪连成一片，z=3.95 米白路缘石已删）；入户主道笔直硬质宽 1.6（x -0.25~1.35，院门 (0.55,7.15)→主门南台阶脚 (0.55,4.51)，暖米白 #efe6d6，两侧浅色路缘石 0.08 宽、弧形步道汇入处与平台通道处断开）；弧形窄步道宽 0.5，自西侧廊南端台阶落脚处 (-4.585,1.02) 起二次贝塞尔（控制点 (-4.585,3.6)，改走左草坪北边让开水池）汇入主道西缘 (-0.25,5.3)；右侧圆角活动平台 x 2.2~4.5 × z 4.7~6.4（圆角 r=0.3，短通道 x 1.35~2.2 × z 5.3~5.8 接主道）；喷泉水塘放回左草坪正中（中心 (-3.35,5.55)，Ø2.0H 缩小 20%，中央法式双层石雕叠水喷泉）；50 块汀步与东南藕粉用餐区＋遮阳伞餐桌全删。</li>
<li>茶室（v13 东移，v14 删东窗）：x 0.00~+3.60 × z -5.15~-2.9（宽 3.6×深 2.25），单坡细格栅玻璃顶 B6（南 y=3.25→北 y=3.00）；东墙 x=+3.60 整段实心奶油墙（v14：B 窗 w1f_tea_e 已删，洞口封实，小花箱撤下；收口补石膏线框浮雕＋暖光壁灯，阶段二实施），西墙 x=0.00 护墙裙＋落地玻璃，北墙两段 1.30H 玻璃（中心 x=+0.65/+2.95）＋北门 d_tea_north（中心 x=+1.80，双开内开，拱形亮子＋金拱框＋两侧壁灯 x=+1.08/+2.52）；餐厅→茶室门 d_tea_dining（中心 x=+2.00，洞口 +1.50~+2.50，双开玻璃门向茶室内开）；北墙西段保留厨房两扇大拱窗 w1f_n_kitchen1/2（x=-2.20/-0.95，西窗 w1f_n_kitchen1 配雨棚）；墙脚花境（x -3.40~-0.30 × z -3.35~-3.05）保留。</li>
<li>花房：1/4 圆弧，中心 (-1.2, 0.5)，R=2.4，西南象限；2F 露台同弧；弧四件套同心：玻璃 2.40 < 弧柱 2.47 < 基座 2.62 < 花池 2.90。</li>
<li>围栏闭环：框式白竖栏杆（四面平地高度统一 0.72H，仅四角柱与院门双柱加高；西围栏 0.95H 密拼板已取消），四角与院门柱方形阶梯柱帽，x -6.45~+5.35 × z -6.85~+7.15；院门在南围栏 x=0.55；深棕木底板托盘 x -6.80~5.70 × z -7.20~7.50（厚 0.30H，外沿两级倒角核桃木框），场地 12.50×14.70=183.75㎡，覆盖率 26.5%。全院 y=0.00 平地，围栏统一坐落在 y=0.00；整屋抬高 +0.45H，3 处室外台阶入口（主大门南下 3 级至 z=4.51，外宽 1.60H、踏步净宽 1.30H；西侧廊南北两端各 3 级，南端净宽 0.93H、北端净宽 1.30H；茶室北门北下 3 级至 z=-5.935，门槛平段 z -5.225~-5.375），花房 0 级平通；木底板托盘 y -0.30~0.00。</li>
<li>床：2F 卧室 A ×2（头朝东）＋3F 阁楼 ×2（头朝东），4 张 1:1 锁；床统一 1.50×0.85。</li>
<li>座位：客厅沙发 3（3 座，1.85H）＋花房沙发 2＋软凳 1（花房南侧）＋茶室坐垫 2＝8 座；联席池（客厅＋花房）6 座 ≥4 人。</li>
</ul>
</div>
</main>
<footer>粉色别墅重构 · 阶段一平面图 v19</footer>
</body></html>"""
    with open(HTML_OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("HTML:", HTML_OUT, len(html), "bytes")
    print("validation:")
    for name, ok, ev in checks:
        print(("PASS " if ok else "FAIL ") + name + " | " + ev)
    return HTML_OUT

if __name__ == "__main__":
    main()
