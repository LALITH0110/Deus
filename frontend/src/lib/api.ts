import type { Transaction, DeusEvent } from "./mock-data"

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"
const WS_BASE = API_BASE.replace(/^http/, "ws")

// ── REST ──────────────────────────────────────────────────────────────────

// ── Quantum session key ───────────────────────────────────────────────────

export type SessionKeyMeta = {
  pk_hex: string
  pk_preview: string        // first 64 hex chars
  algorithm: string
  security_level: string
  key_size_bytes: number
  generated_at: string
}

export async function fetchSessionKey(): Promise<SessionKeyMeta> {
  const res = await fetch(`${API_BASE}/api/quantum/session-key`)
  if (!res.ok) throw new Error(`fetchSessionKey: ${res.status}`)
  return res.json()
}

export async function rotateSessionKey(): Promise<SessionKeyMeta> {
  const res = await fetch(`${API_BASE}/api/quantum/session-key`, { method: "POST" })
  if (!res.ok) throw new Error(`rotateSessionKey: ${res.status}`)
  return res.json()
}

// ── REST ──────────────────────────────────────────────────────────────────

export async function fetchAccounts(): Promise<Account[]> {
  const res = await fetch(`${API_BASE}/api/accounts`)
  if (!res.ok) throw new Error(`fetchAccounts: ${res.status}`)
  return res.json()
}

export async function triggerSimulation(type: "velocity" | "large_transfer" | "credential_replay") {
  const res = await fetch(`${API_BASE}/api/simulate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type }),
  })
  if (!res.ok) throw new Error(`triggerSimulation: ${res.status}`)
  return res.json()
}

// ── Account type (matches DB shape) ──────────────────────────────────────

export type Account = {
  id: string
  name: string
  balance: number
  status: "active" | "frozen" | "monitoring"
  transactions: number
  quantum_coverage: number
  health_score: number
}

// ── WebSocket message types ───────────────────────────────────────────────

export type ResponseStats = {
  p50: number
  p95: number
  p99: number
  avg: number
  count: number
}

export type AnalyticsData = {
  volume_by_day: { label: string; secured: number; flagged: number }[]
  threats_by_type: { type: string; count: number }[]
  hourly_threats: { hour: string; threats: number; blocked: number }[]
}

export async function fetchTransactions(limit = 50): Promise<Transaction[]> {
  const res = await fetch(`${API_BASE}/api/transactions?limit=${limit}`)
  if (!res.ok) throw new Error(`fetchTransactions: ${res.status}`)
  const rows = await res.json()
  return rows.map((r: Transaction & { timestamp: string }) => ({
    ...r,
    timestamp: new Date(r.timestamp),
  }))
}

export async function fetchAnalytics(): Promise<AnalyticsData> {
  const res = await fetch(`${API_BASE}/api/analytics`)
  if (!res.ok) throw new Error(`fetchAnalytics: ${res.status}`)
  return res.json()
}

export async function fetchResponseStats(): Promise<ResponseStats> {
  const res = await fetch(`${API_BASE}/api/stats/response-time`)
  if (!res.ok) throw new Error(`fetchResponseStats: ${res.status}`)
  return res.json()
}

export type FraudStats = {
  prevented_amount: number
  frozen_count: number
  rolled_back_count: number
  total_threat_count: number
  total_transactions: number
  quantum_verified_count: number
}

export async function fetchFraudStats(): Promise<FraudStats> {
  const res = await fetch(`${API_BASE}/api/stats/fraud`)
  if (!res.ok) throw new Error(`fetchFraudStats: ${res.status}`)
  return res.json()
}

type WsMessage =
  | { type: "transaction"; data: Transaction }
  | { type: "deus_event"; data: DeusEvent }
  | { type: "account_update"; data: { name: string; status: Account["status"] } }
  | { type: "key_rotated"; data: SessionKeyMeta }
  | { type: "fraud_stats"; data: FraudStats }
  | { type: "response_stats"; data: ResponseStats }

export type WsHandlers = {
  onTransaction?: (tx: Transaction) => void
  onDeusEvent?: (evt: DeusEvent) => void
  onAccountUpdate?: (update: { name: string; status: Account["status"] }) => void
  onKeyRotated?: (meta: SessionKeyMeta) => void
  onFraudStats?: (stats: FraudStats) => void
  onResponseStats?: (stats: ResponseStats) => void
  onStatusChange?: (status: "connected" | "reconnecting") => void
}

// ── TransactionSocket — manages WS lifecycle + auto-reconnect ─────────────

export class TransactionSocket {
  private ws: WebSocket | null = null
  private handlers: WsHandlers
  private destroyed = false
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null

  constructor(handlers: WsHandlers) {
    this.handlers = handlers
    this.connect()
  }

  private connect() {
    if (this.destroyed) return
    this.handlers.onStatusChange?.("reconnecting")

    try {
      this.ws = new WebSocket(`${WS_BASE}/ws/transactions`)
    } catch {
      this.scheduleReconnect()
      return
    }

    this.ws.onopen = () => {
      this.handlers.onStatusChange?.("connected")
    }

    this.ws.onmessage = (event) => {
      let msg: WsMessage
      try {
        msg = JSON.parse(event.data)
      } catch {
        return
      }

      if (msg.type === "transaction") {
        // Normalize timestamp from ISO string back to Date
        const tx: Transaction = {
          ...msg.data,
          timestamp: new Date(msg.data.timestamp as unknown as string),
        }
        this.handlers.onTransaction?.(tx)
      } else if (msg.type === "deus_event") {
        const evt: DeusEvent = {
          ...msg.data,
          timestamp: new Date(msg.data.timestamp as unknown as string),
        }
        this.handlers.onDeusEvent?.(evt)
      } else if (msg.type === "account_update") {
        this.handlers.onAccountUpdate?.(msg.data)
      } else if (msg.type === "key_rotated") {
        this.handlers.onKeyRotated?.(msg.data)
      } else if (msg.type === "fraud_stats") {
        this.handlers.onFraudStats?.(msg.data)
      } else if (msg.type === "response_stats") {
        this.handlers.onResponseStats?.(msg.data)
      }
    }

    this.ws.onclose = () => {
      if (!this.destroyed) {
        this.handlers.onStatusChange?.("reconnecting")
        this.scheduleReconnect()
      }
    }

    this.ws.onerror = () => {
      this.ws?.close()
    }
  }

  private scheduleReconnect() {
    if (this.destroyed) return
    this.reconnectTimer = setTimeout(() => this.connect(), 3000)
  }

  destroy() {
    this.destroyed = true
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.ws?.close()
  }
}
