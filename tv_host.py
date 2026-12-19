"""可爱猫耳小电视宿主（路线 B）—— 真实 B 站独立无边框小窗 + 透明抗锯齿猫耳电视边框。

特点：
  1. 用独立 Edge profile（tv-profile）打开真实 B 站（www.bilibili.com），扫码登录一次永久记住，
     支持高清画质、弹幕和账号真实首页/相关推荐流；
  2. 去标题栏、圆角裁切、置顶贴在农场草地上方，配一层纯 Win32 抗锯齿猫耳电视机壳（支持 5 套主题变色，
     点击完全穿透到底层 B 站画面，不额外开第二个浏览器进程）；
  3. 通过本地回环调试口实现 0.1 秒无闪烁切链接（BV号 / B站网址 / 回首页 / 返回）；
  4. 加入 Job Object（随 NEKO 退出自动关闭），并与主小窗 Ctrl+Alt+H 热键同步隐藏/显示。
"""

from __future__ import annotations

import base64
import json
import os
import re
import socket
import struct
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable, Optional

IS_WIN = sys.platform == "win32"

SIZES: dict[str, tuple[int, int]] = {
    "s": (440, 275),
    "m": (540, 336),
    "l": (680, 420),
}

# 5 套主题对应的猫耳电视机壳配色：(机壳顶, 机壳底, 描边, 内耳粉, 指示灯/星光, 按钮点)
BEZEL_THEMES: dict[str, tuple[tuple[int, int, int], ...]] = {
    "sky":      ((218, 242, 255), (252, 232, 247), (92, 166, 228),  (255, 186, 212), (245, 138, 200), (146, 200, 242)),
    "sakura":   ((255, 228, 240), (255, 240, 224), (228, 126, 168), (255, 164, 198), (255, 162, 86),  (247, 178, 206)),
    "night":    ((50, 46, 102),   (36, 33, 78),    (132, 126, 210), (242, 166, 198), (255, 216, 128), (112, 106, 186)),
    "mint":     ((212, 250, 236), (250, 248, 212), (76, 184, 156),  (255, 186, 206), (242, 184, 74),  (138, 218, 196)),
    "obsidian": ((38, 42, 56),    (24, 26, 36),    (94, 118, 154),  (230, 152, 186), (114, 196, 255), (78, 96, 128)),
}

_BV_RE = re.compile(r"\b(BV[0-9A-Za-z]{10})\b")
_AV_RE = re.compile(r"\b(av\d{4,12})\b", re.IGNORECASE)
_ALLOWED_HOSTS = ("bilibili.com", "www.bilibili.com", "m.bilibili.com", "live.bilibili.com", "space.bilibili.com", "passport.bilibili.com", "b23.tv")


def normalize_bili_url(raw: Optional[str]) -> str:
    """把用户输入（空 / BV号 / av号 / B站链接 / b23短链）规范成安全的 https B 站地址。"""
    s = (raw or "").strip()
    if not s or s.lower() in ("home", "index"):
        return "https://www.bilibili.com/"
    if s.lower() == "login":
        return "https://passport.bilibili.com/login"
    # 优先从整段分享文案里提取 BV 号或网址
    m_url = re.search(r"https?://[^\s\u4e00-\u9fff]+", s)
    if m_url:
        u = urllib.parse.urlsplit(m_url.group(0))
        host = (u.hostname or "").lower()
        if any(host == h or host.endswith("." + h) for h in _ALLOWED_HOSTS):
            return urllib.parse.urlunsplit(("https", u.netloc, u.path or "/", u.query, u.fragment))
    m_bv = _BV_RE.search(s)
    if m_bv:
        return f"https://www.bilibili.com/video/{m_bv.group(1)}/"
    m_av = _AV_RE.search(s)
    if m_av:
        return f"https://www.bilibili.com/video/{m_av.group(1).lower()}/"
    raise ValueError("请输入 B 站视频链接、b23.tv 短链或 BV 号")


def sanitize_tv_cfg(c: Optional[dict]) -> dict:
    c = c if isinstance(c, dict) else {}
    sz = c.get("size") if c.get("size") in SIZES else "m"
    al = c.get("al") if c.get("al") in ("left", "center", "right") else "center"
    th = c.get("theme") if c.get("theme") in BEZEL_THEMES else "sky"
    try:
        lift = int(max(40, min(420, float(c.get("lift", 212)))))
    except Exception:
        lift = 212
    return {"size": sz, "al": al, "theme": th, "lift": lift}


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


# 注入小电视内部浏览体验脚本（仅作用于本插件独立 tv-profile 的小电视窗口）：
# 1) 拦截 target="_blank"、a.click() 与 window.open → 点任何视频/推荐都留在小电视内播放，绝不弹新浏览器窗；
# 2) 视频页（兼容 /video/ 与 /zh-Hans/video/ 等前缀）自动进入「纯净播放器模式」：隐藏导航/评论/弹幕输入条，
#    视频画面 100% 铺满小电视；播完或点右上角按钮切回推荐列表，点下一个推荐又自动回满屏播；
# 3) 首页 / 推荐 / 登录页与弹窗按小电视宽高自动等比缩放，保证二维码与登录按钮 100% 完整居中不裁切。
_TV_ENHANCE_JS = r"""(function(){
  if (window.__snTvInstalled) { window.__snTvRefresh && window.__snTvRefresh(); return; }
  window.__snTvInstalled = true;
  if (typeof window.__snPlayerMode === 'undefined') window.__snPlayerMode = true;
  var lastPath = location.pathname || '';
  var lastTheater = null;

  // 1. 禁止弹出新浏览器窗口：全部改为当前小电视内跳转
  function stripTarget(e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (!href || href.indexOf('javascript:') === 0) return;
    if (a.target && a.target !== '_self') a.target = '_self';
  }
  document.addEventListener('mousedown', stripTarget, true);
  document.addEventListener('click', stripTarget, true);
  try {
    var _origAnchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function() {
      if (this.target && this.target !== '_self') this.target = '_self';
      return _origAnchorClick.apply(this, arguments);
    };
  } catch (e) {}
  try {
    var _origOpen = window.open;
    window.open = function(u) {
      if (typeof u === 'string' && u && u.indexOf('javascript:') !== 0) {
        location.href = u;
        return window;
      }
      return _origOpen ? _origOpen.apply(this, arguments) : null;
    };
  } catch (e) {}

  // 2. 纯净播放器样式 + 禁止触发 B 站自带偏移小窗(data-screen="mini") + 弹幕即时生效 + 登录页精简
  function ensureStyle() {
    if (document.getElementById('sn-tv-style') || !document.head) return;
    var st = document.createElement('style');
    st.id = 'sn-tv-style';
    st.textContent = [
      'html.sn-tv-theater, html.sn-tv-theater body { overflow: hidden !important; background: #000 !important; margin: 0 !important; padding: 0 !important; width: 100vw !important; height: 100vh !important; }',
      'html.sn-tv-theater #biliMainHeader, html.sn-tv-theater .bili-header, html.sn-tv-theater .fixed-header, html.sn-tv-theater .right-container, html.sn-tv-theater .left-container-under-player, html.sn-tv-theater #commentapp, html.sn-tv-theater .video-info-container, html.sn-tv-theater .video-toolbar-container, html.sn-tv-theater #arc_toolbar_report, html.sn-tv-theater .video-tag-container, html.sn-tv-theater .ad-report, html.sn-tv-theater .pop-live-small-mode, html.sn-tv-theater .fixed-sidenav-storage { display: none !important; }',
      // 保留 #playerWrap 正常流高度，避免 B 站 IntersectionObserver 误判滚动出屏而触发 data-screen="mini" 偏移小窗！
      'html.sn-tv-theater .player-wrap, html.sn-tv-theater #playerWrap { min-height: 100vh !important; margin: 0 !important; padding: 0 !important; }',
      'html.sn-tv-theater #bilibili-player, html.sn-tv-theater .bpx-player-container, html.sn-tv-theater .bpx-player-container[data-screen="mini"], html.sn-tv-theater .bpx-player-container[data-screen="normal"] { position: fixed !important; inset: 0 !important; left: 0 !important; top: 0 !important; right: 0 !important; bottom: 0 !important; width: 100vw !important; height: 100vh !important; min-width: 100vw !important; min-height: 100vh !important; max-width: 100vw !important; max-height: 100vh !important; margin: 0 !important; padding: 0 !important; transform: none !important; box-shadow: none !important; border-radius: 0 !important; z-index: 99990 !important; background: #000 !important; }',
      'html.sn-tv-theater .bpx-player-primary-area, html.sn-tv-theater .bpx-player-video-area, html.sn-tv-theater .bpx-player-video-perch, html.sn-tv-theater .bpx-player-video-wrap { width: 100% !important; height: 100% !important; max-width: 100vw !important; max-height: 100vh !important; margin: 0 !important; padding: 0 !important; left: 0 !important; top: 0 !important; transform: none !important; box-shadow: none !important; }',
      'html.sn-tv-theater .bpx-player-video-wrap video, html.sn-tv-theater .bpx-player-video-wrap bwp-video { width: 100% !important; height: 100% !important; object-fit: contain !important; }',
      'html.sn-tv-theater .bpx-player-dm-wrap, html.sn-tv-theater .bpx-player-row-dm-wrap, html.sn-tv-theater .bpx-player-dm-mask-wrap { width: 100% !important; height: 100% !important; }',
      // 用 0 高度隐藏底部弹幕发送栏而不是 display:none，确保弹幕引擎与开关在首帧就正常挂载显示弹幕
      'html.sn-tv-theater .bpx-player-sending-area { height: 0 !important; min-height: 0 !important; max-height: 0 !important; overflow: hidden !important; opacity: 0 !important; pointer-events: none !important; border: 0 !important; padding: 0 !important; margin: 0 !important; }',
      'html.sn-tv-theater .bpx-player-mini-warp, html.sn-tv-theater .bpx-player-mini-close, html.sn-tv-theater .bpx-player-mini-back { display: none !important; }',
      'html.sn-tv-passport body { overflow-x: hidden !important; }',
      'html.sn-tv-passport .top-header, html.sn-tv-passport .top-banner, html.sn-tv-passport .top_banner, html.sn-tv-passport .login-banner, html.sn-tv-passport .bili-header, html.sn-tv-passport .international-header, html.sn-tv-passport .footer { display: none !important; }',
      'html.sn-tv-home, html.sn-tv-home body { overflow-x: hidden !important; }',
      '#sn-tv-pill { position: fixed; right: 10px; top: 10px; z-index: 2147483640; padding: 4px 11px; border-radius: 999px; border: 1.5px solid rgba(255,255,255,0.62); background: rgba(24,28,44,0.74); color: #fff; font: 700 12px/1.3 "Microsoft YaHei UI",sans-serif; cursor: pointer; opacity: 0.28; transition: opacity .18s, transform .15s; backdrop-filter: blur(4px); }',
      '#sn-tv-pill:hover { opacity: 0.96; transform: scale(1.04); }',
      'html:not(.sn-tv-browse):not(.sn-tv-theater) #sn-tv-pill { display: none; }',
      'html.sn-tv-theater #sn-tv-pill, html.sn-tv-browse #sn-tv-pill { display: block !important; }'
    ].join('\n');
    document.head.appendChild(st);
  }

  function ensurePill() {
    if (!document.body || document.getElementById('sn-tv-pill')) return;
    var b = document.createElement('button');
    b.id = 'sn-tv-pill';
    b.textContent = '📋 选推荐';
    b.title = '切换纯净播放器 / 推荐列表';
    b.onclick = function(e) {
      e.stopPropagation();
      window.__snPlayerMode = !window.__snPlayerMode;
      window.__snTvRefresh();
    };
    document.body.appendChild(b);
  }

  function isVideoUrl() {
    return /^(\/[a-zA-Z]{2,3}(?:-[a-zA-Z]{2,4})?)?\/(video|bangumi\/play|list|festival)\//.test(location.pathname || '');
  }
  function isPassport() {
    return location.hostname === 'passport.bilibili.com';
  }
  function hasLoginPopup() {
    if (isPassport()) return true;
    return !!document.querySelector('.bili-mini-mask, .bili-mini-login-wrapper, .login-panel-popover, .bili-login-modal, iframe[src*="passport.bilibili.com"]');
  }
  function hasPlayer() {
    return !!document.querySelector('#bilibili-player video, .bpx-player-video-wrap video, #bilibili-player bwp-video, .bpx-player-container');
  }

  function nudgeLayout() {
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }

  // 彻底阻止 B 站把播放器切进自带的偏移小窗(data-screen="mini")——它既会把画面挤歪又会默认关掉弹幕！
  function guardNoMini() {
    var c = document.querySelector('.bpx-player-container');
    if (!c) return;
    if (c.getAttribute('data-screen') === 'mini') {
      try {
        c.setAttribute('data-screen', 'normal');
        c.style.left = '0px';
        c.style.top = '0px';
        c.style.right = '0px';
        c.style.bottom = '0px';
        c.style.transform = 'none';
      } catch (e) {}
      try { window.scrollTo(0, 0); } catch (e) {}
      nudgeLayout();
    }
    if (!c.__snMiniGuard && window.MutationObserver) {
      c.__snMiniGuard = true;
      var mo = new MutationObserver(function() {
        if (document.documentElement.classList.contains('sn-tv-theater') && c.getAttribute('data-screen') === 'mini') {
          c.setAttribute('data-screen', 'normal');
          c.style.left = '0px'; c.style.top = '0px'; c.style.right = '0px'; c.style.bottom = '0px'; c.style.transform = 'none';
          try { window.scrollTo(0, 0); } catch (e) {}
          nudgeLayout();
        }
      });
      mo.observe(c, { attributes: true, attributeFilter: ['data-screen', 'style'] });
    }
  }

  function bindVideoEvents() {
    var v = document.querySelector('#bilibili-player video, .bpx-player-video-wrap video');
    if (v && !v.__snEndBound) {
      v.__snEndBound = true;
      v.addEventListener('ended', function() {
        // 视频播完自动退出纯净全屏，立刻露出右侧/下方推荐视频方便点下一个！
        window.__snPlayerMode = false;
        window.__snTvRefresh();
      });
      // 视频元数据就绪或开始播放后，再轻推一次 resize，确保弹幕轨道按 100% 画幅立刻出现无需手切开关
      var onPlayReady = function() {
        guardNoMini();
        nudgeLayout();
        setTimeout(nudgeLayout, 450);
        setTimeout(nudgeLayout, 1300);
      };
      v.addEventListener('loadedmetadata', onPlayReady, { once: true });
      v.addEventListener('playing', onPlayReady, { once: true });
    }
  }

  function refresh() {
    ensureStyle();
    ensurePill();
    var curPath = location.pathname || '';
    if (curPath !== lastPath) {
      lastPath = curPath;
      // SPA 切到新视频时自动回到纯净播放器模式
      if (isVideoUrl()) window.__snPlayerMode = true;
    }
    var vid = isVideoUrl();
    var pass = isPassport();
    var login = hasLoginPopup();
    var wantTheater = vid && window.__snPlayerMode && !login;
    var theater = wantTheater && hasPlayer();
    var root = document.documentElement;
    if (!root) return;
    root.classList.toggle('sn-tv-theater', theater);
    root.classList.toggle('sn-tv-browse', vid && !theater);
    root.classList.toggle('sn-tv-passport', pass);
    root.classList.toggle('sn-tv-home', !vid && !login);
    var pill = document.getElementById('sn-tv-pill');
    if (pill) pill.textContent = theater ? '📋 选推荐' : '🎬 满屏播';
    if (wantTheater) {
      // 视频页还没挂载完也先保持 zoom=1 + scroll(0,0)，防止播放器在 zoom=0.48 下算出错误初始尺寸！
      root.style.zoom = '1';
      if (theater) {
        if (window.scrollY > 0 || window.scrollX > 0) { try { window.scrollTo(0, 0); } catch (e) {} }
        guardNoMini();
        bindVideoEvents();
      }
    } else {
      var iw = window.innerWidth || 540;
      var ih = window.innerHeight || 336;
      var z;
      if (pass) {
        // passport.bilibili.com 自身布局宽约 1100px，同时保证高度也能一屏看完二维码+登录按钮
        z = Math.min(iw / 1140, ih / 580);
      } else if (login) {
        // 站内登录弹窗约 840x460
        z = Math.min(iw / 900, ih / 500);
      } else {
        // 首页/推荐列表：把 1140px 宽的卡片排布缩进小电视，杜绝底部横向滚动条
        z = iw / (vid ? 1140 : 1150);
      }
      z = Math.max(0.36, Math.min(1, z));
      root.style.zoom = z.toFixed(3);
    }
    if (theater !== lastTheater) {
      lastTheater = theater;
      nudgeLayout();
      if (theater) {
        setTimeout(function() { guardNoMini(); nudgeLayout(); }, 350);
        setTimeout(function() { guardNoMini(); nudgeLayout(); }, 1200);
      }
    }
    if (vid) bindVideoEvents();
  }

  window.__snTvTelemetry = function() {
    var vid = isVideoUrl();
    var v = document.querySelector('#bilibili-player video, .bpx-player-video-wrap video');
    var mBv = (location.pathname || '').match(/\/(BV[0-9A-Za-z]{10}|av\d+|ep\d+|ss\d+)/i);
    var tEl = document.querySelector('h1.video-title, .video-title, .mediainfo_mediaTitle__Zyiqh');
    var title = (tEl && tEl.textContent ? tEl.textContent : (document.title || '')).replace(/\s*[-_]\s*哔哩哔哩.*$/, '').trim().slice(0, 48);
    var upEl = document.querySelector('.up-name, .staff-name, .up-info-container .name');
    var up = upEl && upEl.textContent ? upEl.textContent.trim().slice(0, 20) : '';
    var dms = [];
    var dmNodes = document.querySelectorAll('.bpx-player-row-dm-wrap .bili-dm, .b-danmaku');
    for (var i = 0; i < dmNodes.length && dms.length < 5; i++) {
      var txt = (dmNodes[i].textContent || '').trim();
      if (txt.length >= 2 && txt.length <= 22 && dms.indexOf(txt) < 0) dms.push(txt);
    }
    return {
      isVideo: vid,
      bvid: mBv ? mBv[1] : '',
      title: title,
      up: up,
      playing: !!(v && !v.paused && !v.ended && v.readyState >= 2),
      paused: !!(v && v.paused),
      ended: !!(v && v.ended),
      time: v && isFinite(v.currentTime) ? Math.floor(v.currentTime) : 0,
      duration: v && isFinite(v.duration) ? Math.floor(v.duration) : 0,
      dmCount: dmNodes.length,
      dmLines: dms
    };
  };

  window.__snTvRefresh = refresh;
  window.__snSetPlayerMode = function(on) { window.__snPlayerMode = !!on; refresh(); };
  window.addEventListener('resize', refresh);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();
  setInterval(refresh, 650);
})();"""


class _CdpSession:
    """持久化的本机单连接极简 RFC6455 CDP 客户端（零外部依赖）。"""

    def __init__(self, port: int):
        self.port = port
        self.sock: Optional[socket.socket] = None
        self.ws_url: Optional[str] = None
        self.main_tab_id: Optional[str] = None
        self._id = 0
        self._lock = threading.Lock()

    def close(self):
        with self._lock:
            if self.sock:
                try:
                    self.sock.close()
                except Exception:
                    pass
                self.sock = None
                self.ws_url = None
                self.main_tab_id = None

    def _list_pages(self) -> list[dict]:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json/list", timeout=2.5) as r:
                tabs = json.loads(r.read().decode("utf-8"))
            return [t for t in tabs if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]
        except Exception:
            return []

    def _pick_main_page(self, pages: list[dict]) -> Optional[dict]:
        if not pages:
            return None
        # 优先保留已锁定的主标签页（且不是 edge://sync-confirmation 这类内置页）
        if self.main_tab_id:
            cur = next((t for t in pages if t.get("id") == self.main_tab_id), None)
            if cur and not (cur.get("url") or "").startswith(("edge://", "chrome://", "devtools://")):
                return cur
        # 优先挑选真实 http/https 页面，跳过 Edge 首次启动的 edge://sync-confirmation
        http_page = next((t for t in pages if (t.get("url") or "").startswith(("http://", "https://"))), None)
        return http_page or pages[0]

    def _find_ws_url(self) -> Optional[str]:
        target = self._pick_main_page(self._list_pages())
        if not target:
            return None
        self.main_tab_id = target.get("id")
        return target.get("webSocketDebuggerUrl")

    def _absorb_extra_tabs_locked(self):
        """兜底拦截：若网页仍通过未知手段弹出了第二个 Edge 标签/窗口，立刻关闭并把网址拉回本小电视！"""
        pages = self._list_pages()
        if len(pages) <= 1:
            return
        main = self._pick_main_page(pages)
        if not main:
            return
        self.main_tab_id = main.get("id")
        redirect_url: Optional[str] = None
        for t in pages:
            tid = t.get("id")
            if not tid or tid == self.main_tab_id:
                continue
            u = (t.get("url") or "").strip()
            if u.startswith(("http://", "https://")):
                redirect_url = u
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json/close/{tid}", timeout=1.5).read()
            except Exception:
                pass
        if redirect_url:
            try:
                safe = normalize_bili_url(redirect_url)
            except ValueError:
                safe = redirect_url if redirect_url.startswith(("http://", "https://")) else None
            if safe:
                self._send_raw_locked("Page.navigate", {"url": safe})

    def _ensure_locked(self) -> bool:
        url = self._find_ws_url()
        if not url:
            return False
        if self.sock and self.ws_url == url:
            return True
        if self.sock:
            try:
                self.sock.close()
            except Exception:
                pass
            self.sock = None
        u = urllib.parse.urlsplit(url)
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            f"GET {u.path} HTTP/1.1\r\n"
            f"Host: 127.0.0.1:{self.port}\r\n"
            f"Upgrade: websocket\r\n"
            f"Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            f"Sec-WebSocket-Version: 13\r\n\r\n"
        ).encode("ascii")
        try:
            sock = socket.create_connection(("127.0.0.1", self.port), timeout=3.0)
            sock.sendall(req)
            buf = b""
            while b"\r\n\r\n" not in buf and len(buf) < 4096:
                chunk = sock.recv(1024)
                if not chunk:
                    sock.close()
                    return False
                buf += chunk
            if b"101" not in buf.split(b"\r\n", 1)[0]:
                sock.close()
                return False
            sock.settimeout(0.25)
            self.sock = sock
            self.ws_url = url
            # 连接建立立刻注册持久化注入脚本，保证后续每次跳转自动生效
            self._send_raw_locked("Page.enable", {})
            self._send_raw_locked("Page.addScriptToEvaluateOnNewDocument", {"source": _TV_ENHANCE_JS})
            self._send_raw_locked("Runtime.evaluate", {"expression": _TV_ENHANCE_JS})
            return True
        except Exception:
            return False

    def _send_raw_locked(self, method: str, params: dict) -> bool:
        if not self.sock:
            return False
        self._id += 1
        payload = json.dumps({"id": self._id, "method": method, "params": params}, ensure_ascii=False).encode("utf-8")
        mask = os.urandom(4)
        masked = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
        n = len(payload)
        if n < 126:
            hdr = bytes([0x81, 0x80 | n]) + mask
        elif n < 65536:
            hdr = struct.pack("!BBH", 0x81, 0x80 | 126, n) + mask
        else:
            hdr = struct.pack("!BBQ", 0x81, 0x80 | 127, n) + mask
        try:
            self.sock.sendall(hdr + masked)
            # 顺手排空一点读缓冲区，避免内核缓冲塞满
            try:
                while self.sock.recv(4096):
                    pass
            except Exception:
                pass
            return True
        except Exception:
            try:
                self.sock.close()
            except Exception:
                pass
            self.sock = None
            self.ws_url = None
            return False

    def send(self, method: str, params: Optional[dict] = None) -> bool:
        with self._lock:
            if not self._ensure_locked():
                return False
            if self._send_raw_locked(method, params or {}):
                return True
            if self._ensure_locked():
                return self._send_raw_locked(method, params or {})
            return False

    def _recv_exact_locked(self, n: int) -> Optional[bytes]:
        buf = bytearray()
        while len(buf) < n:
            chunk = self.sock.recv(n - len(buf))
            if not chunk:
                return None
            buf.extend(chunk)
        return bytes(buf)

    def _read_ws_frame_locked(self) -> Optional[dict]:
        hdr = self._recv_exact_locked(2)
        if not hdr:
            return None
        op = hdr[0] & 0x0F
        ln = hdr[1] & 0x7F
        if ln == 126:
            ext = self._recv_exact_locked(2)
            if not ext:
                return None
            ln = struct.unpack("!H", ext)[0]
        elif ln == 127:
            ext = self._recv_exact_locked(8)
            if not ext:
                return None
            ln = struct.unpack("!Q", ext)[0]
        payload = self._recv_exact_locked(ln) if ln else b""
        if payload is None:
            return None
        if op == 1:
            try:
                return json.loads(payload.decode("utf-8", errors="ignore"))
            except Exception:
                return None
        return None

    def eval_json(self, expression: str, timeout: float = 0.5) -> Any:
        """同步执行一段 JS 并取回 JSON 返回值（用于实时读取 B 站播放状态、标题与飘过弹幕）。"""
        with self._lock:
            if not self._ensure_locked() or not self.sock:
                return None
            # 先清掉未读事件帧，防止旧消息干扰
            self.sock.settimeout(0.02)
            try:
                while self.sock.recv(4096):
                    pass
            except Exception:
                pass
            self._id += 1
            req_id = self._id
            payload = json.dumps({
                "id": req_id,
                "method": "Runtime.evaluate",
                "params": {"expression": expression, "returnByValue": True},
            }, ensure_ascii=False).encode("utf-8")
            mask = os.urandom(4)
            masked = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
            n = len(payload)
            if n < 126:
                hdr = bytes([0x81, 0x80 | n]) + mask
            elif n < 65536:
                hdr = struct.pack("!BBH", 0x81, 0x80 | 126, n) + mask
            else:
                hdr = struct.pack("!BBQ", 0x81, 0x80 | 127, n) + mask
            try:
                self.sock.settimeout(timeout)
                self.sock.sendall(hdr + masked)
                deadline = time.monotonic() + timeout
                while time.monotonic() < deadline:
                    msg = self._read_ws_frame_locked()
                    if isinstance(msg, dict) and msg.get("id") == req_id:
                        res = (msg.get("result") or {}).get("result") or {}
                        return res.get("value")
                return None
            except Exception:
                try:
                    self.sock.close()
                except Exception:
                    pass
                self.sock = None
                self.ws_url = None
                return None
            finally:
                if self.sock:
                    try:
                        self.sock.settimeout(0.25)
                    except Exception:
                        pass

    def keepalive(self):
        """检查目标页是否换了进程（如跨子域跳转），并兜底回收任何意外弹出的新标签页。"""
        with self._lock:
            if not self._ensure_locked():
                return
            self._absorb_extra_tabs_locked()
            try:
                while self.sock and self.sock.recv(4096):
                    pass
            except Exception:
                pass


def render_bezel_image(sw: int, sh: int, dpi: float, theme: str = "sky"):
    """用 Pillow 2x 超采样绘制可爱猫耳电视机壳（RGBA，屏幕内洞完全透明 alpha=0）。"""
    from PIL import Image, ImageDraw

    pl = max(8, round(11 * dpi))
    pr = max(8, round(11 * dpi))
    pt = max(24, round(32 * dpi))
    pb = max(14, round(19 * dpi))
    W, H = sw + pl + pr, sh + pt + pb
    S = 2  # 2x supersampling for silky smooth curves
    w2, h2 = W * S, H * S
    pl2, pt2, pb2 = pl * S, pt * S, pb * S
    sw2, sh2 = sw * S, sh * S

    c_top, c_bot, c_bd, c_ear, c_star, c_dot = BEZEL_THEMES.get(theme, BEZEL_THEMES["sky"])
    img = Image.new("RGBA", (w2, h2), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 1. 可爱小天线（中间偏右一点，顶端一颗小星光圆珠）
    ax = w2 // 2 + round(18 * dpi * S)
    ay0 = pt2 - round(24 * dpi * S)
    ay1 = pt2 - round(4 * dpi * S)
    d.line([(ax - round(8 * dpi * S), ay1), (ax + round(4 * dpi * S), ay0)], fill=c_bd + (255,), width=max(2, round(2.4 * dpi * S)))
    sr = round(4.5 * dpi * S)
    d.ellipse((ax + round(4 * dpi * S) - sr, ay0 - sr, ax + round(4 * dpi * S) + sr, ay0 + sr), fill=c_star + (255,), outline=c_bd + (255,), width=max(2, round(1.8 * dpi * S)))

    # 2. 顶部的两只软萌猫耳
    body_top = pt2 - round(10 * dpi * S)
    for side in (-1, 1):
        cx = w2 // 2 + side * round(min(sw * 0.28, 120) * dpi * S)
        ew = round(22 * dpi * S)
        eh = round(22 * dpi * S)
        pts = [(cx - ew, body_top + round(6 * dpi * S)), (cx + side * round(3 * dpi * S), body_top - eh), (cx + ew, body_top + round(6 * dpi * S))]
        d.polygon(pts, fill=c_top + (255,))
        d.line(pts + [pts[0]], fill=c_bd + (255,), width=max(2, round(2.5 * dpi * S)), joint="curve")
        # 粉色内耳
        in_pts = [(cx - ew * 0.52, body_top + round(2 * dpi * S)), (cx + side * round(2 * dpi * S), body_top - eh * 0.56), (cx + ew * 0.52, body_top + round(2 * dpi * S))]
        d.polygon(in_pts, fill=c_ear + (255,))

    # 3. 电视圆角外机身（柔和竖向渐变）
    rad = round(18 * dpi * S)
    body_rect = (round(2 * dpi * S), body_top, w2 - round(2 * dpi * S), h2 - round(2 * dpi * S))
    mask = Image.new("L", (w2, h2), 0)
    ImageDraw.Draw(mask).rounded_rectangle(body_rect, radius=rad, fill=255)
    grad = Image.new("RGBA", (w2, h2), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    y_a, y_b = int(body_rect[1]), int(body_rect[3])
    span = max(1, y_b - y_a)
    for y in range(y_a, y_b + 1):
        k = (y - y_a) / span
        col = tuple(int(c_top[i] + (c_bot[i] - c_top[i]) * k) for i in range(3)) + (255,)
        gd.line([(body_rect[0], y), (body_rect[2], y)], fill=col)
    img.paste(grad, (0, 0), mask)
    d.rounded_rectangle(body_rect, radius=rad, outline=c_bd + (255,), width=max(2, round(2.6 * dpi * S)))

    # 4. 底部下巴装饰：发光小电源灯 + 两颗圆润旋钮点
    chin_y = pt2 + sh2 + pb2 // 2
    prad = round(3.8 * dpi * S)
    px = w2 // 2
    d.ellipse((px - prad, chin_y - prad, px + prad, chin_y + prad), fill=c_star + (255,), outline=c_bd + (255,), width=max(1, round(1.3 * dpi * S)))
    for dx in (-18, -10, 10, 18):
        dr = round(2.3 * dpi * S)
        cx2 = px + round(dx * dpi * S)
        d.ellipse((cx2 - dr, chin_y - dr, cx2 + dr, chin_y + dr), fill=c_dot + (255,))

    # 5. 中央屏幕内洞：完全挖空（alpha = 0）+ 精致内边框
    scr_rect = (pl2, pt2, pl2 + sw2, pt2 + sh2)
    srad = round(12 * dpi * S)
    hole = Image.new("L", (w2, h2), 255)
    ImageDraw.Draw(hole).rounded_rectangle(scr_rect, radius=srad, fill=0)
    a_ch = img.getchannel("A")
    from PIL import ImageChops
    img.putalpha(ImageChops.multiply(a_ch, hole))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle(scr_rect, radius=srad, outline=c_bd + (255,), width=max(2, round(2.2 * dpi * S)))

    out = img.resize((W, H), Image.LANCZOS)
    return out, (pl, pt, pr, pb)


if IS_WIN:
    import ctypes
    from ctypes import wintypes as wt

    _u32 = ctypes.WinDLL("user32", use_last_error=True)
    _g32 = ctypes.WinDLL("gdi32", use_last_error=True)
    _k32 = ctypes.WinDLL("kernel32", use_last_error=True)

    _u32.CreateWindowExW.argtypes = [wt.DWORD, wt.LPCWSTR, wt.LPCWSTR, wt.DWORD,
                                     ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                                     wt.HWND, wt.HMENU, wt.HINSTANCE, ctypes.c_void_p]
    _u32.CreateWindowExW.restype = wt.HWND
    _u32.DestroyWindow.argtypes = [wt.HWND]
    _u32.GetDC.argtypes = [wt.HWND]
    _u32.GetDC.restype = ctypes.c_void_p
    _u32.ReleaseDC.argtypes = [wt.HWND, ctypes.c_void_p]
    _u32.UpdateLayeredWindow.argtypes = [wt.HWND, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p,
                                         ctypes.c_void_p, ctypes.c_void_p, wt.DWORD, ctypes.c_void_p, wt.DWORD]
    _u32.UpdateLayeredWindow.restype = wt.BOOL
    _g32.CreateRoundRectRgn.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int]
    _g32.CreateRoundRectRgn.restype = wt.HRGN
    _g32.CreateCompatibleDC.argtypes = [ctypes.c_void_p]
    _g32.CreateCompatibleDC.restype = ctypes.c_void_p
    _g32.DeleteDC.argtypes = [ctypes.c_void_p]
    _g32.SelectObject.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
    _g32.SelectObject.restype = ctypes.c_void_p
    _g32.CreateDIBSection.argtypes = [ctypes.c_void_p, ctypes.c_void_p, wt.UINT,
                                      ctypes.POINTER(ctypes.c_void_p), wt.HANDLE, wt.DWORD]
    _g32.CreateDIBSection.restype = ctypes.c_void_p
    _g32.DeleteObject.argtypes = [ctypes.c_void_p]

    class _BLEND(ctypes.Structure):
        _fields_ = [("BlendOp", ctypes.c_ubyte), ("BlendFlags", ctypes.c_ubyte),
                    ("SourceConstantAlpha", ctypes.c_ubyte), ("AlphaFormat", ctypes.c_ubyte)]

    class _BIH(ctypes.Structure):
        _fields_ = [("biSize", wt.DWORD), ("biWidth", wt.LONG), ("biHeight", wt.LONG),
                    ("biPlanes", wt.WORD), ("biBitCount", wt.WORD), ("biCompression", wt.DWORD),
                    ("biSizeImage", wt.DWORD), ("biXPelsPerMeter", wt.LONG), ("biYPelsPerMeter", wt.LONG),
                    ("biClrUsed", wt.DWORD), ("biClrImportant", wt.DWORD)]


class _BezelWindow:
    """纯 Win32 透明点击穿透叠加层：给 B 站小窗套上抗锯齿猫耳电视机壳。"""

    def __init__(self, log: Optional[Callable[[str], None]] = None):
        self.log = log
        self.hwnd: Optional[int] = None
        self._stop = threading.Event()
        self._cmd_q: list[tuple] = []
        self._lock = threading.Lock()
        self._tid: Optional[int] = None
        self._thread: Optional[threading.Thread] = None

    def start(self, x: int, y: int, sw: int, sh: int, dpi: float, theme: str):
        if not IS_WIN:
            return
        self.stop()
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, args=(x, y, sw, sh, dpi, theme), name="stardust-tv-bezel", daemon=True)
        self._thread.start()

    def update(self, x: int, y: int, sw: int, sh: int, dpi: float, theme: str, visible: bool = True):
        if not (IS_WIN and self.hwnd):
            return
        with self._lock:
            self._cmd_q.append(("paint", x, y, sw, sh, dpi, theme, visible))
        if self._tid:
            _u32.PostThreadMessageW(self._tid, 0x0401, 0, 0)  # WM_USER+1

    def set_visible(self, show: bool):
        if not (IS_WIN and self.hwnd):
            return
        with self._lock:
            self._cmd_q.append(("vis", show))
        if self._tid:
            _u32.PostThreadMessageW(self._tid, 0x0401, 0, 0)

    def stop(self):
        self._stop.set()
        if IS_WIN and self._tid:
            _u32.PostThreadMessageW(self._tid, 0x0012, 0, 0)  # WM_QUIT
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=1.5)
        self.hwnd = None
        self._tid = None

    def _paint(self, x: int, y: int, sw: int, sh: int, dpi: float, theme: str, visible: bool):
        if not self.hwnd:
            return
        from PIL import Image, ImageChops

        img, (pl, pt, pr, pb) = render_bezel_image(sw, sh, dpi, theme)
        W, H = img.size
        # 预乘 BGRA（UpdateLayeredWindow 要求，用 Pillow C 通道乘法 <5ms）
        r, g, b, a = img.split()
        out = Image.merge("RGBA", (ImageChops.multiply(b, a), ImageChops.multiply(g, a), ImageChops.multiply(r, a), a)).tobytes()
        hdc_scr = _u32.GetDC(None)
        hdc_mem = _g32.CreateCompatibleDC(hdc_scr)
        bih = _BIH(biSize=ctypes.sizeof(_BIH), biWidth=W, biHeight=-H, biPlanes=1, biBitCount=32, biCompression=0)
        bits = ctypes.c_void_p()
        hbmp = _g32.CreateDIBSection(hdc_mem, ctypes.byref(bih), 0, ctypes.byref(bits), None, 0)
        old = _g32.SelectObject(hdc_mem, hbmp)
        ctypes.memmove(bits, bytes(out), len(out))
        pt_dst = wt.POINT(x - pl, y - pt)
        sz = wt.SIZE(W, H)
        pt_src = wt.POINT(0, 0)
        blend = _BLEND(0, 0, 255, 1)  # AC_SRC_OVER, AC_SRC_ALPHA
        _u32.UpdateLayeredWindow(self.hwnd, hdc_scr, ctypes.byref(pt_dst), ctypes.byref(sz),
                                 hdc_mem, ctypes.byref(pt_src), 0, ctypes.byref(blend), 2)
        _g32.SelectObject(hdc_mem, old)
        _g32.DeleteObject(hbmp)
        _g32.DeleteDC(hdc_mem)
        _u32.ReleaseDC(None, hdc_scr)
        if visible:
            _u32.ShowWindow(self.hwnd, 4)  # SW_SHOWNOACTIVATE
            _u32.SetWindowPos(self.hwnd, wt.HWND(-1), 0, 0, 0, 0, 0x0010 | 0x0001 | 0x0002 | 0x0040)

    def _run(self, x: int, y: int, sw: int, sh: int, dpi: float, theme: str):
        try:
            _u32.SetThreadDpiAwarenessContext(ctypes.c_void_p(-4))
            self._tid = int(_k32.GetCurrentThreadId())
            # 使用系统内置 Static 类，无需注册自定义 WndProc
            ex = 0x00080000 | 0x00000020 | 0x00000008 | 0x00000080 | 0x08000000  # LAYERED|TRANSPARENT|TOPMOST|TOOLWINDOW|NOACTIVATE
            self.hwnd = _u32.CreateWindowExW(ex, "Static", "星屑小电视框", 0x80000000, 0, 0, 10, 10, None, None, None, None)
            if not self.hwnd:
                return
            self._paint(x, y, sw, sh, dpi, theme, True)
            msg = wt.MSG()
            while not self._stop.is_set() and _u32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                if msg.message == 0x0401:
                    with self._lock:
                        cmds = self._cmd_q[:]
                        self._cmd_q.clear()
                    for c in cmds:
                        if c[0] == "paint":
                            self._paint(*c[1:])
                        elif c[0] == "vis":
                            _u32.ShowWindow(self.hwnd, 4 if c[1] else 0)
                            if c[1]:
                                _u32.SetWindowPos(self.hwnd, wt.HWND(-1), 0, 0, 0, 0, 0x0010 | 0x0001 | 0x0002 | 0x0040)
        except Exception as e:  # noqa: BLE001
            if self.log:
                self.log(f"tv bezel err: {type(e).__name__}: {e}")
        finally:
            if self.hwnd:
                try:
                    _u32.DestroyWindow(self.hwnd)
                except Exception:
                    pass
                self.hwnd = None


class MiniTV:
    """独立置顶无边框 B 站小电视（登录态持久化 + 实时猫耳边框 + 随热键和 NEKO 退出）。"""

    def __init__(self, profile_dir: Path, widget_host_mod: Any,
                 log: Optional[Callable[[str], None]] = None):
        self.profile_dir = Path(profile_dir)
        self.wh = widget_host_mod
        self.log = log or (lambda _m: None)
        self.cfg = sanitize_tv_cfg(None)
        self.url = "https://www.bilibili.com/"
        self.proc: Optional[subprocess.Popen] = None
        self.job = None
        self.hwnd: Optional[int] = None
        self.cdp_port: Optional[int] = None
        self._cdp: Optional[_CdpSession] = None
        self.player_mode = True
        self.dpi_scale = 1.0
        self.screen_rect: Optional[tuple[int, int, int, int]] = None  # 屏幕物理像素 (x, y, sw, sh)
        self.client = (0, 0, 0, 0)
        self.win_rect: Optional[tuple[int, int, int, int]] = None
        self.visible = False
        self.state = "idle"
        self._stop = threading.Event()
        self._lock = threading.RLock()
        self._bezel = _BezelWindow(log=self.log)

    def status(self) -> dict[str, Any]:
        return {
            "open": self.state in ("starting", "running", "hidden"),
            "state": self.state,
            "visible": self.visible,
            "url": self.url,
            "cfg": dict(self.cfg),
            "screen_rect": list(self.screen_rect) if self.screen_rect else None,
            "dpi_scale": self.dpi_scale,
            "pid": self.proc.pid if self.proc else None,
        }

    def _geometry(self) -> tuple[int, int, int, int]:
        wl, wtop, wr, wb = self.wh.work_area()
        full = wr - wl
        css_w, css_h = SIZES[self.cfg["size"]]
        sw = min(full - 40, round(css_w * self.dpi_scale))
        sh = min((wb - wtop) - 100, round(css_h * self.dpi_scale))
        margin = round(26 * self.dpi_scale)
        al = self.cfg["al"]
        x = wl + margin if al == "left" else (wr - sw - margin if al == "right" else wl + (full - sw) // 2)
        y = max(wtop + round(44 * self.dpi_scale), wb - sh - round(self.cfg["lift"] * self.dpi_scale))
        return x, y, sw, sh

    def open(self, url: Optional[str] = None, cfg: Optional[dict] = None) -> dict[str, Any]:
        with self._lock:
            if cfg:
                self.cfg = sanitize_tv_cfg(dict(self.cfg, **cfg))
            if url is not None:
                try:
                    self.url = normalize_bili_url(url)
                except ValueError as e:
                    return {"ok": False, "error": str(e)}
            if self.state in ("running", "hidden") and self.hwnd and IS_WIN and self.wh.user32.IsWindow(self.hwnd):
                if not self.visible:
                    self.set_visible(True)
                if url is not None:
                    self.navigate(self.url)
                self._apply_layout()
                return {"ok": True, "already": True, **self.status()}
            if self.state == "starting":
                return {"ok": True, "starting": True, **self.status()}
            if not IS_WIN:
                return {"ok": False, "error": "仅支持 Windows"}
            browser = self.wh.find_browser()
            if not browser:
                return {"ok": False, "error": "找不到 Edge / Chrome"}
            self._stop.clear()
            self.state = "starting"
            threading.Thread(target=self._run, args=(browser,), name="stardust-tv", daemon=True).start()
            return {"ok": True, "starting": True, **self.status()}

    def navigate(self, raw_url: str) -> dict[str, Any]:
        try:
            url = normalize_bili_url(raw_url)
        except ValueError as e:
            return {"ok": False, "error": str(e)}
        self.url = url
        if self.state not in ("running", "hidden") or not self._cdp:
            return self.open(url=url)
        # 跳转到新视频时默认切回纯净播放器模式
        if "/video/" in url or "/bangumi/play/" in url:
            self.player_mode = True
            self._cdp.send("Runtime.evaluate", {"expression": "window.__snPlayerMode = true;"})
        ok = self._cdp.send("Page.navigate", {"url": url})
        self.log(f"小电视跳转 -> {url} ok={ok}")
        return {"ok": ok, "url": url, **self.status()}

    def go_back(self) -> dict[str, Any]:
        if not self._cdp or self.state not in ("running", "hidden"):
            return {"ok": False}
        ok = self._cdp.send("Runtime.evaluate", {"expression": "history.back()"})
        return {"ok": ok}

    def set_player_mode(self, on: Optional[bool] = None) -> dict[str, Any]:
        self.player_mode = (not self.player_mode) if on is None else bool(on)
        ok = False
        if self._cdp and self.state in ("running", "hidden"):
            ok = self._cdp.send("Runtime.evaluate", {"expression": f"window.__snSetPlayerMode && window.__snSetPlayerMode({'true' if self.player_mode else 'false'});"})
        return {"ok": ok, "player_mode": self.player_mode}

    def telemetry(self) -> dict[str, Any]:
        """读取小电视里当前正在播放的 B 站视频状态、进度、标题与屏幕上飘过的弹幕。"""
        base: dict[str, Any] = {"open": self.state in ("running", "hidden"), "visible": self.visible}
        if not self._cdp or self.state != "running" or not self.visible:
            return base
        val = self._cdp.eval_json("window.__snTvTelemetry ? window.__snTvTelemetry() : null", timeout=0.45)
        if isinstance(val, dict):
            base.update(val)
        return base

    def configure(self, cfg: dict) -> dict[str, Any]:
        with self._lock:
            self.cfg = sanitize_tv_cfg(dict(self.cfg, **(cfg or {})))
            if self.state in ("running", "hidden") and self.hwnd:
                self._apply_layout()
            return {"ok": True, **self.status()}

    def set_theme(self, theme: str):
        if theme not in BEZEL_THEMES:
            return
        self.cfg["theme"] = theme
        if self.state == "running" and self.screen_rect and self.visible:
            x, y, sw, sh = self.screen_rect
            self._bezel.update(x, y, sw, sh, self.dpi_scale, theme, True)

    def set_visible(self, show: bool):
        if not (IS_WIN and self.hwnd and self.wh.user32.IsWindow(self.hwnd)):
            return
        self.wh._set_thread_dpi()
        if show:
            self.wh.user32.ShowWindow(self.hwnd, 4)  # SW_SHOWNOACTIVATE
            self.wh.user32.SetWindowPos(self.hwnd, wt.HWND(-1), 0, 0, 0, 0, 0x0010 | 0x0001 | 0x0002 | 0x0040)
            self.visible = True
            self.state = "running"
            self._bezel.set_visible(True)
        else:
            self._bezel.set_visible(False)
            self.wh.user32.ShowWindow(self.hwnd, 0)  # SW_HIDE
            self.visible = False
            self.state = "hidden"

    def close(self):
        with self._lock:
            self._stop.set()
            if self._cdp:
                self._cdp.close()
                self._cdp = None
            self._bezel.stop()
            if IS_WIN and self.hwnd and self.wh.user32.IsWindow(self.hwnd):
                self.wh.user32.PostMessageW(self.hwnd, 0x0010, 0, 0)
            deadline = time.time() + 1.8
            while self.proc and self.proc.poll() is None and time.time() < deadline:
                time.sleep(0.05)
            if self.job and IS_WIN:
                self.wh.kernel32.TerminateJobObject(self.job, 0)
                self.wh.kernel32.CloseHandle(self.job)
                self.job = None
            self.hwnd = None
            self.cdp_port = None
            self.visible = False
            self.state = "closed"
            self.screen_rect = None
            self.log("小电视已关闭")

    def _make_job(self):
        job = self.wh.kernel32.CreateJobObjectW(None, None)
        if not job:
            return None
        info = self.wh._EXT_LIMIT()
        info.BasicLimitInformation.LimitFlags = 0x2000  # JOB_KILL_ON_CLOSE
        if not self.wh.kernel32.SetInformationJobObject(job, 9, ctypes.byref(info), ctypes.sizeof(info)):
            self.wh.kernel32.CloseHandle(job)
            return None
        return job

    def _find_tv_hwnd(self, pid: int, existing: set[int]) -> Optional[int]:
        found: list[int] = []

        def cb(hwnd, _):
            if hwnd in existing or not self.wh.user32.IsWindowVisible(hwnd):
                return True
            p = wt.DWORD(0)
            self.wh.user32.GetWindowThreadProcessId(hwnd, ctypes.byref(p))
            cls = ctypes.create_unicode_buffer(64)
            self.wh.user32.GetClassNameW(hwnd, cls, 64)
            if cls.value.startswith("Chrome_WidgetWin"):
                buf = ctypes.create_unicode_buffer(256)
                self.wh.user32.GetWindowTextW(hwnd, buf, 256)
                if p.value == pid or "哔哩哔哩" in buf.value or "bilibili" in buf.value.lower():
                    found.append(int(hwnd))
                    return False
            return True

        self.wh.user32.EnumWindows(self.wh.WNDENUMPROC(cb), 0)
        return found[0] if found else None

    def _measure_client(self, hwnd: int):
        top = wt.RECT()
        self.wh.user32.GetWindowRect(hwnd, ctypes.byref(top))
        WW, WH = top.right - top.left, top.bottom - top.top
        found: list[tuple[int, int, int, int]] = []

        def cb(h, _):
            cls = ctypes.create_unicode_buffer(80)
            self.wh.user32.GetClassNameW(h, cls, 80)
            if cls.value.startswith("Chrome_RenderWidgetHostHWND"):
                rr = wt.RECT()
                self.wh.user32.GetWindowRect(h, ctypes.byref(rr))
                found.append((rr.left - top.left, rr.top - top.top, rr.right - rr.left, rr.bottom - rr.top))
            return True

        self.wh.user32.EnumChildWindows(hwnd, self.wh.WNDENUMPROC(cb), 0)
        if found:
            cx, cy, cw, ch = found[0]
            return cx, cy, cw, ch, WW, WH
        return 0, 0, WW, WH, WW, WH

    def _apply_layout(self):
        if not (IS_WIN and self.hwnd and self.wh.user32.IsWindow(self.hwnd)):
            return
        self.wh._set_thread_dpi()
        x, y, sw, sh = self._geometry()
        for _ in range(2):
            cx, cy, cw, ch, WW, WH = self._measure_client(self.hwnd)
            ins_l, ins_t, ins_r, ins_b = cx, cy, max(0, WW - cx - cw), max(0, WH - cy - ch)
            self.wh.user32.SetWindowPos(
                self.hwnd, wt.HWND(-1), x - ins_l, y - ins_t,
                sw + ins_l + ins_r, sh + ins_t + ins_b,
                0x0010 | 0x0020 | 0x0040,  # NOACTIVATE | FRAMECHANGED | SHOWWINDOW
            )
            time.sleep(0.18)
        cx, cy, cw, ch, WW, WH = self._measure_client(self.hwnd)
        self.client = (cx, cy, cw, ch)
        r = wt.RECT()
        self.wh.user32.GetWindowRect(self.hwnd, ctypes.byref(r))
        self.win_rect = (r.left, r.top, r.right - r.left, r.bottom - r.top)
        # 裁成圆角客户区，干净切掉 Edge 43px 顶部标题栏！
        rad = round(24 * self.dpi_scale)
        hrgn = _g32.CreateRoundRectRgn(cx, cy, cx + cw + 1, cy + ch + 1, rad, rad)
        if hrgn:
            if not self.wh.user32.SetWindowRgn(self.hwnd, hrgn, True):
                _g32.DeleteObject(hrgn)
        self.screen_rect = (r.left + cx, r.top + cy, cw, ch)
        if self._bezel.hwnd:
            self._bezel.update(self.screen_rect[0], self.screen_rect[1], cw, ch, self.dpi_scale, self.cfg["theme"], self.visible)
        else:
            self._bezel.start(self.screen_rect[0], self.screen_rect[1], cw, ch, self.dpi_scale, self.cfg["theme"])

    def _run(self, browser: str):
        try:
            self.wh._set_thread_dpi()
            self.dpi_scale = max(1.0, self.wh.user32.GetDpiForSystem() / 96.0)
            x, y, sw, sh = self._geometry()
            self.profile_dir.mkdir(parents=True, exist_ok=True)
            self.cdp_port = _free_port()

            existing: set[int] = set()

            def snap_cb(h, _):
                existing.add(int(h))
                return True

            self.wh.user32.EnumWindows(self.wh.WNDENUMPROC(snap_cb), 0)

            self.job = self._make_job()
            args = [
                browser,
                f"--app={self.url}",
                f"--user-data-dir={self.profile_dir}",
                f"--remote-debugging-port={self.cdp_port}",
                "--remote-allow-origins=*",
                "--no-first-run", "--no-default-browser-check",
                "--hide-crash-restore-bubble",
                f"--window-size={sw},{sh}", f"--window-position={x},{y}",
                "--autoplay-policy=no-user-gesture-required",
            ]
            self.proc = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                                         stderr=subprocess.DEVNULL, close_fds=True)
            if self.job:
                self.wh.kernel32.AssignProcessToJobObject(self.job, wt.HANDLE(int(self.proc._handle)))
            self.log(f"小电视拉起浏览器 pid={self.proc.pid} cdp={self.cdp_port}")

            hwnd = None
            for _ in range(80):
                if self._stop.is_set() or self.proc.poll() is not None:
                    break
                hwnd = self._find_tv_hwnd(self.proc.pid, existing)
                if hwnd:
                    break
                time.sleep(0.2)
            if not hwnd:
                self.state = "error"
                self.log("没找到小电视窗口")
                return
            self.hwnd = hwnd
            # 去边框 + 置顶 + 彻底隐藏任务栏图标（保留可激活焦点，方便用户登录、搜视频、暂停/切推荐！）
            style = self.wh.user32.GetWindowLongW(hwnd, -16)
            style &= ~(0x00C00000 | 0x00040000 | 0x00080000 | 0x00020000 | 0x00010000)
            self.wh.user32.SetWindowLongW(hwnd, -16, style)
            self.wh.hide_from_taskbar(hwnd, noactivate=False)
            self.visible = True
            self.state = "running"
            self._cdp = _CdpSession(self.cdp_port)
            time.sleep(0.35)
            self._apply_layout()
            # 启动后立刻挂载增强脚本（拦截新窗 + 纯净播放器 + 登录/首页缩放）
            self._cdp.keepalive()
            self.log(f"小电视就绪 screen={self.screen_rect} theme={self.cfg['theme']}")

            while not self._stop.is_set():
                if self.proc.poll() is not None or not self.wh.user32.IsWindow(self.hwnd):
                    self.log("小电视被关闭")
                    break
                # 定时保活 CDP（跨子域跳转自动重挂脚本 + 兜底回收新弹出标签页）
                if self._cdp:
                    self._cdp.keepalive()
                # 如果用户手动点了 B 站窗导致它盖过猫耳边框，定时轻轻把猫耳边框抬回顶层
                if self.visible and self._bezel.hwnd:
                    self.wh.user32.SetWindowPos(self._bezel.hwnd, wt.HWND(-1), 0, 0, 0, 0, 0x0010 | 0x0001 | 0x0002)
                time.sleep(0.55)
        except Exception as e:  # noqa: BLE001
            self.state = "error"
            self.log(f"小电视异常：{type(e).__name__}: {e}")
        finally:
            if self.state != "closed":
                try:
                    self.close()
                except Exception:
                    pass
