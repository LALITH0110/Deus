"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { ShieldOff, ShieldCheck, Swords, RotateCcw, Wifi, WifiOff } from "lucide-react"
import { Sidebar } from "@/components/dashboard/Sidebar"
import { LiveClock } from "@/components/dashboard/LiveClock"
import { HexRain } from "@/components/dashboard/HexRain"

const HEX_CHARS = "0123456789abcdef"
const ATTACK_DURATION = 12000

const ATTACK_STAGES = [
  { threshold: 0,  message: "Initializing Pollard's Rho factoring algorithm..." },
  { threshold: 20, message: "Factoring 64-bit modulus N = p × q..." },
  { threshold: 40, message: "GCD iteration: computing gcd(|x - y|, n)..." },
  { threshold: 60, message: "Non-trivial factor emerging from cycle detection..." },
  { threshold: 80, message: "Deriving private exponent d via modular inverse..." },
]

const KYBER_MESSAGES = [
  "Lattice-based encryption initialized...",
  "Module Learning With Errors (MLWE) problem active...",
  "Attack vector detected — quantum noise injection...",
  "Key encapsulation mechanism: INTACT",
  "NP-hard lattice problem: computationally infeasible...",
  "Post-quantum security level: 5 (AES-256 equivalent)...",
  "Lattice dimension: 1024 — attack surface: null...",
  "CRYSTALS-Kyber encapsulation verified...",
  "Decapsulation secret: shielded by MLWE hardness...",
  "Quantum adversary advantage: negligible (2^-128)...",
]


type PanelLine = { text: string; isKey?: boolean }

interface RsaInitData { n: string; e: string; bit_size: number }
interface RsaCrackedData { p: string; q: string; d: string; n: string; e: string; iterations: number }
interface KyberProgressData { attempts: number; rate: number; eta_years: number }
interface KyberInfeasibleData { message: string; eta_years: number; total_attempts: number }

export default function RedTeamPage() {
  // Live vs simulation mode
  const [liveMode, setLiveMode] = useState<boolean | null>(null) // null = checking
  const [initData, setInitData] = useState<{ rsa: RsaInitData } | null>(null)

  // Attack state
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [kyberLines, setKyberLines] = useState<PanelLine[]>([])
  const [compromised, setCompromised] = useState(false)
  const [crackedData, setCrackedData] = useState<RsaCrackedData | null>(null)
  const [kyberInfeasible, setKyberInfeasible] = useState(false)
  const [kyberStats, setKyberStats] = useState<KyberProgressData | null>(null)

  // Custom n input
  const [customN, setCustomN] = useState("")

  // Refs
  const kyberRef = useRef<HTMLDivElement>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const intervalsRef = useRef<ReturnType<typeof setInterval>[]>([])
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const startTimeRef = useRef<number>(0)
  const kyberMsgIdxRef = useRef(0)
  const iterationCountRef = useRef(0)
  const pendingCrackedRef = useRef<RsaCrackedData | null>(null)

  // ── Fetch init data on mount ─────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false
    fetch("http://localhost:8000/api/redteam/init", { signal: AbortSignal.timeout(3000) })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return
        setInitData(data)
        setLiveMode(true)
      })
      .catch(() => {
        if (cancelled) return
        setLiveMode(false)
      })
    return () => { cancelled = true }
  }, [])

  const MIN_ANIM_MS = 5000

  const revealCracked = useCallback((data: RsaCrackedData) => {
    setProgress(100)
    setCompromised(true)
    setRunning(false)
    setCrackedData(data)
  }, [])

  const clearAll = useCallback(() => {
    intervalsRef.current.forEach(clearInterval)
    intervalsRef.current = []
    timeoutsRef.current.forEach(clearTimeout)
    timeoutsRef.current = []
    pendingCrackedRef.current = null
    if (wsRef.current) {
      wsRef.current.onmessage = null
      wsRef.current.onerror = null
      wsRef.current.onclose = null
      wsRef.current.close()
      wsRef.current = null
    }
  }, [])

  const reset = useCallback(() => {
    clearAll()
    setRunning(false)
    setProgress(0)
    setElapsed(0)
    setKyberLines([])
    setCompromised(false)
    setCrackedData(null)
    setKyberInfeasible(false)
    setKyberStats(null)
    kyberMsgIdxRef.current = 0
    iterationCountRef.current = 0
  }, [clearAll])

  useEffect(() => () => clearAll(), [clearAll])

  // ── Simulation fallback ──────────────────────────────────────────────────
  const launchSimulation = useCallback(() => {
    setRunning(true)
    startTimeRef.current = Date.now()
    kyberMsgIdxRef.current = 0

    const progressIv = setInterval(() => {
      const el = Date.now() - startTimeRef.current
      const pct = Math.min((el / MIN_ANIM_MS) * 100, 100)
      setProgress(pct)
      setElapsed(Math.floor(el / 1000))
      if (pct >= 100) {
        clearInterval(progressIv)
        const fakeD = Array.from({ length: 8 }, () =>
          Array.from({ length: 8 }, () => HEX_CHARS[Math.floor(Math.random() * 16)]).join("")
        ).join(":")
        revealCracked({ p: "0xdeadbeef", q: "0xcafebabe", d: fakeD, n: "0xdeadbeefcafebabe", e: "0x10001", iterations: 312 })
      }
    }, 100)
    intervalsRef.current.push(progressIv)

    const kyberIv = setInterval(() => {
      const pct = ((Date.now() - startTimeRef.current) / ATTACK_DURATION) * 100
      if (pct >= 100) { clearInterval(kyberIv); return }
      const msg = KYBER_MESSAGES[kyberMsgIdxRef.current % KYBER_MESSAGES.length]
      kyberMsgIdxRef.current++
      setKyberLines((prev) => [...prev.slice(-40), { text: msg }])
      if (kyberRef.current) kyberRef.current.scrollTop = kyberRef.current.scrollHeight
    }, 900)
    intervalsRef.current.push(kyberIv)
  }, [revealCracked])

  // ── Live WebSocket attack ────────────────────────────────────────────────
  const launchLive = useCallback(() => {
    setRunning(true)
    startTimeRef.current = Date.now()

    // ── Progress bar driven by time (not iteration count) for smooth UX
    const progressIv = setInterval(() => {
      const el = Date.now() - startTimeRef.current
      const pct = Math.min((el / MIN_ANIM_MS) * 95, 95) // cap at 95 until cracked
      setProgress(pct)
      setElapsed(Math.floor(el / 1000))
    }, 100)
    intervalsRef.current.push(progressIv)

    const ws = new WebSocket("ws://localhost:8000/ws/redteam")
    wsRef.current = ws

    ws.onopen = () => {
      ws.send(JSON.stringify({ action: "start", custom_n: customN.trim() || "" }))
    }

    ws.onmessage = (evt) => {
      const msg = JSON.parse(evt.data)

      if (msg.type === "rsa_init") {
        // RSA panel now uses HexRain canvas — no text lines needed
      }

      if (msg.type === "kyber_init") {
        setKyberLines((prev) => [
          ...prev,
          { text: `> ${msg.algorithm} keypair generated` },
          { text: `  pk = ${msg.pk_preview}...` },
          { text: `  security_bits = ${msg.security_bits}` },
          { text: `> Starting brute-force counter demo...` },
        ])
      }

      if (msg.type === "rsa_progress") {
        iterationCountRef.current = msg.iteration
        // Real x/y values feed into the hex stream (local interval handles most of the visual)
      }

      if (msg.type === "rsa_cracked") {
        const crackedResult: RsaCrackedData = {
          p: msg.p, q: msg.q, d: msg.d, n: msg.n, e: msg.e, iterations: msg.iterations,
        }
        const elapsed = Date.now() - startTimeRef.current
        const remaining = Math.max(0, MIN_ANIM_MS - elapsed)
        if (remaining > 0) {
          // Keep animation running, reveal after remainder
          pendingCrackedRef.current = crackedResult
          const t = setTimeout(() => {
            revealCracked(crackedResult)
            clearAll()
          }, remaining)
          timeoutsRef.current.push(t)
        } else {
          revealCracked(crackedResult)
          clearAll()
        }
      }

      if (msg.type === "kyber_progress") {
        const stats: KyberProgressData = {
          attempts: msg.attempts,
          rate: msg.rate,
          eta_years: msg.eta_years,
        }
        setKyberStats(stats)
        setKyberLines((prev) => {
          const attemptsStr = msg.attempts.toExponential(2)
          const etaStr = msg.eta_years.toExponential(2)
          return [
            ...prev.slice(-40),
            { text: `> attempts: ${attemptsStr}  eta: ${etaStr} yrs` },
          ]
        })
        if (kyberRef.current) kyberRef.current.scrollTop = kyberRef.current.scrollHeight
      }

      if (msg.type === "kyber_infeasible") {
        setKyberInfeasible(true)
        setKyberLines((prev) => [
          ...prev,
          { text: `> MATHEMATICALLY INFEASIBLE` },
          { text: `  ${msg.message.slice(0, 80)}...` },
          { text: `  ETA: ${msg.eta_years.toExponential(2)} years` },
        ])
        if (kyberRef.current) kyberRef.current.scrollTop = kyberRef.current.scrollHeight
      }

      if (msg.type === "error") {
        console.error("WS error from backend:", msg.message)
      }
    }

    ws.onerror = () => {
      // Backend disappeared mid-session; fall back to simulation
      setLiveMode(false)
      clearAll()
      reset()
      setTimeout(launchSimulation, 50)
    }

    ws.onclose = () => {
      wsRef.current = null
    }
  }, [clearAll, reset, launchSimulation, customN, revealCracked])

  const launch = useCallback(() => {
    if (running) return
    reset()
    setTimeout(() => {
      if (liveMode) {
        launchLive()
      } else {
        launchSimulation()
      }
    }, 50)
  }, [running, reset, liveMode, launchLive, launchSimulation])

  const currentStage = ATTACK_STAGES.filter((s) => progress >= s.threshold).at(-1)

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header
          className="shrink-0 flex items-center justify-between px-6 py-3"
          style={{
            background: "oklch(0.09 0.015 250)",
            borderBottom: "1px solid oklch(0.22 0.015 250)",
          }}
        >
          <div>
            <div className="flex items-center gap-2">
              <Swords className="w-4 h-4" style={{ color: "var(--danger)" }} />
              <h1 className="text-base font-bold tracking-tight">Red Team Lab</h1>
            </div>
            <p className="text-xs text-muted-foreground">Classical vs Quantum-Safe Encryption</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Live / Simulation badge */}
            {liveMode !== null && (
              <div
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold tracking-widest uppercase"
                style={{
                  background: liveMode ? "oklch(0.75 0.18 145 / 0.08)" : "oklch(0.65 0.22 25 / 0.08)",
                  border: liveMode
                    ? "1px solid oklch(0.75 0.18 145 / 0.3)"
                    : "1px solid oklch(0.65 0.22 25 / 0.3)",
                  color: liveMode ? "var(--safe)" : "oklch(0.65 0.22 25)",
                }}
              >
                {liveMode ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                {liveMode ? "Live Crypto Engine" : "Simulation Mode"}
              </div>
            )}
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
              style={{
                background: "oklch(0.72 0.18 200 / 0.07)",
                border: "1px solid oklch(0.72 0.18 200 / 0.15)",
              }}
            >
              <span className="text-[10px] text-muted-foreground uppercase tracking-widest">System Time</span>
              <LiveClock />
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
          {/* Init data preview (live mode only, before attack) */}
          {liveMode && initData && !running && !compromised && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-lg px-4 py-2.5 font-mono text-[11px] flex gap-6 items-center"
              style={{
                background: "oklch(0.09 0.015 250)",
                border: "1px solid oklch(0.65 0.22 25 / 0.25)",
              }}
            >
              <span className="text-muted-foreground uppercase tracking-widest text-[10px]">RSA Target</span>
              <span style={{ color: "oklch(0.65 0.22 25)" }}>
                n = <span className="opacity-70">{initData.rsa.n}</span>
              </span>
              <span style={{ color: "oklch(0.65 0.22 25)" }}>
                e = <span className="opacity-70">{initData.rsa.e}</span>
              </span>
              <span
                className="px-2 py-0.5 rounded text-[10px] font-bold"
                style={{ background: "oklch(0.65 0.22 25 / 0.15)", color: "var(--danger)" }}
              >
                {initData.rsa.bit_size}-bit
              </span>
            </motion.div>
          )}

          {/* Custom n input */}
          <div className="flex items-center gap-3">
            <div className="flex-1 flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: "oklch(0.09 0.015 250)", border: "1px solid oklch(0.65 0.22 25 / 0.3)" }}>
              <span className="text-[10px] font-bold uppercase tracking-widest shrink-0" style={{ color: "var(--danger)" }}>n =</span>
              <input
                type="text"
                value={customN}
                onChange={(e) => setCustomN(e.target.value)}
                placeholder="Paste n from factordb.com — decimal or 0x hex (leave blank for auto-generated)"
                disabled={running}
                className="flex-1 bg-transparent font-mono text-xs outline-none placeholder:text-muted-foreground/40 disabled:opacity-40"
                style={{ color: "oklch(0.78 0.16 60)" }}
              />
              {customN && (
                <button onClick={() => setCustomN("")} className="text-muted-foreground hover:text-foreground text-xs shrink-0">✕</button>
              )}
            </div>
            {customN && (
              <span className="text-[10px] font-bold px-2 py-1 rounded" style={{ background: "oklch(0.65 0.22 25 / 0.12)", color: "var(--danger)", border: "1px solid oklch(0.65 0.22 25 / 0.3)" }}>
                CUSTOM TARGET
              </span>
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3">
            <button
              onClick={launch}
              disabled={running}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold tracking-wider uppercase transition-all disabled:opacity-50"
              style={{
                background: running ? "oklch(0.65 0.22 25 / 0.3)" : "oklch(0.65 0.22 25 / 0.9)",
                color: "#fff",
                border: "1px solid oklch(0.65 0.22 25)",
                boxShadow: running ? "none" : "0 0 20px oklch(0.65 0.22 25 / 0.4)",
              }}
            >
              <Swords className="w-4 h-4" />
              Launch Red Team Attack
            </button>
            <button
              onClick={reset}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all"
              style={{
                background: "oklch(0.14 0.015 250)",
                color: "oklch(0.65 0.015 250)",
                border: "1px solid oklch(0.22 0.015 250)",
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            {(running || compromised) && (
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-lg font-mono text-sm"
                style={{ background: "oklch(0.12 0.015 250)", border: "1px solid oklch(0.22 0.015 250)" }}
              >
                <span className="text-muted-foreground text-xs">Time elapsed:</span>
                <span className="font-bold tabular-nums" style={{ color: "var(--warning)" }}>
                  {elapsed}s
                </span>
              </div>
            )}
          </div>

          {/* Panels */}
          <div className="grid grid-cols-2 gap-4 flex-1 min-h-0">
            {/* LEFT — RSA Attack Panel */}
            <div
              className="rounded-xl flex flex-col overflow-hidden"
              style={{
                border: "1px solid oklch(0.65 0.22 25 / 0.5)",
                background: "oklch(0.09 0.015 250)",
                boxShadow: compromised
                  ? "0 0 30px oklch(0.65 0.22 25 / 0.35)"
                  : running
                  ? "0 0 20px oklch(0.65 0.22 25 / 0.2)"
                  : "none",
              }}
            >
              {/* Panel header */}
              <div
                className="flex items-center gap-3 px-4 py-3 shrink-0"
                style={{
                  background: "oklch(0.65 0.22 25 / 0.08)",
                  borderBottom: "1px solid oklch(0.65 0.22 25 / 0.3)",
                }}
              >
                <ShieldOff className="w-4.5 h-4.5" style={{ color: "var(--danger)" }} />
                <div>
                  <p className="text-sm font-bold tracking-wider" style={{ color: "var(--danger)" }}>
                    RSA — UNDER ATTACK
                  </p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest">
                    Classical encryption — vulnerable to integer factorization
                  </p>
                </div>
              </div>

              {/* Stage indicator */}
              <div
                className="px-4 py-2 shrink-0 text-[11px] font-mono"
                style={{ borderBottom: "1px solid oklch(0.65 0.22 25 / 0.15)", minHeight: 32 }}
              >
                {currentStage && (
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={currentStage.message}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      style={{ color: compromised ? "var(--danger)" : "oklch(0.78 0.16 60)" }}
                    >
                      &gt; {currentStage.message}
                    </motion.span>
                  </AnimatePresence>
                )}
                {!currentStage && !compromised && (
                  <span className="text-muted-foreground">Awaiting attack launch...</span>
                )}
              </div>

              {/* Progress bar */}
              {(running || compromised || progress > 0) && (
                <div className="px-4 py-2.5 shrink-0" style={{ borderBottom: "1px solid oklch(0.65 0.22 25 / 0.15)" }}>
                  <div className="flex justify-between text-[10px] mb-1.5">
                    <span className="text-muted-foreground uppercase tracking-widest">Cracking Progress</span>
                    <span className="font-bold tabular-nums" style={{ color: "var(--danger)" }}>
                      {Math.floor(progress)}%
                    </span>
                  </div>
                  <div
                    className="w-full h-2 rounded-full overflow-hidden"
                    style={{ background: "oklch(0.18 0.015 250)" }}
                  >
                    <motion.div
                      className="h-full rounded-full"
                      style={{
                        background: compromised
                          ? "var(--danger)"
                          : "linear-gradient(90deg, oklch(0.65 0.22 25 / 0.8), oklch(0.78 0.16 60))",
                        width: `${progress}%`,
                      }}
                      transition={{ duration: 0.1 }}
                    />
                  </div>
                </div>
              )}

              {/* HexRain canvas + cracked reveal overlay */}
              <div className="flex-1 relative overflow-hidden" style={{ background: "oklch(0.05 0.01 250)" }}>
                <HexRain
                  active={running && !compromised}
                  color="rgba(220, 60, 60, 0.9)"
                  speed={1.2}
                  style={{ width: "100%", height: "100%" }}
                />

                {/* Idle message — shown before attack starts */}
                {!running && !compromised && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-muted-foreground font-mono text-[11px]">
                      Terminal ready. Launch attack to begin.
                    </span>
                  </div>
                )}

                {/* Cracked reveal overlay */}
                <AnimatePresence>
                  {compromised && crackedData && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.5, ease: "easeOut" }}
                      className="absolute inset-0 flex flex-col justify-center overflow-y-auto p-4"
                      style={{ background: "rgba(5, 8, 20, 0.88)" }}
                    >
                      <div
                        className="text-lg font-bold tracking-widest text-center py-3 rounded mb-3"
                        style={{
                          color: "var(--danger)",
                          border: "1px solid var(--danger)",
                          background: "oklch(0.65 0.22 25 / 0.1)",
                          textShadow: "0 0 20px var(--danger)",
                        }}
                      >
                        PRIVATE KEY COMPROMISED
                      </div>

                      <div
                        className="p-3 rounded font-mono text-[10px] space-y-2"
                        style={{
                          background: "oklch(0.65 0.22 25 / 0.06)",
                          border: "1px solid oklch(0.65 0.22 25 / 0.2)",
                        }}
                      >
                        {[
                          { label: "n", value: crackedData.n, note: "modulus", color: "var(--danger)" },
                          { label: "p", value: crackedData.p, note: "factor 1", color: "oklch(0.78 0.16 60)" },
                          { label: "q", value: crackedData.q, note: "factor 2", color: "oklch(0.78 0.16 60)" },
                        ].map(({ label, value, note, color }) => {
                          const dec = (() => { try { return BigInt(value).toString(10) } catch { return "?" } })()
                          return (
                            <div key={label} className="space-y-0.5">
                              <div className="flex items-baseline gap-2">
                                <span className="text-muted-foreground w-3">{label} =</span>
                                <span style={{ color }}>{value}</span>
                                <span className="text-muted-foreground text-[9px]">← {note}</span>
                              </div>
                              <div className="flex items-baseline gap-2 pl-5 opacity-60">
                                <span className="text-muted-foreground text-[9px]">dec:</span>
                                <span className="text-[9px]" style={{ color }}>{dec}</span>
                              </div>
                            </div>
                          )
                        })}
                        <div className="pt-1.5 border-t" style={{ borderColor: "oklch(0.65 0.22 25 / 0.2)" }}>
                          <div className="text-[9px] uppercase tracking-widest text-muted-foreground mb-1">Private exponent d:</div>
                          <div className="break-all text-[11px] font-bold" style={{ color: "var(--danger)", textShadow: "0 0 8px var(--danger)" }}>
                            {crackedData.d}
                          </div>
                          <div className="mt-0.5 opacity-60">
                            <span className="text-[9px] text-muted-foreground">dec: </span>
                            <span className="text-[9px] break-all" style={{ color: "var(--danger)" }}>
                              {(() => { try { return BigInt(crackedData.d).toString(10) } catch { return "?" } })()}
                            </span>
                          </div>
                        </div>
                        <div className="text-muted-foreground text-[9px] pt-0.5">
                          Cracked in {crackedData.iterations} iterations · Verify on factordb.com
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* RIGHT — Kyber Panel */}
            <div
              className="rounded-xl flex flex-col overflow-hidden quantum-glow"
              style={{
                border: "1px solid oklch(0.72 0.18 200 / 0.4)",
                background: "oklch(0.09 0.015 250)",
                boxShadow: "0 0 20px oklch(0.72 0.18 200 / 0.12)",
              }}
            >
              <div
                className="flex items-center gap-3 px-4 py-3 shrink-0"
                style={{
                  background: "oklch(0.72 0.18 200 / 0.07)",
                  borderBottom: "1px solid oklch(0.72 0.18 200 / 0.25)",
                }}
              >
                <ShieldCheck className="w-4.5 h-4.5" style={{ color: "var(--quantum)" }} />
                <div>
                  <p className="text-sm font-bold tracking-wider" style={{ color: "var(--quantum)" }}>
                    Kyber-1024 — QUANTUM SAFE
                  </p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-widest">
                    CRYSTALS-Kyber · NIST PQC Standard · Level 5
                  </p>
                </div>
              </div>

              {/* Status badge */}
              <div
                className="px-4 py-2 shrink-0 flex items-center justify-between"
                style={{ borderBottom: "1px solid oklch(0.72 0.18 200 / 0.15)" }}
              >
                <span
                  className="text-[11px] font-bold tracking-widest uppercase"
                  style={{ color: "var(--safe)" }}
                >
                  {kyberInfeasible ? "MATHEMATICALLY INFEASIBLE" : "QUANTUM SECURE — UNBREAKABLE"}
                </span>
                <span className="text-[10px] font-mono" style={{ color: "var(--quantum)" }}>
                  {kyberStats
                    ? `${kyberStats.eta_years.toExponential(1)} yrs`
                    : "2^256 search space"}
                </span>
              </div>

              {/* Kyber terminal */}
              <div
                ref={kyberRef}
                className="flex-1 overflow-y-auto p-3 font-mono text-[11px] leading-relaxed"
                style={{
                  background: "oklch(0.05 0.01 250)",
                  color: "oklch(0.72 0.18 200 / 0.85)",
                }}
              >
                {kyberLines.map((line, i) => (
                  <div key={i} className="opacity-80">
                    <span style={{ color: "oklch(0.72 0.18 200 / 0.4)" }}>&gt; </span>
                    {line.text}
                  </div>
                ))}
                {!running && !compromised && kyberLines.length === 0 && (
                  <span className="text-muted-foreground">
                    Lattice encryption active. Monitoring for adversarial input...
                  </span>
                )}
                {(running || compromised || kyberLines.length > 0) && !kyberInfeasible && kyberLines.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-4 py-2.5 px-3 rounded text-center"
                    style={{
                      background: "oklch(0.75 0.18 145 / 0.08)",
                      border: "1px solid oklch(0.75 0.18 145 / 0.3)",
                      color: "var(--safe)",
                    }}
                  >
                    <span className="text-sm font-bold tracking-wider">KEY ENCAPSULATION MECHANISM: INTACT</span>
                  </motion.div>
                )}
                {kyberInfeasible && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="mt-4 py-3 px-3 rounded text-center"
                    style={{
                      background: "oklch(0.72 0.18 200 / 0.08)",
                      border: "1px solid oklch(0.72 0.18 200 / 0.4)",
                      color: "var(--quantum)",
                    }}
                  >
                    <div className="text-sm font-bold tracking-wider" style={{ color: "var(--safe)" }}>
                      MATHEMATICALLY INFEASIBLE
                    </div>
                    {kyberStats && (
                      <div className="mt-1 text-[10px] font-mono" style={{ color: "var(--quantum)" }}>
                        ETA at 10^15 ops/s: {kyberStats.eta_years.toExponential(2)} years
                      </div>
                    )}
                  </motion.div>
                )}
              </div>

              {/* Stats footer */}
              <div
                className="px-4 py-3 shrink-0 grid grid-cols-3 gap-3"
                style={{ borderTop: "1px solid oklch(0.72 0.18 200 / 0.15)" }}
              >
                {[
                  { label: "Security Level", value: "5 / 5" },
                  {
                    label: "Attack Attempts",
                    value: kyberStats ? kyberStats.attempts.toExponential(1) : "—",
                  },
                  { label: "Status", value: kyberInfeasible ? "INFEASIBLE" : "SECURE" },
                ].map((s) => (
                  <div key={s.label} className="text-center">
                    <p className="text-[9px] uppercase tracking-widest text-muted-foreground">{s.label}</p>
                    <p className="text-xs font-bold mt-0.5" style={{ color: "var(--safe)" }}>{s.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Disclaimer */}
          <p
            className="text-[10px] text-center tracking-wide"
            style={{ color: "oklch(0.4 0.015 250)" }}
          >
            {liveMode
              ? "Live cryptographic operations via Pollard\u2019s Rho (RSA factoring) + CRYSTALS-Kyber-1024 (NIST PQC). Educational demonstration only."
              : "Simulation based on Pollard\u2019s Rho complexity against RSA vs. NIST PQC lattice hardness assumptions. Educational purposes only."}
          </p>
        </main>
      </div>
    </div>
  )
}
