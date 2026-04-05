"use client"

import { useState, useCallback } from "react"
import { TransactionFeed } from "./TransactionFeed"
import { DeusLog } from "./DeusLog"
import type { Transaction } from "@/lib/mock-data"

export function FeedLogPair() {
  const [lastTx, setLastTx] = useState<Transaction | undefined>()

  const handleNewTx = useCallback((tx: Transaction) => {
    setLastTx(tx)
  }, [])

  return (
    <div className="grid grid-cols-[60fr_40fr] gap-3 h-full min-h-0">
      <TransactionFeed onNewTransaction={handleNewTx} />
      <DeusLog externalTx={lastTx} />
    </div>
  )
}
