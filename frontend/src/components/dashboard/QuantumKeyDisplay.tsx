"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { ShieldCheck, RefreshCw, Clock, Wifi, AlertTriangle, Eye, EyeOff, Copy, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { fetchSessionKey, rotateSessionKey, TransactionSocket, type SessionKeyMeta } from "@/lib/api"

function formatKey(key: string) {
  return key.match(/.{1,8}/g) ?? []
}

type GenState = "idle" | "connecting" | "generating" | "error"

export function QuantumKeyDisplay() {
  const [meta, setMeta] = useState<SessionKeyMeta | null>(null)
  const [displayKey, setDisplayKey] = useState("".padEnd(64, "░"))
  const [genState, setGenState] = useState<GenState>("connecting")
  const [rotatedAgo, setRotatedAgo] = useState(0)
  const [visible, setVisible] = useState(true)
  const [copied, setCopied] = useState(false)
  const socketRef = useRef<TransactionSocket | null>(null)

  const revealKey = useCallback((pk_preview: string) => {
    setGenState("generating")
    setDisplayKey("".padEnd(64, "░"))
    let idx = 0
    const iv = setInterval(() => {
      idx++
      setDisplayKey(pk_preview.slice(0, idx) + "░".repeat(Math.max(0, 64 - idx)))
      if (idx >= 64) {
        clearInterval(iv)
        setDisplayKey(pk_preview)
        setGenState("idle")
        setRotatedAgo(0)
      }
    }, 18)
  }, [])

  // Load session key on mount
  useEffect(() => {
    fetchSessionKey()
      .then((data) => {
        setMeta(data)
        revealKey(data.pk_preview)
      })
      .catch(() => setGenState("error"))
  }, [revealKey])

  // Listen for key_rotated events pushed from other clients / Deus
  useEffect(() => {
    socketRef.current = new TransactionSocket({
      onKeyRotated: (newMeta) => {
        setMeta(newMeta)
        revealKey(newMeta.pk_preview)
      },
    })
    return () => socketRef.current?.destroy()
  }, [revealKey])

  // Tick "rotated X min ago"
  useEffect(() => {
    const timer = setInterval(() => setRotatedAgo((v) => v + 1), 60_000)
    return () => clearInterval(timer)
  }, [])

  const regenerate = useCallback(async () => {
    if (genState !== "idle") return
    setGenState("connecting")
    try {
      const data = await rotateSessionKey()
      setMeta(data)
      revealKey(data.pk_preview)
    } catch {
      setGenState("error")
      setTimeout(() => setGenState("idle"), 2000)
    }
  }, [genState, revealKey])

  const copyKey = useCallback(() => {
    if (genState !== "idle") return
    navigator.clipboard.writeText(displayKey).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [genState, displayKey])

  const isTyping = genState === "generating"
  const groups = formatKey(displayKey)

  return (
    <div
      className="hex-bg rounded-xl p-4 flex flex-col gap-4 quantum-glow h-full"
      style={{
        background: "var(--card)",
        border: "1px solid oklch(0.72 0.18 200 / 0.25)",
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" style={{ color: "var(--quantum)" }} />
          <span className="text-sm font-semibold">Quantum Session Key</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="w-3 h-3" />
          <span>Last rotated: {rotatedAgo === 0 ? "just now" : `${rotatedAgo}m ago`}</span>
        </div>
      </div>

      {/* Key display */}
      <div className="relative">
        <div
          className="rounded-lg p-3 font-mono"
          style={{ background: "oklch(0.07 0.015 250)" }}
        >
          <div className="flex flex-wrap gap-2">
            {groups.map((group, i) => (
              <motion.span
                key={i}
                className="text-xs tracking-widest"
                style={{
                  color:
                    isTyping && i === Math.floor(displayKey.replace(/░/g, "").length / 8)
                      ? "oklch(0.95 0.18 200)"
                      : "var(--quantum)",
                }}
              >
                {visible ? group : "••••••••"}
              </motion.span>
            ))}
          </div>
          {isTyping && (
            <span
              className="cursor-blink inline-block w-px h-3.5 ml-0.5 align-middle"
              style={{ background: "var(--quantum)" }}
            />
          )}
        </div>

        {/* Connecting overlay */}
        <AnimatePresence>
          {genState === "connecting" && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 rounded-lg flex flex-col items-center justify-center gap-2"
              style={{ background: "oklch(0.07 0.015 250 / 0.92)" }}
            >
              <Wifi className="w-5 h-5 animate-pulse" style={{ color: "var(--quantum)" }} />
              <span className="text-xs font-semibold" style={{ color: "var(--quantum)" }}>
                Generating Kyber-1024 keypair...
              </span>
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ background: "var(--quantum)" }}
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.2 }}
                  />
                ))}
              </div>
            </motion.div>
          )}

          {genState === "error" && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 rounded-lg flex flex-col items-center justify-center gap-2"
              style={{
                background: "oklch(0.07 0.015 250 / 0.92)",
                border: "1px solid oklch(0.65 0.22 25 / 0.4)",
              }}
            >
              <AlertTriangle className="w-5 h-5" style={{ color: "var(--danger)" }} />
              <span className="text-xs font-semibold" style={{ color: "var(--danger)" }}>
                Backend unreachable
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Algo info */}
      <div className="grid grid-cols-2 gap-2">
        {[
          { label: "Algorithm", value: meta?.algorithm ?? "CRYSTALS-Kyber-1024" },
          { label: "Key Size", value: meta ? `${meta.key_size_bytes} bytes` : "1568 bytes" },
          { label: "Security Level", value: "NIST Level 5" },
          { label: "Entropy Source", value: "kyber-py KEM" },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-lg px-3 py-2"
            style={{ background: "oklch(0.12 0.015 250)" }}
          >
            <p className="text-[10px] text-muted-foreground uppercase tracking-widest">
              {item.label}
            </p>
            <p className="text-xs font-semibold mt-0.5" style={{ color: "var(--quantum)" }}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Key strength meter */}
      <div>
        <div className="flex justify-between items-center mb-1.5">
          <span className="text-[11px] text-muted-foreground uppercase tracking-wider">
            Key Strength
          </span>
          <span
            className="text-[11px] font-bold uppercase tracking-wider"
            style={{ color: "var(--safe)" }}
          >
            Military Grade
          </span>
        </div>
        <div
          className="w-full h-2 rounded-full overflow-hidden"
          style={{ background: "oklch(0.18 0.015 250)" }}
        >
          <motion.div
            className="h-full rounded-full"
            style={{ background: "linear-gradient(90deg, var(--quantum), var(--safe))" }}
            initial={{ width: 0 }}
            animate={{ width: genState === "idle" ? "100%" : "0%" }}
            transition={{ duration: 1.2, ease: "easeOut" }}
          />
        </div>
        <div className="flex justify-between text-[9px] text-muted-foreground mt-1">
          <span>Weak</span>
          <span>Standard</span>
          <span>Strong</span>
          <span style={{ color: "var(--safe)" }}>Military</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setVisible((v) => !v)}
          className="gap-1.5 text-xs"
          style={{ borderColor: "oklch(0.72 0.18 200 / 0.3)", color: "var(--quantum)" }}
        >
          {visible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          {visible ? "Hide" : "View"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={regenerate}
          disabled={genState !== "idle"}
          className="gap-1.5 text-xs"
          style={{
            borderColor: "oklch(0.72 0.18 200 / 0.3)",
            color: genState === "error" ? "var(--danger)" : "var(--quantum)",
          }}
        >
          <RefreshCw className={`w-3 h-3 ${genState !== "idle" ? "animate-spin" : ""}`} />
          {genState === "idle" && "Regenerate"}
          {genState === "connecting" && "Generating..."}
          {genState === "generating" && "Revealing…"}
          {genState === "error" && "Offline"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={copyKey}
          disabled={genState !== "idle"}
          className="gap-1.5 text-xs"
          style={{ borderColor: "oklch(0.72 0.18 200 / 0.3)", color: copied ? "var(--safe)" : "var(--quantum)" }}
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          {copied ? "Copied!" : "Copy"}
        </Button>
      </div>
    </div>
  )
}
