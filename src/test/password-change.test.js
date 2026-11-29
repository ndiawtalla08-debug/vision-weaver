import { describe, expect, it } from 'vitest'
import { hashPassword } from '../../cloudflare/api/src/lib'
import { routes } from '../../cloudflare/api/src/modules'
import { passwordChangeSchema, sessionUserSchema } from '@/lib/d1-auth-schema'

async function setup({
  body = { current_password: 'old-password', new_password: 'new-password' },
  user = { id: 'admin-1', email: 'admin@example.org', role: 'admin', must_change_password: true },
  missingAccount = false,
} = {}) {
  const current = await hashPassword('old-password')
  const statements = []
  const batches = []
  const db = {
    prepare(sql) {
      const statement = {
        sql,
        values: [],
        bind(...values) {
          this.values = values
          return this
        },
        async first() {
          if (sql.includes('SELECT password_hash, password_salt FROM users')) {
            return missingAccount
              ? null
              : { password_hash: current.hash, password_salt: current.salt }
          }
          return null
        },
      }
      statements.push(statement)
      return statement
    },
    async batch(items) {
      batches.push(items)
      return []
    },
  }
  const req = new Request('https://example.org/auth/change-password', {
    method: 'POST',
    headers: { authorization: 'Bearer current-session-token' },
    body: JSON.stringify(body),
  })
  const route = routes.find(item => item[0] === 'POST' && item[1] === '/auth/change-password')
  if (!route) throw new Error('Password change route missing')
  return {
    statements,
    batches,
    current,
    run: () => route[2]({ req, env: { DB: db }, url: new URL(req.url), params: {}, user }),
  }
}

describe('Changement de mot de passe D1', () => {
  it('refuse un nouveau mot de passe de moins de huit caractères', () => {
    expect(passwordChangeSchema.safeParse({ current_password: 'old-password', new_password: 'court' }).success).toBe(false)
  })

  it('refuse un nouveau mot de passe identique à l’ancien', () => {
    expect(passwordChangeSchema.safeParse({ current_password: 'old-password', new_password: 'old-password' }).success).toBe(false)
  })

  it('conserve les anciennes sessions existantes sans demander un changement', () => {
    expect(sessionUserSchema.parse({ id: 'u1', email: 'u@example.org', role: 'user' }).must_change_password).toBe(false)
  })

  it('exige une session pour changer le mot de passe', async () => {
    const test = await setup({ user: null })
    await expect(test.run()).rejects.toMatchObject({ status: 401 })
    expect(test.batches).toHaveLength(0)
  })

  it('refuse l’ancien mot de passe incorrect sans rien modifier', async () => {
    const test = await setup({ body: { current_password: 'wrong-password', new_password: 'new-password' } })
    await expect(test.run()).rejects.toMatchObject({ status: 401 })
    expect(test.batches).toHaveLength(0)
  })

  it('refuse de modifier un compte introuvable', async () => {
    const test = await setup({ missingAccount: true })
    await expect(test.run()).rejects.toMatchObject({ status: 404 })
    expect(test.batches).toHaveLength(0)
  })

  it('hache le nouveau mot de passe et désactive le changement obligatoire', async () => {
    const test = await setup()
    const response = await test.run()
    expect((await response.json()).must_change_password).toBe(false)
    const writes = test.batches[0]
    const update = writes.find(item => item.sql.includes('UPDATE users SET password_hash'))
    expect(update.values[0]).not.toBe('new-password')
    expect(update.values[0]).not.toBe(test.current.hash)
    expect(update.values[1]).not.toBe(test.current.salt)
    expect(update.values[2]).toBe('admin-1')
    expect(update.sql).toContain('must_change_password = 0')
  })

  it('révoque les autres sessions tout en conservant la session courante hachée', async () => {
    const test = await setup()
    await test.run()
    const deletion = test.batches[0].find(item => item.sql.includes('DELETE FROM sessions'))
    expect(deletion.sql).toContain('id <> ?')
    expect(deletion.values[0]).toBe('admin-1')
    expect(deletion.values[1]).not.toBe('current-session-token')
    expect(deletion.values[1]).toHaveLength(44)
  })
})
