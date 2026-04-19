import { getLocalSubnet, scanNetwork, assertSubnet } from '../utils/scanner'
import { useDb } from '../db/index'
import { devices } from '../db/schema'
import { sql } from 'drizzle-orm'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ subnet?: string }>(event).catch(() => ({}))
  const subnet = body?.subnet?.trim() || getLocalSubnet()
  try { assertSubnet(subnet) } catch {
    throw createError({ statusCode: 400, message: 'Invalid subnet format' })
  }
  const scanned = await scanNetwork(subnet)
  const db = useDb(useRuntimeConfig(event).databaseUrl as string)

  const alive = scanned.filter(d => d.isAlive)

  if (alive.length > 0) {
    await db
      .insert(devices)
      .values(alive.map(d => ({
        ip: d.ip,
        lastOctet: d.lastOctet,
        isAlive: true,
        hostname: d.hostname,
        lastSeen: new Date(),
        updatedAt: new Date()
      })))
      .onConflictDoUpdate({
        target: devices.ip,
        set: {
          isAlive:   true,
          hostname:  sql`excluded.hostname`,
          lastSeen:  sql`excluded.last_seen`,
          updatedAt: sql`excluded.updated_at`
        }
      })
  }

  // Mark previously-alive but now-offline devices
  if (alive.length < 256) {
    const aliveIps = alive.map(d => d.ip)
    // Only update rows that exist in DB to avoid unnecessary inserts
    if (aliveIps.length > 0) {
      await db.execute(
        sql`UPDATE devices SET is_alive = false, updated_at = now()
            WHERE ip NOT IN ${sql`(${sql.join(aliveIps.map(ip => sql`${ip}`), sql`, `)})`}`
      )
    }
  }

  return {
    subnet,
    scannedAt: new Date(),
    aliveCount: alive.length,
    devices: scanned
  }
})
