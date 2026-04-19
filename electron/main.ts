import { app, BrowserWindow } from 'electron'
import { spawn, ChildProcess } from 'child_process'
import path from 'path'
import http from 'http'

const isDev = process.env.NODE_ENV === 'development'
const PORT = parseInt(process.env.NITRO_PORT ?? '3000', 10)

let nitroProcess: ChildProcess | null = null
let mainWindow: BrowserWindow | null = null

function waitForServer(url: string, retries = 30): Promise<void> {
  return new Promise((resolve, reject) => {
    let attempts = 0
    const check = () => {
      http.get(url, (res) => {
        if (res.statusCode && res.statusCode < 500) {
          resolve()
        } else {
          retry()
        }
      }).on('error', () => retry())
    }
    const retry = () => {
      attempts++
      if (attempts >= retries) {
        reject(new Error(`Server at ${url} did not respond after ${retries} attempts`))
        return
      }
      setTimeout(check, 500)
    }
    check()
  })
}

async function startNitroServer(): Promise<void> {
  if (isDev) return

  const serverEntry = path.join(
    app.getPath('exe'),
    '../../.output/server/index.mjs'
  )

  return new Promise((resolve, reject) => {
    nitroProcess = spawn(process.execPath, [serverEntry], {
      env: { ...process.env, PORT: String(PORT), NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe']
    })

    nitroProcess.stdout?.on('data', (chunk: Buffer) => {
      process.stdout.write(`[Nitro] ${chunk}`)
    })

    nitroProcess.stderr?.on('data', (chunk: Buffer) => {
      process.stderr.write(`[Nitro ERR] ${chunk}`)
    })

    nitroProcess.on('error', reject)

    // Poll until ready instead of parsing stdout
    waitForServer(`http://localhost:${PORT}/api/devices`)
      .then(resolve)
      .catch(reject)
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'IP Scanner',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.loadURL(`http://localhost:${PORT}`)

  if (isDev) {
    mainWindow.webContents.openDevTools()
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(async () => {
  try {
    await startNitroServer()
    createWindow()
  } catch (err) {
    console.error('Failed to start Nitro server:', err)
    app.quit()
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  nitroProcess?.kill()
})
