"""星屑小窝（N.E.K.O 插件）—— 桌面挂机养成

在屏幕底部弹出一个置顶、贴边、按画面轮廓裁剪的小窗；里面是一座会自己干活的小农场。

模块分工
  widget_host.py  Win32：去边框 / 置顶 / 按轮廓裁窗口 / 全局热键 / Job Object（随 NEKO 退出）
  bridge.py       页面 ↔ 宿主的本地回环通信（实时轮廓、存档、指令）
  static/         游戏本体（纯 HTML/JS/Canvas，零依赖）
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

try:  # 官方运行环境：真实 SDK
    from plugin.sdk.plugin import (
        Err,
        NekoPluginBase,
        Ok,
        SdkError,
        lifecycle,
        neko_plugin,
        plugin_entry,
        tr,
        ui,
    )
except ModuleNotFoundError:  # 本地无 SDK 时的兜底（仅供语法检查）
    def neko_plugin(cls):  # type: ignore[misc]
        return cls

    def _pass_deco(**_kw):  # type: ignore[misc]
        def deco(fn):
            return fn
        return deco

    plugin_entry = _pass_deco
    lifecycle = _pass_deco

    class _UiStub:  # type: ignore[no-redef]
        action = staticmethod(_pass_deco)

    ui = _UiStub()  # type: ignore[assignment]

    def tr(key, default=None, **_kw):  # type: ignore[misc]
        return default

    class Err:  # type: ignore[no-redef]
        def __init__(self, error=None):
            self.error = error

    class Ok:  # type: ignore[no-redef]
        def __init__(self, value=None):
            self.value = value

    class SdkError(Exception):  # type: ignore[no-redef]
        pass

    class NekoPluginBase:  # type: ignore[no-redef]
        def __init__(self, ctx=None):
            self.ctx = ctx


def _load_sibling(name: str):
    try:
        import importlib

        return importlib.import_module(f".{name}", __package__)
    except Exception:  # 被当成顶层脚本加载时的兜底
        import importlib.util

        spec = importlib.util.spec_from_file_location(f"stardust_{name}", Path(__file__).with_name(f"{name}.py"))
        mod = importlib.util.module_from_spec(spec)  # type: ignore[arg-type]
        sys.modules[spec.name] = mod  # type: ignore[union-attr]
        spec.loader.exec_module(mod)  # type: ignore[union-attr]
        return mod


widget_host = _load_sibling("widget_host")
bridge_mod = _load_sibling("bridge")
neko_voice = _load_sibling("neko_voice")
tv_host = _load_sibling("tv_host")

PLUGIN_ID = "neko_stardust_nest"
AUTO_OPEN_WIDGET = True         # 插件启动就弹出桌面小窗


def _plain(obj: Any) -> Any:
    """宿主用 MessagePack 传结果：元组 / ctypes 值等都不行，统一转成纯 JSON 类型。"""
    return json.loads(json.dumps(obj, ensure_ascii=False, default=str))


def _data_dir() -> Path:
    return Path(os.environ.get("LOCALAPPDATA", str(Path.home()))) / "NekoStardustNest"


def _plugin_origin() -> str:
    for key in ("NEKO_PLUGIN_SERVER_ORIGIN", "NEKO_USER_PLUGIN_SERVER_ORIGIN"):
        v = os.environ.get(key)
        if v:
            return v.rstrip("/")
    port = os.environ.get("NEKO_USER_PLUGIN_SERVER_PORT")
    if not port:
        try:
            cfg = Path(os.environ.get("APPDATA", "")) / "N.E.K.O" / "port_config.json"
            port = str(json.loads(cfg.read_text(encoding="utf-8")).get("USER_PLUGIN_SERVER_PORT") or "")
        except Exception:
            port = ""
    return f"http://127.0.0.1:{port or 48916}"


@neko_plugin
class StardustNestPlugin(NekoPluginBase):
    """星屑小窝。"""

    def __init__(self, ctx=None):
        super().__init__(ctx)
        self._here = Path(__file__).resolve().parent
        self._widget: Any = None
        self._bridge: Any = None
        self._tv: Any = None
        self._lock = threading.Lock()
        self._budget = neko_voice.VoiceBudget()
        self._lanlan: tuple[float, str] = (0.0, "")

    # ---- 内部 -------------------------------------------------
    def _log(self, msg: str):
        log = getattr(self, "logger", None)
        if log:
            log.info("[stardust] %s", msg)
        try:  # 自己再落一份文件日志，调试用
            d = _data_dir()
            d.mkdir(parents=True, exist_ok=True)
            with (d / "log.txt").open("a", encoding="utf-8") as f:
                f.write(f"{time.strftime('%H:%M:%S')} {msg}\n")
        except Exception:
            pass

    def _on_cmd(self, cmd: str, data: dict) -> Any:
        w = self._widget
        if cmd == "hide":
            threading.Thread(target=lambda: w.toggle(False), daemon=True).start()
            return {"ok": True}
        if cmd == "quit":
            threading.Thread(target=w.close, daemon=True).start()
            return {"ok": True}
        if cmd == "say":
            return self._say(data)
        if cmd == "appearance":
            return widget_host.sanitize_cfg(data) and w.set_appearance(data)
        if cmd == "backup_save":
            return {"ok": self._bridge.backup_corrupt()}
        if cmd == "clip_get":
            return {"text": widget_host.clipboard_get()}
        if cmd == "clip_set":
            return {"ok": widget_host.clipboard_set(str(data.get("text") or "")[:200000])}
        if cmd == "tv_open":
            return self._make_tv().open(url=data.get("url"), cfg=data.get("cfg"))
        if cmd == "tv_close":
            tv = self._tv
            if tv:
                threading.Thread(target=tv.close, daemon=True).start()
            return {"ok": True, "open": False}
        if cmd == "tv_nav":
            return self._make_tv().navigate(str(data.get("url") or ""))
        if cmd == "tv_back":
            return self._make_tv().go_back()
        if cmd == "tv_mode":
            return self._make_tv().set_player_mode(data.get("on"))
        if cmd == "tv_cfg":
            return self._make_tv().configure(data.get("cfg") or data)
        if cmd == "tv_theme":
            if self._tv:
                self._tv.set_theme(str(data.get("theme") or "sky"))
            return {"ok": True}
        if cmd == "tv_status":
            return self._tv.status() if self._tv else {"open": False, "state": "idle"}
        if cmd == "tv_state":
            return self._tv.telemetry() if self._tv else {"open": False, "visible": False}
        return {"ok": False, "error": "unknown cmd"}

    # ---- 猫娘说话 ---------------------------------------------
    def _host_base(self) -> str:
        try:
            cfg = Path(os.environ.get("APPDATA", "")) / "N.E.K.O" / "port_config.json"
            port = json.loads(cfg.read_text(encoding="utf-8")).get("MAIN_SERVER_PORT") or 48911
        except Exception:
            port = 48911
        return f"http://127.0.0.1:{port}"

    def _http(self, method: str, path: str, body: bytes | None = None, timeout: float = 15.0) -> tuple[int, bytes]:
        req = urllib.request.Request(self._host_base() + path, data=body, method=method,
                                     headers={"Content-Type": "application/json; charset=utf-8"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.status, resp.read()
        except urllib.error.HTTPError as e:
            return e.code, b""
        except Exception:
            return 0, b""

    def _current_lanlan(self) -> str:
        now = time.monotonic()
        ts, name = self._lanlan
        if name and now - ts < 120:
            return name
        status, body = self._http("GET", "/api/characters")
        if status == 200:
            try:
                name = str(json.loads(body.decode("utf-8")).get("当前猫娘") or "").strip()
            except Exception:
                name = ""
            if name:
                self._lanlan = (now, name)
        return name

    def _say(self, data: dict) -> dict:
        """页面（neko.js）请求猫娘说话。这里做权威限频，再走 NEKO 官方通道。"""
        kind = "event" if data.get("kind") == "event" else "speak"
        text = str(data.get("text") or "").strip()[:300]
        if not text:
            return {"status": "empty"}
        force = bool(data.get("force"))
        ok, why = self._budget.check(kind, str(data.get("mode") or "quiet"), bool(data.get("night", True)), force)
        if not ok:
            self._log(f"say 跳过（{kind}/{data.get('key')}）：{why}")
            return {"status": "skipped", "reason": why}
        if not force:
            self._budget.record(kind)
        if kind == "speak":
            lanlan = self._current_lanlan()
            if not lanlan:
                return {"status": "no_lanlan"}
            payload = json.dumps({"lanlan_name": lanlan, "session_id": f"{PLUGIN_ID}_widget", "line": text}, ensure_ascii=False).encode("utf-8")
            status, body = self._http("POST", f"/api/game/{PLUGIN_ID}/speak", payload)
            if status != 200:
                self._log(f"say speak 宿主不可达 HTTP {status}")
                return {"status": "upstream_unavailable", "code": status}
            try:
                res = json.loads(body.decode("utf-8"))
            except Exception:
                res = {}
            if res.get("ok") is False:
                self._log(f"say speak 被宿主跳过：{res.get('reason')}")
                return {"status": "skipped", "reason": str(res.get("reason") or "")[:60]}
            self._log(f"say speak → {lanlan}：{text[:40]}")
            return {"status": "spoken"}
        push = getattr(self, "push_message", None)
        if push is None:
            return {"status": "no_push"}
        try:
            push(
                source=PLUGIN_ID,
                visibility=["chat"],
                ai_behavior="respond",
                parts=[{"type": "text", "text": (
                    "（主人正在玩你送的小游戏《星屑小窝》——一座由团灵们打理的桌面小农场，你偶尔会看看它。"
                    f"刚刚发生了一件值得说一句的事：{text}"
                    "用你自己的口吻回应一句话，一句就好，别复述括号里的格式。）")}],
                metadata={"context_type": "neko_stardust_event", "event": str(data.get("key") or "event")[:40]},
            )
        except Exception as e:  # noqa: BLE001
            self._log(f"say event 失败：{type(e).__name__}: {e}")
            return {"status": "error"}
        self._log(f"say event → LLM：{text[:50]}")
        return {"status": "queued"}

    def _make_tv(self):
        with self._lock:
            if self._tv is None:
                self._tv = tv_host.MiniTV(
                    profile_dir=_data_dir() / "tv-profile",
                    widget_host_mod=widget_host,
                    log=self._log,
                )
            return self._tv

    def _on_widget_vis(self, show: bool):
        if self._tv and self._tv.state in ("running", "hidden"):
            self._tv.set_visible(show)

    def _on_widget_close(self):
        if self._tv:
            self._tv.close()

    def _make_widget(self):
        with self._lock:
            if self._widget is None:
                data = _data_dir()
                self._widget = widget_host.DesktopWidget(
                    url_builder=self._widget_url,
                    title_key="星屑小窝",
                    profile_dir=data / "edge-profile",
                    cfg_provider=self._saved_cfg,
                    log=self._log,
                    on_visibility=self._on_widget_vis,
                    on_close=self._on_widget_close,
                )
                self._bridge = bridge_mod.WidgetBridge(
                    data_dir=data,
                    on_shape=self._widget.apply_rects,
                    on_cmd=self._on_cmd,
                    info=self._widget.info,
                    log=self._log,
                )
            return self._widget

    def _saved_cfg(self) -> dict:
        """小窗启动时直接用上次存档里的外观设置（不会先闪一下默认尺寸）。"""
        try:
            save = self._bridge.load() if self._bridge else None
            win = ((save or {}).get("settings") or {}).get("win")
            return widget_host.sanitize_cfg(win)
        except Exception:
            return widget_host.sanitize_cfg(None)

    def _widget_url(self) -> str:
        if self._bridge.httpd is None:
            self._bridge.start()
        return (f"{_plugin_origin()}/plugin/{PLUGIN_ID}/ui/widget.html"
                f"?b={self._bridge.port}&k={self._bridge.token}&v=130")

    def _auto_open_thread(self):
        # 独立守护线程：不依赖事件循环（生命周期钩子返回后循环可能就没了）
        time.sleep(3.0)  # 等插件 UI 静态服务就绪
        self._log("startup：自动打开桌面小窗")
        try:
            self._log(f"open -> {self._make_widget().open()}")
        except Exception as e:  # noqa: BLE001
            self._log(f"auto open failed: {type(e).__name__}: {e}")

    # ---- 生命周期 ---------------------------------------------
    @lifecycle(id="startup")
    async def startup(self, **_):
        self._log("startup lifecycle 被调用")
        if AUTO_OPEN_WIDGET and widget_host.available():
            threading.Thread(target=self._auto_open_thread, name="stardust-autoopen", daemon=True).start()
        return Ok({"status": "ready"})

    @lifecycle(id="shutdown")
    async def shutdown(self, **_):
        if self._tv is not None:
            await asyncio.to_thread(self._tv.close)
        if self._widget is not None:
            await asyncio.to_thread(self._widget.close)
        if self._bridge is not None:
            self._bridge.stop()
        return Ok({"status": "stopped"})

    # ---- 入口（同时挂进面板 action 白名单） --------------------
    @ui.action(id="say_test", label=tr("entries.say_test.name", default="让猫娘说一句（测试）"), icon="chat")
    @plugin_entry(
        id="say_test",
        name=tr("entries.say_test.name", default="让猫娘说一句（测试）"),
        description=tr("entries.say_test.description", default="走和游戏里完全相同的通道让猫娘念一句测试台词（绕过限频，但「关闭」状态不会说）。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def say_test(self, **_):
        self._make_widget()
        save = await asyncio.to_thread(self._bridge.load)
        mode = (((save or {}).get("settings") or {}).get("neko") or {}).get("mode") or "quiet"
        return Ok(_plain(await asyncio.to_thread(
            self._say, {"kind": "speak", "key": "test", "text": "小窝连上啦，我会偶尔来看看团灵们喵～", "mode": mode, "night": False, "force": True})))

    @ui.action(id="garden_status", label=tr("entries.garden_status.name", default="小窝现状"), icon="info")
    @plugin_entry(
        id="garden_status",
        name=tr("entries.garden_status.name", default="小窝现状"),
        description=tr("entries.garden_status.description", default="查看主人的《星屑小窝》现在怎么样了：金币、几块田在长/成熟、团灵数量等。主人问「小窝怎么样了」时可以调用。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def garden_status(self, **_):
        self._make_widget()
        save = await asyncio.to_thread(self._bridge.load)
        crops = {
            "carrot": 180, "radish": 300, "tomato": 600, "blueberry": 900,
            "corn": 1200, "strawberry": 1800, "pumpkin": 2100, "peach": 2700,
            "grape": 3300, "sunflower": 4200, "sakura_berry": 5400, "starfruit": 7200,
        }
        return Ok({"summary": neko_voice.summarize_save(save, crops, {}, {})})

    @ui.action(id="probe", label=tr("entries.probe.name", default="环境自检"), icon="search")
    @plugin_entry(
        id="probe",
        name=tr("entries.probe.name", default="环境自检"),
        description=tr("entries.probe.description", default="检查 ctypes / 置顶 / Job 等桌面挂件能力是否可用。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def probe(self, **_):
        return Ok(_plain(await asyncio.to_thread(widget_host.probe)))

    @ui.action(id="widget_open", label=tr("entries.widget_open.name", default="打开桌面小窗"), icon="play")
    @plugin_entry(
        id="widget_open",
        name=tr("entries.widget_open.name", default="打开桌面小窗"),
        description=tr("entries.widget_open.description", default="在屏幕底部弹出置顶的桌面小窗。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def widget_open(self, **_):
        return Ok(_plain(self._make_widget().open()))

    @ui.action(id="widget_close", label=tr("entries.widget_close.name", default="关闭桌面小窗"), icon="close")
    @plugin_entry(
        id="widget_close",
        name=tr("entries.widget_close.name", default="关闭桌面小窗"),
        description=tr("entries.widget_close.description", default="关闭桌面小窗。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def widget_close(self, **_):
        if self._widget is not None:
            await asyncio.to_thread(self._widget.close)
        return Ok({"closed": True})

    @ui.action(id="widget_toggle", label=tr("entries.widget_toggle.name", default="显示/隐藏小窗"), icon="eye")
    @plugin_entry(
        id="widget_toggle",
        name=tr("entries.widget_toggle.name", default="显示/隐藏小窗"),
        description=tr("entries.widget_toggle.description", default="显示或隐藏桌面小窗（等同热键 Ctrl+Alt+H）。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def widget_toggle(self, **_):
        w = self._make_widget()
        await asyncio.to_thread(w.toggle)
        return Ok(_plain(w.status()))

    @ui.action(id="widget_status", label=tr("entries.widget_status.name", default="小窗状态"), icon="info")
    @plugin_entry(
        id="widget_status",
        name=tr("entries.widget_status.name", default="小窗状态"),
        description=tr("entries.widget_status.description", default="返回桌面小窗的当前状态与最近事件。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def widget_status(self, **_):
        s = self._make_widget().status()
        if self._bridge is not None:
            s["bridge_port"] = self._bridge.port
            s["shape_posts"] = self._bridge.shape_posts
        if self._tv is not None:
            s["tv"] = self._tv.status()
        return Ok(_plain(s))

    @ui.action(id="tv_open", label=tr("entries.tv_open.name", default="打开猫耳小电视"), icon="play")
    @plugin_entry(
        id="tv_open",
        name=tr("entries.tv_open.name", default="打开猫耳小电视"),
        description=tr("entries.tv_open.description", default="在农场上弹出置顶的猫耳 B 站小电视（支持登录账号、刷推荐与 BV 跳转）。"),
        input_schema={"type": "object", "properties": {"url": {"type": "string"}}, "additionalProperties": True},
    )
    async def tv_open(self, url: str = "", **_):
        return Ok(_plain(await asyncio.to_thread(self._make_tv().open, url or None)))

    @ui.action(id="tv_close", label=tr("entries.tv_close.name", default="关闭猫耳小电视"), icon="close")
    @plugin_entry(
        id="tv_close",
        name=tr("entries.tv_close.name", default="关闭猫耳小电视"),
        description=tr("entries.tv_close.description", default="关闭猫耳 B 站小电视。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def tv_close(self, **_):
        if self._tv is not None:
            await asyncio.to_thread(self._tv.close)
        return Ok({"ok": True, "open": False})

    @ui.action(id="selftest_hotkey", label=tr("entries.selftest_hotkey.name", default="热键自测（调试）"), icon="keyboard")
    @plugin_entry(
        id="selftest_hotkey",
        name=tr("entries.selftest_hotkey.name", default="热键自测（调试）"),
        description=tr("entries.selftest_hotkey.description", default="合成按键验证全局热键能否显示/隐藏小窗，并检查窗口位置没有跑偏（调试用）。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def selftest_hotkey(self, **_):
        w = self._make_widget()
        if not w.hwnd:
            return Ok({"ok": False, "reason": "widget_not_running"})
        return Ok(_plain(await asyncio.to_thread(w.selftest_hotkey)))

    @ui.action(id="widget_snapshot", label=tr("entries.widget_snapshot.name", default="屏幕截图（调试）"), icon="camera")
    @plugin_entry(
        id="widget_snapshot",
        name=tr("entries.widget_snapshot.name", default="屏幕截图（调试）"),
        description=tr("entries.widget_snapshot.description", default="截取挂件所在屏幕底部一条，存到插件数据目录（调试用）。"),
        input_schema={"type": "object", "properties": {}, "additionalProperties": False},
    )
    async def widget_snapshot(self, **_):
        w = self._make_widget()
        out = _data_dir() / "snapshot.png"
        result: dict[str, Any] = {}
        try:
            result["screen"] = await asyncio.to_thread(w.snapshot, out)
        except Exception as e:  # noqa: BLE001
            result["screen_error"] = f"{type(e).__name__}: {e}"
        try:
            result["window"] = await asyncio.to_thread(w.snapshot_window, _data_dir() / "snapshot_window.png")
        except Exception as e:  # noqa: BLE001
            result["window_error"] = f"{type(e).__name__}: {e}"
        return Ok(_plain(result))
