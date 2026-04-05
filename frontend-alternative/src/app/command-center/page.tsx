"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import {
  ShieldAlert, Terminal, Activity, Cpu, Zap,
  LayoutDashboard, RefreshCw, CheckCircle2, Radio,
  KeyRound, RotateCcw, Lock, Database, Globe, Shield,
} from "lucide-react"
import Link from "next/link"
import { DeusChat } from "@/components/DeusChat"
import { NodeLogReport } from "@/components/NodeLogReport"
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts"
import { motion, AnimatePresence } from "framer-motion"

// ── Types ──────────────────────────────────────────────────────────────────────
type TrafficEntry = {
  id: string; ip: string; timestamp: string
  latency: number; status: "OK" | "FLAGGED" | "BLOCKED"; path: string
}
type EntropyPoint = { t: string; v: number }
type DefconLevel = 1 | 2 | 3 | 4 | 5
type AttackType = "brute_force" | "shors" | "self_heal" | null
type AccountStatus = "active" | "frozen" | "flagged"

type Account = {
  id: string; name: string; balance: number
  status: AccountStatus; txCount: number; dbShards: number
}

type Packet = {
  id: string
  // path: internet→quantum→account or account→quantum→internet
  phase: "internet_to_quantum" | "quantum_to_account" | "blocked_at_quantum"
  accountIdx: number   // which account (0,1,2)
  progress: number     // 0→1 within current phase
  color: string
  isAttack: boolean
}

type QuantumKey = {
  algorithm: string
  keyId: string      // first 8 hex chars of real pk_hex — used as display ID
  pkHex: string      // full real public key hex
  pkSizeBytes: number
  entropySource: string
  created: string
  secondsLeft: number
  totalSeconds: number
  status: "active" | "rotating"
}

// ── Constants ──────────────────────────────────────────────────────────────────
const ACCOUNTS: Account[] = [
  { id: "ACC-7741", name: "Nexus Institutional", balance: 4_200_000, status: "active", txCount: 2841, dbShards: 3 },
  { id: "ACC-3829", name: "Meridian Capital",    balance: 1_800_000, status: "active", txCount: 1193, dbShards: 2 },
  { id: "ACC-5512", name: "Apex Trading LLC",    balance: 3_100_000, status: "active", txCount: 2067, dbShards: 3 },
]

const ACCOUNT_COLORS = ["#7EB8D4", "#90EE90", "#D4A8E8"]

// SVG layout positions
const SVG_W = 480
const SVG_H = 250

const INTERNET_POS  = { x: 420, y: 125 }
const QUANTUM_POS   = { x: 240, y: 125 }
const ACCOUNT_POS   = [
  { x: 60, y: 50  },
  { x: 60, y: 125 },
  { x: 60, y: 200 },
]

const BACKEND = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

const DEFCON_CONFIG: Record<DefconLevel, { label: string; color: string; bg: string; desc: string }> = {
  1: { label: "DEFCON 1", color: "#FF2222", bg: "#3D0000", desc: "Maximum Threat" },
  2: { label: "DEFCON 2", color: "#FF6600", bg: "#2D1200", desc: "Attack Imminent" },
  3: { label: "DEFCON 3", color: "#FFD700", bg: "#2D2400", desc: "Elevated Posture" },
  4: { label: "DEFCON 4", color: "#90EE90", bg: "#0D2200", desc: "Increased Readiness" },
  5: { label: "DEFCON 5", color: "#00FF88", bg: "#001A0D", desc: "Normal — Peacetime" },
}

const PATHS = ["/api/v2/transfer", "/api/v2/auth", "/api/v2/balance", "/api/v2/encrypt", "/api/v2/keygen"]

function nowTime() { return new Date().toTimeString().slice(0, 8) }
function randomHex(len: number) { return Array.from({ length: len }, () => Math.floor(Math.random() * 16).toString(16)).join("") }
function randomIP() { return `${Math.floor(Math.random()*220+10)}.${Math.floor(Math.random()*255)}.${Math.floor(Math.random()*255)}.${Math.floor(Math.random()*255)}` }

function makeTrafficEntry(forceStatus?: TrafficEntry["status"]): TrafficEntry {
  const status = forceStatus ?? (Math.random() > 0.88 ? (Math.random() > 0.5 ? "FLAGGED" : "BLOCKED") : "OK")
  return {
    id: randomHex(8), ip: randomIP(), timestamp: nowTime(),
    latency: status === "BLOCKED" ? Math.floor(Math.random()*20+1) : Math.floor(Math.random()*80+4),
    status, path: PATHS[Math.floor(Math.random()*PATHS.length)],
  }
}

function initialEntropy(): EntropyPoint[] {
  return Array.from({ length: 20 }, (_, i) => ({
    t: `T-${20-i}`, v: parseFloat((Math.random()*0.15+0.82).toFixed(4)),
  }))
}

function makeKeyId() {
  return Array.from({ length: 8 }, () => Math.floor(Math.random()*16).toString(16).toUpperCase()).join("") +
    "-" + Array.from({ length: 4 }, () => Math.floor(Math.random()*16).toString(16).toUpperCase()).join("")
}

const ALGO_TOTAL_SECONDS: Record<string, number> = {
  "CRYSTALS-Kyber-1024": 3600,
  "SPHINCS+-SHAKE-256":  3600,
  "Dilithium5":          3600,
}

function apiKeyToQuantumKey(k: Record<string, string | number>, secondsLeft: number): QuantumKey {
  const pkHex = String(k.pk_hex ?? "")
  return {
    algorithm:     String(k.algorithm),
    keyId:         pkHex.slice(0, 12).toUpperCase(),   // first 6 bytes = 12 hex chars
    pkHex,
    pkSizeBytes:   Number(k.key_size_bytes ?? 0),
    entropySource: String(k.entropy_source ?? ""),
    created:       String(k.generated_at ?? "").slice(11, 19),  // HH:MM:SS from ISO
    secondsLeft,
    totalSeconds:  ALGO_TOTAL_SECONDS[String(k.algorithm)] ?? 3600,
    status:        "active",
  }
}

// Interpolate a point between two positions
function lerp(a: {x:number;y:number}, b: {x:number;y:number}, t: number) {
  return { x: a.x + (b.x - a.x)*t, y: a.y + (b.y - a.y)*t }
}

function getPacketPos(p: Packet): {x:number;y:number} | null {
  const acc = ACCOUNT_POS[p.accountIdx]
  if (!acc) return null
  if (p.phase === "internet_to_quantum") {
    return lerp(INTERNET_POS, QUANTUM_POS, p.progress)
  }
  if (p.phase === "quantum_to_account") {
    return lerp(QUANTUM_POS, acc, p.progress)
  }
  if (p.phase === "blocked_at_quantum") {
    return QUANTUM_POS
  }
  return null
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function CommandCenter() {
  const [traffic, setTraffic]       = useState<TrafficEntry[]>(() => Array.from({ length: 12 }, () => makeTrafficEntry()))
  const [entropy, setEntropy]       = useState<EntropyPoint[]>(initialEntropy)
  const [defcon, setDefcon]         = useState<DefconLevel>(5)
  const [quantumKeys, setQuantumKeys] = useState<QuantumKey[]>([])
  const [attack, setAttack]         = useState<AttackType>(null)
  const [accounts, setAccounts]     = useState<Account[]>(ACCOUNTS)
  const [packets, setPackets]       = useState<Packet[]>([])
  const [blockedFlash, setBlockedFlash] = useState(false)
  const [revealedKeys, setRevealedKeys] = useState<Record<number, boolean>>({})
  const toggleReveal = (i: number) => setRevealedKeys(prev => ({ ...prev, [i]: !prev[i] }))
  const [selectedAcc, setSelectedAcc] = useState(0)
  const [accountEvents, setAccountEvents] = useState<Record<number, string[]>>({ 0: [], 1: [], 2: [] })
  const [consoleLog, setConsoleLog] = useState<string[]>([
    "> Deus AI v3.2.1 initialized",
    "> Quantum key material loaded — CRYSTALS-Kyber-1024",
    "> 3 accounts online — topology nominal",
    "> Monitoring active...",
  ])
  const logRef    = useRef<HTMLDivElement>(null)
  const tEntropy  = useRef(20)
  const packetId  = useRef(0)

  const log = useCallback((msg: string) => {
    setConsoleLog(prev => [...prev.slice(-60), `[${nowTime()}] ${msg}`])
  }, [])

  const regenerateKey = useCallback((i: number) => {
    const algo = quantumKeys[i]?.algorithm
    if (!algo) return
    setQuantumKeys(prev => prev.map((k, idx) => idx === i ? { ...k, status: "rotating" as const } : k))
    setRevealedKeys(prev => ({ ...prev, [i]: false }))
    fetch(`${BACKEND}/api/quantum/keys/${encodeURIComponent(algo)}/rotate`, { method: "POST" })
      .then(r => r.json())
      .then((data: Record<string, string | number>) => {
        setQuantumKeys(prev => prev.map((k, idx) =>
          idx === i ? apiKeyToQuantumKey(data, k.totalSeconds) : k
        ))
        log(`Key regenerated — ${algo} | new pk: ${String(data.pk_hex ?? "").slice(0, 12).toUpperCase()}…`)
      })
      .catch(() => {
        setQuantumKeys(prev => prev.map((k, idx) =>
          idx === i ? { ...k, keyId: makeKeyId(), secondsLeft: k.totalSeconds, status: "active" as const, created: nowTime() } : k
        ))
        log(`Manual key regeneration — ${algo} re-keyed (local)`)
      })
  }, [quantumKeys, log])

  // Fetch real quantum keys from backend on mount
  useEffect(() => {
    fetch(`${BACKEND}/api/quantum/keys`)
      .then(r => r.json())
      .then((data: Record<string, string | number>[]) => {
        const offsets = [847, 2211, 312]
        setQuantumKeys(data.map((k, i) => apiKeyToQuantumKey(k, offsets[i] ?? 3600)))
      })
      .catch(() => {
        // fallback: generate local placeholder keys until backend is up
        setQuantumKeys([
          { algorithm: "CRYSTALS-Kyber-1024", keyId: makeKeyId(), pkHex: makeKeyId().repeat(8), pkSizeBytes: 1568, entropySource: "local fallback", created: nowTime(), secondsLeft: 847,  totalSeconds: 3600, status: "active" },
          { algorithm: "SPHINCS+-SHAKE-256",  keyId: makeKeyId(), pkHex: makeKeyId().repeat(4), pkSizeBytes: 64,   entropySource: "local fallback", created: nowTime(), secondsLeft: 2211, totalSeconds: 3600, status: "active" },
          { algorithm: "Dilithium5",          keyId: makeKeyId(), pkHex: makeKeyId().repeat(16),pkSizeBytes: 2592, entropySource: "local fallback", created: nowTime(), secondsLeft: 312,  totalSeconds: 3600, status: "active" },
        ])
      })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const logAcc = useCallback((idx: number, type: string, msg: string, quantumOk = false) => {
    const prefix = quantumOk ? "✓ QUANTUM" : type === "freeze" ? "✕ FREEZE" : type === "flag" ? "⚠ FLAG" : type === "restore" ? "✓ RESTORE" : "→ TX"
    const line = `[${nowTime()}] ${prefix} ${msg}`
    setAccountEvents(prev => ({ ...prev, [idx]: [line, ...prev[idx]].slice(0, 50) }))
  }, [])

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight
  }, [consoleLog])

  // Live traffic feed
  useEffect(() => {
    const iv = setInterval(() => setTraffic(prev => [makeTrafficEntry(), ...prev.slice(0, 24)]), 1200)
    return () => clearInterval(iv)
  }, [])

  // Entropy chart
  useEffect(() => {
    const iv = setInterval(() => {
      tEntropy.current++
      setEntropy(prev => {
        const lastVal = prev[prev.length - 1].v
        const spike = attack === "shors" ? -0.08 : attack === "self_heal" ? 0.04 : 0
        const next = Math.min(0.999, Math.max(0.65, lastVal + (Math.random()-0.45)*0.03 + spike))
        return [...prev.slice(1), { t: `T${tEntropy.current}`, v: parseFloat(next.toFixed(4)) }]
      })
    }, 2000)
    return () => clearInterval(iv)
  }, [attack])

  // Quantum key countdown
  useEffect(() => {
    const iv = setInterval(() => {
      setQuantumKeys(prev => prev.map(k => {
        if (k.status === "rotating") return { ...k, keyId: makeKeyId(), secondsLeft: k.totalSeconds, status: "active" as const, created: nowTime() }
        const next = k.secondsLeft - 1
        if (next <= 0) return { ...k, secondsLeft: 0, status: "rotating" as const }
        return { ...k, secondsLeft: next }
      }))
    }, 1000)
    return () => clearInterval(iv)
  }, [])

  // Spawn normal transaction packets
  useEffect(() => {
    const iv = setInterval(() => {
      if (attack === "brute_force") return
      const accIdx = Math.floor(Math.random() * 3)
      const id = `pkt-${packetId.current++}`
      setPackets(prev => [...prev.slice(-20), {
        id, phase: "internet_to_quantum", accountIdx: accIdx,
        progress: 0, color: ACCOUNT_COLORS[accIdx], isAttack: false,
      }])
      // increment tx count + log quantum verification
      setAccounts(prev => prev.map((a, i) => i === accIdx ? { ...a, txCount: a.txCount + 1 } : a))
      const amt = (Math.random() * 180_000 + 5_000).toFixed(0)
      const hash = randomHex(12).toUpperCase()
      logAcc(accIdx, "quantum", `$${Number(amt).toLocaleString()} | Kyber-1024 verified | hash ${hash}…`, true)
    }, 1800)
    return () => clearInterval(iv)
  }, [attack])

  // Animate packets
  useEffect(() => {
    const iv = setInterval(() => {
      setPackets(prev => {
        const next: Packet[] = []
        for (const p of prev) {
          if (p.phase === "blocked_at_quantum") {
            if (p.progress < 1) next.push({ ...p, progress: p.progress + 0.12 })
            // drop when done
            continue
          }
          const speed = p.isAttack ? 0.035 : 0.025
          const newProg = p.progress + speed
          if (newProg >= 1) {
            if (p.phase === "internet_to_quantum") {
              // arrive at quantum — if attack, block here
              if (p.isAttack) {
                next.push({ ...p, phase: "blocked_at_quantum", progress: 0 })
              } else {
                next.push({ ...p, phase: "quantum_to_account", progress: 0 })
              }
            }
            // quantum_to_account done — drop
          } else {
            next.push({ ...p, progress: newProg })
          }
        }
        return next
      })
    }, 30)
    return () => clearInterval(iv)
  }, [])

  // ── Attack handlers ──────────────────────────────────────────────────────────
  const simulateBruteForce = useCallback(() => {
    if (attack) return
    setAttack("brute_force")
    setDefcon(2)
    fetch(`${BACKEND}/api/demo/brute-force`, { method: "POST" }).catch(() => {})
    log("ALERT: Brute force detected — 50,000 req/s from 184.23.*.* subnet")
    log("Deus AI: rate-limit + IP ban cascade triggered")

    // Freeze highest-balance account
    setAccounts(prev => prev.map((a, i) => i === 0 ? { ...a, status: "frozen" } : a))
    log(`FREEZE: ${ACCOUNTS[0].id} (${ACCOUNTS[0].name}) — auto-freeze on velocity threshold`)
    logAcc(0, "freeze", `Auto-frozen — velocity > 10 tx/5s. Deus blocked 50,000 req/s flood`)

    // Spawn attack packets
    const spawnAttack = () => {
      for (let i = 0; i < 6; i++) {
        setTimeout(() => {
          setPackets(prev => [...prev.slice(-30), {
            id: `atk-${packetId.current++}`,
            phase: "internet_to_quantum", accountIdx: i % 3,
            progress: i * 0.08, color: "#FF2222", isAttack: true,
          }])
        }, i * 120)
      }
    }
    spawnAttack()
    setBlockedFlash(true)
    setTimeout(() => setBlockedFlash(false), 800)

    setTimeout(() => {
      setDefcon(4)
      setAccounts(prev => prev.map((a, i) => i === 0 ? { ...a, status: "active" } : a))
      log(`UNFREEZE: ${ACCOUNTS[0].id} — threat neutralized, 12,847 IPs banned`)
      log("Brute force neutralized. System stable.")
      logAcc(0, "restore", `Restored — 12,847 IPs banned. Anomaly score normalised to 0.12`)
      setAttack(null)
    }, 6000)
  }, [attack, log])

  const simulateShors = useCallback(() => {
    if (attack) return
    setAttack("shors")
    setDefcon(1)
    log("CRITICAL: Shor's Algorithm signature detected on key exchange!")
    log("Emergency key rotation initiated — all Kyber-1024 channels re-keying")
    // Rotate all keys via backend during Shor's attack
    setQuantumKeys(prev => prev.map(k => ({ ...k, status: "rotating" as const })))
    fetch(`${BACKEND}/api/quantum/keys`).then(r => r.json()).then((data: Record<string, string | number>[]) => {
      setQuantumKeys(prev => data.map((k, i) => apiKeyToQuantumKey(k, prev[i]?.totalSeconds ?? 3600)))
    }).catch(() => {
      setQuantumKeys(prev => prev.map(k => ({ ...k, keyId: makeKeyId(), status: "active" as const, created: nowTime(), secondsLeft: k.totalSeconds })))
    })

    // Flag all accounts
    setAccounts(prev => prev.map(a => ({ ...a, status: "flagged" })))
    log("FLAGGED: All 3 accounts — quantum channel integrity at risk")
    ;[0,1,2].forEach(i => logAcc(i, "flag", `Flagged — Shor's signature on key exchange. Emergency re-key in progress`))

    setTimeout(() => {
      setDefcon(3)
      log("Key rotation complete. New Kyber-1024 keys distributed to all nodes.")
      log("Entropy restored. Quantum channel integrity verified.")
    }, 3000)
    setTimeout(() => {
      setDefcon(5)
      setAccounts(prev => prev.map(a => ({ ...a, status: "active" })))
      log("All accounts restored. DEFCON 5 — peacetime.")
      ;[0,1,2].forEach(i => logAcc(i, "restore", `Restored — new Kyber-1024 keys active. Quantum channel integrity verified`, true))
      setAttack(null)
    }, 8000)
  }, [attack, log])

  const triggerSelfHeal = useCallback(() => {
    if (attack) return
    setAttack("self_heal")
    log("Self-heal triggered. Scanning all nodes and database shards...")

    // Briefly flag account 1
    setAccounts(prev => prev.map((a, i) => i === 1 ? { ...a, status: "flagged" } : a))
    log(`SCAN: ${ACCOUNTS[1].id} — anomaly score 0.71, investigating...`)
    logAcc(1, "flag", `Anomaly score 0.71 — Deus scanning db shards for replay signatures`)

    setTimeout(() => {
      log("Node graph re-optimized. Redundant paths activated.")
      log(`CLEARED: ${ACCOUNTS[1].id} — false positive, enhanced logging enabled`)
      setAccounts(prev => prev.map(a => ({ ...a, status: "active" })))
      logAcc(1, "restore", `False positive cleared — score 0.71 < 0.85 threshold. Enhanced logging ON`)
    }, 2500)
    setTimeout(() => {
      log("Self-heal complete. All 3 accounts optimal. Zero packet loss.")
      setAttack(null)
    }, 5000)
  }, [attack, log])

  const dc = DEFCON_CONFIG[defcon]

  const accountStatusColor = (s: AccountStatus) =>
    s === "frozen" ? "#FF2222" : s === "flagged" ? "#FFD700" : "#00FF88"

  const quantumNodeColor = (() => {
    if (attack === "brute_force") return "#FF6600"
    if (attack === "shors") return "#FF2222"
    if (attack === "self_heal") return "#FFD700"
    return "#7EB8D4"
  })()

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "#080F1A", color: "#C8D8E8", fontFamily: "var(--font-geist-mono, monospace)" }}
    >
      {/* ── Top Nav ── */}
      <header
        className="flex items-center justify-between px-6 py-3 shrink-0"
        style={{ background: "#0D1825", borderBottom: "1px solid #1A2E45" }}
      >
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg" style={{ background: "#0D2A1F", border: "1px solid #00FF88" }}>
            <ShieldAlert className="w-4 h-4" style={{ color: "#00FF88" }} />
          </div>
          <div>
            <p className="font-bold text-sm tracking-widest uppercase" style={{ color: "#00FF88" }}>Security Command Center</p>
            <p className="text-[10px]" style={{ color: "#4A6880" }}>Deus Vault — War Room</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1 rounded" style={{ background: dc.bg, border: `1px solid ${dc.color}` }}>
            <Radio className="w-3 h-3" style={{ color: dc.color }} />
            <span className="text-xs font-bold tracking-widest" style={{ color: dc.color }}>{dc.label}</span>
            <span className="text-[10px]" style={{ color: dc.color, opacity: 0.7 }}>{dc.desc}</span>
          </div>
          <NodeLogReport />
          <Link href="/dashboard" className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium"
            style={{ background: "#0D1825", color: "#4A6880", border: "1px solid #1A2E45" }}>
            <LayoutDashboard className="w-3.5 h-3.5" />Executive View
          </Link>
          <Link href="/" className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs"
            style={{ background: "#0D1825", color: "#4A6880", border: "1px solid #1A2E45" }}>
            Home
          </Link>
        </div>
      </header>

      {/* ── Main grid ── */}
      <div className="flex-1 grid p-3 gap-3" style={{ gridTemplateColumns: "1fr 1fr 300px", gridTemplateRows: "auto 1fr auto" }}>

        {/* ── Cell 1: Live Traffic Feed (col 1, rows 1-2) ── */}
        <div className="rounded-lg overflow-hidden flex flex-col"
          style={{ background: "#0D1825", border: "1px solid #1A2E45", gridColumn: "1", gridRow: "1 / 3" }}>
          <div className="flex items-center justify-between px-4 py-2.5" style={{ borderBottom: "1px solid #1A2E45" }}>
            <div className="flex items-center gap-2">
              <Activity className="w-3.5 h-3.5" style={{ color: "#00FF88" }} />
              <span className="text-xs font-bold tracking-widest uppercase" style={{ color: "#C8D8E8" }}>Live Traffic</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "#00FF88" }} />
              <span className="text-[10px]" style={{ color: "#00FF88" }}>LIVE</span>
            </div>
          </div>
          <div className="grid text-[9px] font-bold tracking-widest uppercase px-4 py-1.5"
            style={{ gridTemplateColumns: "90px 70px 50px 60px 1fr", color: "#4A6880", borderBottom: "1px solid #111D2B" }}>
            <span>IP</span><span>Time</span><span>ms</span><span>Status</span><span>Path</span>
          </div>
          <div className="flex-1 overflow-y-auto" style={{ maxHeight: 380 }}>
            <AnimatePresence initial={false}>
              {traffic.map(entry => (
                <motion.div key={entry.id}
                  initial={{ opacity: 0, y: -6, backgroundColor: "rgba(0,255,136,0.08)" }}
                  animate={{ opacity: 1, y: 0, backgroundColor: "rgba(0,0,0,0)" }}
                  transition={{ duration: 0.4 }}
                  className="grid px-4 py-1.5 text-[11px]"
                  style={{ gridTemplateColumns: "90px 70px 50px 60px 1fr", borderBottom: "1px solid #0D1825", fontFamily: "monospace" }}
                >
                  <span style={{ color: "#7EB8D4" }}>{entry.ip}</span>
                  <span style={{ color: "#4A6880" }}>{entry.timestamp}</span>
                  <span style={{ color: entry.latency < 20 ? "#00FF88" : entry.latency < 50 ? "#FFD700" : "#FF6600" }}>
                    {entry.latency}ms
                  </span>
                  <span style={{ color: entry.status === "OK" ? "#00FF88" : entry.status === "FLAGGED" ? "#FFD700" : "#FF2222", fontWeight: entry.status !== "OK" ? 700 : 400 }}>
                    {entry.status}
                  </span>
                  <span style={{ color: "#4A6880" }}>{entry.path}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

        {/* ── Cell 2: Entropy Monitor (col 2, row 1) ── */}
        <div className="rounded-lg overflow-hidden flex flex-col"
          style={{ background: "#0D1825", border: "1px solid #1A2E45", gridColumn: "2", gridRow: "1" }}>
          <div className="flex items-center justify-between px-4 py-2.5" style={{ borderBottom: "1px solid #1A2E45" }}>
            <div className="flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5" style={{ color: "#7EB8D4" }} />
              <span className="text-xs font-bold tracking-widest uppercase" style={{ color: "#C8D8E8" }}>Entropy Monitor</span>
            </div>
            <span className="text-[10px]" style={{ color: "#4A6880" }}>Quantum Key Randomness</span>
          </div>
          <div className="flex-1 px-2 pt-2 pb-1" style={{ minHeight: 140 }}>
            <ResponsiveContainer width="100%" height={130}>
              <AreaChart data={entropy} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                <defs>
                  <linearGradient id="eGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7EB8D4" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#7EB8D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="t" tick={false} axisLine={false} tickLine={false} />
                <YAxis domain={[0.6, 1.0]} tick={{ fill: "#4A6880", fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "#0D1825", border: "1px solid #1A2E45", borderRadius: 6, fontSize: 11 }}
                  labelStyle={{ color: "#4A6880" }} itemStyle={{ color: "#7EB8D4" }} />
                <Area type="monotone" dataKey="v" stroke="#7EB8D4" strokeWidth={1.5} fill="url(#eGrad)" dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-between px-4 pb-3 text-[10px]">
            <span style={{ color: "#4A6880" }}>Current entropy</span>
            <span className="font-bold tabular-nums" style={{ color: "#7EB8D4" }}>{entropy[entropy.length-1]?.v.toFixed(4)}</span>
          </div>
        </div>

        {/* ── Cell 3: Network Topology (col 2, row 2) ── */}
        <div className="rounded-lg overflow-hidden flex flex-col"
          style={{ background: "#0D1825", border: "1px solid #1A2E45", gridColumn: "2", gridRow: "2" }}>
          <div className="flex items-center justify-between px-4 py-2.5" style={{ borderBottom: "1px solid #1A2E45" }}>
            <div className="flex items-center gap-2">
              <Zap className="w-3.5 h-3.5" style={{ color: quantumNodeColor }} />
              <span className="text-xs font-bold tracking-widest uppercase" style={{ color: "#C8D8E8" }}>Network Topology</span>
            </div>
            <span className="text-[10px]" style={{ color: attack ? "#FF6600" : "#4A6880" }}>
              {attack ? "DEUS ACTIVE — " + attack.replace("_", " ").toUpperCase() : "3 accounts · quantum layer · public internet"}
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center px-2 py-2">
            <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} width="100%" height="100%" style={{ maxHeight: 240, overflow: "visible" }}>
              {/* ── Edges: accounts → quantum ── */}
              {ACCOUNT_POS.map((ap, i) => (
                <line key={i}
                  x1={ap.x} y1={ap.y} x2={QUANTUM_POS.x} y2={QUANTUM_POS.y}
                  stroke={accounts[i].status !== "active" ? accountStatusColor(accounts[i].status) + "60" : "#1A3550"}
                  strokeWidth={accounts[i].status !== "active" ? 1.5 : 1}
                  strokeDasharray={accounts[i].status === "frozen" ? "4 3" : undefined}
                />
              ))}

              {/* ── Edge: quantum → internet ── */}
              <line
                x1={QUANTUM_POS.x} y1={QUANTUM_POS.y}
                x2={INTERNET_POS.x} y2={INTERNET_POS.y}
                stroke={attack === "brute_force" ? "#FF220060" : "#1A3550"}
                strokeWidth={attack ? 2 : 1}
                strokeDasharray={attack === "brute_force" ? "4 3" : undefined}
              />

              {/* ── Packet dots ── */}
              {packets.map(p => {
                const pos = getPacketPos(p)
                if (!pos) return null
                const isBlocked = p.phase === "blocked_at_quantum"
                const opacity = isBlocked ? Math.max(0, 1 - p.progress) : 1
                return (
                  <g key={p.id}>
                    {isBlocked && (
                      <>
                        <circle cx={pos.x} cy={pos.y} r={8} fill="none" stroke="#FF2222" strokeWidth={1} opacity={opacity * 0.5}>
                        </circle>
                        <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize={8} fill="#FF2222" opacity={opacity}>✕</text>
                      </>
                    )}
                    {!isBlocked && (
                      <circle cx={pos.x} cy={pos.y} r={3} fill={p.color} opacity={0.9} />
                    )}
                  </g>
                )
              })}

              {/* ── Account Nodes ── */}
              {accounts.map((acc, i) => {
                const pos = ACCOUNT_POS[i]
                const color = accountStatusColor(acc.status)
                const isPulsing = acc.status !== "active"
                const isSelected = selectedAcc === i
                return (
                  <g key={acc.id} style={{ cursor: "pointer" }} onClick={() => setSelectedAcc(i)}>
                    {isPulsing && (
                      <circle cx={pos.x} cy={pos.y} r={18} fill="none" stroke={color} strokeWidth={1} opacity={0.3}>
                        <animate attributeName="r" from={14} to={22} dur="1s" repeatCount="indefinite" />
                        <animate attributeName="opacity" from={0.4} to={0} dur="1s" repeatCount="indefinite" />
                      </circle>
                    )}
                    {/* Selected ring */}
                    {isSelected && (
                      <circle cx={pos.x} cy={pos.y} r={22} fill="none" stroke={ACCOUNT_COLORS[i]} strokeWidth={1.5} strokeDasharray="3 2" opacity={0.6} />
                    )}
                    {/* DB icon (stacked circles) */}
                    <ellipse cx={pos.x} cy={pos.y - 8} rx={13} ry={4} fill="#0D1825" stroke={color} strokeWidth={1.2} />
                    <rect x={pos.x - 13} y={pos.y - 8} width={26} height={16} fill="#0D1825" stroke={color} strokeWidth={1.2} />
                    <ellipse cx={pos.x} cy={pos.y + 8} rx={13} ry={4} fill="#0D1825" stroke={color} strokeWidth={1.2} />
                    {/* DB inner line */}
                    <ellipse cx={pos.x} cy={pos.y - 2} rx={13} ry={4} fill="none" stroke={color} strokeWidth={0.6} opacity={0.4} />
                    {/* Status dot */}
                    <circle cx={pos.x + 10} cy={pos.y - 12} r={3} fill={color} />
                    {/* Label */}
                    <text x={pos.x} y={pos.y + 26} textAnchor="middle" fontSize={7.5} fill="#C8D8E8" fontFamily="monospace">{acc.id}</text>
                    <text x={pos.x} y={pos.y + 35} textAnchor="middle" fontSize={6.5} fill="#4A6880">{acc.name.split(" ")[0]}</text>
                    <text x={pos.x} y={pos.y + 44} textAnchor="middle" fontSize={7} fill={ACCOUNT_COLORS[i]} fontFamily="monospace">
                      ${(acc.balance / 1_000_000).toFixed(1)}M
                    </text>
                    {acc.status !== "active" && (
                      <text x={pos.x} y={pos.y + 53} textAnchor="middle" fontSize={6.5} fill={color} fontFamily="monospace" fontWeight="bold">
                        {acc.status.toUpperCase()}
                      </text>
                    )}
                  </g>
                )
              })}

              {/* ── Quantum Layer Node ── */}
              <g>
                {/* Outer ring */}
                <circle cx={QUANTUM_POS.x} cy={QUANTUM_POS.y} r={28} fill="#080F1A" stroke={quantumNodeColor} strokeWidth={1.5}
                  opacity={attack ? 1 : 0.6} />
                {attack && (
                  <circle cx={QUANTUM_POS.x} cy={QUANTUM_POS.y} r={34} fill="none" stroke={quantumNodeColor} strokeWidth={1} opacity={0.25}>
                    <animate attributeName="r" from={26} to={40} dur="1.4s" repeatCount="indefinite" />
                    <animate attributeName="opacity" from={0.4} to={0} dur="1.4s" repeatCount="indefinite" />
                  </circle>
                )}
                {/* Inner hex-ish */}
                <circle cx={QUANTUM_POS.x} cy={QUANTUM_POS.y} r={20} fill="#0D2235" stroke={quantumNodeColor} strokeWidth={1} opacity={0.5} />
                {/* Shield icon via path */}
                <text x={QUANTUM_POS.x} y={QUANTUM_POS.y + 5} textAnchor="middle" fontSize={16} fill={quantumNodeColor}>⬡</text>
                <text x={QUANTUM_POS.x} y={QUANTUM_POS.y + 42} textAnchor="middle" fontSize={8} fill="#C8D8E8" fontFamily="monospace" fontWeight="bold">
                  QUANTUM LAYER
                </text>
                <text x={QUANTUM_POS.x} y={QUANTUM_POS.y + 52} textAnchor="middle" fontSize={7} fill={quantumNodeColor}>
                  Kyber-1024 · Deus AI
                </text>
                {blockedFlash && (
                  <text x={QUANTUM_POS.x} y={QUANTUM_POS.y - 36} textAnchor="middle" fontSize={8} fill="#FF2222" fontFamily="monospace" fontWeight="bold">
                    BLOCKED
                  </text>
                )}
              </g>

              {/* ── Internet Node ── */}
              <g>
                <circle cx={INTERNET_POS.x} cy={INTERNET_POS.y} r={22} fill="#0A1520"
                  stroke={attack === "brute_force" ? "#FF2222" : "#2A4A6B"} strokeWidth={attack === "brute_force" ? 2 : 1.2} />
                {attack === "brute_force" && (
                  <circle cx={INTERNET_POS.x} cy={INTERNET_POS.y} r={28} fill="none" stroke="#FF2222" strokeWidth={1} opacity={0.2}>
                    <animate attributeName="r" from={22} to={36} dur="0.8s" repeatCount="indefinite" />
                    <animate attributeName="opacity" from={0.35} to={0} dur="0.8s" repeatCount="indefinite" />
                  </circle>
                )}
                <text x={INTERNET_POS.x} y={INTERNET_POS.y + 5} textAnchor="middle" fontSize={18}
                  fill={attack === "brute_force" ? "#FF2222" : "#2A6090"}>
                  ⊕
                </text>
                <text x={INTERNET_POS.x} y={INTERNET_POS.y + 34} textAnchor="middle" fontSize={8} fill="#C8D8E8" fontFamily="monospace">
                  INTERNET
                </text>
                <text x={INTERNET_POS.x} y={INTERNET_POS.y + 44} textAnchor="middle" fontSize={7} fill="#4A6880">
                  {attack === "brute_force" ? "ATTACKING" : "Public"}
                </text>
              </g>
            </svg>
          </div>

          {/* Account selector tabs */}
          <div className="flex gap-0 px-4 pt-2" style={{ borderTop: "1px solid #1A2E45" }}>
            {accounts.map((acc, i) => {
              const color = accountStatusColor(acc.status)
              const isActive = selectedAcc === i
              return (
                <button key={acc.id} onClick={() => setSelectedAcc(i)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 text-[10px] font-bold transition-all"
                  style={{
                    background: isActive ? "#080F1A" : "transparent",
                    borderBottom: isActive ? `2px solid ${ACCOUNT_COLORS[i]}` : "2px solid transparent",
                    color: isActive ? ACCOUNT_COLORS[i] : "#4A6880",
                  }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
                  {acc.id}
                  <span className="text-[8px] opacity-60">{acc.status !== "active" ? acc.status.toUpperCase() : ""}</span>
                </button>
              )
            })}
          </div>

          {/* Per-account event log */}
          <div className="px-3 py-0" style={{ borderTop: "1px solid #111D2B" }}>
            <div className="flex items-center justify-between px-1 py-1.5">
              <div className="flex items-center gap-1.5">
                <Database className="w-3 h-3" style={{ color: ACCOUNT_COLORS[selectedAcc] }} />
                <span className="text-[9px] font-bold tracking-widest uppercase" style={{ color: ACCOUNT_COLORS[selectedAcc] }}>
                  {accounts[selectedAcc].name}
                </span>
                <span className="text-[9px]" style={{ color: "#4A6880" }}>
                  · ${(accounts[selectedAcc].balance / 1_000_000).toFixed(1)}M · {accounts[selectedAcc].txCount.toLocaleString()} tx · {accounts[selectedAcc].dbShards} shards
                </span>
              </div>
              <span className="text-[9px] font-bold tracking-widest uppercase px-1.5 py-0.5 rounded"
                style={{
                  color: accountStatusColor(accounts[selectedAcc].status),
                  background: `${accountStatusColor(accounts[selectedAcc].status)}18`,
                  border: `1px solid ${accountStatusColor(accounts[selectedAcc].status)}40`,
                }}>
                {accounts[selectedAcc].status}
              </span>
            </div>
            <div className="overflow-y-auto flex flex-col gap-0.5 pb-2" style={{ height: 110, fontFamily: "monospace" }}>
              {accountEvents[selectedAcc].length === 0 ? (
                <p className="text-[10px] px-1 pt-1" style={{ color: "#2A4A6B" }}>No events yet — transactions will appear here</p>
              ) : accountEvents[selectedAcc].map((line, i) => (
                <p key={i} className="text-[10px] leading-relaxed px-1"
                  style={{
                    color: line.includes("FREEZE") || line.includes("✕") ? "#FF4444"
                      : line.includes("RESTORE") || line.includes("✓ QUANTUM") || line.includes("✓ RESTORE") ? "#00FF88"
                      : line.includes("FLAG") || line.includes("⚠") ? "#FFD700"
                      : "#4A8096",
                  }}>
                  {line}
                </p>
              ))}
            </div>
          </div>
        </div>

        {/* ── Cell 4: Attack Simulator (col 3, rows 1-3) ── */}
        <div className="rounded-lg overflow-hidden flex flex-col"
          style={{ background: "#0D1825", border: "1px solid #1A2E45", gridColumn: "3", gridRow: "1 / 4" }}>
          <div className="flex items-center gap-2 px-4 py-2.5" style={{ borderBottom: "1px solid #1A2E45" }}>
            <Terminal className="w-3.5 h-3.5" style={{ color: "#FF6600" }} />
            <span className="text-xs font-bold tracking-widest uppercase" style={{ color: "#C8D8E8" }}>Attack Simulator</span>
          </div>

          {/* Buttons */}
          <div className="flex flex-col gap-2 p-3">
            <button onClick={simulateBruteForce} disabled={!!attack}
              className="w-full py-2.5 rounded text-xs font-bold tracking-wide transition-opacity disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              style={{ background: "#2D0A0A", color: "#FF2222", border: "1px solid #FF2222" }}>
              Simulate Brute Force
            </button>
            <button onClick={simulateShors} disabled={!!attack}
              className="w-full py-2.5 rounded text-xs font-bold tracking-wide transition-opacity disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              style={{ background: "#2D1A00", color: "#FF6600", border: "1px solid #FF6600" }}>
              {`Simulate Shor's Algorithm`}
            </button>
            <button onClick={triggerSelfHeal} disabled={!!attack}
              className="w-full py-2.5 rounded text-xs font-bold tracking-wide transition-opacity disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              style={{ background: "#0D2A1F", color: "#00FF88", border: "1px solid #00FF88" }}>
              <RefreshCw className="w-3 h-3 inline mr-1.5" />
              Trigger Self-Heal
            </button>
            {attack && (
              <div className="flex items-center gap-1.5 px-2 py-1.5 rounded text-[10px]"
                style={{ background: "#0D1020", border: "1px solid #1A2E45", color: "#4A6880" }}>
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "#FFD700" }} />
                Simulation running...
              </div>
            )}
          </div>

          {/* DEFCON meter */}
          <div className="px-3 py-2" style={{ borderTop: "1px solid #1A2E45", borderBottom: "1px solid #1A2E45" }}>
            <p className="text-[9px] font-bold tracking-widest uppercase mb-2" style={{ color: "#4A6880" }}>Threat Level</p>
            <div className="flex gap-1">
              {([1,2,3,4,5] as DefconLevel[]).reverse().map(lvl => {
                const cfg = DEFCON_CONFIG[lvl]
                const active = defcon <= lvl
                return (
                  <div key={lvl} className="flex-1 h-4 rounded-sm flex items-center justify-center text-[8px] font-bold transition-all duration-500"
                    style={{ background: active ? cfg.bg : "#111D2B", border: `1px solid ${active ? cfg.color : "#1A2E45"}`, color: active ? cfg.color : "#2A3D52" }}>
                    {lvl}
                  </div>
                )
              })}
            </div>
            <p className="text-[9px] mt-1.5 font-medium" style={{ color: dc.color }}>{dc.desc}</p>
          </div>

          {/* Account quick view */}
          <div className="px-3 py-2" style={{ borderBottom: "1px solid #1A2E45" }}>
            <p className="text-[9px] font-bold tracking-widest uppercase mb-1.5" style={{ color: "#4A6880" }}>Accounts</p>
            <div className="flex flex-col gap-1">
              {accounts.map((acc, i) => {
                const color = accountStatusColor(acc.status)
                return (
                  <div key={acc.id} className="flex items-center justify-between text-[10px]">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
                      <span style={{ color: ACCOUNT_COLORS[i], fontFamily: "monospace" }}>{acc.id}</span>
                    </div>
                    <span className="font-bold tabular-nums" style={{ color }}>{acc.status.toUpperCase()}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Console log */}
          <div className="px-3 pt-2 pb-1" style={{ borderBottom: "1px solid #1A2E45" }}>
            <div className="flex items-center gap-1.5 mb-1.5">
              <CheckCircle2 className="w-3 h-3" style={{ color: "#00FF88" }} />
              <p className="text-[9px] font-bold tracking-widest uppercase" style={{ color: "#4A6880" }}>Deus Log</p>
            </div>
          </div>
          <div ref={logRef} className="overflow-y-auto px-3 py-2 flex flex-col gap-0.5" style={{ fontFamily: "monospace", height: 220, flexShrink: 0 }}>
            {consoleLog.map((line, i) => (
              <p key={i} className="text-[10px] leading-relaxed"
                style={{
                  color: line.includes("CRITICAL") || line.includes("ALERT") || line.includes("FREEZE") ? "#FF2222"
                    : line.includes("UNFREEZE") || line.includes("complete") || line.includes("restored") || line.includes("stable") || line.includes("optimal") || line.includes("CLEARED") ? "#00FF88"
                    : line.includes("FLAGGED") || line.includes("initiated") || line.includes("activating") || line.includes("rotation") ? "#FFD700"
                    : line.includes("SCAN") ? "#FF6600"
                    : "#4A8096",
                }}>
                {line}
              </p>
            ))}
            <div className="flex items-center gap-1 mt-1">
              <span className="text-[10px]" style={{ color: "#00FF88" }}>{">"}</span>
              <span className="w-1.5 h-3 cursor-blink" style={{ background: "#00FF88" }} />
            </div>
          </div>
        </div>

        {/* ── Cell 5: Quantum Key Status (col 1-2, row 3) ── */}
        <div className="rounded-lg overflow-hidden flex flex-col"
          style={{ background: "#0D1825", border: "1px solid #1A2E45", gridColumn: "1 / 3", gridRow: "3" }}>
          <div className="flex items-center justify-between px-4 py-2.5" style={{ borderBottom: "1px solid #1A2E45" }}>
            <div className="flex items-center gap-2">
              <KeyRound className="w-3.5 h-3.5" style={{ color: "#7EB8D4" }} />
              <span className="text-xs font-bold tracking-widest uppercase" style={{ color: "#C8D8E8" }}>Quantum Key Material</span>
            </div>
            <span className="text-[10px]" style={{ color: "#4A6880" }}>Post-quantum cryptographic keys — auto-rotating</span>
          </div>
          <div className="grid grid-cols-3 divide-x" style={{ borderColor: "#111D2B" }}>
            {quantumKeys.map((k, i) => {
              const pct = k.secondsLeft / k.totalSeconds
              const barColor = k.status === "rotating" ? "#FFD700" : pct > 0.3 ? "#00FF88" : "#FF6600"
              const mins = String(Math.floor(k.secondsLeft / 60)).padStart(2, "0")
              const secs = String(k.secondsLeft % 60).padStart(2, "0")
              return (
                <div key={i} className="px-4 py-3" style={{ borderRight: i < 2 ? "1px solid #111D2B" : undefined }}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      {k.status === "rotating"
                        ? <RotateCcw className="w-3 h-3 animate-spin" style={{ color: "#FFD700" }} />
                        : <Lock className="w-3 h-3" style={{ color: "#00FF88" }} />}
                      <span className="text-[11px] font-bold" style={{ color: "#C8D8E8", fontFamily: "monospace" }}>{k.algorithm}</span>
                    </div>
                    <span className="text-[9px] font-bold tracking-widest uppercase px-1.5 py-0.5 rounded"
                      style={{ color: barColor, background: `${barColor}18`, border: `1px solid ${barColor}40` }}>
                      {k.status === "rotating" ? "ROTATING" : "ACTIVE"}
                    </span>
                  </div>
                  {/* Key ID — masked unless revealed */}
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] tracking-wider" style={{ color: "#4A6880", fontFamily: "monospace" }}>
                      {revealedKeys[i]
                        ? k.keyId.slice(0, 12)
                        : k.keyId.slice(0, 3) + "•••••••" }
                      <span style={{ color: "#2A4A6B" }}>…</span>
                    </span>
                    <span className="text-[10px] tabular-nums font-bold" style={{ color: barColor, fontFamily: "monospace" }}>
                      {k.status === "rotating" ? "0:00" : `${mins}:${secs}`}
                    </span>
                  </div>

                  {/* Revealed: full pk hex preview */}
                  {revealedKeys[i] && k.pkHex && (
                    <div className="rounded px-2 py-1.5 mb-1.5 overflow-hidden"
                      style={{ background: "#080F1A", border: "1px solid #1A3550" }}>
                      <p className="text-[8px] mb-0.5" style={{ color: "#2A4A6B" }}>
                        PUBLIC KEY · {k.pkSizeBytes} bytes · {k.entropySource}
                      </p>
                      <p className="text-[9px] break-all leading-relaxed" style={{ color: "#7EB8D4", fontFamily: "monospace" }}>
                        {k.pkHex.slice(0, 64)}…
                      </p>
                    </div>
                  )}

                  {/* View / Regenerate buttons */}
                  <div className="flex gap-1.5 mb-2">
                    <button
                      onClick={() => toggleReveal(i)}
                      className="flex-1 py-1 rounded text-[9px] font-bold tracking-wide transition-opacity hover:opacity-80"
                      style={{ background: "#0D1C2E", border: "1px solid #1A3550", color: revealedKeys[i] ? "#FF6600" : "#7EB8D4" }}
                    >
                      {revealedKeys[i] ? "HIDE KEY" : "VIEW KEY"}
                    </button>
                    <button
                      onClick={() => regenerateKey(i)}
                      className="flex-1 py-1 rounded text-[9px] font-bold tracking-wide transition-opacity hover:opacity-80 flex items-center justify-center gap-1"
                      style={{ background: "#0D2A1F", border: "1px solid #1A4A30", color: "#00FF88" }}
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      REGEN
                    </button>
                  </div>

                  <div className="w-full h-1 rounded-full" style={{ background: "#111D2B" }}>
                    <div className="h-1 rounded-full transition-all duration-1000"
                      style={{ width: `${Math.max(0, pct * 100).toFixed(1)}%`, background: barColor }} />
                  </div>
                  <div className="flex justify-between mt-1">
                    <span className="text-[9px]" style={{ color: "#2A4A6B" }}>Issued {k.created}</span>
                    <span className="text-[9px]" style={{ color: "#2A4A6B" }}>Rotates in {mins}:{secs}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

      </div>

      <DeusChat />
    </div>
  )
}
