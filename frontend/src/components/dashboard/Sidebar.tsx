"use client"

import { motion } from "framer-motion"
import {
  ShieldCheck,
  LayoutDashboard,
  ArrowLeftRight,
  Users,
  Bot,
  BarChart3,
  Settings,
  ShieldAlert,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/" },
  { icon: ArrowLeftRight, label: "Transactions", href: "/transactions" },
  { icon: Users, label: "Accounts", href: "/accounts" },
  { icon: Bot, label: "Deus AI", href: "/deus" },
  { icon: BarChart3, label: "Analytics", href: "/analytics" },
  { icon: ShieldAlert, label: "Red Team", href: "/redteam" },
  { icon: Settings, label: "Settings", href: "/settings" },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside
      className="flex flex-col h-full shrink-0"
      style={{
        width: 220,
        background: "oklch(0.09 0.015 250)",
        borderRight: "1px solid oklch(0.22 0.015 250)",
      }}
    >
      {/* Logo */}
      <div className="flex flex-col gap-1 px-4 py-5 border-b border-border/50">
        <div className="flex items-center gap-2.5">
          <div
            className="flex items-center justify-center w-8 h-8 rounded-lg"
            style={{ background: "oklch(0.72 0.18 200 / 0.15)" }}
          >
            <ShieldCheck
              className="w-4.5 h-4.5"
              style={{ color: "var(--quantum)" }}
            />
          </div>
          <div>
            <span
              className="text-sm font-bold tracking-widest"
              style={{ color: "var(--quantum)" }}
            >
              DEUS VAULT
            </span>
          </div>
        </div>
        <span
          className="text-[10px] font-medium tracking-widest ml-11"
          style={{ color: "oklch(0.72 0.18 200 / 0.5)" }}
        >
          v2.1.0
        </span>
      </div>

      {/* Nav */}
      <nav className="flex flex-col gap-0.5 px-2 py-3 flex-1">
        <p
          className="text-[9px] font-semibold tracking-widest uppercase px-2 py-2"
          style={{ color: "oklch(0.45 0.015 250)" }}
        >
          Navigation
        </p>
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href
          return (
            <Link key={item.label} href={item.href} className="block">
              <motion.div
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                className="relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-left w-full text-sm transition-colors"
                style={{
                  background: isActive ? "oklch(0.72 0.18 200 / 0.12)" : "transparent",
                  color: isActive ? "var(--quantum)" : "oklch(0.58 0.015 250)",
                  boxShadow: isActive ? "inset 0 0 0 1px oklch(0.72 0.18 200 / 0.2)" : "none",
                }}
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-full"
                    style={{ background: "var(--quantum)" }}
                    transition={{ type: "spring", stiffness: 500, damping: 35 }}
                  />
                )}
                <item.icon className="w-4 h-4 shrink-0" />
                <span className="font-medium">{item.label}</span>
              </motion.div>
            </Link>
          )
        })}
      </nav>

      {/* Bottom badge */}
      <div className="px-4 py-4 border-t border-border/50">
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-lg"
          style={{ background: "oklch(0.75 0.18 145 / 0.08)", border: "1px solid oklch(0.75 0.18 145 / 0.2)" }}
        >
          <span className="relative flex items-center justify-center w-2 h-2">
            <span
              className="absolute inline-flex w-full h-full rounded-full opacity-75 animate-ping"
              style={{ background: "var(--safe)" }}
            />
            <span
              className="relative inline-flex w-2 h-2 rounded-full"
              style={{ background: "var(--safe)" }}
            />
          </span>
          <span
            className="text-[10px] font-semibold tracking-widest uppercase"
            style={{ color: "var(--safe)" }}
          >
            Quantum Secured
          </span>
        </div>
      </div>
    </aside>
  )
}
