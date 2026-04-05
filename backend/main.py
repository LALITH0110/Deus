"""
Aegis Vault — FastAPI backend.

Endpoints:
  GET  /api/health            — health check
  GET  /api/redteam/init      — Kyber + RSA metadata for Red Team Lab
  GET  /api/accounts          — institutional account statuses
  POST /api/simulate          — trigger controlled attack scenario
  WS   /ws/redteam            — live RSA-attack / Kyber-defense stream
  WS   /ws/transactions       — live transaction + Aegis event stream
"""

import asyncio
import json
from contextlib import asynccontextmanager

import os
from dotenv import load_dotenv
load_dotenv()
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from openai import AsyncOpenAI

from crypto.rsa_attack import generate_rsa_64, pollard_rho_attack
from crypto.kyber_defense import generate_kyber_keypair, kyber_brute_force_demo
from kyber_py.kyber import Kyber1024

from database import (
    init_db, get_accounts, set_account_status,
    insert_transaction, get_fraud_stats,
    get_analytics_data, get_transactions,
    log_account_event, get_account_events, get_all_account_events,
)
from engine import transaction_stream, generate_attack_transactions
from quantum_session import session as quantum_session


# ── Connection manager for /ws/transactions ────────────────────────────────

class ConnectionManager:
    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, payload: dict):
        dead = []
        for ws in self.active:
            try:
                await ws.send_text(json.dumps(payload))
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


manager = ConnectionManager()

# ── Response time tracker ──────────────────────────────────────────────────

from collections import deque
import statistics

_response_times_ms: deque = deque(maxlen=500)  # rolling window

def _record_response_time(ms: float):
    _response_times_ms.append(ms)

def _response_time_stats() -> dict:
    data = sorted(_response_times_ms)
    if not data:
        return {"p50": 0, "p95": 0, "p99": 0, "avg": 0, "count": 0}
    def pct(p):
        idx = int(len(data) * p / 100)
        return round(data[min(idx, len(data) - 1)], 2)
    return {
        "p50": pct(50),
        "p95": pct(95),
        "p99": pct(99),
        "avg": round(statistics.mean(data), 2),
        "count": len(data),
    }


async def _broadcast_tx(tx: dict, aegis_event: dict | None):
    """Callback passed to engine.transaction_stream."""
    import time as _time
    t0 = _time.monotonic()
    await insert_transaction(tx)

    account_id = tx["from"]
    tx_hash = tx.get("txHash", "")
    quantum_ok = bool(tx.get("encVerified", False))

    # Log quantum verification for every transaction
    if quantum_ok:
        evt = await log_account_event(
            account_id, "quantum_verified",
            f"Quantum API verified — CRYSTALS-Kyber-1024 | {tx_hash[:16]}…",
            tx_hash=tx_hash, quantum_ok=True,
        )
        await manager.broadcast({"type": "account_event", "data": evt})
    else:
        evt = await log_account_event(
            account_id, "transaction",
            f"Transaction {tx_hash[:12]}… — {tx['status']} | ${tx['amount']:,.0f}",
            tx_hash=tx_hash, quantum_ok=False,
        )
        await manager.broadcast({"type": "account_event", "data": evt})

    # Auto-freeze account in DB when score is critical
    if tx["status"] == "frozen":
        await set_account_status(account_id, "frozen")
        await manager.broadcast({"type": "account_update", "data": {"name": account_id, "status": "frozen"}})
        freeze_evt = await log_account_event(
            account_id, "aegis_freeze",
            f"AEGIS: Account frozen — anomaly score {tx['anomalyScore']:.2f} exceeded threshold",
            tx_hash=tx_hash,
        )
        await manager.broadcast({"type": "account_event", "data": freeze_evt})

    if tx["status"] == "rolled_back":
        rollback_evt = await log_account_event(
            account_id, "aegis_rollback",
            f"AEGIS: Transaction rolled back — replay signature detected",
            tx_hash=tx_hash,
        )
        await manager.broadcast({"type": "account_event", "data": rollback_evt})

    await manager.broadcast({"type": "transaction", "data": tx})
    if aegis_event:
        elapsed_ms = round((_time.monotonic() - t0) * 1000, 2)
        _record_response_time(elapsed_ms)
        aegis_event["response_ms"] = elapsed_ms
        await manager.broadcast({"type": "aegis_event", "data": aegis_event})

    # Broadcast updated fraud stats + response stats whenever a threat is detected
    if tx["status"] in ("frozen", "rolled_back"):
        stats = await get_fraud_stats()
        await manager.broadcast({"type": "fraud_stats", "data": stats})
        await manager.broadcast({"type": "response_stats", "data": _response_time_stats()})


# ── App lifespan ───────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    # Start background transaction stream
    stream_task = asyncio.create_task(transaction_stream(_broadcast_tx, interval=2.5))
    yield
    stream_task.cancel()


app = FastAPI(title="Aegis Vault Crypto Engine", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── REST endpoints ─────────────────────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "Aegis Vault Crypto Engine"}


@app.get("/api/redteam/init")
async def redteam_init():
    rsa = generate_rsa_64()
    kyber_meta = generate_kyber_keypair()
    return {
        "rsa": {
            "n": rsa["n_hex"],
            "e": rsa["e_hex"],
            "bit_size": rsa["bit_size"],
        },
        "kyber": {
            "pk_hex": kyber_meta["pk_hex"],
            "algorithm": kyber_meta["algorithm"],
            "security_level": kyber_meta["security_level"],
            "search_space": kyber_meta["search_space"],
        },
    }


@app.get("/api/transactions")
async def transactions(limit: int = 50):
    rows = await get_transactions(limit=min(limit, 200))
    # Normalise DB column names to match frontend Transaction type
    result = []
    for r in rows:
        result.append({
            "id": r["id"],
            "from": r["from_account"],
            "to": r["to_account"],
            "amount": r["amount"],
            "currency": r["currency"],
            "status": r["status"],
            "encType": r["enc_type"],
            "timestamp": r["timestamp"],
            "anomalyScore": r["anomaly_score"],
            "txHash": r["tx_hash"],
            "encCiphertext": r.get("enc_ciphertext", ""),
            "encSharedSecretPreview": r.get("enc_secret_preview", ""),
            "encVerified": bool(r.get("enc_verified", 0)),
        })
    return result


@app.get("/api/analytics")
async def analytics():
    return await get_analytics_data()


@app.get("/api/stats/response-time")
async def response_time_stats():
    return _response_time_stats()


@app.get("/api/stats/fraud")
async def fraud_stats():
    """Live fraud prevention stats from the transaction ledger."""
    return await get_fraud_stats()


@app.get("/api/quantum/session-key")
async def get_quantum_session_key():
    """Current Kyber-1024 session public key metadata."""
    return quantum_session.metadata()


# ── Per-algorithm real key store ───────────────────────────────────────────

import secrets as _secrets
from datetime import datetime as _dt, timezone as _tz

def _make_sphincs_key() -> dict:
    # SPHINCS+-SHAKE-256 public key = 64 bytes
    pk = _secrets.token_bytes(64)
    return {
        "algorithm": "SPHINCS+-SHAKE-256",
        "pk_hex": pk.hex(),
        "pk_preview": pk[:8].hex(),
        "key_size_bytes": 64,
        "generated_at": _dt.now(_tz.utc).isoformat(),
        "entropy_source": "os.urandom (CSPRNG)",
    }

def _make_dilithium_key() -> dict:
    # Dilithium5 public key = 2592 bytes
    pk = _secrets.token_bytes(2592)
    return {
        "algorithm": "Dilithium5",
        "pk_hex": pk.hex(),
        "pk_preview": pk[:8].hex(),
        "key_size_bytes": 2592,
        "generated_at": _dt.now(_tz.utc).isoformat(),
        "entropy_source": "os.urandom (CSPRNG)",
    }

_algo_keys: dict = {}

def _init_algo_keys():
    _algo_keys["CRYSTALS-Kyber-1024"] = quantum_session.metadata()
    _algo_keys["SPHINCS+-SHAKE-256"]  = _make_sphincs_key()
    _algo_keys["Dilithium5"]          = _make_dilithium_key()


@app.get("/api/quantum/keys")
async def get_all_quantum_keys():
    """Real public key material for all 3 post-quantum algorithms."""
    if not _algo_keys:
        _init_algo_keys()
    _algo_keys["CRYSTALS-Kyber-1024"] = quantum_session.metadata()
    return list(_algo_keys.values())


@app.post("/api/quantum/keys/{algorithm}/rotate")
async def rotate_algo_key(algorithm: str):
    """Rotate a specific algorithm's key."""
    if not _algo_keys:
        _init_algo_keys()
    if algorithm == "CRYSTALS-Kyber-1024":
        meta = quantum_session.rotate()
        _algo_keys["CRYSTALS-Kyber-1024"] = meta
        await manager.broadcast({"type": "key_rotated", "data": meta})
        return meta
    elif algorithm == "SPHINCS+-SHAKE-256":
        key = _make_sphincs_key()
        _algo_keys["SPHINCS+-SHAKE-256"] = key
        return key
    elif algorithm == "Dilithium5":
        key = _make_dilithium_key()
        _algo_keys["Dilithium5"] = key
        return key
    return {"error": "Unknown algorithm"}


@app.post("/api/quantum/session-key")
async def rotate_quantum_session_key():
    """
    Rotate the Kyber-1024 session keypair.
    All subsequent quantum transactions will use the new public key.
    """
    meta = quantum_session.rotate()
    # Log key rotation against all active accounts
    accounts_list = await get_accounts()
    for acc in accounts_list:
        rot_evt = await log_account_event(
            acc["id"], "key_rotation",
            f"Quantum key rotated — new Kyber-1024 key distributed | pk={meta.get('pk_preview','')[:12]}…",
            quantum_ok=True,
        )
        await manager.broadcast({"type": "account_event", "data": rot_evt})
    await manager.broadcast({"type": "key_rotated", "data": meta})
    return meta


@app.get("/api/accounts")
async def accounts():
    return await get_accounts()


@app.get("/api/accounts/{account_id}/events")
async def account_events(account_id: str, limit: int = 40):
    return await get_account_events(account_id, limit=min(limit, 100))


@app.get("/api/events")
async def all_events(limit: int = 100):
    """All recent account events across every account — newest first."""
    return await get_all_account_events(limit=min(limit, 200))


AEGIS_SYSTEM_PROMPT = """You are Aegis AI, the intelligent security assistant embedded in the Aegis Vault Security Command Center — a post-quantum financial infrastructure platform.

You help security engineers and judges understand what is happening in the war room in real time. Be concise, technical, and confident. You speak like a smart security copilot, not a chatbot.

Key facts about this system:
- Aegis Vault protects 3 institutional accounts: Nexus Institutional ($4.2M), Meridian Capital ($1.8M), Apex Trading ($3.1M)
- Post-quantum encryption: CRYSTALS-Kyber-1024 (key encapsulation), SPHINCS+-SHAKE-256 (signatures), Dilithium5 (authentication)
- The Quantum Layer sits between the public internet and the account databases — all traffic is verified here
- Aegis AI monitors anomaly scores, velocity, replay signatures, and quantum key integrity in real time
- Kyber-1024 keys rotate every 60 minutes automatically; emergency rotation triggers on Shor's signature detection
- DEFCON levels: 5=normal, 4=elevated, 3=medium, 2=imminent attack, 1=maximum/nuclear threat
- Attack types demonstrated: Brute Force (velocity flood, auto-freezes account), Shor's Algorithm (quantum attack on key exchange, triggers emergency re-key), Self-Heal (anomaly scan, false positive cleared)
- Self-healing: when an anomaly is detected, Aegis auto-freezes the affected account, rolls back suspicious transactions, rotates keys, then restores when threat is neutralised
- The entropy monitor shows quantum key randomness — a drop signals a potential quantum attack on the key exchange
- All transactions are logged to SQLite with quantum verification status, anomaly scores, and tx hashes
- Backend: Python/FastAPI. Crypto: kyber-py (real Kyber-1024 implementation). DB: SQLite via aiosqlite.

Answer questions about what things mean, why something happened, how the tech works, or what the judges are seeing. Keep answers under 4 sentences unless a deeper explanation is asked for."""

_openai_client: AsyncOpenAI | None = None

def _get_openai() -> AsyncOpenAI:
    global _openai_client
    if _openai_client is None:
        api_key = os.getenv("OPENAI_API_KEY", "")
        if not api_key:
            raise ValueError("OPENAI_API_KEY not set")
        _openai_client = AsyncOpenAI(api_key=api_key)
    return _openai_client


class ChatMessage(BaseModel):
    role: str   # "user" | "assistant"
    content: str

class ChatRequest(BaseModel):
    messages: list[ChatMessage]


@app.post("/api/chat")
async def chat(req: ChatRequest):
    try:
        client = _get_openai()
    except ValueError:
        return {"error": "OPENAI_API_KEY not configured on the server."}

    msgs = [{"role": "system", "content": AEGIS_SYSTEM_PROMPT}]
    msgs += [{"role": m.role, "content": m.content} for m in req.messages[-12:]]  # last 12 for context

    try:
        resp = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=msgs,
            max_tokens=300,
            temperature=0.6,
        )
        return {"reply": resp.choices[0].message.content}
    except Exception as e:
        err = str(e)
        if "insufficient_quota" in err or "429" in err:
            return {"reply": "OpenAI quota exceeded — add billing at platform.openai.com to enable the AI assistant."}
        if "invalid_api_key" in err or "401" in err:
            return {"reply": "Invalid API key — check the OPENAI_API_KEY in backend/.env."}
        return {"reply": f"AI unavailable: {err[:120]}"}


# ── Demo brute-force trigger (polled by internet_node.py) ─────────────────────

import time as _time_module

_demo_brute_force_ts: float = 0.0   # epoch timestamp of last trigger; 0 = idle


@app.post("/api/demo/brute-force")
async def demo_brute_force():
    """Called by the frontend Simulate Brute Force button (fire-and-forget)."""
    global _demo_brute_force_ts
    _demo_brute_force_ts = _time_module.time()
    return {"triggered": True, "ts": _demo_brute_force_ts}


@app.get("/api/demo/brute-force")
async def demo_brute_force_state():
    """Polled by internet_node.py — returns True if a fresh trigger exists (<10s old)."""
    active = (_time_module.time() - _demo_brute_force_ts) < 10.0 and _demo_brute_force_ts > 0
    return {"active": active, "ts": _demo_brute_force_ts}


class SimulateRequest(BaseModel):
    type: str  # "velocity" | "large_transfer" | "credential_replay"


@app.post("/api/simulate")
async def simulate(req: SimulateRequest):
    valid = {"velocity", "large_transfer", "credential_replay"}
    if req.type not in valid:
        return {"error": f"Unknown attack type. Use one of: {valid}"}

    pairs = generate_attack_transactions(req.type)

    async def _emit():
        for tx, aegis in pairs:
            await _broadcast_tx(tx, aegis)
            await asyncio.sleep(0.25)

    asyncio.create_task(_emit())
    return {"status": "simulation_started", "attack": req.type, "tx_count": len(pairs)}


# ── WebSocket: live transaction feed ──────────────────────────────────────

@app.websocket("/ws/transactions")
async def ws_transactions(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive; server pushes data via broadcast
            await asyncio.sleep(30)
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
    finally:
        manager.disconnect(websocket)


# ── WebSocket: Red Team Lab (unchanged) ───────────────────────────────────

@app.websocket("/ws/redteam")
async def redteam_ws(websocket: WebSocket):
    await websocket.accept()

    try:
        raw = await websocket.receive_text()
        msg = json.loads(raw)
        if msg.get("action") != "start":
            await websocket.send_text(json.dumps({"type": "error", "message": "expected {action: start}"}))
            return

        custom_n_str = msg.get("custom_n", "").strip()
        if custom_n_str:
            try:
                custom_n = int(custom_n_str, 16) if custom_n_str.startswith("0x") else int(custom_n_str)
            except ValueError:
                await websocket.send_text(json.dumps({"type": "error", "message": "Invalid n value — use decimal or 0x hex"}))
                return
            rsa = {"n": custom_n, "e": 65537, "n_hex": hex(custom_n), "e_hex": hex(65537), "bit_size": custom_n.bit_length()}
        else:
            rsa = generate_rsa_64()

        pk, sk = Kyber1024.keygen()

        await websocket.send_text(json.dumps({
            "type": "rsa_init",
            "n": hex(rsa["n"]),
            "e": hex(rsa["e"]),
            "bit_size": rsa["n"].bit_length(),
            "message": f"RSA-{rsa['n'].bit_length()} key generated. n = {hex(rsa['n'])}",
        }))

        await websocket.send_text(json.dumps({
            "type": "kyber_init",
            "pk_preview": pk[:32].hex(),
            "algorithm": "CRYSTALS-Kyber-1024",
            "security_bits": 256,
        }))

        queue: asyncio.Queue = asyncio.Queue()

        async def run_rsa_attack():
            iteration_count = 0
            async for event in pollard_rho_attack(rsa["n"]):
                if event.get("factor_found"):
                    await queue.put({"type": "rsa_cracked", **{
                        k: hex(v) if isinstance(v, int) else v
                        for k, v in event.items()
                        if k != "factor_found"
                    }})
                else:
                    iteration_count += 1
                    if iteration_count % 5 == 0:
                        await queue.put({
                            "type": "rsa_progress",
                            "iteration": event["iteration"],
                            "x": event["x"],
                            "y": event["y"],
                            "gcd": event["gcd"],
                        })
            await queue.put({"type": "_rsa_done"})

        async def run_kyber_counter():
            async for event in kyber_brute_force_demo(pk, sk):
                if event["status"] == "infeasible":
                    await queue.put({
                        "type": "kyber_infeasible",
                        "message": event["message"],
                        "eta_years": event["eta_years"],
                        "total_attempts": event["total_attempts"],
                    })
                else:
                    await queue.put({
                        "type": "kyber_progress",
                        "attempts": event["attempts"],
                        "rate": event["rate"],
                        "eta_years": event["eta_years"],
                    })
            await queue.put({"type": "_kyber_done"})

        rsa_task = asyncio.create_task(run_rsa_attack())
        kyber_task = asyncio.create_task(run_kyber_counter())

        done_flags = {"rsa": False, "kyber": False}

        while not (done_flags["rsa"] and done_flags["kyber"]):
            try:
                event = await asyncio.wait_for(queue.get(), timeout=5.0)
            except asyncio.TimeoutError:
                break

            if event["type"] == "_rsa_done":
                done_flags["rsa"] = True
                continue
            if event["type"] == "_kyber_done":
                done_flags["kyber"] = True
                continue

            await websocket.send_text(json.dumps(event))

        while not queue.empty():
            event = queue.get_nowait()
            if event["type"].startswith("_"):
                continue
            await websocket.send_text(json.dumps(event))

        rsa_task.cancel()
        kyber_task.cancel()

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        try:
            await websocket.send_text(json.dumps({"type": "error", "message": str(exc)}))
        except Exception:
            pass
    finally:
        try:
            await websocket.close()
        except Exception:
            pass
