// The Morning Edge agent's paper fills (D-99), read only by whoever may read its account: the engine lets the owner,
// and the agent list says who that is, so nobody else asks and is refused.

import { useMemo } from 'react'
import type { Trade } from '../data/contract.ts'
import { istDayStart } from '../data/live.ts'
import { fetchAgentAccounts, fetchAgentDay, fetchAgentDays, fetchAgents, fetchTrades, MAIN_AGENT } from '../data/trading.ts'
import { useRequest } from '../data/useRequest.ts'
import { marksFromFills, type Mark } from './trail.ts'

const DAY_MS = 86_400_000
// A session's fills fit in a few pages; the bound keeps a runaway cursor from looping.
const MAX_PAGES = 20

/** The main agent's paper account, for its owner; undefined for everyone else. */
export function useAgentAccount(): string | undefined {
  const list = useRequest('agents-list', fetchAgents)
  const accounts = useRequest(list.data?.editable ? 'agent-accounts' : undefined, fetchAgentAccounts)
  return accounts.data?.state === 'ready' ? accounts.data.accounts.items.find((a) => a.agentId === MAIN_AGENT)?.accountId : undefined
}

/** The agent's marks on one stock, newest fills the engine keeps for it. */
export function useMarks(account: string | undefined, symbol: string): Mark[] {
  const fills = useRequest(account ? `agent-fills|${account}|${symbol}` : undefined, () => fetchTrades({ account: account!, symbol }))
  return useMemo(() => marksFromFills(fills.data?.items ?? []), [fills.data])
}

async function sessionFills(account: string, session: string): Promise<Trade[]> {
  const from = istDayStart(Date.parse(`${session}T12:00:00+05:30`))
  const fills: Trade[] = []
  let cursor: string | undefined
  for (let page = 0; page < MAX_PAGES; page++) {
    const answer = await fetchTrades({ account, from, to: from + DAY_MS, cursor })
    fills.push(...answer.items)
    if (!answer.next) break
    cursor = answer.next
  }
  return fills
}

/** The agent's latest session: every order it filled, with its journal for the reasons. */
export function useAgentSession(account: string | undefined) {
  const days = useRequest(account ? 'agent-days-main' : undefined, () => fetchAgentDays(MAIN_AGENT))
  const session = days.data?.items.find((d) => d.orders > 0)?.session
  const fills = useRequest(account && session ? `agent-session|${account}|${session}` : undefined, () => sessionFills(account!, session!))
  const journal = useRequest(session ? `agent-day|${session}` : undefined, () => fetchAgentDay(MAIN_AGENT, session!))
  const marks = useMemo(() => marksFromFills(fills.data ?? []), [fills.data])
  return { session, marks, journal: journal.data }
}
