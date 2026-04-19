import { exec } from 'child_process'
import { promisify } from 'util'
import net from 'net'
import os from 'os'

const execAsync = promisify(exec)

export interface ScanDevice {
  ip: string
  lastOctet: number
  isAlive: boolean
  hostname: string | null
}

const SUBNET_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/

export function assertSubnet(subnet: string): void {
  if (!SUBNET_RE.test(subnet)) {
    throw new Error(`Invalid subnet: ${subnet}`)
  }
  const parts = subnet.split('.').map(Number)
  if (parts.some(n => n > 255)) {
    throw new Error(`Invalid subnet octet: ${subnet}`)
  }
}

export function getLocalSubnet(): string {
  const ifaces = os.networkInterfaces()
  for (const addrs of Object.values(ifaces)) {
    if (!addrs) continue
    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        const parts = addr.address.split('.')
        return `${parts[0]}.${parts[1]}.${parts[2]}`
      }
    }
  }
  return '192.168.1'
}

// ── 方法一：OS 內建 ping（ICMP，最準確，零安裝）──────────────────────────────

function pingOne(ip: string): Promise<boolean> {
  const isWin = process.platform === 'win32'
  // LAN RTT < 5ms，200ms timeout 綽綽有餘；Linux -W 單位是秒，最小值 1
  const cmd = isWin
    ? `ping -n 1 -w 200 ${ip}`
    : `ping -c 1 -W 1 ${ip}`

  return execAsync(cmd, { timeout: 1_500 })
    .then(() => true)
    .catch(() => false)
}

async function scanWithPing(subnet: string): Promise<ScanDevice[]> {
  // 256 個全部同時飛出去，Node event loop 是 I/O-bound 可以輕鬆應付
  const slots: ScanDevice[] = Array.from({ length: 256 }, (_, i) => ({
    ip: `${subnet}.${i}`,
    lastOctet: i,
    isAlive: false,
    hostname: null
  }))

  const results = await Promise.all(slots.map(s => pingOne(s.ip)))
  results.forEach((alive, i) => { slots[i].isAlive = alive })

  return slots
}

// ── 方法二：純 Node.js TCP 探測（無任何 OS 工具依賴）──────────────────────────
// 原理：嘗試連接常見 port；
//   - connect 成功 → 主機存活且 port 開放
//   - ECONNREFUSED → 主機存活但 port 關閉（同樣算存活）
//   - timeout / EHOSTUNREACH → 主機不存在或防火牆丟包

const PROBE_PORTS = [80, 443, 22, 445, 3389, 8080, 135, 139]

function tcpProbe(ip: string, port: number, timeoutMs = 400): Promise<boolean> {
  return new Promise(resolve => {
    const socket = new net.Socket()
    let settled = false

    const finish = (alive: boolean) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(alive)
    }

    socket.setTimeout(timeoutMs)
    socket.on('connect',  ()                              => finish(true))
    socket.on('timeout',  ()                              => finish(false))
    socket.on('error',    (err: NodeJS.ErrnoException)   => finish(err.code === 'ECONNREFUSED'))
    socket.connect(port, ip)
  })
}

async function isAliveByTcp(ip: string): Promise<boolean> {
  // 任一 port 有反應即視為存活
  const results = await Promise.all(PROBE_PORTS.map(p => tcpProbe(ip, p)))
  return results.some(Boolean)
}

async function scanWithTcp(subnet: string): Promise<ScanDevice[]> {
  const slots: ScanDevice[] = Array.from({ length: 256 }, (_, i) => ({
    ip: `${subnet}.${i}`,
    lastOctet: i,
    isAlive: false,
    hostname: null
  }))

  const results = await Promise.all(slots.map(s => isAliveByTcp(s.ip)))
  results.forEach((alive, i) => { slots[i].isAlive = alive })

  return slots
}

// ── 主入口：ping 優先，失敗自動降級 TCP ─────────────────────────────────────

export async function scanNetwork(subnet: string): Promise<ScanDevice[]> {
  // 先用一個 IP 測試 ping 是否可用
  const canPing = await pingOne(`${subnet}.1`).then(() => true).catch(() => false)

  if (canPing) {
    console.log('[scanner] using OS ping (ICMP)')
    return scanWithPing(subnet)
  }

  console.log('[scanner] ping unavailable, falling back to TCP port probe')
  return scanWithTcp(subnet)
}
