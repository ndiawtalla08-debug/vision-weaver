import { randomBytes } from 'node:crypto'

export function resolveTemporaryPassword(value = process.env.ADMIN_TEMPORARY_PASSWORD) {
  if (value === undefined) {
    return { password: randomBytes(18).toString('base64url'), provided: false }
  }
  if (value.length < 8 || value.length > 200) {
    throw new Error('Le mot de passe temporaire doit contenir entre 8 et 200 caractères.')
  }
  if (value.trim() !== value) {
    throw new Error('Le mot de passe temporaire ne doit pas commencer ni finir par une espace.')
  }
  return { password: value, provided: true }
}
