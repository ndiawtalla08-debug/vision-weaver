import { describe, expect, it } from 'vitest'
import { resolveTemporaryPassword } from '../../cloudflare/api/scripts/admin-password.mjs'

describe('Initialisation du mot de passe administrateur', () => {
  it('utilise le mot de passe temporaire choisi sans le modifier', () => {
    const result = resolveTemporaryPassword('Valeur-de-test-93!')
    expect(result).toEqual({ password: 'Valeur-de-test-93!', provided: true })
  })

  it('refuse un mot de passe choisi trop court', () => {
    expect(() => resolveTemporaryPassword('court')).toThrow('entre 8 et 200 caractères')
  })

  it('refuse les espaces invisibles au début ou à la fin', () => {
    expect(() => resolveTemporaryPassword(' mot-de-passe-test ')).toThrow('ne doit pas commencer ni finir')
  })

  it('conserve la génération aléatoire quand aucun choix n’est fourni', () => {
    const first = resolveTemporaryPassword(undefined)
    const second = resolveTemporaryPassword(undefined)
    expect(first.provided).toBe(false)
    expect(first.password.length).toBeGreaterThanOrEqual(24)
    expect(first.password).not.toBe(second.password)
  })
})
