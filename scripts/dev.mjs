import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'

const args = ['dev', ...process.argv.slice(2)]

// On Linux (e.g. Ubuntu 24.04+ with restricted unprivileged userns), npm installs
// Electron's chrome-sandbox owned by the current user rather than root:root 4755.
// Pass electron-vite's --noSandbox flag automatically in local dev when that's the case.
if (process.platform === 'linux' && !args.includes('--noSandbox')) {
  const sandboxPath = path.resolve('node_modules/electron/dist/chrome-sandbox')
  try {
    const stat = fs.statSync(sandboxPath)
    const isRootSuid = stat.uid === 0 && (stat.mode & 0o4000) !== 0
    if (!isRootSuid) {
      args.push('--noSandbox')
    }
  } catch {
    // Ignore if sandbox binary is absent
  }
}

const bin = path.resolve(
  'node_modules/.bin',
  process.platform === 'win32' ? 'electron-vite.cmd' : 'electron-vite'
)

const child = spawn(bin, args, { stdio: 'inherit' })
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  process.exit(code ?? 0)
})
