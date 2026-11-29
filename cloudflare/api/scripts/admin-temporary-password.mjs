import { spawn } from 'node:child_process'
import { pbkdf2 as pbkdf2Callback, randomBytes } from 'node:crypto'
import { promisify } from 'node:util'
import { resolveTemporaryPassword } from './admin-password.mjs'

const pbkdf2 = promisify(pbkdf2Callback)
const email = 'admin@toutsuiteannonces.com'
const { password, provided } = resolveTemporaryPassword()
const salt = randomBytes(16)
const hash = await pbkdf2(password, salt, 100_000, 32, 'sha256')

// Aucun compte n'est créé : seule la ligne existante de l'administrateur validé est ciblée.
const sql = `DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = '${email}'); UPDATE users SET password_hash = '${hash.toString('base64')}', password_salt = '${salt.toString('base64')}', must_change_password = 1, updated_at = datetime('now') WHERE email = '${email}' RETURNING id;`

function runWrangler() {
  return new Promise((resolve, reject) => {
    const executable = process.platform === 'win32' ? 'npx.cmd' : 'npx'
    const child = spawn(executable, [
      'wrangler', 'd1', 'execute', 'toutsuite-annonces-db', '--remote',
      '--command', sql, '--json',
    ], { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', chunk => { stdout += chunk })
    child.stderr.on('data', chunk => { stderr += chunk })
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) resolve(stdout)
      else reject(new Error(`La mise à jour a échoué (code ${code}). ${stderr.trim()}`))
    })
  })
}

function containsReturnedUser(value) {
  if (Array.isArray(value)) return value.some(containsReturnedUser)
  if (!value || typeof value !== 'object') return false
  if (Array.isArray(value.results) && value.results.some(row => row && typeof row.id === 'string')) return true
  return Object.values(value).some(containsReturnedUser)
}

const output = await runWrangler()
let payload
try {
  payload = JSON.parse(output)
} catch {
  throw new Error('Réponse illisible de Wrangler. Le mot de passe temporaire ne sera pas affiché.')
}
if (!containsReturnedUser(payload)) {
  throw new Error(`Compte ${email} introuvable : aucun compte n’a été créé et aucun mot de passe n’est affiché.`)
}

console.log(`Compte mis à jour : ${email}`)
if (provided) {
  console.log('Mot de passe temporaire choisi enregistré sous forme hachée ; il n’est pas réaffiché.')
} else {
  console.log(`Mot de passe temporaire : ${password}`)
  console.log('Conservez-le temporairement : il ne sera pas affiché de nouveau.')
}
console.log('Le changement sera obligatoire à la première connexion.')
