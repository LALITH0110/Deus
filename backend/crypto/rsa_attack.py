"""
RSA-64 key generation (manual, 32-bit primes) + Pollard's Rho factoring attack.
Uses sympy for prime generation and modular inverse — no external crypto libs needed.
"""

import random
import asyncio
from math import gcd
from sympy import nextprime, mod_inverse


def generate_rsa_64() -> dict:
    """
    Generate a real RSA-64 keypair using two distinct 32-bit primes.
    Returns dict with n, e, d, p, q as ints plus hex string representations.
    """
    # Pick a random 32-bit prime for p
    p_seed = random.randint(2**31, 2**32 - 1)
    p = nextprime(p_seed)
    # Ensure p stays 32-bit (nextprime may overshoot by a tiny margin; clamp)
    if p.bit_length() > 32:
        p_seed = random.randint(2**30, 2**31 - 1)
        p = nextprime(p_seed)

    # Pick a distinct 32-bit prime for q
    q_seed = random.randint(2**31, 2**32 - 1)
    q = nextprime(q_seed)
    if q.bit_length() > 32:
        q_seed = random.randint(2**30, 2**31 - 1)
        q = nextprime(q_seed)

    # Guarantee p != q
    while q == p:
        q_seed = random.randint(2**31, 2**32 - 1)
        q = nextprime(q_seed)
        if q.bit_length() > 32:
            q_seed = random.randint(2**30, 2**31 - 1)
            q = nextprime(q_seed)

    n = p * q
    e = 65537
    phi = (p - 1) * (q - 1)
    d = int(mod_inverse(e, phi))

    return {
        "n": n,
        "e": e,
        "d": d,
        "p": p,
        "q": q,
        "n_hex": hex(n),
        "e_hex": hex(e),
        "d_hex": hex(d),
        "p_hex": hex(p),
        "q_hex": hex(q),
        "bit_size": n.bit_length(),
    }


async def pollard_rho_attack(n: int):
    """
    Pollard's Rho factoring algorithm — async generator yielding real-time progress.

    Yields dicts:
      - per iteration: {"iteration": i, "x": hex, "y": hex, "gcd": str}
      - on success:    {"factor_found": True, "p": int, "q": int, "d": int, "n": int, "e": int}

    For 64-bit n (product of two 32-bit primes) this converges in < 1000 iterations.
    Uses Brent's improvement for reliable convergence; falls back through multiple c values.
    """
    e = 65537
    global_iteration = 0

    for c in range(1, 20):
        # Brent's variant of Pollard's Rho — more reliable than Floyd's
        y = random.randint(1, n - 1)
        r = 1
        q = 1
        x = y
        ys = y
        d = 1

        iteration = 0
        found = False

        while d == 1:
            x = y
            for _ in range(r):
                y = (y * y + c) % n

            k = 0
            while k < r and d == 1:
                ys = y
                for _ in range(min(128, r - k)):
                    y = (y * y + c) % n
                    q = q * abs(x - y) % n
                d = gcd(q, n)
                k += 128

            r *= 2
            iteration += 1
            global_iteration += 1

            yield {
                "iteration": global_iteration,
                "x": hex(x),
                "y": hex(y),
                "gcd": str(d),
            }

            # Yield to event loop periodically
            if global_iteration % 5 == 0:
                await asyncio.sleep(0)

        if d == n:
            # Backtrack with ys
            d = 1
            while d == 1:
                ys = (ys * ys + c) % n
                d = gcd(abs(x - ys), n)
                global_iteration += 1
                yield {
                    "iteration": global_iteration,
                    "x": hex(x),
                    "y": hex(ys),
                    "gcd": str(d),
                }
                if global_iteration % 5 == 0:
                    await asyncio.sleep(0)

        if 1 < d < n:
            p_found = d
            q_found = n // d
            phi = (p_found - 1) * (q_found - 1)
            d_val = int(mod_inverse(e, phi))

            yield {
                "factor_found": True,
                "p": p_found,
                "q": q_found,
                "d": d_val,
                "n": n,
                "e": e,
                "iterations": global_iteration,
            }
            return
        # else d == n again, try next c value

    # Should never reach here for valid RSA-64 n
    raise RuntimeError(f"Pollard's Rho failed to factor n={n} within 20 restart attempts")
