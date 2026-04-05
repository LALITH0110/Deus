# Implementation Plan — Aegis Vault (Backend & Live Integration)

The goal is to transition the Aegis Vault from a "UI shell with mocks" to a functional platform with a real-time backend engine, persistent ledger, and autonomous self-healing (Aegis AI).

## User Review Required

> [!IMPORTANT]
> - I will be adding a SQLite database (`aegis.db`) to the `backend/` directory to store institutional accounts and transactions.
> - The frontend `TransactionFeed` will be switched from mock generation to a real WebSocket stream from the FastAPI backend.
> - The "Attack Simulator" will now trigger real anomalous traffic on the backend, which the Aegis AI will then "catch" and broadcast back to the frontend.

## Proposed Changes

### Backend: Transaction & Persistence Layer

#### [MODIFY] [requirements.txt](file:///Users/lalith/Documents/Quantum-fintect-vault/backend/requirements.txt)
- Add `aiosqlite` for asynchronous database access.

#### [NEW] [database.py](file:///Users/lalith/Documents/Quantum-fintect-vault/backend/database.py)
- Setup SQLite schema for `accounts` (Meridian Capital, Apex Trading, etc.) and `transactions`.
- Initialize default institutional accounts with starting balances and health scores.

#### [NEW] [engine.py](file:///Users/lalith/Documents/Quantum-fintect-vault/backend/engine.py)
- **Transaction Generator**: Logic to produce realistic financial traffic (quantum-encrypted by default).
- **Aegis Scorer**: Rule-based engine to compute anomaly scores (0.0-1.0) based on velocity, amount, and signature matching.
- **Self-Healing Logic**: Auto-freeze accounts and "rollback" transactions when scores exceed thresholds.

#### [MODIFY] [main.py](file:///Users/lalith/Documents/Quantum-fintect-vault/backend/main.py)
- Integrate `database.py` and `engine.py`.
- Add `WS /ws/transactions`: Streams live transaction data and Aegis events.
- Add `POST /api/simulate`: Trigger controlled attack scenarios (Velocity, Large Transfer, Credential Replay).
- Add `GET /api/accounts`: Fetch institutional account statuses.

---

### Backend: Crypto Enhancement

#### [MODIFY] [crypto/kyber_defense.py](file:///Users/lalith/Documents/Quantum-fintect-vault/backend/crypto/kyber_defense.py)
- Refactor key generation to support session-based rotation for the transaction stream.

---

### Frontend: Live Data Integration

#### [MODIFY] [lib/api.ts] [NEW]
- Helper for WebSocket management and REST calls to the new backend endpoints.

#### [MODIFY] [components/dashboard/TransactionFeed.tsx](file:///Users/lalith/Documents/Quantum-fintect-vault/frontend/src/components/dashboard/TransactionFeed.tsx)
- Replace mock `setInterval` with WebSocket listener from `/ws/transactions`.
- Update state based on incoming live data.

#### [MODIFY] [components/dashboard/AttackSimulator.tsx](file:///Users/lalith/Documents/Quantum-fintect-vault/frontend/src/components/dashboard/AttackSimulator.tsx)
- Connect "Trigger Attack" buttons to the `/api/simulate` endpoint.

#### [MODIFY] [components/dashboard/AccountStatus.tsx](file:///Users/lalith/Documents/Quantum-fintect-vault/frontend/src/components/dashboard/AccountStatus.tsx)
- Fetch real account data from `/api/accounts` on mount and update when events occur.

## Open Questions

1. **Transaction Frequency**: Currently, the UI updates every 2.5s. Should we stick to this for the "Live Feed," or allow the backend to push as fast as possible?
2. **Persistence**: Do you want transaction history to persist across server restarts, or should it wipe fresh each time?

## Verification Plan

### Automated Tests
- Run `pytest` on the `engine.py` to verify anomaly scoring logic (e.g. 11 transactions in 5s should trigger velocity warning).
- Validate WebSocket message structure matches the `Transaction` TypeScript interface.

### Manual Verification
- Open the dashboard and verify the connection indicator turns green.
- Trigger a **Velocity Attack** and verify that "Aegis" identifies it, freezes the account, and shows the rollback in the event log.
- Verify that institutional balances update correctly after transactions.
