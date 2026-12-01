import { describe, expect, it, vi } from 'vitest'

const session = { role: 'user' }
vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => { const c = { inputValidator: () => c, handler: (fn) => fn }; return c },
}))
vi.mock('@/lib/d1-session.server', () => {
  class D1AccessError extends Error { constructor(status, message) { super(message); this.status = status } }
  return {
    D1AccessError, d1Request: async () => ({}),
    requireD1Session: async () => { if (!session.role) throw new D1AccessError(401, 'Connexion requise.'); return { token: 't', user: { role: session.role } } },
  }
})
import { readAdminForecast } from '@/lib/admin.functions'

describe('prévisions financières', () => {
  it('are returned to an administrator', async () => {
    session.role = 'admin'
    const r = await readAdminForecast()
    expect(r.status).toBe(200)
    expect(r.forecast.rows.at(-1)).toEqual(['Revenus totaux', '58,75 M', '223 M', '535 M'])
  })
  it('are refused to an ordinary account (403) and to a visitor (401)', async () => {
    session.role = 'user'
    expect(await readAdminForecast()).toMatchObject({ forecast: null, status: 403 })
    session.role = null
    expect(await readAdminForecast()).toMatchObject({ forecast: null, status: 401 })
  })
})
