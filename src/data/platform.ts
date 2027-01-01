// Plans and credits, the onboarding profile and the public charges calculator (UI-SPEC revision J).

import { ApiError, request } from './api.ts'
import type { AdminAccess, AdminAnalytics, AdminCreditsRequest, AdminPlanRequest, AdminUserDetail, Billing, LiveBrokerId, LiveStatus, LiveStop, LiveTestOrder, ChargesQuote, EmailPrefs, Feature, MeProfile, Memory, PhoneCodeSent, PhoneVerified, PublicPlans, DeskBacktest, DeskCall, DeskCallRequest, DeskContracts, SharedLogin, SharedLoginRequest } from './contract.ts'
import { useValue } from './live.ts'
import { ValueStore } from './store.ts'

export type ChargesQuery = { buy: number; sell: number; qty: number; product: 'intraday' | 'delivery' }

export const fetchCharges = ({ buy, sell, qty, product }: ChargesQuery) =>
  request<ChargesQuote>('GET', `/v0/public/charges?${new URLSearchParams({ buy: String(buy), sell: String(sell), qty: String(qty), product })}`)

export const fetchPublicPlans = () => request<PublicPlans>('GET', '/v0/public/plans')

export const fetchProfile = () => request<MeProfile>('GET', '/v0/me/profile')
export const saveProfile = (body: MeProfile) => request<MeProfile>('PUT', '/v0/me/profile', body)

export const fetchBilling = () => request<Billing>('GET', '/v0/billing')

/**
 * The wallet as last read; undefined while loading or after a failure, so an old balance never passes for the current one,
 * and null when the engine has no credits at all.
 */
export const billing = new ValueStore<Billing | null | undefined>(undefined)
/** Whether the last read failed, so a screen can tell loading from an error. */
export const billingFailed = new ValueStore(false)

/** Reads the wallet again, after sign-in and after anything that may have spent credits. */
export async function refreshBilling(): Promise<void> {
  try {
    billing.set(await fetchBilling())
    billingFailed.set(false)
  } catch (error) {
    billing.set(error instanceof ApiError && error.status === 404 ? null : undefined)
    billingFailed.set(true)
  }
}

/**
 * Whether the plan has a feature, so a screen never asks the engine for what it would refuse: true on an engine without
 * credits or when the wallet could not be read (the engine then says), undefined while it loads.
 */
export function useFeature(feature: Feature): boolean | undefined {
  const wallet = useValue(billing)
  const failed = useValue(billingFailed)
  if (wallet === null || (wallet === undefined && failed)) return true
  return wallet?.features.includes(feature)
}

/** Contract section 10: the free credits wait for a phone verified by a code; one claim per number. */
export const claimPhone = (phone: string) => request<PhoneCodeSent>('POST', '/v0/me/phone', { phone })
export const verifyPhone = (code: string) => request<PhoneVerified>('POST', '/v0/me/phone/verify', { code })

export const fetchMemory = () => request<Memory>('GET', '/v0/me/memory')
export const clearHistory = () => request<void>('DELETE', '/v0/me/memory')

export const fetchEmailPrefs = () => request<EmailPrefs>('GET', '/v0/me/email-prefs')

export const fetchAccess = () => request<AdminAccess>('GET', '/v0/admin/access')
export const fetchSharedLogin = () => request<SharedLogin>('GET', '/v0/admin/shared-login')
export const saveSharedLogin = (body: SharedLoginRequest) => request<SharedLogin>('PUT', '/v0/admin/shared-login', body)
export const removeSharedLogin = () => request<void>('DELETE', '/v0/admin/shared-login')
export const fetchAnalytics = () => request<AdminAnalytics>('GET', '/v0/admin/analytics')
export const fetchAnalyticsUser = (id: string) => request<AdminUserDetail>('GET', `/v0/admin/analytics/users/${encodeURIComponent(id)}`)
export const setUserPlan = (id: string, body: AdminPlanRequest) =>
  request<AdminUserDetail>('POST', `/v0/admin/users/${encodeURIComponent(id)}/plan`, body)
export const addUserCredits = (id: string, body: AdminCreditsRequest) =>
  request<AdminUserDetail>('POST', `/v0/admin/users/${encodeURIComponent(id)}/credits`, body)
export const fetchLive = () => request<LiveStatus>('GET', '/v0/admin/live')
export const connectBroker = (broker: LiveBrokerId) => request<{ url: string }>('POST', `/v0/admin/live/connect?broker=${broker}`, {})
export const sendLiveTestOrder = (broker: LiveBrokerId) => request<LiveTestOrder>('POST', `/v0/admin/live/test-order?broker=${broker}`, {})
export const stopLive = (broker: LiveBrokerId) => request<LiveStop>('POST', `/v0/admin/live/stop?broker=${broker}`, {})
export const saveEmailPrefs = (body: EmailPrefs) => request<EmailPrefs>('PUT', '/v0/me/email-prefs', body)

export const deskContracts = (expiry?: string) => request<DeskContracts>('POST', '/v0/desk/contracts', expiry ? { expiry } : {})
export const deskAnalyse = (call: DeskCallRequest) => request<DeskCall>('POST', '/v0/desk/analyse', call)
export const deskBacktest = (sessions: number, stopPct: number) => request<DeskBacktest>('POST', '/v0/desk/backtest', { sessions, stopPct })
