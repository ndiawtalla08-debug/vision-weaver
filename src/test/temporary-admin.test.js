import { describe, it, expect } from 'vitest'
import { parseTemporaryAdminArgs, temporaryAdminSql } from '../../cloudflare/api/scripts/temporary-admin-args.mjs'

describe('accès admin temporaire', () => {
  it('limite la durée à 24 heures', () => {
    expect(() => parseTemporaryAdminArgs(['grant', 'a@b.sn', '25'])).toThrow()
    expect(parseTemporaryAdminArgs(['grant', 'a@b.sn', '24']).hours).toBe(24)
  })
  it('durée par défaut de 2 heures', () => {
    expect(parseTemporaryAdminArgs(['grant', 'A@B.sn']).hours).toBe(2)
  })
  it('refuse les emails dangereux', () => {
    expect(() => parseTemporaryAdminArgs(["grant", "x'@b.sn"])).toThrow()
  })
  it('ne touche jamais un admin permanent', () => {
    expect(temporaryAdminSql({ action: 'grant', email: 'a@b.sn', hours: 2 })).toContain('WHERE user_roles.expires_at IS NOT NULL')
    expect(temporaryAdminSql({ action: 'revoke', email: 'a@b.sn' })).toContain('expires_at IS NOT NULL')
  })
})
