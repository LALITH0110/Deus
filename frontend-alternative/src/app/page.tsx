import { Sidebar } from "@/components/dashboard/Sidebar"
import { StatsBar } from "@/components/dashboard/StatsBar"
import { QuantumKeyDisplay } from "@/components/dashboard/QuantumKeyDisplay"
import { TxChart } from "@/components/dashboard/TxChart"
import { FeedLogPair } from "@/components/dashboard/FeedLogPair"
import { AccountStatus } from "@/components/dashboard/AccountStatus"
import { AttackSimulator } from "@/components/dashboard/AttackSimulator"
import { LiveClock } from "@/components/dashboard/LiveClock"
import Link from "next/link"
import { ShieldCheck, Terminal } from "lucide-react"

export default function Home() {
  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header bar */}
        <header
          className="shrink-0 flex items-center justify-between px-6 py-3"
          style={{
            background: "oklch(0.09 0.015 250)",
            borderBottom: "1px solid oklch(0.22 0.015 250)",
          }}
        >
          <div>
            <h1 className="text-base font-bold tracking-tight">
              Security Operations Center
            </h1>
            <p className="text-xs text-muted-foreground">
              ScarletHacks 2025 — Finance Track
            </p>
          </div>
          <div className="flex items-center gap-3">
            {/* Quick-access links to new views */}
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity hover:opacity-80"
              style={{
                background: "oklch(0.75 0.18 145 / 0.1)",
                border: "1px solid oklch(0.75 0.18 145 / 0.3)",
                color: "oklch(0.75 0.18 145)",
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Executive View
            </Link>
            <Link
              href="/command-center"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity hover:opacity-80"
              style={{
                background: "oklch(0.65 0.22 25 / 0.1)",
                border: "1px solid oklch(0.65 0.22 25 / 0.3)",
                color: "oklch(0.65 0.22 25)",
              }}
            >
              <Terminal className="w-3.5 h-3.5" />
              Command Center
            </Link>
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
              style={{
                background: "oklch(0.72 0.18 200 / 0.07)",
                border: "1px solid oklch(0.72 0.18 200 / 0.15)",
              }}
            >
              <span className="text-[10px] text-muted-foreground uppercase tracking-widest">
                System Time
              </span>
              <LiveClock />
            </div>
          </div>
        </header>

        {/* Dashboard grid */}
        <main className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {/* Row 1 — Stats */}
          <div className="shrink-0">
            <StatsBar />
          </div>

          {/* Row 2 — Key + Chart */}
          <div
            className="grid grid-cols-2 gap-3 shrink-0 overflow-hidden"
            style={{ height: 280 }}
          >
            <QuantumKeyDisplay />
            <TxChart />
          </div>

          {/* Row 3 — Feed + Log */}
          <div className="shrink-0 overflow-hidden" style={{ height: 380 }}>
            <FeedLogPair />
          </div>

          {/* Row 4 — Accounts + Simulator */}
          <div
            className="grid grid-cols-[60fr_40fr] gap-3 shrink-0 overflow-hidden"
            style={{ height: 340 }}
          >
            <AccountStatus />
            <AttackSimulator />
          </div>
        </main>
      </div>
    </div>
  )
}
