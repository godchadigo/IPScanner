export default defineEventHandler((event) => {
  const raw = getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
  // ::1 = IPv6 loopback，正規化為 127.0.0.1
  const ip = raw === '::1' ? '127.0.0.1' : raw
  const isLocal = ip === '127.0.0.1' || ip.startsWith('::ffff:127.')
  return { ip, isLocal }
})
