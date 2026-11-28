import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function isPortOpen(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket()
    socket.setTimeout(600)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('timeout', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => {
      socket.destroy()
      resolve(false)
    })
    socket.connect(port, host)
  })
}

function resolvePhpExecutable(): string {
  const laragonPhpRoot = 'D:/laragon/bin/php'
  if (fs.existsSync(laragonPhpRoot)) {
    const dirs = fs
      .readdirSync(laragonPhpRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => path.join(laragonPhpRoot, d.name, 'php.exe'))
      .filter((p) => fs.existsSync(p))
      .sort()
      .reverse()
    if (dirs.length > 0) {
      return dirs[0]
    }
  }
  return 'php'
}

function autoStartLaravelBackend(): Plugin {
  let backendProc: ChildProcess | null = null

  return {
    name: 'mekagreen-auto-laravel-backend',
    configureServer(server) {
      server.httpServer?.once('listening', async () => {
        const running = await isPortOpen(8000, '127.0.0.1')
        if (running) return

        const backendDir = path.resolve(__dirname, '../backend')
        const artisanPath = path.join(backendDir, 'artisan')
        if (!fs.existsSync(artisanPath)) return

        const phpExe = resolvePhpExecutable()
        backendProc = spawn(
          phpExe,
          ['artisan', 'serve', '--host=127.0.0.1', '--port=8000'],
          {
            cwd: backendDir,
            stdio: 'ignore',
            windowsHide: true,
          }
        )
        server.config.logger.info(
          '  \x1b[32m➜\x1b[0m  \x1b[1mLaravel API:\x1b[0m http://localhost:8000 (auto-started)'
        )
      })

      server.httpServer?.once('close', () => {
        if (backendProc && !backendProc.killed) {
          backendProc.kill()
          backendProc = null
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), autoStartLaravelBackend()],
})


