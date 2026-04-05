"""
Aegis Vault — SQLite persistence layer.
Manages accounts and transaction ledger via aiosqlite.
"""

import aiosqlite
import os
import uuid
import datetime

DB_PATH = os.path.join(os.path.dirname(__file__), "aegis.db")

SEED_ACCOUNTS = [
    ("ACC-001", "Meridian Capital",      4_820_341.50, "active",     3842,   94.7, 98.2),
    ("ACC-002", "Apex Trading LLC",      1_203_750.00, "monitoring", 9127,   91.3, 82.5),
    ("ACC-003", "Vantage Clearing",        287_620.88, "frozen",      541,   88.1, 44.0),
    ("ACC-004", "Nexus Institutional",  12_490_000.00, "active",    18304,   96.8, 99.1),
]


async def init_db():
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS accounts (
                id                TEXT PRIMARY KEY,
                name              TEXT NOT NULL,
                balance           REAL NOT NULL,
                status            TEXT NOT NULL DEFAULT 'active',
                transactions      INTEGER NOT NULL DEFAULT 0,
                quantum_coverage  REAL NOT NULL DEFAULT 94.7,
                health_score      REAL NOT NULL DEFAULT 100.0
            )
        """)

        await db.execute("""
            CREATE TABLE IF NOT EXISTS transactions (
                id                  TEXT PRIMARY KEY,
                from_account        TEXT NOT NULL,
                to_account          TEXT NOT NULL,
                amount              REAL NOT NULL,
                currency            TEXT NOT NULL,
                status              TEXT NOT NULL,
                enc_type            TEXT NOT NULL,
                timestamp           TEXT NOT NULL,
                anomaly_score       REAL NOT NULL,
                tx_hash             TEXT NOT NULL,
                enc_ciphertext      TEXT NOT NULL DEFAULT '',
                enc_secret_preview  TEXT NOT NULL DEFAULT ''
            )
        """)

        # Migrate existing table — add columns if missing
        for col, definition in [
            ("enc_ciphertext",     "TEXT NOT NULL DEFAULT ''"),
            ("enc_secret_preview", "TEXT NOT NULL DEFAULT ''"),
            ("enc_verified",       "INTEGER NOT NULL DEFAULT 0"),
        ]:
            try:
                await db.execute(f"ALTER TABLE transactions ADD COLUMN {col} {definition}")
            except Exception:
                pass

        # Seed accounts only if table is empty
        cursor = await db.execute("SELECT COUNT(*) FROM accounts")
        row = await cursor.fetchone()
        if row[0] == 0:
            await db.executemany(
                "INSERT INTO accounts VALUES (?, ?, ?, ?, ?, ?, ?)",
                SEED_ACCOUNTS,
            )

        await db.execute("""
            CREATE TABLE IF NOT EXISTS account_events (
                id          TEXT PRIMARY KEY,
                account_id  TEXT NOT NULL,
                event_type  TEXT NOT NULL,
                message     TEXT NOT NULL,
                timestamp   TEXT NOT NULL,
                tx_hash     TEXT DEFAULT '',
                quantum_ok  INTEGER NOT NULL DEFAULT 0
            )
        """)
        await db.execute(
            "CREATE INDEX IF NOT EXISTS idx_account_events_account ON account_events(account_id, timestamp DESC)"
        )

        await db.commit()


async def get_accounts() -> list[dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT id, name, balance, status, transactions, quantum_coverage, health_score "
            "FROM accounts ORDER BY name"
        )
        rows = await cursor.fetchall()
        return [dict(r) for r in rows]


async def set_account_status(account_name: str, status: str):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE accounts SET status = ? WHERE name = ?",
            (status, account_name),
        )
        await db.commit()


async def increment_account_tx(account_name: str, amount_delta: float = 0):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE accounts SET transactions = transactions + 1, balance = balance + ? WHERE name = ?",
            (amount_delta, account_name),
        )
        await db.commit()


async def insert_transaction(tx: dict):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT OR IGNORE INTO transactions "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                tx["id"],
                tx["from"],
                tx["to"],
                tx["amount"],
                tx["currency"],
                tx["status"],
                tx["encType"],
                tx["timestamp"],
                tx["anomalyScore"],
                tx["txHash"],
                tx.get("encCiphertext", ""),
                tx.get("encSharedSecretPreview", ""),
                1 if tx.get("encVerified") else 0,
            ),
        )
        await db.commit()


async def get_fraud_stats() -> dict:
    """Real-time fraud prevention stats from the ledger."""
    async with aiosqlite.connect(DB_PATH) as db:
        cur = await db.execute(
            "SELECT COUNT(*), COALESCE(SUM(amount), 0) "
            "FROM transactions WHERE status IN ('frozen', 'rolled_back')"
        )
        row = await cur.fetchone()
        frozen_count, prevented_amount = row

        cur2 = await db.execute(
            "SELECT COUNT(*) FROM transactions WHERE status = 'frozen'"
        )
        r2 = await cur2.fetchone()

        cur3 = await db.execute(
            "SELECT COUNT(*) FROM transactions WHERE status = 'rolled_back'"
        )
        r3 = await cur3.fetchone()

        cur4 = await db.execute("SELECT COUNT(*) FROM transactions")
        r4 = await cur4.fetchone()

        cur5 = await db.execute(
            "SELECT COUNT(*) FROM transactions WHERE enc_type = 'quantum' AND enc_verified = 1"
        )
        r5 = await cur5.fetchone()

        return {
            "prevented_amount": round(prevented_amount, 2),
            "frozen_count": r2[0],
            "rolled_back_count": r3[0],
            "total_threat_count": frozen_count,
            "total_transactions": r4[0],
            "quantum_verified_count": r5[0],
        }


async def get_analytics_data() -> dict:
    """
    Returns chart-ready analytics from the transaction ledger:
      - volume_by_day: last 7 days (label, secured, flagged counts)
      - threats_by_type: frozen / rolled_back / flagged counts
      - hourly_threats: last 24h (hour, threats, blocked)
    """
    async with aiosqlite.connect(DB_PATH) as db:
        # 7-day daily volume
        cur = await db.execute("""
            SELECT
                DATE(timestamp) AS day,
                SUM(CASE WHEN status = 'secured' THEN 1 ELSE 0 END) AS secured,
                SUM(CASE WHEN status IN ('flagged','frozen','rolled_back') THEN 1 ELSE 0 END) AS flagged
            FROM transactions
            WHERE timestamp >= DATE('now', '-7 days')
            GROUP BY DATE(timestamp)
            ORDER BY day ASC
        """)
        daily_rows = await cur.fetchall()
        volume_by_day = [
            {"label": row[0], "secured": row[1], "flagged": row[2]}
            for row in daily_rows
        ]

        # Threat type breakdown
        cur2 = await db.execute("""
            SELECT
                SUM(CASE WHEN status = 'frozen' THEN 1 ELSE 0 END),
                SUM(CASE WHEN status = 'rolled_back' THEN 1 ELSE 0 END),
                SUM(CASE WHEN status = 'flagged' THEN 1 ELSE 0 END),
                SUM(CASE WHEN status = 'secured' THEN 1 ELSE 0 END)
            FROM transactions
        """)
        tr = await cur2.fetchone()
        threats_by_type = [
            {"type": "Velocity/Freeze", "count": tr[0] or 0},
            {"type": "Replay",          "count": tr[1] or 0},
            {"type": "Large Transfer",  "count": tr[2] or 0},
            {"type": "Secured",         "count": tr[3] or 0},
        ]

        # Hourly threats last 24h
        cur3 = await db.execute("""
            SELECT
                strftime('%H:00', timestamp) AS hour,
                COUNT(*) AS threats,
                SUM(CASE WHEN status IN ('frozen','rolled_back') THEN 1 ELSE 0 END) AS blocked
            FROM transactions
            WHERE timestamp >= datetime('now', '-24 hours')
            GROUP BY strftime('%H', timestamp)
            ORDER BY hour ASC
        """)
        hourly_rows = await cur3.fetchall()
        hourly_threats = [
            {"hour": row[0], "threats": row[1], "blocked": row[2]}
            for row in hourly_rows
        ]

        return {
            "volume_by_day": volume_by_day,
            "threats_by_type": threats_by_type,
            "hourly_threats": hourly_threats,
        }


async def get_transactions(limit: int = 50) -> list[dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT * FROM transactions ORDER BY timestamp DESC LIMIT ?", (limit,)
        )
        rows = await cursor.fetchall()
        return [dict(r) for r in rows]


async def log_account_event(
    account_id: str,
    event_type: str,
    message: str,
    tx_hash: str = "",
    quantum_ok: bool = False,
) -> dict:
    """Write a structured event to the account_events ledger and return it."""
    event_id = str(uuid.uuid4())
    ts = datetime.datetime.utcnow().strftime("%H:%M:%S.%f")[:-3]  # HH:MM:SS.mmm
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT INTO account_events VALUES (?, ?, ?, ?, ?, ?, ?)",
            (event_id, account_id, event_type, message, ts, tx_hash, 1 if quantum_ok else 0),
        )
        await db.commit()
    return {
        "id": event_id,
        "account_id": account_id,
        "event_type": event_type,
        "message": message,
        "timestamp": ts,
        "tx_hash": tx_hash,
        "quantum_ok": quantum_ok,
    }


async def get_account_events(account_id: str, limit: int = 40) -> list[dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT * FROM account_events WHERE account_id = ? ORDER BY timestamp DESC LIMIT ?",
            (account_id, limit),
        )
        rows = await cursor.fetchall()
        return [dict(r) for r in rows]


async def get_all_account_events(limit: int = 100) -> list[dict]:
    """Recent events across all accounts, newest first."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute(
            "SELECT * FROM account_events ORDER BY timestamp DESC LIMIT ?", (limit,)
        )
        rows = await cursor.fetchall()
        return [dict(r) for r in rows]
