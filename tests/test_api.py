#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Pengujian otomatis backend: Hub (polling rate & hotkey) + REST API server."""
import asyncio
import json
import sys
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import aiohttp
import server as S


def ok(name, cond, extra=""):
    print(("  OK   " if cond else "  GAGAL"), name, extra)
    if not cond:
        raise AssertionError(f"{name}: {extra}")


def test_hub():
    hub = S.Hub()
    t0 = time.perf_counter()
    hub._m_t0 = t0
    for _ in range(250):
        hub.move(1, 0)
    with hub.lock:
        hub._flush_move(t0 + 0.25)
        evs = list(hub.events)
        hub.events.clear()
    hz_ev = [e for e in evs if e["t"] == "hz"]
    ok("Hub: hitung polling rate 1000 Hz", bool(hz_ev) and abs(hz_ev[0]["v"] - 1000) <= 5, str(hz_ev))

    fired = []
    hub.set_hotkey_cb(lambda a: fired.append(a))
    hub.trigger_hotkey("hide")
    ok("Hub: callback hotkey terpanggil", fired == ["hide"], str(fired))

    hk = S.hotkeys_from({"hotkeysOn": True, "hkAlways": "F9", "hkHide": "K", "hkReset": "R"})
    ok("hotkeys_from: peta kustom F9/K/R", hk.get(0x78) == "always" and hk.get(ord("K")) == "hide" and hk.get(ord("R")) == "reset_metrics", str(hk))
    ok("hotkeys_from: hotkeysOn=False -> kosong", S.hotkeys_from({"hotkeysOn": False}) == {})
    ok("is_game_app: cocokkan valorant & abaikan chrome", S.is_game_app("VALORANT-Win64-Shipping.exe", "valorant,cs2") and not S.is_game_app("chrome.exe", "valorant,cs2"))


async def test_api():
    data = Path(tempfile.mkdtemp())
    S.configure(data)
    srv = S.Server("127.0.0.1", 0, src="simulate")
    # pakai port acak yang pasti bebas lewat AppRunner langsung
    app = S.make_app("simulate", 250)
    runner = aiohttp.web.AppRunner(app, access_log=None)
    await runner.setup()
    site = aiohttp.web.TCPSite(runner, "127.0.0.1", 0)
    await site.start()
    port = site._server.sockets[0].getsockname()[1]
    base = f"http://127.0.0.1:{port}"
    try:
        async with aiohttp.ClientSession() as s:
            # /api/status (cek obs.folder & obs.dir tidak bentrok, serta obs.all tersedia)
            async with s.get(f"{base}/api/status") as r:
                st = await r.json()
            ok("API /api/status: obs.folder != obs.dir", st["obs"]["folder"] != st["obs"]["dir"] and st["obs"]["dir"].endswith("AimTrail-Arah.html"))
            ok("API /api/status: obs.all tersedia", st["obs"].get("all", "").endswith("AimTrail-Semua.html"))
            ok("API /api/status: obs.recoil tersedia", st["obs"].get("recoil", "").endswith("AimTrail-Recoil.html"))
            ok("API /api/status: ada field hidden & hotkeys", st["hidden"] is False and st["hotkeys"] is True)
            async with s.get(f"{base}/all.html") as r:
                ok("Halaman /all.html tersedia (HTTP 200)", r.status == 200)
            async with s.get(f"{base}/recoil.html") as r:
                ok("Halaman /recoil.html tersedia (HTTP 200)", r.status == 200)

            # /api/hide + WebSocket broadcast
            async with s.ws_connect(f"{base}/ws?sub=trail&role=overlay") as ws:
                hello = json.loads(await ws.receive_str())
                ok("WS hello: menyertakan hidden=False", hello.get("t") == "hello" and hello.get("hidden") is False)
                async with s.get(f"{base}/api/hide?on=toggle") as r:
                    hd = await r.json()
                ok("API /api/hide toggle -> True", hd["hidden"] is True)
                got_hide = False
                for _ in range(10):
                    msg = json.loads(await ws.receive_str(timeout=2))
                    if isinstance(msg, dict) and msg.get("t") == "hide":
                        got_hide = msg.get("on") is True
                        break
                ok("WS menerima broadcast hide=True", got_hide)

            # /api/metrics/reset
            async with s.get(f"{base}/api/metrics/reset") as r:
                mr = await r.json()
            ok("API /api/metrics/reset", mr.get("ok") is True and mr.get("resetAt", 0) > 0)

            # /api/backup & /api/restore
            async with s.get(f"{base}/api/always?on=1") as r:
                al = await r.json()
            ok("API /api/always?on=1", al["alwaysOn"] is True)
            async with s.get(f"{base}/api/backup") as r:
                bk = await r.json()
            ok("API /api/backup berisi config.alwaysOn=True", bk["cfgs"]["config"].get("alwaysOn") is True)
            bk["cfgs"]["config"]["alwaysOn"] = False
            async with s.post(f"{base}/api/restore", json=bk) as r:
                rs = await r.json()
            ok("API /api/restore berhasil", r.status == 200 and "config" in rs.get("restored", []))
            ok("API /api/restore memperbarui state", app["cfgs"]["config"].get("alwaysOn") is False)
    finally:
        await runner.cleanup()


def main():
    test_hub()
    asyncio.run(test_api())
    print("SEMUA UJI API & HUB LOLOS")


if __name__ == "__main__":
    main()
