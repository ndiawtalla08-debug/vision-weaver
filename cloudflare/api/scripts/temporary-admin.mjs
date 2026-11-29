import { spawn } from 'node:child_process'
import { parseTemporaryAdminArgs, temporaryAdminSql } from './temporary-admin-args.mjs'

const args = parseTemporaryAdminArgs(process.argv.slice(2))
const sql = temporaryAdminSql(args)
const exe = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const child = spawn(exe, ['wrangler', 'd1', 'execute', 'toutsuite-annonces-db', '--remote', '--command', sql, '--json'], { stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' })
let out = ''
child.stdout.on('data', c => { out += c })
child.on('close', code => {
  if (code !== 0) { console.error(`Échec (code ${code}).`); process.exit(code ?? 1) }
  const rows = JSON.parse(out)?.[0]?.results ?? []
  if (!rows.length) { console.error(args.action === 'grant' ? 'Aucun compte actif trouvé, ou ce compte est déjà admin permanent.' : 'Aucun rôle temporaire à retirer.'); process.exit(2) }
  console.log(args.action === 'grant' ? `Rôle admin temporaire accordé jusqu'à ${rows[0].expires_at} UTC.` : 'Rôle admin temporaire retiré.')
})
