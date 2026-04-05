"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Bot, AlertTriangle, Lock, RotateCcw, ShieldCheck } from "lucide-react"
import { generateDeusEvent, generateTransaction, type DeusEvent } from "@/lib/mock-data"
import { TransactionSocket } from "@/lib/api"

const MAX_EVENTS = 8

const EVENT_CONFIG: Record<
  DeusEvent["type"],
  { Icon: React.ElementType; color: string; bg: string }
> = {
  detection: {
    Icon: AlertTriangle,
    color: "var(--warning)",
    bg: "oklch(0.78 0.16 60 / 0.1)",
  },
  freeze: {
    Icon: Lock,
    color: "var(--danger)",
    bg: "oklch(0.65 0.22 25 / 0.1)",
  },
  rollback: {
    Icon: RotateCcw,
    color: "oklch(0.72 0.18 290)",
    bg: "oklch(0.72 0.18 290 / 0.1)",
  },
  recovery: {
    Icon: ShieldCheck,
    color: "var(--safe)",
    bg: "oklch(0.75 0.18 145 / 0.1)",
  },
}

const SEVERITY_COLORS: Record<DeusEvent["severity"], string> = {
  critical: "var(--danger)",
  warning: "var(--warning)",
  info: "var(--safe)",
}

function formatTime(date: Date) {
  return date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

export function DeusLog({ externalTx }: { externalTx?: Parameters<typeof generateDeusEvent>[0] }) {
  const [events, setEvents] = useState<DeusEvent[]>(() => {
    const seed = Array.from({ length: 5 }, () => {
      const tx = generateTransaction()
      return generateDeusEvent(tx)
    })
    return seed.reverse()
  })

  const [wsStatus, setWsStatus] = useState<"connected" | "reconnecting">("reconnecting")
  const socketRef = useRef<TransactionSocket | null>(null)

  const addEvent = useCallback((evt: DeusEvent) => {
    setEvents((prev) => [evt, ...prev].slice(0, MAX_EVENTS))
  }, [])

  // TransactionSocket — primary source of deus events
  useEffect(() => {
    socketRef.current = new TransactionSocket({
      onDeusEvent: (evt) => {
        addEvent(evt)
      },
      onStatusChange: (status) => {
        setWsStatus(status)
      },
    })
    return () => {
      socketRef.current?.destroy()
    }
  }, [addEvent])

  // Consume externally-sourced events from TransactionFeed
  useEffect(() => {
    if (!externalTx) return
    if (externalTx.status === "secured" && Math.random() > 0.2) return
    const evt = generateDeusEvent(externalTx)
    addEvent(evt)
  }, [externalTx, addEvent])

  // Fallback self-generation — only fires when WS is not connected
  useEffect(() => {
    if (wsStatus === "connected") return
    const iv = setInterval(() => {
      if (Math.random() > 0.35) return
      const tx = generateTransaction()
      const evt = generateDeusEvent(tx)
      addEvent(evt)
    }, 4000)
    return () => clearInterval(iv)
  }, [wsStatus, addEvent])

  return (
    <div
      className="rounded-xl flex flex-col h-full overflow-hidden"
      style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 shrink-0"
        style={{ borderBottom: "1px solid oklch(0.22 0.015 250)" }}
      >
        <div className="flex items-center gap-2">
          <Bot className="w-4 h-4" style={{ color: "var(--quantum)" }} />
          <span className="text-sm font-semibold">Deus AI — Self-Healing Log</span>
        </div>
        <span
          className="text-[10px] font-bold tracking-widest uppercase px-2 py-0.5 rounded"
          style={{
            color: wsStatus === "connected" ? "var(--safe)" : "var(--warning)",
            background: wsStatus === "connected" ? "oklch(0.75 0.18 145 / 0.12)" : "oklch(0.78 0.16 60 / 0.12)",
            border: wsStatus === "connected"
              ? "1px solid oklch(0.75 0.18 145 / 0.2)"
              : "1px solid oklch(0.78 0.16 60 / 0.2)",
          }}
        >
          {wsStatus === "connected" ? "LIVE" : "ACTIVE"}
        </span>
      </div>

      {/* Events */}
      <div className="flex-1 overflow-y-auto px-3 py-2">
        <AnimatePresence initial={false}>
          {events.map((evt) => {
            const cfg = EVENT_CONFIG[evt.type]
            return (
              <motion.div
                key={evt.id}
                layout
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0, marginBottom: 0 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="flex gap-3 mb-3"
              >
                {/* Timeline line + icon */}
                <div className="flex flex-col items-center gap-1">
                  <div
                    className="flex items-center justify-center w-7 h-7 rounded-lg shrink-0"
                    style={{ background: cfg.bg }}
                  >
                    <cfg.Icon className="w-3.5 h-3.5" style={{ color: cfg.color }} />
                  </div>
                  <div
                    className="w-px flex-1"
                    style={{ background: "oklch(0.22 0.015 250)", minHeight: 8 }}
                  />
                </div>

                {/* Content */}
                <div className="flex-1 pb-3 min-w-0">
                  <div className="flex items-start justify-between gap-2 mb-0.5">
                    <p className="text-xs font-medium leading-snug">{evt.message}</p>
                    <span
                      className="text-[9px] font-bold uppercase tracking-wider shrink-0 px-1.5 py-0.5 rounded"
                      style={{
                        color: SEVERITY_COLORS[evt.severity],
                        background: `${SEVERITY_COLORS[evt.severity]}18`,
                      }}
                    >
                      {evt.severity}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className="text-[10px] font-mono font-medium"
                      style={{ color: "var(--quantum)" }}
                    >
                      {evt.accountId}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {formatTime(evt.timestamp)}
                    </span>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>

      {/* Footer counter */}
      <div
        className="px-4 py-3 shrink-0 flex items-center justify-between"
        style={{ borderTop: "1px solid oklch(0.22 0.015 250)", background: "oklch(0.10 0.015 250)" }}
      >
        <Bot className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="text-xs text-muted-foreground text-right">
          Deus has prevented{" "}
          <span className="font-semibold" style={{ color: "var(--safe)" }}>
            $2.3M
          </span>{" "}
          in potential fraud
        </span>
      </div>
    </div>
  )
}
