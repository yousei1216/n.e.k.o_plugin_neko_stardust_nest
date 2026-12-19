"""桌面小窗宿主 —— 用系统自带的 Edge「应用窗口」做一条贴屏幕边缘的挂件。

只依赖 Windows 自带的 user32 / gdi32 / kernel32（ctypes）和 NEKO 自带的 Pillow，
不需要用户额外安装任何东西。

做的四件事（都是官方不提供接口、我们自己用系统 API 补的）：

1. 去掉标题栏 / 边框，贴在工作区底部（不压任务栏）
2. 置顶（HWND_TOPMOST），并设成「不抢焦点」，点挂件不会打断用户正在玩的东西
3. 按 scene.png 的 alpha 通道把窗口裁成不规则形状（透明处点击穿透到桌面）
4. 全局热键显示 / 隐藏；Job Object 保证 NEKO（插件进程）一退出，小窗就被系统带走

所有 Win32 调用都收在这个文件里；非 Windows 平台 `available()` 返回 False，
调用方应回退到插件面板。
"""

from __future__ import annotations

import os
import re
import struct
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any, Callable, Optional

IS_WIN = sys.platform == "win32"

if IS_WIN:
    import ctypes
    from ctypes import wintypes as wt

    user32 = ctypes.WinDLL("user32", use_last_error=True)
    gdi32 = ctypes.WinDLL("gdi32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    ole32 = ctypes.WinDLL("ole32", use_last_error=True)

    class _GUID(ctypes.Structure):
        _fields_ = [("Data1", ctypes.c_uint32), ("Data2", ctypes.c_uint16),
                    ("Data3", ctypes.c_uint16), ("Data4", ctypes.c_ubyte * 8)]

    _CLSID_TASKBAR = _GUID(0x56FDF344, 0xFD6D, 0x11D0, (ctypes.c_ubyte * 8)(0x95, 0x8A, 0x00, 0x60, 0x97, 0xC9, 0xA0, 0x90))
    _IID_TASKBAR = _GUID(0x56FDF342, 0xFD6D, 0x11D0, (ctypes.c_ubyte * 8)(0x95, 0x8A, 0x00, 0x60, 0x97, 0xC9, 0xA0, 0x90))
    ole32.CoInitializeEx.argtypes = [ctypes.c_void_p, wt.DWORD]
    ole32.CoInitializeEx.restype = ctypes.c_long
    ole32.CoCreateInstance.argtypes = [ctypes.POINTER(_GUID), ctypes.c_void_p, wt.DWORD,
                                       ctypes.POINTER(_GUID), ctypes.POINTER(ctypes.c_void_p)]
    ole32.CoCreateInstance.restype = ctypes.c_long
    _COM_HRINIT = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p)
    _COM_DELTAB = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wt.HWND)
    _COM_RELEASE = ctypes.WINFUNCTYPE(ctypes.c_ulong, ctypes.c_void_p)

    WNDENUMPROC = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)

    user32.EnumWindows.argtypes = [WNDENUMPROC, wt.LPARAM]
    user32.EnumWindows.restype = wt.BOOL
    user32.GetWindowThreadProcessId.argtypes = [wt.HWND, ctypes.POINTER(wt.DWORD)]
    user32.GetWindowThreadProcessId.restype = wt.DWORD
    user32.GetClassNameW.argtypes = [wt.HWND, wt.LPWSTR, ctypes.c_int]
    user32.GetWindowTextW.argtypes = [wt.HWND, wt.LPWSTR, ctypes.c_int]
    user32.IsWindowVisible.argtypes = [wt.HWND]
    user32.IsWindow.argtypes = [wt.HWND]
    user32.GetWindowRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]
    user32.EnumChildWindows.argtypes = [wt.HWND, WNDENUMPROC, wt.LPARAM]
    user32.GetWindowLongW.argtypes = [wt.HWND, ctypes.c_int]
    user32.GetWindowLongW.restype = ctypes.c_long
    user32.SetWindowLongW.argtypes = [wt.HWND, ctypes.c_int, ctypes.c_long]
    user32.SetWindowLongW.restype = ctypes.c_long
    user32.SetWindowPos.argtypes = [wt.HWND, wt.HWND, ctypes.c_int, ctypes.c_int,
                                    ctypes.c_int, ctypes.c_int, wt.UINT]
    user32.SetWindowPos.restype = wt.BOOL
    user32.SetWindowRgn.argtypes = [wt.HWND, wt.HRGN, wt.BOOL]
    user32.ShowWindow.argtypes = [wt.HWND, ctypes.c_int]
    user32.PostMessageW.argtypes = [wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM]
    user32.PostThreadMessageW.argtypes = [wt.DWORD, wt.UINT, wt.WPARAM, wt.LPARAM]
    user32.RegisterHotKey.argtypes = [wt.HWND, ctypes.c_int, wt.UINT, wt.UINT]
    user32.UnregisterHotKey.argtypes = [wt.HWND, ctypes.c_int]
    user32.GetMessageW.argtypes = [ctypes.POINTER(wt.MSG), wt.HWND, wt.UINT, wt.UINT]
    user32.SystemParametersInfoW.argtypes = [wt.UINT, wt.UINT, ctypes.c_void_p, wt.UINT]
    user32.GetDpiForWindow.argtypes = [wt.HWND]
    user32.GetDpiForWindow.restype = wt.UINT
    user32.GetDpiForSystem.argtypes = []
    user32.GetDpiForSystem.restype = wt.UINT
    user32.SetLayeredWindowAttributes.argtypes = [wt.HWND, wt.DWORD, ctypes.c_ubyte, wt.DWORD]
    user32.SetLayeredWindowAttributes.restype = wt.BOOL
    kernel32.OpenProcess.argtypes = [wt.DWORD, wt.BOOL, wt.DWORD]
    kernel32.OpenProcess.restype = wt.HANDLE
    kernel32.WaitForSingleObject.argtypes = [wt.HANDLE, wt.DWORD]
    kernel32.WaitForSingleObject.restype = wt.DWORD
    user32.SetThreadDpiAwarenessContext.argtypes = [ctypes.c_void_p]
    user32.SetThreadDpiAwarenessContext.restype = ctypes.c_void_p
    gdi32.ExtCreateRegion.argtypes = [ctypes.c_void_p, wt.DWORD, ctypes.c_void_p]
    gdi32.ExtCreateRegion.restype = wt.HRGN
    gdi32.DeleteObject.argtypes = [wt.HGDIOBJ]
    kernel32.CreateJobObjectW.argtypes = [ctypes.c_void_p, wt.LPCWSTR]
    kernel32.CreateJobObjectW.restype = wt.HANDLE
    kernel32.SetInformationJobObject.argtypes = [wt.HANDLE, ctypes.c_int, ctypes.c_void_p, wt.DWORD]
    kernel32.SetInformationJobObject.restype = wt.BOOL
    kernel32.AssignProcessToJobObject.argtypes = [wt.HANDLE, wt.HANDLE]
    kernel32.AssignProcessToJobObject.restype = wt.BOOL
    kernel32.TerminateJobObject.argtypes = [wt.HANDLE, wt.UINT]
    kernel32.CloseHandle.argtypes = [wt.HANDLE]
    kernel32.GetCurrentThreadId.restype = wt.DWORD

    class _BASIC_LIMIT(ctypes.Structure):
        _fields_ = [
            ("PerProcessUserTimeLimit", ctypes.c_int64),
            ("PerJobUserTimeLimit", ctypes.c_int64),
            ("LimitFlags", wt.DWORD),
            ("MinimumWorkingSetSize", ctypes.c_size_t),
            ("MaximumWorkingSetSize", ctypes.c_size_t),
            ("ActiveProcessLimit", wt.DWORD),
            ("Affinity", ctypes.c_size_t),
            ("PriorityClass", wt.DWORD),
            ("SchedulingClass", wt.DWORD),
        ]

    class _IO_COUNTERS(ctypes.Structure):
        _fields_ = [(n, ctypes.c_uint64) for n in (
            "ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
            "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]

    class _EXT_LIMIT(ctypes.Structure):
        _fields_ = [
            ("BasicLimitInformation", _BASIC_LIMIT),
            ("IoInfo", _IO_COUNTERS),
            ("ProcessMemoryLimit", ctypes.c_size_t),
            ("JobMemoryLimit", ctypes.c_size_t),
            ("PeakProcessMemoryUsed", ctypes.c_size_t),
            ("PeakJobMemoryUsed", ctypes.c_size_t),
        ]

GWL_STYLE, GWL_EXSTYLE = -16, -20
WS_CAPTION, WS_THICKFRAME, WS_SYSMENU = 0x00C00000, 0x00040000, 0x00080000
WS_MINIMIZEBOX, WS_MAXIMIZEBOX = 0x00020000, 0x00010000
WS_EX_TOOLWINDOW, WS_EX_NOACTIVATE, WS_EX_APPWINDOW = 0x00000080, 0x08000000, 0x00040000
WS_EX_TOPMOST = 0x00000008
WS_EX_LAYERED = 0x00080000
LWA_ALPHA = 0x00000002
HWND_TOPMOST = -1
SWP_NOSIZE, SWP_NOMOVE = 0x0001, 0x0002
SWP_NOACTIVATE, SWP_FRAMECHANGED, SWP_SHOWWINDOW = 0x0010, 0x0020, 0x0040
SW_HIDE, SW_SHOWNOACTIVATE = 0, 4
WM_CLOSE, WM_HOTKEY, WM_QUIT = 0x0010, 0x0312, 0x0012
MOD_ALT, MOD_CONTROL, MOD_SHIFT, MOD_NOREPEAT = 0x1, 0x2, 0x4, 0x4000
JOB_KILL_ON_CLOSE = 0x2000
DPI_PER_MONITOR_V2 = -4
SPI_GETWORKAREA = 0x0030

_RUN = re.compile(rb"[\x80-\xff]+")


def available() -> bool:
    return IS_WIN


def sanitize_cfg(c: Optional[dict]) -> dict:
    """外观设置一律不信任：类型、范围全部在这里夹住。"""
    c = c if isinstance(c, dict) else {}

    def num(v, d):
        try:
            f = float(v)
            return f if f == f and abs(f) < 1e6 else d
        except Exception:
            return d

    return {
        "h": int(max(200, min(520, num(c.get("h"), 300)))),
        "wp": int(max(35, min(100, num(c.get("wp"), 100)))),
        "al": c.get("al") if c.get("al") in ("left", "center", "right") else "left",
        "op": int(max(30, min(100, num(c.get("op"), 100)))),
    }


def _pid_alive(pid: int) -> bool:
    """进程是否还活着（SYNCHRONIZE 句柄 + 0 超时等待）。"""
    if not IS_WIN or pid <= 0:
        return True
    h = kernel32.OpenProcess(0x00100000, False, pid)   # SYNCHRONIZE
    if not h:
        return False                                    # 打不开 = 已经不存在
    try:
        return kernel32.WaitForSingleObject(h, 0) == 0x102   # WAIT_TIMEOUT = 还在跑
    finally:
        kernel32.CloseHandle(h)


def clipboard_get() -> Optional[str]:
    """读系统剪贴板文本（布局导入用；小窗不抢焦点，没法走浏览器的剪贴板权限弹窗）。"""
    if not IS_WIN:
        return None
    user32.OpenClipboard.argtypes = [wt.HWND]
    user32.GetClipboardData.argtypes = [wt.UINT]
    user32.GetClipboardData.restype = ctypes.c_void_p
    kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
    if not user32.OpenClipboard(None):
        return None
    try:
        h = user32.GetClipboardData(13)  # CF_UNICODETEXT
        if not h:
            return None
        p = kernel32.GlobalLock(h)
        if not p:
            return None
        try:
            return ctypes.wstring_at(p)[:200000]
        finally:
            kernel32.GlobalUnlock(h)
    finally:
        user32.CloseClipboard()


def clipboard_set(text: str) -> bool:
    if not IS_WIN:
        return False
    user32.OpenClipboard.argtypes = [wt.HWND]
    user32.SetClipboardData.argtypes = [wt.UINT, ctypes.c_void_p]
    user32.SetClipboardData.restype = ctypes.c_void_p
    kernel32.GlobalAlloc.argtypes = [wt.UINT, ctypes.c_size_t]
    kernel32.GlobalAlloc.restype = ctypes.c_void_p
    kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
    data = (text + "\0").encode("utf-16-le")
    h = kernel32.GlobalAlloc(0x0002, len(data))  # GMEM_MOVEABLE
    if not h:
        return False
    p = kernel32.GlobalLock(h)
    ctypes.memmove(p, data, len(data))
    kernel32.GlobalUnlock(h)
    if not user32.OpenClipboard(None):
        return False
    try:
        user32.EmptyClipboard()
        return bool(user32.SetClipboardData(13, h))
    finally:
        user32.CloseClipboard()


def find_browser() -> Optional[str]:
    """找 Edge（Win10/11 都自带），找不到再退 Chrome。"""
    if not IS_WIN:
        return None
    cands = []
    for env in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
        base = os.environ.get(env)
        if base:
            cands.append(Path(base) / "Microsoft/Edge/Application/msedge.exe")
    for env in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
        base = os.environ.get(env)
        if base:
            cands.append(Path(base) / "Google/Chrome/Application/chrome.exe")
    for c in cands:
        if c.is_file():
            return str(c)
    return None


def _set_thread_dpi() -> bool:
    """只对「当前线程」开 Per-Monitor DPI 感知，不影响 NEKO 插件进程里的其他线程。"""
    try:
        return bool(user32.SetThreadDpiAwarenessContext(ctypes.c_void_p(DPI_PER_MONITOR_V2)))
    except Exception:
        return False


def taskbar_delete_tab(hwnd: int) -> bool:
    """调用 Windows COM ITaskbarList::DeleteTab，把 Edge 小窗从任务栏图标里彻底摘掉。"""
    if not (IS_WIN and hwnd):
        return False
    try:
        ole32.CoInitializeEx(None, 2)  # COINIT_APARTMENTTHREADED
        ptr = ctypes.c_void_p()
        hr = ole32.CoCreateInstance(ctypes.byref(_CLSID_TASKBAR), None, 1,
                                    ctypes.byref(_IID_TASKBAR), ctypes.byref(ptr))
        if hr != 0 or not ptr.value:
            return False
        try:
            vtbl = ctypes.cast(ptr, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p)))[0]
            _COM_HRINIT(vtbl[3])(ptr)
            _COM_DELTAB(vtbl[5])(ptr, wt.HWND(hwnd))
            return True
        finally:
            vtbl = ctypes.cast(ptr, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p)))[0]
            _COM_RELEASE(vtbl[2])(ptr)
    except Exception:
        return False


def hide_from_taskbar(hwnd: int, noactivate: bool = True) -> bool:
    """Win10/11 通用双保险：先隐藏再设 WS_EX_TOOLWINDOW 去掉 WS_EX_APPWINDOW，再显窗并调 ITaskbarList::DeleteTab。"""
    if not (IS_WIN and hwnd and user32.IsWindow(hwnd)):
        return False
    user32.ShowWindow(hwnd, SW_HIDE)
    ex = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
    ex = (ex | WS_EX_TOOLWINDOW | (WS_EX_NOACTIVATE if noactivate else 0)) & ~WS_EX_APPWINDOW
    user32.SetWindowLongW(hwnd, GWL_EXSTYLE, ex)
    user32.SetWindowPos(hwnd, wt.HWND(HWND_TOPMOST), 0, 0, 0, 0,
                        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED)
    user32.ShowWindow(hwnd, SW_SHOWNOACTIVATE)
    return taskbar_delete_tab(hwnd)


def work_area() -> tuple[int, int, int, int]:
    r = wt.RECT()
    user32.SystemParametersInfoW(SPI_GETWORKAREA, 0, ctypes.byref(r), 0)
    return r.left, r.top, r.right, r.bottom


def mask_to_rects(alpha: bytes, w: int, h: int, threshold_hi: bool = True) -> list[tuple[int, int, int, int]]:
    """把 alpha 灰度图（alpha>=128 视为不透明）合并成尽量少的矩形（行程编码 + 纵向合并）。"""
    rects: list[tuple[int, int, int, int]] = []
    open_runs: dict[tuple[int, int], int] = {}
    for y in range(h):
        row = alpha[y * w:(y + 1) * w]
        cur = {(m.start(), m.end()) for m in _RUN.finditer(row)}
        for key in list(open_runs):
            if key not in cur:
                rects.append((key[0], open_runs.pop(key), key[1], y))
        for key in cur:
            open_runs.setdefault(key, y)
    for key, y0 in open_runs.items():
        rects.append((key[0], y0, key[1], h))
    return rects


def region_from_rects(rects: list[tuple[int, int, int, int]], w: int, h: int):
    n = len(rects)
    header = struct.pack("<IIII4i", 32, 1, n, n * 16, 0, 0, w, h)
    body = b"".join(struct.pack("<4i", *r) for r in rects)
    buf = ctypes.create_string_buffer(header + body)
    hrgn = gdi32.ExtCreateRegion(None, len(buf.raw), buf)
    return hrgn


class DesktopWidget:
    """一个贴边、置顶、不规则形状的 Edge 应用窗口。"""

    HOTKEY_ID = 0x5354  # 'ST'

    def __init__(self, url_builder: Callable[[], str], title_key: str, profile_dir: Path,
                 cfg_provider: Optional[Callable[[], dict]] = None,
                 hotkey: tuple[int, str] = (MOD_CONTROL | MOD_ALT, "H"),
                 log: Optional[Callable[[str], None]] = None,
                 on_visibility: Optional[Callable[[bool], None]] = None,
                 on_close: Optional[Callable[[], None]] = None):
        self.url_builder = url_builder
        self.title_key = title_key
        self.profile_dir = Path(profile_dir)
        self.cfg_provider = cfg_provider
        self.on_visibility = on_visibility
        self.on_close = on_close
        self.cfg = sanitize_cfg(None)
        self._last_msg: Optional[dict] = None
        self._parent_pid = os.getppid() if hasattr(os, "getppid") else 0
        self.dpi_scale = 1.0
        self.client = (0, 0, 0, 0)       # 网页内容区相对窗口的 (x, y, w, h)，物理像素
        self.shape_ready = False
        self._last_rects: list = []
        self._last_mask_dims = (1, 1)
        self._shape_lock = threading.Lock()
        self.hotkey = hotkey
        self._log_fn = log
        self.events: list[str] = []
        self.proc: Optional[subprocess.Popen] = None
        self.job = None
        self.hwnd = None
        self.state = "idle"
        self.visible = False
        self.hotkey_ok: Optional[bool] = None
        self.hotkey_err: Optional[str] = None
        self.rect_count = 0
        self.titlebar_px = 0
        self.win_rect: Optional[tuple[int, int, int, int]] = None
        self._stop = threading.Event()
        self._hk_tid: Optional[int] = None
        self._threads: list[threading.Thread] = []
        self._lock = threading.RLock()

    # ------------------------------------------------------------ utils
    def log(self, msg: str):
        line = f"{time.strftime('%H:%M:%S')} {msg}"
        self.events.append(line)
        del self.events[:-40]
        if self._log_fn:
            try:
                self._log_fn(msg)
            except Exception:
                pass

    def status(self) -> dict[str, Any]:
        topmost = None
        if IS_WIN and self.hwnd and user32.IsWindow(self.hwnd):
            topmost = bool(user32.GetWindowLongW(self.hwnd, GWL_EXSTYLE) & WS_EX_TOPMOST)
        return {
            "state": self.state,
            "visible": self.visible,
            "hwnd": int(self.hwnd) if self.hwnd else None,
            "edge_pid": self.proc.pid if self.proc else None,
            "topmost": topmost,
            "win_rect": self.win_rect,
            "region_rects": self.rect_count,
            "shape_ready": self.shape_ready,
            "dpi_scale": self.dpi_scale,
            "titlebar_px": self.titlebar_px,
            "hotkey": f"Ctrl+Alt+{self.hotkey[1]}",
            "hotkey_registered": self.hotkey_ok,
            "hotkey_error": self.hotkey_err,
            "job_kill_on_close": self.job is not None,
            "events": self.events[-12:],
        }

    # ------------------------------------------------------------ lifecycle
    def open(self) -> dict[str, Any]:
        with self._lock:
            if self.state in ("starting", "running", "hidden"):
                return {"ok": True, "already": True, **self.status()}
            if not IS_WIN:
                self.state = "unsupported"
                return {"ok": False, "reason": "not_windows"}
            browser = find_browser()
            if not browser:
                self.state = "error"
                self.log("找不到 Edge / Chrome")
                return {"ok": False, "reason": "no_browser"}
            self._stop.clear()
            self.state = "starting"
            t = threading.Thread(target=self._run, args=(browser,), name="stardust-widget", daemon=True)
            t.start()
            self._threads = [t]
            return {"ok": True, "starting": True}

    def close(self):
        with self._lock:
            self._stop.set()
            if self._hk_tid and IS_WIN:
                user32.PostThreadMessageW(self._hk_tid, WM_QUIT, 0, 0)
            if IS_WIN and self.hwnd and user32.IsWindow(self.hwnd):
                user32.PostMessageW(self.hwnd, WM_CLOSE, 0, 0)
            deadline = time.time() + 2.0
            while self.proc and self.proc.poll() is None and time.time() < deadline:
                time.sleep(0.05)
            if self.job and IS_WIN:
                # 兜底：整组杀掉（Edge 的子进程也带走）
                kernel32.TerminateJobObject(self.job, 0)
                kernel32.CloseHandle(self.job)
                self.job = None
            self.hwnd = None
            self.visible = False
            self.state = "closed"
            self.log("小窗已关闭")
        if self.on_close:
            try:
                self.on_close()
            except Exception:
                pass

    def toggle(self, show: Optional[bool] = None):
        """显示 / 隐藏。

        上一版的 bug：显示时用 win_rect（物理像素）调 SetWindowPos，但热键线程没开 DPI 感知，
        125% 缩放下坐标被再放大一次，窗口被摆到屏幕外 —— 状态是「可见」，人眼看不到。
        现在：显示只改 Z 序（NOMOVE|NOSIZE），完全不碰位置。
        """
        if not (IS_WIN and self.hwnd and user32.IsWindow(self.hwnd)):
            return
        _set_thread_dpi()
        want = (not self.visible) if show is None else show
        if not want:
            user32.ShowWindow(self.hwnd, SW_HIDE)
            self.visible = False
            self.state = "hidden"
            self.log("隐藏")
        else:
            user32.ShowWindow(self.hwnd, SW_SHOWNOACTIVATE)
            self._raise_topmost()
            self.visible = True
            self.state = "running"
            self.log("显示")
        if self.on_visibility:
            try:
                self.on_visibility(self.visible)
            except Exception:
                pass

    def _raise_topmost(self):
        user32.SetWindowPos(self.hwnd, wt.HWND(HWND_TOPMOST), 0, 0, 0, 0,
                            SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOMOVE | SWP_NOSIZE)

    # ------------------------------------------------------------ 外观：大小 / 位置 / 透明度
    def _geometry(self):
        """按设置算「网页内容区」应该在屏幕上的 (x, y, w, h)（物理像素，贴工作区底边）。"""
        wl, wtop, wr, wb = work_area()
        full = wr - wl
        c = self.cfg
        w = max(min(full, round(720 * self.dpi_scale)), round(full * c["wp"] / 100))
        h = round(c["h"] * self.dpi_scale)
        h = max(120, min(h, (wb - wtop) - 40))
        x = wl if c["al"] == "left" else (wr - w if c["al"] == "right" else wl + (full - w) // 2)
        return x, wb - h, w, h

    def set_appearance(self, cfg: dict) -> dict:
        """玩家在设置里调高度 / 宽度 / 位置 / 透明度。可从任意线程调用。"""
        new = sanitize_cfg(cfg)
        with self._lock:
            old, self.cfg = self.cfg, new
        if not (IS_WIN and self.hwnd and user32.IsWindow(self.hwnd)):
            return {"applied": False}
        _set_thread_dpi()
        if (old["h"], old["wp"], old["al"]) != (new["h"], new["wp"], new["al"]):
            x, y, w, h = self._geometry()
            cx, cy, cw, ch = self.client
            WW, WH = self.win_rect[2], self.win_rect[3]
            ins_l, ins_t, ins_r, ins_b = cx, cy, WW - cx - cw, WH - cy - ch
            user32.SetWindowPos(self.hwnd, wt.HWND(HWND_TOPMOST), x - ins_l, y - ins_t,
                                w + ins_l + ins_r, h + ins_t + ins_b, SWP_NOACTIVATE | SWP_FRAMECHANGED)
            time.sleep(0.12)
            cx, cy, cw, ch, WW, WH = self._measure_client()
            r = wt.RECT()
            user32.GetWindowRect(self.hwnd, ctypes.byref(r))
            self.client = (cx, cy, cw, ch)
            self.win_rect = (r.left, r.top, r.right - r.left, r.bottom - r.top)
            self.titlebar_px = cy
            self.log(f"调整小窗 {new['h']}css/{new['wp']}%/{new['al']} → client={self.client}")
            if self._last_msg:           # 先用上一帧轮廓撑着，页面随后会发新的
                self.apply_rects(self._last_msg, initial=True)
        if old["op"] != new["op"]:
            self._apply_opacity()
        return {"applied": True, "cfg": new}

    def _apply_opacity(self):
        """整个窗口的不透明度。100% 时去掉 LAYERED 标志，走最原始的渲染路径。"""
        if not (IS_WIN and self.hwnd and user32.IsWindow(self.hwnd)):
            return
        op = self.cfg["op"]
        ex = user32.GetWindowLongW(self.hwnd, GWL_EXSTYLE)
        if op >= 100:
            if ex & WS_EX_LAYERED:
                user32.SetWindowLongW(self.hwnd, GWL_EXSTYLE, ex & ~WS_EX_LAYERED)
            self.log("不透明度 100%")
            return
        if not ex & WS_EX_LAYERED:
            user32.SetWindowLongW(self.hwnd, GWL_EXSTYLE, ex | WS_EX_LAYERED)
        ok = user32.SetLayeredWindowAttributes(self.hwnd, 0, int(255 * op / 100), LWA_ALPHA)
        self.log(f"不透明度 {op}% ok={bool(ok)}")

    # ------------------------------------------------------------ worker
    def _make_job(self):
        job = kernel32.CreateJobObjectW(None, None)
        if not job:
            raise OSError("CreateJobObject failed")
        info = _EXT_LIMIT()
        info.BasicLimitInformation.LimitFlags = JOB_KILL_ON_CLOSE
        ok = kernel32.SetInformationJobObject(job, 9, ctypes.byref(info), ctypes.sizeof(info))
        if not ok:
            raise OSError(f"SetInformationJobObject failed: {ctypes.get_last_error()}")
        return job

    def _find_window(self, pid: int) -> Optional[int]:
        found: list[int] = []

        def cb(hwnd, _):
            if not user32.IsWindowVisible(hwnd):
                return True
            p = wt.DWORD(0)
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(p))
            buf = ctypes.create_unicode_buffer(256)
            user32.GetWindowTextW(hwnd, buf, 256)
            title_hit = self.title_key in buf.value
            cls = ctypes.create_unicode_buffer(64)
            user32.GetClassNameW(hwnd, cls, 64)
            if title_hit or (p.value == pid and cls.value.startswith("Chrome_WidgetWin")):
                found.append(int(hwnd))
                return False
            return True

        user32.EnumWindows(WNDENUMPROC(cb), 0)
        return found[0] if found else None

    def _run(self, browser: str):
        try:
            _set_thread_dpi()
            self.dpi_scale = max(1.0, user32.GetDpiForSystem() / 96.0)
            try:
                self.cfg = sanitize_cfg(self.cfg_provider() if self.cfg_provider else None)
            except Exception:
                self.cfg = sanitize_cfg(None)
            x, y, win_w, win_h = self._geometry()
            self.profile_dir.mkdir(parents=True, exist_ok=True)

            self.job = self._make_job()
            args = [
                browser, f"--app={self.url_builder()}", f"--user-data-dir={self.profile_dir}",
                "--no-first-run", "--no-default-browser-check", "--disable-extensions",
                "--disable-sync", "--hide-crash-restore-bubble",
                f"--window-size={win_w},{win_h}", f"--window-position={x},{y}",
                # 窗口被盖住 / 在后台时也要继续跑动画与离线结算计时
                "--disable-background-timer-throttling",
                "--disable-renderer-backgrounding",
                "--disable-backgrounding-occluded-windows",
                "--autoplay-policy=no-user-gesture-required",
            ]
            self.proc = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                         stderr=subprocess.DEVNULL, close_fds=True)
            if not kernel32.AssignProcessToJobObject(self.job, wt.HANDLE(int(self.proc._handle))):
                self.log(f"加入 Job 失败 err={ctypes.get_last_error()}（退出联动可能失效）")
                kernel32.CloseHandle(self.job)
                self.job = None
            else:
                self.log("已加入 Job(KILL_ON_JOB_CLOSE)：宿主进程退出时系统会带走小窗")
            self.log(f"已拉起浏览器 pid={self.proc.pid}")

            hwnd = None
            for _ in range(80):  # ≤ 16s
                if self._stop.is_set() or self.proc.poll() is not None:
                    break
                hwnd = self._find_window(self.proc.pid)
                if hwnd:
                    break
                time.sleep(0.2)
            if not hwnd:
                self.state = "error"
                self.log("没找到小窗窗口")
                return
            self.hwnd = hwnd
            self._style_and_shape(x, y, win_w, win_h)
            self._apply_opacity()
            self.visible = True
            self.state = "running"

            self._start_hotkey_thread()

            # 监视：用户手动关了窗口 / 浏览器退出 / 宿主父进程没了 → 收尾
            last_parent_check = 0.0
            while not self._stop.is_set():
                if self.proc.poll() is not None or not user32.IsWindow(self.hwnd):
                    self.log("小窗被关闭，清理")
                    break
                if time.time() - last_parent_check > 2.0:
                    last_parent_check = time.time()
                    if self._parent_pid and not _pid_alive(self._parent_pid):
                        self.log(f"插件进程的父进程 {self._parent_pid} 已退出（NEKO 已关闭），小窗跟着关")
                        break
                time.sleep(0.5)
        except Exception as e:  # noqa: BLE001
            self.state = "error"
            self.log(f"异常：{type(e).__name__}: {e}")
        finally:
            if self.state not in ("closed",):
                try:
                    self.close()
                except Exception:
                    pass

    def _style_and_shape(self, x: int, y: int, w: int, h: int):
        hwnd = self.hwnd
        style = user32.GetWindowLongW(hwnd, GWL_STYLE)
        style &= ~(WS_CAPTION | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX)
        user32.SetWindowLongW(hwnd, GWL_STYLE, style)
        # 必须先 SW_HIDE 再改 WS_EX_TOOLWINDOW，配合 ITaskbarList::DeleteTab 彻底隐藏任务栏图标
        hide_from_taskbar(hwnd, noactivate=True)
        user32.SetWindowPos(hwnd, wt.HWND(HWND_TOPMOST), x, y, w, h,
                            SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW)
        time.sleep(0.4)
        user32.SetWindowPos(hwnd, wt.HWND(HWND_TOPMOST), x, y, w, h,
                            SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW)
        time.sleep(0.4)
        for _ in range(2):
            cx, cy, cw, ch, WW, WH = self._measure_client()
            ins_l, ins_t, ins_r, ins_b = cx, cy, WW - cx - cw, WH - cy - ch
            user32.SetWindowPos(hwnd, wt.HWND(HWND_TOPMOST), x - ins_l, y - ins_t,
                                w + ins_l + ins_r, h + ins_t + ins_b,
                                SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW)
            time.sleep(0.35)
        taskbar_delete_tab(hwnd)
        cx, cy, cw, ch, WW, WH = self._measure_client()
        self.client = (cx, cy, cw, ch)
        self.titlebar_px = cy
        r = wt.RECT()
        user32.GetWindowRect(hwnd, ctypes.byref(r))
        self.win_rect = (r.left, r.top, r.right - r.left, r.bottom - r.top)
        self.log(f"去边框+置顶 window={self.win_rect} client={self.client} dpi×{self.dpi_scale:.2f}")
        self.apply_rects({"mw": 1, "mh": 1, "rects": [[0, 0, 1, 1]]}, initial=True)  # 先缩成一点，等页面报真实轮廓

    def _measure_client(self):
        """渲染子窗口相对顶层窗口的矩形 = 网页内容真正的坐标系（物理像素）。"""
        top = wt.RECT()
        user32.GetWindowRect(self.hwnd, ctypes.byref(top))
        WW, WH = top.right - top.left, top.bottom - top.top
        found: list[tuple[int, int, int, int]] = []

        def cb(h, _):
            cls = ctypes.create_unicode_buffer(80)
            user32.GetClassNameW(h, cls, 80)
            if cls.value.startswith("Chrome_RenderWidgetHostHWND"):
                rr = wt.RECT()
                user32.GetWindowRect(h, ctypes.byref(rr))
                found.append((rr.left - top.left, rr.top - top.top, rr.right - rr.left, rr.bottom - rr.top))
            return True

        user32.EnumChildWindows(self.hwnd, WNDENUMPROC(cb), 0)
        if found:
            cx, cy, cw, ch = found[0]
            return cx, cy, cw, ch, WW, WH
        return 0, 0, WW, WH, WW, WH

    def info(self) -> dict[str, Any]:
        """给页面看的窗口度量（桥的 /info）。"""
        w = h = 0
        if self.client:
            _, _, w, h = self.client
        return {"dpi_scale": self.dpi_scale, "titlebar_px": self.titlebar_px,
                "client_w": w, "client_h": h,
                "visible": self.visible}

    def apply_rects(self, msg: dict, initial: bool = False) -> bool:
        """页面报上来的「当前画面轮廓」→ 窗口区域。

        支持紧凑扁平数组 `r: [x0,y0,x1,y1,...]` 和旧版 `rects: [[x0,y0,x1,y1]...]`。
        坐标是页面低分辨率遮罩的像素；按客户区物理像素等比放大（起点向下取整、终点向上取整），
        并整体下移 titlebar_px（把 Edge 自绘标题栏那一条排除在外）。
        """
        if not (IS_WIN and self.hwnd and self.win_rect):
            return False
        mw, mh = int(msg.get("mw") or 1), int(msg.get("mh") or 1)
        flat_in = msg.get("r")
        rects_in = msg.get("rects")
        if mw < 1 or mh < 1:
            return False
        _set_thread_dpi()
        _, _, W, H = self.win_rect
        cx, cy, CW, CH = self.client
        if CW <= 0 or CH <= 0:
            return False
        cx_end, cy_end = cx + CW, cy + CH
        out: list[tuple[int, int, int, int]] = []
        if isinstance(flat_in, list):
            n_flat = len(flat_in)
            if n_flat > 80000:
                return False
            for i in range(0, n_flat - 3, 4):
                x0, y0, x1, y1 = int(flat_in[i]), int(flat_in[i + 1]), int(flat_in[i + 2]), int(flat_in[i + 3])
                X0 = (x0 * CW) // mw + cx
                X1 = -((-x1 * CW) // mw) + cx
                Y0 = (y0 * CH) // mh + cy
                Y1 = -((-y1 * CH) // mh) + cy
                if X1 > X0 and Y1 > Y0:
                    out.append((cx if X0 < cx else X0, cy if Y0 < cy else Y0,
                                cx_end if X1 > cx_end else X1, cy_end if Y1 > cy_end else Y1))
        elif isinstance(rects_in, list):
            if len(rects_in) > 20000:
                return False
            for r in rects_in:
                x0, y0, x1, y1 = int(r[0]), int(r[1]), int(r[2]), int(r[3])
                X0 = (x0 * CW) // mw + cx
                X1 = -((-x1 * CW) // mw) + cx
                Y0 = (y0 * CH) // mh + cy
                Y1 = -((-y1 * CH) // mh) + cy
                if X1 > X0 and Y1 > Y0:
                    out.append((cx if X0 < cx else X0, cy if Y0 < cy else Y0,
                                cx_end if X1 > cx_end else X1, cy_end if Y1 > cy_end else Y1))
        else:
            return False
        if not out:
            out = [(cx, cy, cx + 1, cy + 1)]
        with self._shape_lock:
            hrgn = region_from_rects(out, W, H)
            if not hrgn:
                self.log(f"ExtCreateRegion 失败 err={ctypes.get_last_error()}")
                return False
            if not user32.SetWindowRgn(self.hwnd, hrgn, True):
                self.log(f"SetWindowRgn 失败 err={ctypes.get_last_error()}")
                gdi32.DeleteObject(hrgn)
                return False
            self.rect_count = len(out)
            self._last_rects = out
            if not initial:
                self._last_msg = msg
                if not self.shape_ready:
                    self.log(f"收到页面轮廓：{len(out)} 个矩形，小窗现身")
                self.shape_ready = True
        return True

    def _mask_image(self, w: int, h: int):
        """当前区域的 L 图（快照用）。"""
        from PIL import Image, ImageDraw

        m = Image.new("L", (w, h), 0)
        d = ImageDraw.Draw(m)
        for x0, y0, x1, y1 in self._last_rects:
            d.rectangle((x0, y0, x1 - 1, y1 - 1), fill=255)
        return m

    # ------------------------------------------------------------ hotkey
    def _start_hotkey_thread(self):
        t = threading.Thread(target=self._hotkey_loop, name="stardust-hotkey", daemon=True)
        t.start()
        self._threads.append(t)

    def _hotkey_loop(self):
        _set_thread_dpi()
        mods, key = self.hotkey
        vk = ord(key.upper())
        self._hk_tid = int(kernel32.GetCurrentThreadId())
        if not user32.RegisterHotKey(None, self.HOTKEY_ID, mods | MOD_NOREPEAT, vk):
            self.hotkey_ok = False
            self.hotkey_err = f"RegisterHotKey failed err={ctypes.get_last_error()}（可能已被别的程序占用）"
            self.log(self.hotkey_err)
            return
        self.hotkey_ok = True
        self.log(f"全局热键 Ctrl+Alt+{key} 已注册")
        msg = wt.MSG()
        try:
            while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                if msg.message == WM_HOTKEY and msg.wParam == self.HOTKEY_ID:
                    self.toggle()
        finally:
            user32.UnregisterHotKey(None, self.HOTKEY_ID)

    # ------------------------------------------------------------ diagnostics
    def selftest_hotkey(self) -> dict[str, Any]:
        """在宿主进程里合成一次 Ctrl+Alt+H 按键（两次），看小窗是否 隐藏→显示。调试用。"""
        user32.keybd_event.argtypes = [ctypes.c_ubyte, ctypes.c_ubyte, wt.DWORD, ctypes.c_size_t]

        def press():
            for vk in (0x11, 0x12, ord(self.hotkey[1])):
                user32.keybd_event(vk, 0, 0, 0)
            time.sleep(0.05)
            for vk in (ord(self.hotkey[1]), 0x12, 0x11):
                user32.keybd_event(vk, 0, 2, 0)

        v0 = self.visible
        r0 = self._rect_now()
        press()
        time.sleep(0.8)
        v1 = self.visible
        shown1 = bool(user32.IsWindowVisible(self.hwnd))
        press()
        time.sleep(0.8)
        v2 = self.visible
        shown2 = bool(user32.IsWindowVisible(self.hwnd))
        r2 = self._rect_now()
        wl, wtop, wr, wb = work_area()
        on_screen = bool(r2 and r2[0] < wr and r2[0] + r2[2] > wl and r2[1] < wb and r2[1] + r2[3] > wtop)
        return {"visible_flag": [v0, v1, v2], "IsWindowVisible_after_press1": shown1,
                "IsWindowVisible_after_press2": shown2, "rect_before": r0, "rect_after": r2,
                "rect_unchanged": r0 == r2, "on_screen": on_screen,
                "ok": (v0, v1, v2) == (True, False, True) and r0 == r2 and on_screen}

    def _rect_now(self):
        _set_thread_dpi()
        r = wt.RECT()
        if not user32.GetWindowRect(self.hwnd, ctypes.byref(r)):
            return None
        return [r.left, r.top, r.right - r.left, r.bottom - r.top]
    def snapshot(self, out_path: Path) -> dict[str, Any]:
        """真实屏幕截图（含桌面背景）：只截挂件所在的那一条，供验证用。"""
        from PIL import ImageGrab

        _set_thread_dpi()
        wl, wtop, wr, wb = work_area()
        pad = 90
        _, _, _, h = self.win_rect or (0, 0, 0, 0)
        box = (wl, max(0, wb - h - pad), wr, wb + 60)
        img = ImageGrab.grab(bbox=box, all_screens=True)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(out_path)
        return {"path": str(out_path), "size": img.size, "bbox": box}

    def snapshot_window(self, out_path: Path) -> dict[str, Any]:
        """PrintWindow 取窗口自身的渲染内容（不依赖屏幕截取权限）；再按轮廓抠掉透明处。"""
        from PIL import Image

        _set_thread_dpi()
        _, _, w, h = self.win_rect
        user32.GetWindowDC.argtypes = [wt.HWND]
        user32.GetWindowDC.restype = ctypes.c_void_p
        user32.ReleaseDC.argtypes = [wt.HWND, ctypes.c_void_p]
        user32.PrintWindow.argtypes = [wt.HWND, ctypes.c_void_p, wt.UINT]
        gdi32.CreateCompatibleDC.argtypes = [ctypes.c_void_p]
        gdi32.CreateCompatibleDC.restype = ctypes.c_void_p
        gdi32.CreateCompatibleBitmap.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int]
        gdi32.CreateCompatibleBitmap.restype = ctypes.c_void_p
        gdi32.SelectObject.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
        gdi32.SelectObject.restype = ctypes.c_void_p
        gdi32.DeleteDC.argtypes = [ctypes.c_void_p]
        gdi32.GetDIBits.argtypes = [ctypes.c_void_p, ctypes.c_void_p, wt.UINT, wt.UINT,
                                    ctypes.c_void_p, ctypes.c_void_p, wt.UINT]

        class BIH(ctypes.Structure):
            _fields_ = [("biSize", wt.DWORD), ("biWidth", wt.LONG), ("biHeight", wt.LONG),
                        ("biPlanes", wt.WORD), ("biBitCount", wt.WORD), ("biCompression", wt.DWORD),
                        ("biSizeImage", wt.DWORD), ("biXPelsPerMeter", wt.LONG),
                        ("biYPelsPerMeter", wt.LONG), ("biClrUsed", wt.DWORD), ("biClrImportant", wt.DWORD)]

        hdc = user32.GetWindowDC(self.hwnd)
        mem = gdi32.CreateCompatibleDC(hdc)
        bmp = gdi32.CreateCompatibleBitmap(hdc, w, h)
        old = gdi32.SelectObject(mem, bmp)
        ok = user32.PrintWindow(self.hwnd, mem, 2)  # PW_RENDERFULLCONTENT
        bih = BIH(ctypes.sizeof(BIH), w, -h, 1, 32, 0, 0, 0, 0, 0, 0)
        buf = ctypes.create_string_buffer(w * h * 4)
        gdi32.GetDIBits(mem, bmp, 0, h, buf, ctypes.byref(bih), 0)
        gdi32.SelectObject(mem, old)
        gdi32.DeleteObject(bmp)
        gdi32.DeleteDC(mem)
        user32.ReleaseDC(self.hwnd, hdc)
        img = Image.frombuffer("RGBA", (w, h), buf.raw, "raw", "BGRA", 0, 1)
        img.putalpha(self._mask_image(w, h))
        out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(out_path)
        return {"path": str(out_path), "size": img.size, "printwindow_ok": bool(ok)}


def probe() -> dict[str, Any]:
    """在 NEKO 的插件进程里自检：这些能力在真实环境里到底有没有。"""
    info: dict[str, Any] = {
        "python": sys.version.split()[0],
        "executable": sys.executable,
        "platform": sys.platform,
        "frozen": bool(getattr(sys, "frozen", False)),
    }
    if not IS_WIN:
        return info
    info["ctypes"] = True
    try:
        info["user32_ok"] = bool(user32.GetDesktopWindow())
        info["thread_dpi_per_monitor_v2"] = _set_thread_dpi()
        info["work_area"] = work_area()
        sid = wt.DWORD(0)
        kernel32.ProcessIdToSessionId(os.getpid(), ctypes.byref(sid))
        info["session_id"] = sid.value
        j = kernel32.CreateJobObjectW(None, None)
        info["job_object_create"] = bool(j)
        if j:
            e = _EXT_LIMIT()
            e.BasicLimitInformation.LimitFlags = JOB_KILL_ON_CLOSE
            info["job_kill_on_close_set"] = bool(
                kernel32.SetInformationJobObject(j, 9, ctypes.byref(e), ctypes.sizeof(e)))
            kernel32.CloseHandle(j)
    except Exception as e:  # noqa: BLE001
        info["win32_error"] = f"{type(e).__name__}: {e}"
    try:
        import PIL
        info["pillow"] = PIL.__version__
        from PIL import ImageGrab
        info["imagegrab"] = ImageGrab is not None
    except Exception as e:  # noqa: BLE001
        info["pillow_error"] = f"{type(e).__name__}: {e}"
    info["browser"] = find_browser()
    return info
