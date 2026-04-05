"use client"

import { useState } from "react"
import { Save, ShieldCheck, Bot, Bell, Info } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { Sidebar } from "@/components/dashboard/Sidebar"
import { LiveClock } from "@/components/dashboard/LiveClock"

function Toggle({ enabled, onToggle }: { enabled: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className="relative inline-flex items-center h-5 w-9 rounded-full transition-colors duration-200 shrink-0"
      style={{
        background: enabled ? "var(--quantum)" : "oklch(0.22 0.015 250)",
      }}
    >
      <span
        className="inline-block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform duration-200"
        style={{ transform: enabled ? "translateX(18px)" : "translateX(2px)" }}
      />
    </button>
  )
}

function SectionHeader({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
  return (
    <div className="flex items-center gap-2.5 mb-4">
      <div
        className="flex items-center justify-center w-7 h-7 rounded-lg"
        style={{ background: "oklch(0.72 0.18 200 / 0.12)" }}
      >
        <Icon className="w-3.5 h-3.5" style={{ color: "var(--quantum)" }} />
      </div>
      <h2 className="text-sm font-semibold">{title}</h2>
    </div>
  )
}

function SaveButton() {
  const [saved, setSaved] = useState(false)
  function handleSave() {
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }
  return (
    <button
      onClick={handleSave}
      className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all mt-4"
      style={{
        background: saved ? "oklch(0.75 0.18 145 / 0.15)" : "oklch(0.72 0.18 200 / 0.15)",
        color: saved ? "var(--safe)" : "var(--quantum)",
        border: saved ? "1px solid oklch(0.75 0.18 145 / 0.3)" : "1px solid oklch(0.72 0.18 200 / 0.3)",
      }}
    >
      <Save className="w-3.5 h-3.5" />
      {saved ? "Saved" : "Save Changes"}
    </button>
  )
}

export default function SettingsPage() {
  // Quantum Encryption toggles
  const [autoRotate, setAutoRotate] = useState(true)
  const [qrng, setQrng] = useState(true)
  const [rsaFallback, setRsaFallback] = useState(false)

  // Deus AI Rules
  const [velocityThreshold, setVelocityThreshold] = useState(10)
  const [largeTransferLimit, setLargeTransferLimit] = useState(250000)
  const [anomalyTrigger, setAnomalyTrigger] = useState(0.65)

  // Alerts
  const [emailAlerts, setEmailAlerts] = useState(true)
  const [discordWebhook, setDiscordWebhook] = useState(false)
  const [smsAlerts, setSmsAlerts] = useState(false)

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
            <h1 className="text-base font-bold tracking-tight">Settings</h1>
            <p className="text-xs text-muted-foreground">System configuration and security preferences</p>
          </div>
          <div className="flex items-center gap-3">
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

        <main className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 max-w-3xl">
          {/* Section 1: Quantum Encryption */}
          <div
            className="rounded-xl p-5"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <SectionHeader icon={ShieldCheck} title="Quantum Encryption" />
            <div className="flex flex-col gap-4">
              {[
                { label: "Auto-rotate Kyber keys", desc: "Rotate CRYSTALS-Kyber-1024 keys every 24h", value: autoRotate, onToggle: () => setAutoRotate((v) => !v) },
                { label: "QRNG entropy source", desc: "Use quantum random number generator for key material", value: qrng, onToggle: () => setQrng((v) => !v) },
                { label: "Legacy RSA fallback", desc: "Allow classical RSA-4096 for incompatible endpoints", value: rsaFallback, onToggle: () => setRsaFallback((v) => !v) },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                  <Toggle enabled={item.value} onToggle={item.onToggle} />
                </div>
              ))}
            </div>
            <Separator className="my-4" style={{ background: "oklch(0.22 0.015 250)" }} />
            <SaveButton />
          </div>

          {/* Section 2: Deus AI Rules */}
          <div
            className="rounded-xl p-5"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <SectionHeader icon={Bot} title="Deus AI Rules" />
            <div className="flex flex-col gap-5">
              {/* Velocity threshold */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <p className="text-sm font-medium">Velocity Threshold</p>
                    <p className="text-xs text-muted-foreground">Auto-freeze trigger (tx per minute)</p>
                  </div>
                  <span
                    className="text-sm font-bold tabular-nums px-2 py-0.5 rounded"
                    style={{ color: "var(--quantum)", background: "oklch(0.72 0.18 200 / 0.1)" }}
                  >
                    {velocityThreshold} tx/min
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={50}
                  value={velocityThreshold}
                  onChange={(e) => setVelocityThreshold(Number(e.target.value))}
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                  style={{ accentColor: "var(--quantum)" }}
                />
                <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                  <span>1</span>
                  <span>50</span>
                </div>
              </div>

              {/* Large transfer limit */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <p className="text-sm font-medium">Large Transfer Limit</p>
                    <p className="text-xs text-muted-foreground">Flag transfers above this amount</p>
                  </div>
                  <span
                    className="text-sm font-bold tabular-nums px-2 py-0.5 rounded"
                    style={{ color: "var(--warning)", background: "oklch(0.78 0.16 60 / 0.1)" }}
                  >
                    ${largeTransferLimit.toLocaleString()}
                  </span>
                </div>
                <input
                  type="range"
                  min={10000}
                  max={1000000}
                  step={10000}
                  value={largeTransferLimit}
                  onChange={(e) => setLargeTransferLimit(Number(e.target.value))}
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                  style={{ accentColor: "var(--warning)" }}
                />
                <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                  <span>$10k</span>
                  <span>$1M</span>
                </div>
              </div>

              {/* Anomaly score trigger */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <p className="text-sm font-medium">Anomaly Score Trigger</p>
                    <p className="text-xs text-muted-foreground">Score above which Deus intervenes</p>
                  </div>
                  <span
                    className="text-sm font-bold tabular-nums px-2 py-0.5 rounded"
                    style={{ color: "var(--danger)", background: "oklch(0.65 0.22 25 / 0.1)" }}
                  >
                    {anomalyTrigger.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.99}
                  step={0.01}
                  value={anomalyTrigger}
                  onChange={(e) => setAnomalyTrigger(Number(e.target.value))}
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
                  style={{ accentColor: "var(--danger)" }}
                />
                <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                  <span>0.10 (aggressive)</span>
                  <span>0.99 (permissive)</span>
                </div>
              </div>
            </div>
            <Separator className="my-4" style={{ background: "oklch(0.22 0.015 250)" }} />
            <SaveButton />
          </div>

          {/* Section 3: Alerts */}
          <div
            className="rounded-xl p-5"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <SectionHeader icon={Bell} title="Alerts & Notifications" />
            <div className="flex flex-col gap-4">
              {[
                { label: "Email alerts", desc: "Send critical events to admin email", value: emailAlerts, onToggle: () => setEmailAlerts((v) => !v) },
                { label: "Discord webhook", desc: "Post alerts to a Discord channel", value: discordWebhook, onToggle: () => setDiscordWebhook((v) => !v) },
                { label: "SMS notifications", desc: "Text alerts for critical severity events", value: smsAlerts, onToggle: () => setSmsAlerts((v) => !v) },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.desc}</p>
                  </div>
                  <Toggle enabled={item.value} onToggle={item.onToggle} />
                </div>
              ))}
            </div>
            <Separator className="my-4" style={{ background: "oklch(0.22 0.015 250)" }} />
            <SaveButton />
          </div>

          {/* Section 4: System info */}
          <div
            className="rounded-xl p-5"
            style={{ background: "var(--card)", border: "1px solid oklch(0.22 0.015 250)" }}
          >
            <SectionHeader icon={Info} title="System" />
            <div className="flex flex-col gap-3">
              {[
                { label: "Version", value: "v2.1.0" },
                { label: "Encryption Algorithm", value: "CRYSTALS-Kyber-1024" },
                { label: "Signature Scheme", value: "CRYSTALS-Dilithium-3" },
                { label: "Compliance", value: "SOC2 Type II, PCI-DSS Level 1" },
                { label: "Last Key Rotation", value: "2026-04-01 03:00:00 UTC" },
                { label: "Uptime", value: "99.997%" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg"
                  style={{ background: "oklch(0.11 0.015 250)" }}
                >
                  <span className="text-xs text-muted-foreground">{item.label}</span>
                  <span className="text-xs font-mono font-medium" style={{ color: "var(--foreground)" }}>
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
