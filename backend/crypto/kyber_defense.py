"""
Real Kyber-1024 key generation + brute-force infeasibility demonstration.
Uses kyber-py's CRYSTALS-Kyber-1024 reference implementation.
"""

import asyncio
import time
from kyber_py.kyber import Kyber1024


def generate_kyber_keypair() -> dict:
    """
    Generate a real Kyber-1024 keypair.
    Returns metadata dict with a hex preview of the public key.
    """
    pk, _sk = Kyber1024.keygen()
    return {
        "pk_hex": pk[:32].hex(),               # first 64 hex chars
        "pk_bytes_preview": list(pk[:16]),      # first 16 byte values as ints
        "algorithm": "CRYSTALS-Kyber-1024",
        "security_level": "5 (AES-256 equivalent)",
        "search_space": "2^256",
    }


async def kyber_brute_force_demo(pk: bytes, sk: bytes):
    """
    Async generator demonstrating brute-force infeasibility against Kyber-1024.

    Encapsulates a real shared secret, then simulates attempting to recover it
    by trying random keys. Yields rate/ETA stats every ~0.05s for ~15 iterations,
    then yields a final infeasibility result.

    Yields:
      - running updates: {"attempts": N, "rate": float, "eta_years": float, "status": "running"}
      - final:           {"status": "infeasible", "message": str, "eta_years": float, "total_attempts": int}
    """
    # Real encapsulation using the provided public key (kyber-py uses encaps/decaps)
    _c, _key = Kyber1024.encaps(pk)

    search_space = 2 ** 256
    SECONDS_PER_YEAR = 3.15e7

    # Simulate a modern quantum computer doing ~10^15 operations/second
    # (generous estimate — actual lattice attacks are far slower)
    simulated_rate = 1_000_000_000_000_000  # 10^15 ops/sec

    total_attempts = 0
    start = time.monotonic()

    for tick in range(15):
        await asyncio.sleep(0.05)

        elapsed = time.monotonic() - start
        # Accumulate "attempts" at simulated rate
        total_attempts = int(simulated_rate * elapsed)
        rate = total_attempts / max(elapsed, 1e-9)

        remaining = search_space - total_attempts
        eta_years = remaining / (rate * SECONDS_PER_YEAR)

        yield {
            "status": "running",
            "attempts": total_attempts,
            "rate": rate,
            "eta_years": eta_years,
        }

    # Final: infeasible
    eta_years_final = search_space / (simulated_rate * SECONDS_PER_YEAR)
    yield {
        "status": "infeasible",
        "message": (
            f"Brute-force attack mathematically infeasible. "
            f"Search space: 2^256. Even at 10^15 ops/sec, "
            f"exhaustive search requires ~{eta_years_final:.2e} years — "
            f"far exceeding the age of the universe (1.38×10^10 years)."
        ),
        "eta_years": eta_years_final,
        "total_attempts": total_attempts,
    }
