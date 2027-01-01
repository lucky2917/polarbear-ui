// The agents' live numbers, shared by this page's table and the AI Trader's cards (UI-SPEC 7.13).

import { useEffect } from 'react'
import type { AgentAccount, Point } from '../data/contract.ts'
import { useKey } from '../data/live.ts'
import { KeyedStore } from '../data/store.ts'
import type { AgentAccountsResult } from '../data/trading.ts'
import { sparkPoints } from '../portfolio/curve.ts'
import { addSample } from './describe.ts'
import styles from './board.module.css'

const SPARK = { width: 144, height: 24 }

// Collected while the app is open, so a sparkline keeps its morning when the page is left and opened again.
const samples = new KeyedStore<Point[]>()

/** The board's live numbers by agent, the engine's time for them, or a quiet line saying why there are none. */
export type Board = { items?: AgentAccount[]; asOfT?: number; note?: string }

const BOARD_NOTES = {
  missing: 'Live numbers are not available yet.',
  locked: 'Live AI trading is part of Pro.',
  failed: 'Could not load the live numbers. Trying again in 15 s.',
} as const

export function boardOf(result: AgentAccountsResult | undefined): Board {
  if (result === undefined) return {}
  if (result.state === 'ready') return { items: result.accounts.items, asOfT: result.accounts.asOfT }
  return { note: BOARD_NOTES[result.state] }
}

/** Adds each new answer to the agents' sparklines. */
export function useSamples(board: Board) {
  useEffect(() => {
    if (board.asOfT === undefined) return
    for (const a of board.items ?? []) {
      const before = samples.get(a.agentId) ?? []
      const after = addSample(before, board.asOfT, a.dayPnl)
      if (after !== before) samples.set(a.agentId, after)
    }
  }, [board])
}

export function Sparkline({ agentId }: { agentId: string }) {
  const values = (useKey(samples, agentId) ?? []).map((p) => p.value)
  const line = sparkPoints(values, SPARK.width, SPARK.height)
  return (
    <svg
      className={styles.spark}
      viewBox={`0 0 ${SPARK.width} ${SPARK.height}`}
      preserveAspectRatio="none"
      data-sign={Math.sign(values.at(-1) ?? 0)}
      role="img"
      aria-label="Day P&L since this page opened"
    >
      {line && <polyline points={line} vectorEffect="non-scaling-stroke" />}
    </svg>
  )
}
