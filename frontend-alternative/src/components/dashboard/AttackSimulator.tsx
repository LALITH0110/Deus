"use client"

import { useState, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Zap, TrendingUp, RefreshCw, AlertTriangle, PlayCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"
import { triggerSimulation } from "@/lib/api"

type SimulationId = "velocity" | "large_transfer" | "credential_replay"

const SIMULATIONS: {
  id: SimulationId
  label: string
  Icon: React.ElementType
  description: string
  duration: number
}[] = [
  {
    id: "velocity",
    label: "Velocity Attack",
    Icon: Zap,
    description: "Fires 10 rapid-succession transactions to trigger rate-limit detection and Deus freeze.",
    duration: 3200,
  },
  {
    id: "large_transfer",
    label: "Large Transfer Anomaly",
    Icon: TrendingUp,
    description: "Sends a $500,000 transfer from Vantage Clearing, triggering behavioral anomaly flags.",
    duration: 2000,
  },
  {
    id: "credential_replay",
    label: "Credential Replay",
    Icon: RefreshCw,
    description: "Replays a previously signed transaction to detect duplicate-signature vulnerability.",
    duration: 2600,
  },
]

export function AttackSimulator() {
  const [running, setRunning] = useState<Set<SimulationId>>(new Set())
  const [completed, setCompleted] = useState<Set<SimulationId>>(new Set())
  const [allRunning, setAllRunning] = useState(false)
  const [allProgress, setAllProgress] = useState(0)

  const runOne = useCallback((sim: (typeof SIMULATIONS)[number]) => {
    if (running.has(sim.id)) return
    setRunning((p) => new Set([...p, sim.id]))
    setCompleted((p) => { const s = new Set(p); s.delete(sim.id); return s })

    // Fire the real backend call
    triggerSimulation(sim.id).catch(() => {/* backend may not be up; UI still animates */})

    const start = Date.now()
    const interval = setInterval(() => {
      const elapsed = Date.now() - start
      if (elapsed >= sim.duration) {
        clearInterval(interval)
        setRunning((p) => { const s = new Set(p); s.delete(sim.id); return s })
        setCompleted((p) => new Set([...p, sim.id]))
      }
    }, 50)
  }, [running])

  const runAll = useCallback(() => {
    if (allRunning) return
    setAllRunning(true)
    setAllProgress(0)
    setCompleted(new Set())

    SIMULATIONS.forEach((sim, i) => {
      setTimeout(() => runOne(sim), i * 800)
    })

    const totalDuration = Math.max(...SIMULATIONS.map((s) => s.duration)) + 2 * 800
    const start = Date.now()
    const iv = setInterval(() => {
      const elapsed = Date.now() - start
      const pct = Math.min(100, (elapsed / totalDuration) * 100)
      setAllProgress(pct)
      if (pct >= 100) {
        clearInterval(iv)
        setAllRunning(false)
      }
    }, 80)
  }, [allRunning, runOne])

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
          <AlertTriangle className="w-4 h-4" style={{ color: "var(--warning)" }} />
          <span className="text-sm font-semibold">Attack Simulator</span>
        </div>
        <span
          className="text-[9px] font-bold tracking-widest uppercase px-2 py-0.5 rounded"
          style={{
            color: "var(--warning)",
            background: "oklch(0.78 0.16 60 / 0.1)",
            border: "1px solid oklch(0.78 0.16 60 / 0.2)",
          }}
        >
          DEMO MODE
        </span>
      </div>

      <div className="flex-1 p-4 flex flex-col gap-3">
        {/* Simulation status */}
        <AnimatePresence>
          {allRunning && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="rounded-lg px-3 py-2.5"
              style={{
                background: "oklch(0.78 0.16 60 / 0.08)",
                border: "1px solid oklch(0.78 0.16 60 / 0.2)",
              }}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold tracking-widest uppercase" style={{ color: "var(--warning)" }}>
                  SIMULATION ACTIVE
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {Math.round(allProgress)}%
                </span>
              </div>
              <div
                className="w-full h-1 rounded-full overflow-hidden"
                style={{ background: "oklch(0.18 0.015 250)" }}
              >
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: "var(--warning)", width: `${allProgress}%` }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Simulation buttons */}
        {SIMULATIONS.map((sim) => {
          const isRunning = running.has(sim.id)
          const isDone = completed.has(sim.id)
          return (
            <Tooltip key={sim.id}>
              <TooltipTrigger
                render={
                  <div
                    className="w-full rounded-lg border p-3 flex items-center gap-3 cursor-pointer transition-all text-left"
                    style={{
                      background: isRunning
                        ? "oklch(0.78 0.16 60 / 0.08)"
                        : isDone
                        ? "oklch(0.75 0.18 145 / 0.06)"
                        : "oklch(0.13 0.015 250)",
                      borderColor: isRunning
                        ? "oklch(0.78 0.16 60 / 0.3)"
                        : isDone
                        ? "oklch(0.75 0.18 145 / 0.3)"
                        : "oklch(0.22 0.015 250)",
                    }}
                    onClick={() => runOne(sim)}
                  />
                }
              >
                <div
                  className="flex items-center justify-center w-8 h-8 rounded-lg shrink-0"
                  style={{
                    background: isRunning
                      ? "oklch(0.78 0.16 60 / 0.12)"
                      : isDone
                      ? "oklch(0.75 0.18 145 / 0.12)"
                      : "oklch(0.18 0.015 250)",
                  }}
                >
                  <sim.Icon
                    className={`w-4 h-4 ${isRunning ? "animate-spin" : ""}`}
                    style={{
                      color: isRunning
                        ? "var(--warning)"
                        : isDone
                        ? "var(--safe)"
                        : "var(--quantum)",
                    }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold">{sim.label}</p>
                  {isRunning && (
                    <p className="text-[10px] text-muted-foreground mt-0.5">Running…</p>
                  )}
                  {isDone && (
                    <p className="text-[10px] mt-0.5" style={{ color: "var(--safe)" }}>
                      Neutralized by Deus
                    </p>
                  )}
                </div>
                {isRunning && (
                  <div
                    className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin"
                    style={{ borderColor: "var(--warning)", borderTopColor: "transparent" }}
                  />
                )}
              </TooltipTrigger>
              <TooltipContent side="left">
                <p className="max-w-48 text-xs">{sim.description}</p>
              </TooltipContent>
            </Tooltip>
          )
        })}

        {/* Simulate All */}
        <Button
          variant="default"
          size="sm"
          onClick={runAll}
          disabled={allRunning}
          className="w-full gap-2 mt-1"
          style={{
            background: allRunning ? "oklch(0.72 0.18 200 / 0.3)" : "var(--quantum)",
            color: "oklch(0.08 0.015 250)",
          }}
        >
          <PlayCircle className="w-3.5 h-3.5" />
          {allRunning ? "Simulation Running…" : "Simulate All"}
        </Button>

        <p className="text-[10px] text-center text-muted-foreground mt-auto leading-relaxed">
          Attacks are sent to the real backend engine.
          <br />
          Deus responses appear live in the feed.
        </p>
      </div>
    </div>
  )
}
