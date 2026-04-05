#!/usr/bin/env python3
"""
Aegis Vault — Internet / Attacker Node
Polls backend for demo trigger. When 'Simulate Brute Force' is clicked in the
frontend, this node automatically floods NEXUS-NODE-01, while nodes 2 & 3 stay normal.

Usage: python3 internet_node.py
"""

import asyncio
import random
import sys
import time
from datetime import datetime, timezone

import aiohttp

# ── ANSI colours ─────────────────────────────────────────────────────────────
RESET   = "\033[0m";  BOLD    = "\033[1m";  DIM     = "\033[2m"
CYAN    = "\033[36m"; GREEN   = "\033[32m"; YELLOW  = "\033[33m"
RED     = "\033[31m"; ORANGE  = "\033[38;5;208m"
BLUE    = "\033[34m"; MAGENTA = "\033[35m"; GRAY    = "\033[90m"
BG_RED  = "\033[41m"; BG_GREEN= "\033[42m"

# ── Config ────────────────────────────────────────────────────────────────────
BACKEND_URL = "http://localhost:8000"
BANK_NODES  = {
    1: {"url": "http://localhost:8101", "name": "NEXUS-NODE-01",    "account": "Nexus Institutional"},
    2: {"url": "http://localhost:8102", "name": "MERIDIAN-NODE-02", "account": "Meridian Capital"},
    3: {"url": "http://localhost:8103", "name": "APEX-NODE-03",     "account": "Apex Trading LLC"},
}
ATTACKER_SUBNETS = ["184.23","45.137","91.240","103.21","194.165","185.220","23.95","51.83","176.9","217.138"]
NORMAL_AGENTS    = [
    "Mozilla/5.0 (compatible; MarketBot/2.1)",
    "TradingAlgo/3.0 (Apex Systems)",
    "FinanceDataFeed/1.4",
    "LiquidityProvider/2.0",
    "AuditClient/1.0 (Compliance)",
]
ATTACK_PAYLOADS  = [
    "GET /api/auth HTTP/1.1",
    "POST /api/transfer {\"amount\":9999999}",
    "PUT /api/session {\"token\":\"BRUTE_0x\"}",
    "GET /api/accounts?bypass=1",
    "POST /api/tx {\"replay\":true}",
    "GET /.env HTTP/1.1",
    "POST /api/admin {\"override\":true}",
    "GET /api/keys?dump=all",
    "DELETE /api/session/all",
    "GET /api/v2/transfer?auth=BYPASS",
]

# ── State ─────────────────────────────────────────────────────────────────────
_brute_active    = False
_last_trigger_ts = 0.0
_total_sent      = 0
_attack_pkts     = 0

# ── Logging ───────────────────────────────────────────────────────────────────
def ts() -> str:
    return datetime.now(timezone.utc).strftime("%H:%M:%S.%f")[:-3]

def log(level: str, msg: str):
    lvl = {
        "INFO": f"{GREEN}INFO {RESET}",
        "SEND": f"{BLUE}SEND {RESET}",
        "ATCK": f"{BG_RED}{BOLD}ATCK {RESET}",
        "WARN": f"{YELLOW}WARN {RESET}",
        "OK":   f"{GREEN}  OK {RESET}",
        "STAT": f"{MAGENTA}STAT {RESET}",
        "HEAL": f"{CYAN}HEAL {RESET}",
    }.get(level, f"{GRAY}{level:<5}{RESET}")
    print(f"{GRAY}{ts()}{RESET} {RED}{BOLD}[INTERNET-NODE]{RESET} {lvl} {msg}")
    sys.stdout.flush()

def _rip() -> str:
    return f"{random.choice(ATTACKER_SUBNETS)}.{random.randint(1,254)}.{random.randint(1,254)}"

def _nip() -> str:
    return ".".join(str(random.randint(1,254)) for _ in range(4))

# ── HTTP helpers ──────────────────────────────────────────────────────────────
async def _post(session: aiohttp.ClientSession, url: str, data: dict):
    try:
        async with session.post(url, json=data, timeout=aiohttp.ClientTimeout(total=2)) as _:
            pass
    except Exception:
        pass

# ── Normal traffic ────────────────────────────────────────────────────────────
async def send_normal_traffic(session: aiohttp.ClientSession):
    global _total_sent
    node_id  = random.choice([1, 2, 3])
    node     = BANK_NODES[node_id]
    accounts = [v["account"] for v in BANK_NODES.values()]
    frm      = random.choice(accounts)
    to       = random.choice([a for a in accounts if a != frm])
    currency = random.choice(["USD", "EUR", "GBP", "BTC"])
    amount   = round(random.uniform(500, 120_000), 2) if currency != "BTC" else round(random.uniform(0.01, 2.5), 4)
    score    = round(random.uniform(0.02, 0.30), 3)
    agent    = random.choice(NORMAL_AGENTS)

    log("SEND",
        f"→ {node['name']:<20}  {frm[:18]:<18} → {to[:18]:<18}  "
        f"${amount:>10,.2f} {currency}  score={score:.3f}  {GRAY}{agent}{RESET}")

    await _post(session, f"{node['url']}/tx", {
        "id": f"TX-INET-{random.randint(100000,999999)}",
        "from": frm, "to": to, "amount": amount, "currency": currency,
        "status": "secured", "anomalyScore": score, "encVerified": random.random() > 0.1,
        "is_attack": False, "src_ip": _nip(),
    })
    _total_sent += 1

# ── Brute force attack ────────────────────────────────────────────────────────
async def run_brute_force(session: aiohttp.ClientSession):
    global _brute_active, _attack_pkts

    TARGET = 1
    node   = BANK_NODES[TARGET]

    print()
    print(f"{BG_RED}{BOLD}{'━'*72}{RESET}")
    print(f"{BG_RED}{BOLD}  !! BRUTE FORCE ATTACK INITIATED — TARGET: {node['name']} !!  {RESET}")
    print(f"{BG_RED}{BOLD}  Source: 184.23.0.0/8 botnet cluster — 50,000 req/s flood     {RESET}")
    print(f"{BG_RED}{BOLD}  Nodes 2 & 3: UNAFFECTED — normal traffic continues            {RESET}")
    print(f"{BG_RED}{BOLD}{'━'*72}{RESET}")
    print()

    # Tell node 1 flood is starting
    await _post(session, f"{node['url']}/brute-force", {"active": True})

    log("ATCK", f"{RED}Flood started → {node['name']} ({node['url']}){RESET}")
    log("INFO", f"Nodes 2 & 3 continuing normal operations…")

    start    = time.monotonic()
    pkt_num  = 0
    duration = 6.0   # matches frontend animation

    while time.monotonic() - start < duration:
        elapsed = time.monotonic() - start
        burst   = random.randint(4, 8)

        for _ in range(burst):
            pkt_num += 1
            src = _rip()
            pld = random.choice(ATTACK_PAYLOADS)
            log("ATCK",
                f"{RED}→ {node['name']}{RESET}  "
                f"src={src}  pkt=BRUTE-{pkt_num:05d}  "
                f"payload='{pld}'  "
                f"rate≈{int(pkt_num/(elapsed+0.001)):,} req/s  "
                f"{RED}DEUS=BLOCKING{RESET}")
            asyncio.create_task(_post(session, f"{node['url']}/tx", {
                "id": f"BRUTE-{pkt_num:05d}", "is_attack": True,
                "src_ip": src, "payload": pld,
                "from": "ATTACKER", "to": node["account"],
                "amount": 0, "currency": "USD", "status": "blocked",
                "anomalyScore": round(random.uniform(0.92, 0.99), 3),
            }))
            _attack_pkts += 1

        # Normal traffic to nodes 2 & 3 during attack
        for nid in [2, 3]:
            n = BANK_NODES[nid]
            accounts = [v["account"] for v in BANK_NODES.values()]
            frm = random.choice(accounts)
            to  = random.choice([a for a in accounts if a != frm])
            amount = round(random.uniform(1000, 60000), 2)
            score  = round(random.uniform(0.02, 0.18), 3)
            log("SEND",
                f"→ {n['name']:<20}  {frm[:18]:<18} → {to[:18]:<18}  "
                f"${amount:>10,.2f} USD  score={score:.3f}  {GREEN}[NORMAL]{RESET}")
            asyncio.create_task(_post(session, f"{n['url']}/tx", {
                "id": f"TX-INET-{random.randint(100000,999999)}",
                "from": frm, "to": to, "amount": amount, "currency": "USD",
                "status": "secured", "anomalyScore": score, "encVerified": True,
                "is_attack": False, "src_ip": _nip(),
            }))

        await asyncio.sleep(0.3)

    # Trigger self-heal on node 1
    await _post(session, f"{node['url']}/self-heal", {})

    # Stop flood on node 1
    await _post(session, f"{node['url']}/brute-force", {"active": False})

    print()
    print(f"{BG_GREEN}{BOLD}{'━'*72}{RESET}")
    print(f"{BG_GREEN}{BOLD}  DEUS LAYER: BRUTE FORCE NEUTRALIZED — SELF-HEAL COMPLETE    {RESET}")
    print(f"{BG_GREEN}{BOLD}  Packets blocked: {_attack_pkts:,}  |  IPs banned: {random.randint(10000,15000):,}  {RESET}")
    print(f"{BG_GREEN}{BOLD}{'━'*72}{RESET}")
    print()

    log("HEAL", f"{GREEN}Self-heal complete. All nodes nominal. Resuming normal traffic.{RESET}")
    _brute_active = False

# ── Poll backend for trigger ───────────────────────────────────────────────────
async def poll_trigger(session: aiohttp.ClientSession):
    global _brute_active, _last_trigger_ts

    while True:
        await asyncio.sleep(0.8)
        if _brute_active:
            continue
        try:
            async with session.get(
                f"{BACKEND_URL}/api/demo/brute-force",
                timeout=aiohttp.ClientTimeout(total=2),
            ) as resp:
                data = await resp.json()
                ts_val = data.get("ts", 0.0)
                if data.get("active") and ts_val != _last_trigger_ts:
                    _last_trigger_ts = ts_val
                    _brute_active    = True
                    asyncio.create_task(run_brute_force(session))
        except Exception:
            pass

# ── Normal traffic loop ───────────────────────────────────────────────────────
async def normal_traffic_loop(session: aiohttp.ClientSession):
    while True:
        if not _brute_active:
            await send_normal_traffic(session)
            await asyncio.sleep(random.uniform(0.8, 2.2))
        else:
            await asyncio.sleep(0.4)

# ── Stats ─────────────────────────────────────────────────────────────────────
async def stats_loop():
    while True:
        await asyncio.sleep(15)
        log("STAT",
            f"total_sent={_total_sent:,}  attack_pkts={_attack_pkts:,}  "
            f"status={'ATTACKING' if _brute_active else 'NORMAL'}")

# ── Main ──────────────────────────────────────────────────────────────────────
async def main():
    print()
    print(f"{RED}{BOLD}{'═'*72}{RESET}")
    print(f"{RED}{BOLD}  AEGIS VAULT — INTERNET / ATTACKER NODE                          {RESET}")
    print(f"{RED}{BOLD}  Simulates public internet → 3 banking nodes                     {RESET}")
    print(f"{RED}{BOLD}  Auto-triggers brute force when you click the button in the UI   {RESET}")
    print(f"{RED}{BOLD}{'═'*72}{RESET}")
    print()

    connector = aiohttp.TCPConnector(limit=50)
    async with aiohttp.ClientSession(connector=connector) as session:
        await asyncio.gather(
            normal_traffic_loop(session),
            poll_trigger(session),
            stats_loop(),
        )

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\nInternet node shutting down.")
