from __future__ import annotations

import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _load(name: str):
    spec = importlib.util.spec_from_file_location(f"smoke_{name}", ROOT / f"{name}.py")
    assert spec and spec.loader
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_plugin_manifest_exists() -> None:
    manifest = ROOT / "plugin.toml"
    assert manifest.is_file()
    text = manifest.read_text(encoding="utf-8")
    assert 'id = "neko_stardust_nest"' in text
    assert 'entry = "plugin.plugins.neko_stardust_nest:StardustNestPlugin"' in text


def test_static_runtime_bundled() -> None:
    static = ROOT / "static"
    assert (static / "index.html").is_file()
    assert (static / "widget.html").is_file()
    assert (static / "assets" / "atlas.js").is_file()
    assert (ROOT / "assets" / "icon.png").is_file()
    for js in ("data.js", "sim.js", "render.js", "ui.js", "bridge.js", "neko.js", "main.js"):
        assert (static / "js" / js).is_file()


def test_tv_url_and_voice_budget() -> None:
    tv = _load("tv_host")
    assert tv.normalize_bili_url("") == "https://www.bilibili.com/"
    assert tv.normalize_bili_url("login") == "https://passport.bilibili.com/login"
    assert tv.normalize_bili_url("BV1xx411c7mD") == "https://www.bilibili.com/video/BV1xx411c7mD/"
    nv = _load("neko_voice")
    b = nv.VoiceBudget(clock=lambda: 1000.0, hour_of=lambda: 14)
    ok, _ = b.check("speak", "quiet")
    assert ok is True
    ok2, reason = b.check("speak", "off")
    assert ok2 is False and reason == "off"
