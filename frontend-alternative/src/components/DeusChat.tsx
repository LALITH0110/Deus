"use client"

import { useState, useRef, useEffect } from "react"
import { X, Send, Bot, Minimize2 } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"

type Message = { role: "user" | "assistant"; content: string }

const BACKEND = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"

const SUGGESTIONS = [
  "What is Kyber-1024?",
  "Why was the account frozen?",
  "What does DEFCON 2 mean?",
  "Explain Shor's Algorithm attack",
]

export function DeusChat() {
  const [open, setOpen]       = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Deus AI online. Ask me anything about what you're seeing in the war room — attacks, encryption, DEFCON levels, or how the system responds." },
  ])
  const [input, setInput]     = useState("")
  const [loading, setLoading] = useState(false)
  const bottomRef             = useRef<HTMLDivElement>(null)
  const inputRef              = useRef<HTMLInputElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, loading])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 150)
  }, [open])

  async function send(text?: string) {
    const content = (text ?? input).trim()
    if (!content || loading) return
    setInput("")

    const newMessages: Message[] = [...messages, { role: "user", content }]
    setMessages(newMessages)
    setLoading(true)

    try {
      const res = await fetch(`${BACKEND}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages }),
      })
      const data = await res.json()
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: data.reply ?? data.error ?? "No response." },
      ])
    } catch {
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: "Connection error — is the backend running?" },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {/* ── Chat window ── */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 16 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-20 right-5 z-50 flex flex-col rounded-xl overflow-hidden"
            style={{
              width: 340,
              height: 440,
              background: "#0D1825",
              border: "1px solid #1A2E45",
              boxShadow: "0 8px 32px rgba(0,0,0,0.6)",
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-4 py-2.5 shrink-0"
              style={{ background: "#0A1520", borderBottom: "1px solid #1A2E45" }}
            >
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full flex items-center justify-center"
                  style={{ background: "#0D2A1F", border: "1px solid #00FF88" }}>
                  <Bot className="w-3.5 h-3.5" style={{ color: "#00FF88" }} />
                </div>
                <div>
                  <p className="text-xs font-bold tracking-wide" style={{ color: "#00FF88" }}>Deus AI</p>
                  <p className="text-[9px]" style={{ color: "#4A6880" }}>Security Copilot · gpt-4o-mini</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} className="p-1 rounded hover:opacity-70 transition-opacity">
                <Minimize2 className="w-3.5 h-3.5" style={{ color: "#4A6880" }} />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-3 py-3 flex flex-col gap-2.5" style={{ minHeight: 0 }}>
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className="rounded-lg px-3 py-2 text-[11px] leading-relaxed"
                    style={{
                      maxWidth: "88%",
                      background: m.role === "user" ? "oklch(0.72 0.18 200 / 0.15)" : "#111D2B",
                      border: m.role === "user" ? "1px solid oklch(0.72 0.18 200 / 0.3)" : "1px solid #1A2E45",
                      color: m.role === "user" ? "#C8D8E8" : "#A8C8D8",
                      fontFamily: "var(--font-geist-mono, monospace)",
                    }}
                  >
                    {m.content}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-lg px-3 py-2" style={{ background: "#111D2B", border: "1px solid #1A2E45" }}>
                    <div className="flex gap-1 items-center h-4">
                      {[0, 1, 2].map(i => (
                        <span key={i} className="w-1.5 h-1.5 rounded-full animate-pulse"
                          style={{ background: "#00FF88", animationDelay: `${i * 0.15}s` }} />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Suggestions — only when only the initial message is present */}
              {messages.length === 1 && !loading && (
                <div className="flex flex-col gap-1.5 mt-1">
                  {SUGGESTIONS.map(s => (
                    <button key={s} onClick={() => send(s)}
                      className="text-left rounded px-2.5 py-1.5 text-[10px] transition-opacity hover:opacity-80"
                      style={{ background: "#080F1A", border: "1px solid #1A2E45", color: "#4A8096", fontFamily: "monospace" }}>
                      {s}
                    </button>
                  ))}
                </div>
              )}

              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="shrink-0 px-3 py-2.5" style={{ borderTop: "1px solid #1A2E45", background: "#0A1520" }}>
              <div className="flex gap-2 items-center">
                <input
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && !e.shiftKey && send()}
                  placeholder="Ask about the war room..."
                  className="flex-1 rounded px-3 py-1.5 text-[11px] outline-none"
                  style={{
                    background: "#111D2B",
                    border: "1px solid #1A2E45",
                    color: "#C8D8E8",
                    fontFamily: "monospace",
                  }}
                />
                <button
                  onClick={() => send()}
                  disabled={!input.trim() || loading}
                  className="w-7 h-7 rounded flex items-center justify-center transition-opacity disabled:opacity-30"
                  style={{ background: "#0D2A1F", border: "1px solid #00FF88" }}
                >
                  <Send className="w-3 h-3" style={{ color: "#00FF88" }} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Floating trigger button ── */}
      <button
        onClick={() => setOpen(v => !v)}
        className="fixed bottom-5 right-5 z-50 w-12 h-12 rounded-full flex items-center justify-center transition-all hover:scale-105"
        style={{
          background: open ? "#0D2A1F" : "#080F1A",
          border: `2px solid ${open ? "#00FF88" : "#1A2E45"}`,
          boxShadow: open ? "0 0 20px rgba(0,255,136,0.25)" : "0 4px 16px rgba(0,0,0,0.5)",
        }}
      >
        {open
          ? <X className="w-5 h-5" style={{ color: "#00FF88" }} />
          : <Bot className="w-5 h-5" style={{ color: "#00FF88" }} />
        }
        {/* Pulse ring when closed */}
        {!open && (
          <span className="absolute w-12 h-12 rounded-full animate-ping opacity-20"
            style={{ background: "#00FF88" }} />
        )}
      </button>
    </>
  )
}
