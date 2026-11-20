import { describe, expect, it } from 'vitest'
import { loginTarget } from './Fyers.tsx'

describe('the Fyers login link', () => {
  it("is followed only to Fyers' own pages over https, or to this site", () => {
    const fyers = 'https://api-t1.fyers.in/api/v3/generate-authcode?client_id=A-100&state=s'
    const site = 'https://polarbearr.app'
    expect(loginTarget(fyers, site)).toBe(fyers)
    expect(loginTarget('/fyers?connected=1', site)).toBe(`${site}/fyers?connected=1`)
    for (const bad of ['http://api-t1.fyers.in/x', 'https://fyers.in.example.com/x', 'https://example.com/fyers.in', 'javascript:alert(1)']) {
      expect(loginTarget(bad, site), bad).toBeUndefined()
    }
  })
})
