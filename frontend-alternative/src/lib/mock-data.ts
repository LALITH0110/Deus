export type Transaction = {
  id: string
  from: string
  to: string
  amount: number
  currency: 'USD' | 'EUR' | 'BTC' | 'GBP'
  status: 'secured' | 'flagged' | 'frozen' | 'rolled_back'
  encType: 'quantum' | 'classical'
  timestamp: Date
  anomalyScore: number
  txHash: string
  encCiphertext?: string
  encSharedSecretPreview?: string
  encVerified?: boolean
}

export type DeusEvent = {
  id: string
  type: 'detection' | 'freeze' | 'rollback' | 'recovery'
  accountId: string
  message: string
  timestamp: Date
  severity: 'critical' | 'warning' | 'info'
}

const ACCOUNT_NAMES = [
  'Meridian Capital',
  'Apex Trading LLC',
  'Vantage Clearing',
  'Nexus Institutional',
  'Ironclad Asset Mgmt',
  'Crestview Holdings',
  'Solaris Ventures',
  'Pinnacle Securities',
  'Harrington Private',
  'Orion Fund Partners',
]

const CURRENCIES: Transaction['currency'][] = ['USD', 'EUR', 'BTC', 'GBP']

function randomHex(len: number): string {
  return Array.from({ length: len }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join('')
}

function randomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

let txCounter = 1000

export function generateTransaction(): Transaction {
  const id = `TX-${(++txCounter).toString().padStart(6, '0')}`
  const names = [...ACCOUNT_NAMES]
  const fromIdx = Math.floor(Math.random() * names.length)
  let toIdx = Math.floor(Math.random() * names.length)
  while (toIdx === fromIdx) toIdx = Math.floor(Math.random() * names.length)

  const currency = randomItem(CURRENCIES)
  const baseAmount =
    currency === 'BTC'
      ? parseFloat((Math.random() * 4.5 + 0.01).toFixed(4))
      : Math.floor(Math.random() * 450_000 + 500)

  const anomalyScore = parseFloat((Math.random()).toFixed(3))

  let status: Transaction['status'] = 'secured'
  if (anomalyScore > 0.85) status = 'frozen'
  else if (anomalyScore > 0.65) status = 'flagged'
  else if (anomalyScore > 0.55 && Math.random() < 0.15) status = 'rolled_back'

  const encType: Transaction['encType'] = Math.random() > 0.07 ? 'quantum' : 'classical'

  return {
    id,
    from: names[fromIdx],
    to: names[toIdx],
    amount: baseAmount,
    currency,
    status,
    encType,
    timestamp: new Date(),
    anomalyScore,
    txHash: `0x${randomHex(64)}`,
  }
}

export function generateDeusEvent(tx: Transaction): DeusEvent {
  const id = `EVT-${randomHex(8)}`

  if (tx.status === 'frozen') {
    return {
      id,
      type: 'freeze',
      accountId: tx.from,
      message: `Anomalous velocity pattern detected — account frozen pending review. Score: ${tx.anomalyScore}`,
      timestamp: new Date(),
      severity: 'critical',
    }
  }

  if (tx.status === 'rolled_back') {
    return {
      id,
      type: 'rollback',
      accountId: tx.from,
      message: `Transaction ${tx.id} rolled back. Duplicate signature vector identified.`,
      timestamp: new Date(),
      severity: 'warning',
    }
  }

  if (tx.status === 'flagged') {
    return {
      id,
      type: 'detection',
      accountId: tx.from,
      message: `Behavioral anomaly flagged on ${tx.currency} transfer of ${tx.amount.toLocaleString()}. Under monitoring.`,
      timestamp: new Date(),
      severity: 'warning',
    }
  }

  return {
    id,
    type: 'recovery',
    accountId: tx.to,
    message: `Transaction ${tx.id} verified and settled. Quantum signature validated.`,
    timestamp: new Date(),
    severity: 'info',
  }
}

export const MOCK_ACCOUNTS = [
  {
    id: 'ACC-001',
    name: 'Meridian Capital',
    balance: 4_820_341.5,
    status: 'active' as const,
    transactions: 3842,
  },
  {
    id: 'ACC-002',
    name: 'Apex Trading LLC',
    balance: 1_203_750.0,
    status: 'monitoring' as const,
    transactions: 9127,
  },
  {
    id: 'ACC-003',
    name: 'Vantage Clearing',
    balance: 287_620.88,
    status: 'frozen' as const,
    transactions: 541,
  },
  {
    id: 'ACC-004',
    name: 'Nexus Institutional',
    balance: 12_490_000.0,
    status: 'active' as const,
    transactions: 18_304,
  },
]
