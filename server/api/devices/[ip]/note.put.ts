import { eq, sql } from 'drizzle-orm'
import { useDb } from '../../../db/index'
import { devices } from '../../../db/schema'

export default defineEventHandler(async (event) => {
  // ── 伺服器端 IP 授權檢查 ──────────────────────────────────────────────────
  const runtimeConfig = useRuntimeConfig(event)
  const prefix = (runtimeConfig.subnetPrefix as string)?.trim()
  if (prefix) {
    const raw      = getRequestIP(event, { xForwardedFor: true }) ?? ''
    const clientIp = raw === '::1' ? '127.0.0.1' : raw
    const isLocal  = clientIp === '127.0.0.1' || clientIp.startsWith('::ffff:127.')
    if (!isLocal && !clientIp.startsWith(prefix + '.')) {
      throw createError({
        statusCode: 403,
        message: `Forbidden: 您的 IP (${clientIp}) 不在授權網段 ${prefix}.x 內`
      })
    }
  }

  const ip   = getRouterParam(event, 'ip')!
  const body = await readBody<{ note: string }>(event)

  if (typeof body?.note !== 'string') {
    throw createError({ statusCode: 400, message: '`note` must be a string' })
  }

  const lastOctet = parseInt(ip.split('.').pop() ?? '0', 10)
  const db = useDb(runtimeConfig.databaseUrl as string)

  await db
    .insert(devices)
    .values({
      ip,
      lastOctet,
      isAlive:   false,
      note:      body.note || null,
      updatedAt: new Date()
    })
    .onConflictDoUpdate({
      target: devices.ip,
      set: {
        note:      body.note || null,
        updatedAt: sql`now()`
      }
    })

  const [updated] = await db.select().from(devices).where(eq(devices.ip, ip))
  return updated ?? { ip, lastOctet, isAlive: false, hostname: null, note: body.note, lastSeen: null, updatedAt: new Date() }
})
