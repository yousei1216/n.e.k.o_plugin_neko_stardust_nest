"""猫娘说话的限频与摘要（纯逻辑，不依赖 NEKO，便于单测）。

页面（neko.js）负责挑事件，这里负责「该不该真的说」：
  * 每小时说话上限、两句之间的最小间隔
  * 高光事件（kind='event'，交给 LLM 自由发挥）有自己更长的间隔
  * 免打扰时段（默认 0:00–7:00）
  * 设置为「关闭」时一律不说
默认档「安静」：每小时最多 2 句固定台词，两句之间至少隔 12 分钟，LLM 高光事件 45 分钟最多一次。
"""

from __future__ import annotations

import time
from collections import deque
from typing import Callable, Optional

# mode -> (每小时固定台词上限, 两句之间最小间隔秒, LLM 高光事件最小间隔秒)
MODES: dict[str, tuple[int, int, int]] = {
    "off": (0, 0, 0),
    "quiet": (2, 12 * 60, 45 * 60),
    "normal": (4, 6 * 60, 20 * 60),
    "chatty": (10, 2 * 60, 10 * 60),
}
NIGHT_HOURS = (0, 7)       # [0, 7) 点免打扰


class VoiceBudget:
    def __init__(self, clock: Callable[[], float] = time.time, hour_of: Optional[Callable[[], int]] = None):
        self.clock = clock
        self.hour_of = hour_of or (lambda: time.localtime(clock()).tm_hour)
        self.speaks: deque[float] = deque()
        self.events: deque[float] = deque()
        self.last_any = 0.0

    def check(self, kind: str, mode: str, night: bool = True, force: bool = False) -> tuple[bool, str]:
        mode = mode if mode in MODES else "quiet"
        if mode == "off":
            return False, "off"
        if force:
            return True, "forced"
        cap, gap, event_gap = MODES[mode]
        now = self.clock()
        if night and NIGHT_HOURS[0] <= self.hour_of() < NIGHT_HOURS[1]:
            return False, "night"
        while self.speaks and now - self.speaks[0] > 3600:
            self.speaks.popleft()
        while self.events and now - self.events[0] > 24 * 3600:
            self.events.popleft()
        if kind == "event":
            if self.events and now - self.events[-1] < event_gap:
                return False, "event_gap"
            if self.last_any and now - self.last_any < gap / 2:
                return False, "too_soon"
            return True, "ok"
        if len(self.speaks) >= cap:
            return False, "hour_cap"
        if self.last_any and now - self.last_any < gap:
            return False, "gap"
        return True, "ok"

    def record(self, kind: str):
        now = self.clock()
        (self.events if kind == "event" else self.speaks).append(now)
        self.last_any = now


def summarize_save(save: Optional[dict], crops: dict, fish: dict, variants: dict) -> str:
    """给猫娘看的小窝现状（entry `garden_status` 用）。save 是页面存的 save.json。"""
    if not isinstance(save, dict):
        return "还没有小窝的存档（桌面小窗没打开过）。"
    items = save.get("items") if isinstance(save.get("items"), list) else []
    plots = [i for i in items if isinstance(i, dict) and i.get("t") == "plot"]
    growing = ripe = 0
    for p in plots:
        c = p.get("crop")
        if isinstance(c, dict) and c.get("id") in crops:
            if float(c.get("prog") or 0) >= crops[c["id"]]:
                ripe += 1
            else:
                growing += 1
    ponds = [i for i in items if isinstance(i, dict) and i.get("t") == "decor" and i.get("k") == "pond"]
    dangos = [d for d in (save.get("dangos") if isinstance(save.get("dangos"), list) else []) if isinstance(d, dict)]
    st = save.get("stats") if isinstance(save.get("stats"), dict) else {}
    rare = 0
    for table in (st.get("harv"), st.get("fish")):
        for rec in (table.values() if isinstance(table, dict) else []):
            if isinstance(rec, dict):
                rare += sum(int(v) for k, v in rec.items() if k != "normal" and isinstance(v, (int, float)))
    parts = [
        f"金币 {int(save.get('coins') or 0)}，星屑 {int(save.get('stardust') or 0)}，肥料 {int(save.get('fertStock') or 0)} 袋",
        f"{len(plots)} 块田（{growing} 块在长、{ripe} 块已成熟），{len(ponds)} 个钓鱼池",
        f"{len(dangos)} 只团灵",
        f"累计赚了 {int(st.get('earned') or 0)} 金币，收获过 {rare} 个稀有变体",
    ]
    return "；".join(parts) + "。"
