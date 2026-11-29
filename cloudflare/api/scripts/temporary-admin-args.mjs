// Validation des arguments de l'accès admin temporaire (aucun mot de passe n'est manipulé).
export const MAX_HOURS = 24
const EMAIL = /^[^\s@'"]+@[^\s@'"]+\.[^\s@'"]+$/

export function parseTemporaryAdminArgs(argv) {
  const [action, email, hoursRaw] = argv
  if (action !== 'grant' && action !== 'revoke') throw new Error('Action attendue : grant ou revoke.')
  const normalized = String(email ?? '').trim().toLowerCase()
  if (!EMAIL.test(normalized)) throw new Error('Adresse email invalide.')
  if (action === 'revoke') return { action, email: normalized }
  const hours = hoursRaw === undefined ? 2 : Number(hoursRaw)
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) throw new Error(`Durée entre 1 et ${MAX_HOURS} heures.`)
  return { action, email: normalized, hours }
}

export function temporaryAdminSql({ action, email, hours }) {
  if (action === 'revoke')
    return `DELETE FROM user_roles WHERE role = 'admin' AND expires_at IS NOT NULL AND user_id = (SELECT id FROM users WHERE email = '${email}') RETURNING user_id;`
  // Ne remplace jamais un rôle admin permanent ; ne crée aucun compte.
  return `INSERT INTO user_roles (id, user_id, role, expires_at) SELECT id || '-admin', id, 'admin', datetime('now', '+${hours} hours') FROM users WHERE email = '${email}' AND status = 'active' ON CONFLICT(user_id, role) DO UPDATE SET expires_at = excluded.expires_at WHERE user_roles.expires_at IS NOT NULL RETURNING user_id, expires_at;`
}
