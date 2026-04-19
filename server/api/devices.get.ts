import { useDb } from '../db/index'
import { devices } from '../db/schema'
import { getLocalSubnet, assertSubnet } from '../utils/scanner'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const subnet = (query.subnet as string)?.trim() || getLocalSubnet()
  try { assertSubnet(subnet) } catch {
    throw createError({ statusCode: 400, message: 'Invalid subnet format' })
  }
  const db = useDb(useRuntimeConfig(event).databaseUrl as string)
  const stored = await db.select().from(devices)

  const map = new Map(stored.map(d => [d.ip, d]))

  return Array.from({ length: 256 }, (_, i) => {
    const ip = `${subnet}.${i}`
    const row = map.get(ip)
    return {
      ip,
      lastOctet: i,
      isAlive:   row?.isAlive  ?? false,
      hostname:  row?.hostname ?? null,
      note:      row?.note     ?? null,
      lastSeen:  row?.lastSeen ?? null,
      updatedAt: row?.updatedAt ?? null
    }
  })
})
