// Symbol names, sectors and tick sizes from `GET /v0/symbols`, fetched once per symbol and
// kept for the session. Lookups made in the same task are sent as one `list=` request.

import { useEffect } from 'react'
import { request } from './api.ts'
import type { Page, SymbolInfo } from './contract.ts'
import { useKey } from './live.ts'
import { KeyedStore } from './store.ts'

export const symbolInfos = new KeyedStore<SymbolInfo>()

/** The engine's cap on one `list=` request. */
const LIST_LIMIT = 100
const asked = new Set<string>()
let queued: string[] = []

function flush(): void {
  const batch = queued
  queued = []
  for (let i = 0; i < batch.length; i += LIST_LIMIT) {
    const part = batch.slice(i, i + LIST_LIMIT)
    request<Page<SymbolInfo>>('GET', `/v0/symbols?list=${part.map(encodeURIComponent).join(',')}`)
      .then((page) => page.items.forEach((info) => symbolInfos.set(info.symbol, info)))
      // A failed lookup may be asked again on the next render that needs it.
      .catch(() => part.forEach((s) => asked.delete(s)))
  }
}

export function ensureSymbols(symbols: readonly string[]): void {
  const fresh = symbols.filter((s) => !asked.has(s))
  if (fresh.length === 0) return
  fresh.forEach((s) => asked.add(s))
  if (queued.length === 0) queueMicrotask(flush)
  queued.push(...fresh)
}

export async function searchSymbols(q: string): Promise<SymbolInfo[]> {
  const page = await request<Page<SymbolInfo>>('GET', `/v0/symbols?q=${encodeURIComponent(q)}`)
  page.items.forEach((info) => {
    asked.add(info.symbol)
    symbolInfos.set(info.symbol, info)
  })
  return page.items
}

export function useSymbolInfo(symbol: string | undefined): SymbolInfo | undefined {
  useEffect(() => {
    if (symbol) ensureSymbols([symbol])
  }, [symbol])
  return useKey(symbolInfos, symbol)
}
