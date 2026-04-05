#!/usr/bin/env python3
"""
Aegis Vault — Banking Node Server
Run with: python bank_node.py --node 1  (or 2, or 3)
Ports: node1=8101, node2=8102, node3=8103
"""

import argparse
import asyncio
import json
import random
import sys
import time
from datetime import datetime, timezone

import aiohttp
from aiohttp import web

# ── ANSI colours ─────────────────────────────────────────────────────────────

RESET  = "\033[0m"
BOLD   = "\033[1m"
DIM    = "\033[2m"

CYAN   = "\033[36m"
GREEN  = "\033[32m"
YELLOW = "\033[33m"
RED    = "\033[31m"
BLUE   = "\033[34m"
MAGENTA= "\033[35m"
WHITE  = "\033[37m"
GRAY   = "\033[90m"

BG_RED    = "\033[41m"
BG_YELLOW = "\033[43m"
BG_BLUE   = "\033[44m"

# ── Config ────────────────────────────────────────────────────────────────────

BACKEND_WS  = "ws://localhost:8000/ws/transactions"
BACKEND_URL = "http://localhost:8000"

NODE_CONFIG = {
    1: {"name": "NEXUS-NODE-01",    "account": "Nexus Institutional",  "port": 8101, "color": CYAN},
    2: {"name": "MERIDIAN-NODE-02", "account": "Meridian Capital",     "port": 8102, "color": GREEN},
    3: {"name": "APEX-NODE-03",     "account": "Apex Trading LLC",     "port": 8103, "color": MAGENTA},
}

# ── Logging helpers ───────────────────────────────────────────────────────────

_brute_force_active = False   # set by internet node POST
_packet_count       = 0
_blocked_count      = 0

def ts() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S.%f")[:-3]

def log(node_color: str, node_name: str, level: str, msg: str):
    level_str = {
        "INFO":  f"{GREEN}INFO {RESET}",
        "WARN":  f"{YELLOW}WARN {RESET}",
        "ERROR": f"{RED}ERROR{RESET}",
        "CRIT":  f"{BG_RED}{BOLD}CRIT {RESET}",
        "BLOCK": f"{BG_RED}{BOLD}BLOK {RESET}",
        "OK":    f"{GREEN}  OK {RESET}",
        "RECV":  f"{BLUE}RECV {RESET}",
        "QUANT": f"{CYAN}QNTM {RESET}",
        "HEAL":  f"{CYAN}{BOLD}HEAL {RESET}",
    }.get(level, f"{GRAY}{level:<5}{RESET}")
    print(f"{GRAY}{ts()}{RESET} {node_color}{BOLD}[{node_name}]{RESET} {level_str} {msg}")
    sys.stdout.flush()


# ── HTTP server ───────────────────────────────────────────────────────────────

async def handle_transaction(request: web.Request) -> web.Response:
    """Receive a transaction forwarded from the internet node or backend."""
    global _packet_count, _blocked_count, _brute_force_active

    data = await request.json()
    is_attack = data.get("is_attack", False)
    node_cfg   = request.app["node_cfg"]
    nc         = node_cfg["color"]
    nn         = node_cfg["name"]

    _packet_count += 1

    if is_attack:
        _blocked_count += 1
        log(nc, nn, "CRIT",
            f"{RED}BRUTE FORCE PKT #{_packet_count}{RESET} "
            f"src={data.get('src_ip','???')}  "
            f"payload={data.get('payload','')[:32]}…  "
            f"→ {RED}BLOCKED by Deus layer{RESET}")
    else:
        status_color = GREEN if data.get("status") == "secured" else YELLOW
        log(nc, nn, "RECV",
            f"tx={data.get('id','?')}  "
            f"from={data.get('from','?')[:20]:<20}  "
            f"${data.get('amount',0):>12,.2f} {data.get('currency','USD')}  "
            f"status={status_color}{data.get('status','?')}{RESET}  "
            f"score={data.get('anomalyScore',0):.3f}")
        if data.get("encVerified"):
            log(nc, nn, "QUANT", f"{CYAN}Kyber-1024 enc verified — shared secret confirmed{RESET}")

    return web.json_response({"ok": True, "blocked": is_attack})


async def handle_brute_force_trigger(request: web.Request) -> web.Response:
    """Internet node calls this to start/stop flood mode."""
    global _brute_force_active, _blocked_count, _packet_count
    data = await request.json()
    _brute_force_active = data.get("active", False)
    node_cfg = request.app["node_cfg"]
    nc = node_cfg["color"]
    nn = node_cfg["name"]

    if _brute_force_active:
        print()
        print(f"{BG_RED}{BOLD}{'━'*64}{RESET}")
        print(f"{BG_RED}{BOLD}  [{nn}] !! BRUTE FORCE FLOOD INCOMING !!  {RESET}")
        print(f"{BG_RED}{BOLD}{'━'*64}{RESET}")
        print()
        log(nc, nn, "CRIT", f"{BG_RED}{BOLD} FLOOD DETECTED — 50,000 req/s threshold exceeded {RESET}")
        log(nc, nn, "WARN", f"Deus layer rate-limiter ENGAGED — dropping packets at edge")
        log(nc, nn, "WARN", f"Anomaly score CRITICAL — initiating account freeze protocol")
        log(nc, nn, "CRIT", f"{RED}ACCOUNT FROZEN — pending threat analysis by Deus AI{RESET}")
        log(nc, nn, "WARN", f"IP ban cascade starting — blacklisting attacker CIDRs…")
        # Schedule the self-heal sequence regardless (in case /self-heal is not called)
        asyncio.create_task(_auto_self_heal(node_cfg, delay=5.5))
    else:
        log(nc, nn, "OK",
            f"{GREEN}Flood signal cleared — {_blocked_count} packets dropped, "
            f"{random.randint(10000,15000):,} IPs banned{RESET}")
        _blocked_count = 0

    return web.json_response({"ok": True})


async def _auto_self_heal(node_cfg: dict, delay: float):
    """Run the self-heal sequence after the brute force ends."""
    await asyncio.sleep(delay)
    nc = node_cfg["color"]
    nn = node_cfg["name"]
    print()
    print(f"{CYAN}{BOLD}{'━'*64}{RESET}")
    print(f"{CYAN}{BOLD}  [{nn}] DEUS SELF-HEAL PROTOCOL INITIATED  {RESET}")
    print(f"{CYAN}{BOLD}{'━'*64}{RESET}")
    print()
    log(nc, nn, "HEAL", f"{CYAN}Deus AI: threat signature confirmed — beginning self-heal{RESET}")
    await asyncio.sleep(0.3)
    log(nc, nn, "HEAL", f"Step 1/5 — Rolling back flagged transactions from attack window…")
    await asyncio.sleep(0.4)
    log(nc, nn, "HEAL", f"Step 2/5 — Rotating Kyber-1024 session keys (emergency re-key)…")
    await asyncio.sleep(0.5)
    log(nc, nn, "HEAL", f"Step 3/5 — Verifying ledger integrity — all shards consistent ✓")
    await asyncio.sleep(0.4)
    log(nc, nn, "HEAL", f"Step 4/5 — Clearing anomaly score — normalizing to baseline 0.09…")
    await asyncio.sleep(0.4)
    log(nc, nn, "HEAL", f"Step 5/5 — Restoring account to ACTIVE — threat window closed")
    await asyncio.sleep(0.3)
    print()
    print(f"{GREEN}{BOLD}{'━'*64}{RESET}")
    print(f"{GREEN}{BOLD}  [{nn}] SELF-HEAL COMPLETE — ACCOUNT RESTORED  {RESET}")
    print(f"{GREEN}{BOLD}  Anomaly score: 0.09  |  Status: ACTIVE  |  Shards: OK  {RESET}")
    print(f"{GREEN}{BOLD}{'━'*64}{RESET}")
    print()
    log(nc, nn, "OK", f"{GREEN}Node fully operational. Quantum sessions resumed.{RESET}")


async def handle_self_heal(request: web.Request) -> web.Response:
    """Internet node calls this after flood ends to trigger visible self-heal log."""
    node_cfg = request.app["node_cfg"]
    asyncio.create_task(_auto_self_heal(node_cfg, delay=0.1))
    return web.json_response({"ok": True})


async def handle_health(request: web.Request) -> web.Response:
    node_cfg = request.app["node_cfg"]
    return web.json_response({
        "node": node_cfg["name"],
        "status": "online",
        "packet_count": _packet_count,
        "blocked_count": _blocked_count,
    })


def make_app(node_cfg: dict) -> web.Application:
    app = web.Application()
    app["node_cfg"] = node_cfg
    app.router.add_post("/tx",           handle_transaction)
    app.router.add_post("/brute-force",  handle_brute_force_trigger)
    app.router.add_post("/self-heal",    handle_self_heal)
    app.router.add_get("/health",        handle_health)
    return app


# ── WebSocket subscriber ──────────────────────────────────────────────────────

async def ws_subscriber(node_cfg: dict):
    """Subscribe to main backend WS and print relevant transactions."""
    nc = node_cfg["color"]
    nn = node_cfg["name"]
    acct = node_cfg["account"]
    retry_delay = 3

    while True:
        try:
            log(nc, nn, "INFO", f"Connecting to Aegis backend at {BACKEND_WS}…")
            async with aiohttp.ClientSession() as sess:
                async with sess.ws_connect(BACKEND_WS) as ws:
                    log(nc, nn, "OK", f"{GREEN}Connected to Aegis transaction stream{RESET}")
                    retry_delay = 3

                    async for msg in ws:
                        if msg.type == aiohttp.WSMsgType.TEXT:
                            payload = json.loads(msg.data)
                            ptype   = payload.get("type")
                            data    = payload.get("data", {})

                            if ptype == "transaction":
                                _from = data.get("from", "")
                                _to   = data.get("to",   "")
                                if _from == acct or _to == acct:
                                    direction = "OUT" if _from == acct else " IN"
                                    status    = data.get("status", "secured")
                                    sc = GREEN if status == "secured" else (RED if status == "frozen" else YELLOW)
                                    log(nc, nn, "RECV",
                                        f"{direction}  tx={data.get('id','?')}  "
                                        f"{'→' if direction=='OUT' else '←'} "
                                        f"{(_to if direction=='OUT' else _from)[:22]:<22}  "
                                        f"${data.get('amount',0):>12,.2f} {data.get('currency','USD')}  "
                                        f"{sc}{status}{RESET}  "
                                        f"score={data.get('anomalyScore',0):.3f}")

                                    if data.get("encVerified"):
                                        log(nc, nn, "QUANT",
                                            f"{CYAN}enc=Kyber-1024  ct={data.get('encCiphertext','')[:16]}…  "
                                            f"ss_preview={data.get('encSharedSecretPreview','')[:12]}…  verified=True{RESET}")

                            elif ptype == "aegis_event" and data.get("accountId") == acct:
                                sev = data.get("severity", "warning")
                                lvl = "CRIT" if sev == "critical" else "WARN"
                                log(nc, nn, lvl,
                                    f"AEGIS: {data.get('message','')}")

                            elif ptype == "account_update" and data.get("name") == acct:
                                new_status = data.get("status", "")
                                if new_status == "frozen":
                                    log(nc, nn, "CRIT",
                                        f"{BG_RED}{BOLD} ACCOUNT FROZEN BY AEGIS {RESET}  "
                                        f"anomaly threshold exceeded")
                                elif new_status == "active":
                                    log(nc, nn, "OK",
                                        f"{GREEN}Account restored — threat neutralized{RESET}")

                        elif msg.type in (aiohttp.WSMsgType.ERROR, aiohttp.WSMsgType.CLOSED):
                            break

        except Exception as e:
            log(nc, nn, "WARN", f"WS disconnected ({e}), retrying in {retry_delay}s…")

        await asyncio.sleep(retry_delay)
        retry_delay = min(retry_delay * 2, 30)


# ── Heartbeat ─────────────────────────────────────────────────────────────────

async def heartbeat(node_cfg: dict):
    nc = node_cfg["color"]
    nn = node_cfg["name"]
    interval_choices = [8, 10, 12, 15]
    while True:
        await asyncio.sleep(random.choice(interval_choices))
        log(nc, nn, "INFO",
            f"heartbeat  uptime_pkt={_packet_count}  "
            f"quantum_sessions_ok={random.randint(1,5)}  "
            f"deus_latency={random.randint(1,4)}ms  "
            f"entropy={random.uniform(0.92, 0.99):.4f}")


# ── Main ──────────────────────────────────────────────────────────────────────

async def main(node_id: int):
    node_cfg = NODE_CONFIG[node_id]
    nc = node_cfg["color"]
    nn = node_cfg["name"]
    port = node_cfg["port"]

    print()
    print(f"{nc}{BOLD}{'═'*64}{RESET}")
    print(f"{nc}{BOLD}  AEGIS VAULT — BANKING NODE {node_id}  |  {nn}{RESET}")
    print(f"{nc}{BOLD}  Account: {node_cfg['account']}{RESET}")
    print(f"{nc}{BOLD}  Port:    {port}{RESET}")
    print(f"{nc}{BOLD}{'═'*64}{RESET}")
    print()

    app  = make_app(node_cfg)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "localhost", port)
    await site.start()

    log(nc, nn, "OK", f"HTTP server listening on :{port}")

    await asyncio.gather(
        ws_subscriber(node_cfg),
        heartbeat(node_cfg),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Aegis Vault Banking Node")
    parser.add_argument("--node", type=int, choices=[1, 2, 3], required=True,
                        help="Node ID (1, 2, or 3)")
    args = parser.parse_args()

    try:
        asyncio.run(main(args.node))
    except KeyboardInterrupt:
        print("\nNode shutting down.")
