"""页面 ↔ 宿主的本地通信桥。

为什么不走 NEKO 的 hosted-ui action：
  * 小窗的轮廓要随画面实时更新（云在飘、飘字在冒），频率高、负载大（几百个矩形）
  * 存档要原子写盘
  * 这些事不需要经过 NEKO 主服务器，走本机回环更直接

安全：
  * 只监听 127.0.0.1 的随机端口
  * 每次启动生成随机 token，所有请求必须带 X-Token，token 只写进小窗的启动 URL
  * 请求体 ≤ 2MB；只有几个固定端点，没有任意文件读写
"""

from __future__ import annotations

import json
import os
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Optional

MAX_BODY = 2 * 1024 * 1024


class WidgetBridge:
    def __init__(self, data_dir: Path,
                 on_shape: Callable[[dict], Any],
                 on_cmd: Callable[[str, dict], Any],
                 info: Callable[[], dict],
                 log: Optional[Callable[[str], None]] = None):
        self.data_dir = Path(data_dir)
        self.token = secrets.token_urlsafe(18)
        self.on_shape, self.on_cmd, self.info, self._log = on_shape, on_cmd, info, log
        self.save_path = self.data_dir / "save.json"
        self.httpd: Optional[ThreadingHTTPServer] = None
        self.port = 0
        self._save_lock = threading.Lock()
        self.shape_posts = 0

    # ------------------------------------------------------------------
    def start(self) -> int:
        bridge = self

        class H(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *a):  # 静音
                pass

            def _cors(self):
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Token")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Max-Age", "600")

            def _json(self, code: int, obj: Any):
                body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
                self.send_response(code)
                self._cors()
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def _auth(self) -> bool:
                if self.headers.get("X-Token") == bridge.token:
                    return True
                # sendBeacon 不能带自定义头，允许 token 走 query（仅用于 /save）
                from urllib.parse import parse_qs, urlparse
                q = parse_qs(urlparse(self.path).query)
                if self.path.startswith("/save") and q.get("k", [""])[0] == bridge.token:
                    return True
                self._json(403, {"ok": False, "error": "bad token"})
                return False

            def _body(self) -> Optional[dict]:
                n = int(self.headers.get("Content-Length") or 0)
                if n > MAX_BODY:
                    self._json(413, {"ok": False, "error": "too large"})
                    return None
                raw = self.rfile.read(n) if n else b"{}"
                try:
                    return json.loads(raw.decode("utf-8") or "{}")
                except Exception:
                    self._json(400, {"ok": False, "error": "bad json"})
                    return None

            def do_OPTIONS(self):
                self.send_response(204)
                self._cors()
                self.send_header("Content-Length", "0")
                self.end_headers()

            def do_GET(self):
                if not self._auth():
                    return
                if self.path.startswith("/load"):
                    self._json(200, {"ok": True, "save": bridge.load()})
                elif self.path.startswith("/info"):
                    self._json(200, {"ok": True, **bridge.info()})
                else:
                    self._json(404, {"ok": False})

            def do_POST(self):
                if not self._auth():
                    return
                data = self._body()
                if data is None:
                    return
                try:
                    if self.path.startswith("/shape"):
                        bridge.shape_posts += 1
                        self._json(200, {"ok": bool(bridge.on_shape(data))})
                    elif self.path.startswith("/save"):
                        self._json(200, {"ok": bridge.save(data)})
                    elif self.path.startswith("/cmd"):
                        cmd = str(data.get("cmd") or "")
                        self._json(200, {"ok": True, "result": bridge.on_cmd(cmd, data)})
                    else:
                        self._json(404, {"ok": False})
                except Exception as e:  # noqa: BLE001
                    if bridge._log:
                        bridge._log(f"bridge error {self.path}: {type(e).__name__}: {e}")
                    self._json(500, {"ok": False, "error": type(e).__name__})

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, name="stardust-bridge", daemon=True).start()
        return self.port

    def stop(self):
        if self.httpd:
            try:
                self.httpd.shutdown()
                self.httpd.server_close()
            except Exception:
                pass
            self.httpd = None

    # ------------------------------------------------------------------ 存档
    def backup_corrupt(self) -> bool:
        """页面读存档出错时，把原文件单独留一份（默认存档随后会覆盖 save.json）。"""
        try:
            if self.save_path.is_file():
                import shutil
                import time as _t
                dst = self.save_path.with_name(f"save.corrupt-{_t.strftime('%Y%m%d-%H%M%S')}.json")
                shutil.copy2(self.save_path, dst)
                return True
        except Exception:
            pass
        return False

    def load(self) -> Optional[dict]:
        for p in (self.save_path, self.save_path.with_suffix(".prev.json")):
            try:
                if p.is_file():
                    return json.loads(p.read_text(encoding="utf-8"))
            except Exception:
                continue
        return None

    def save(self, data: dict) -> bool:
        if not isinstance(data, dict) or data.get("v") != 1:
            return False
        # 拒绝明显不合理的存档，避免页面出 bug 时一键覆盖掉好存档
        items = data.get("items")
        if not isinstance(items, list) or len(items) > 2000:
            return False
        with self._save_lock:
            self.data_dir.mkdir(parents=True, exist_ok=True)
            tmp = self.save_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            if self.save_path.exists():
                try:
                    os.replace(self.save_path, self.save_path.with_suffix(".prev.json"))
                except OSError:
                    pass
            os.replace(tmp, self.save_path)
        return True
