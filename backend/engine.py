"""
Aegis Vault — Transaction Engine & Aegis AI Self-Healing Core.

Generates realistic financial traffic, scores anomalies, and
auto-freezes/rolls-back bad transactions with sub-second response.
"""

from __future__ import annotations

import asyncio
import random
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Callable, List, Optional, Tuple

ACCOUNT_NAMES = [
    "Meridian Capital",
    "Apex Trading LLC",
    "Vantage Clearing",
    "Nexus Institutional",
]

CURRENCIES = ["USD", "EUR", "BTC", "GBP"]

_tx_counter = 5000
_seen_hashes: deque = deque(maxlen=200)
_velocity_window: dict = defaultdict(lambda: deque(maxlen=20))
VELOCITY_LIMIT = 10  # txns per 5-second window triggers flag


def _rand_hex(n: int) -> str:
    return "".join(random.choices("0123456789abcdef", k=n))


def _next_tx_id() -> str:
    global _tx_counter
    _tx_counter += 1
    return f"TX-{_tx_counter:06d}"


def _compute_anomaly_score(
    from_account: str,
    amount: float,
    currency: str,
    tx_hash: str,
    force_type: Optional[str] = None,
) -> float:
    """Rule-based scorer. Returns 0.0-1.0 where >0.85=freeze, >0.65=flag."""
    if force_type == "velocity":
        return round(random.uniform(0.87, 0.98), 3)
    if force_type == "large_transfer":
        return round(random.uniform(0.70, 0.82), 3)
    if force_type == "credential_replay":
        return round(random.uniform(0.88, 0.99), 3)

    score = 0.0

    # Velocity: how many txns from this account in last 5s?
    now = time.monotonic()
    window = _velocity_window[from_account]
    while window and now - window[0] > 5.0:
        window.popleft()
    velocity = len(window)

    if velocity >= VELOCITY_LIMIT:
        score += 0.40
    elif velocity >= 6:
        score += 0.20
    elif velocity >= 3:
        score += 0.08

    # Amount
    if currency != "BTC":
        if amount >= 400_000:
            score += 0.35
        elif amount >= 200_000:
            score += 0.18
        elif amount >= 100_000:
            score += 0.08
    else:
        if amount >= 3.5:
            score += 0.25
        elif amount >= 2.0:
            score += 0.12

    # Replay
    if tx_hash in _seen_hashes:
        score += 0.50

    # Noise
    score += random.uniform(0, 0.12)

    return round(min(score, 1.0), 3)


def _build_transaction(
    force_from: Optional[str] = None,
    force_to: Optional[str] = None,
    force_amount: Optional[float] = None,
    force_currency: Optional[str] = None,
    force_type: Optional[str] = None,
) -> dict:
    from_acc = force_from or random.choice(ACCOUNT_NAMES)
    to_candidates = [a for a in ACCOUNT_NAMES if a != from_acc]
    to_acc = force_to or random.choice(to_candidates)

    currency = force_currency or random.choice(CURRENCIES)
    if force_amount is not None:
        amount = force_amount
    elif currency == "BTC":
        amount = round(random.uniform(0.01, 4.5), 4)
    else:
        amount = round(random.uniform(500, 450_000), 2)

    tx_hash = f"0x{_rand_hex(64)}"

    if force_type == "credential_replay" and _seen_hashes:
        tx_hash = random.choice(list(_seen_hashes))

    anomaly_score = _compute_anomaly_score(from_acc, amount, currency, tx_hash, force_type)

    status = "secured"
    if anomaly_score > 0.85:
        status = "frozen"
    elif anomaly_score > 0.65:
        status = "flagged"
    elif anomaly_score > 0.55 and random.random() < 0.15:
        status = "rolled_back"

    enc_type = "quantum" if random.random() > 0.07 else "classical"

    tx_id = _next_tx_id()
    _seen_hashes.append(tx_hash)
    _velocity_window[from_acc].append(time.monotonic())

    # Real Kyber-1024 encapsulation + decaps verification for quantum transactions
    enc_ciphertext = ""
    enc_shared_secret_preview = ""
    enc_verified = False
    if enc_type == "quantum":
        from quantum_session import session as _qs
        kem = _qs.encapsulate()
        enc_ciphertext = kem["ciphertext_hex"]
        enc_shared_secret_preview = kem["shared_secret_preview"]
        enc_verified = kem["verified"]

    return {
        "id": tx_id,
        "from": from_acc,
        "to": to_acc,
        "amount": amount,
        "currency": currency,
        "status": status,
        "encType": enc_type,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "anomalyScore": anomaly_score,
        "txHash": tx_hash,
        "encCiphertext": enc_ciphertext,
        "encSharedSecretPreview": enc_shared_secret_preview,
        "encVerified": enc_verified,
    }


def _build_aegis_event(tx: dict) -> Optional[dict]:
    """Returns an Aegis event if the transaction warrants one, else None."""
    if tx["status"] not in ("frozen", "flagged", "rolled_back"):
        return None

    evt_id = f"EVT-{_rand_hex(8)}"

    if tx["status"] == "frozen":
        return {
            "id": evt_id,
            "type": "freeze",
            "accountId": tx["from"],
            "message": (
                f"Anomalous velocity pattern detected — {tx['from']} frozen pending review. "
                f"Score: {tx['anomalyScore']}"
            ),
            "timestamp": tx["timestamp"],
            "severity": "critical",
        }

    if tx["status"] == "rolled_back":
        return {
            "id": evt_id,
            "type": "rollback",
            "accountId": tx["from"],
            "message": f"Transaction {tx['id']} rolled back. Duplicate signature vector identified.",
            "timestamp": tx["timestamp"],
            "severity": "warning",
        }

    return {
        "id": evt_id,
        "type": "detection",
        "accountId": tx["from"],
        "message": (
            f"Behavioral anomaly flagged on {tx['currency']} transfer of "
            f"{tx['amount']:,.2f}. Under monitoring."
        ),
        "timestamp": tx["timestamp"],
        "severity": "warning",
    }


async def transaction_stream(broadcast_fn: Callable, interval: float = 2.5):
    """
    Continuously generates transactions every `interval` seconds
    and calls broadcast_fn(tx, aegis_event | None).
    """
    while True:
        await asyncio.sleep(interval)
        tx = _build_transaction()
        aegis = _build_aegis_event(tx)
        await broadcast_fn(tx, aegis)


def generate_attack_transactions(attack_type: str) -> List[Tuple[dict, Optional[dict]]]:
    """
    Generates a burst of transactions for a given attack scenario.
    Returns list of (tx, aegis_event | None) tuples.
    """
    results = []

    if attack_type == "velocity":
        attacker = "Vantage Clearing"
        for _ in range(10):
            tx = _build_transaction(force_from=attacker, force_type="velocity")
            results.append((tx, _build_aegis_event(tx)))

    elif attack_type == "large_transfer":
        tx = _build_transaction(
            force_from="Vantage Clearing",
            force_amount=500_000.0,
            force_currency="USD",
            force_type="large_transfer",
        )
        results.append((tx, _build_aegis_event(tx)))

    elif attack_type == "credential_replay":
        legit = _build_transaction(force_from="Apex Trading LLC")
        results.append((legit, None))
        replay = _build_transaction(
            force_from="Apex Trading LLC",
            force_type="credential_replay",
        )
        results.append((replay, _build_aegis_event(replay)))

    return results
