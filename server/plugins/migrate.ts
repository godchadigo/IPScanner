import { Pool } from 'pg'

export default defineNitroPlugin(async () => {
  const config = useRuntimeConfig()
  const pool = new Pool({
    connectionString: config.databaseUrl as string
  })
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS devices (
        ip          VARCHAR(15)  PRIMARY KEY,
        last_octet  INTEGER      NOT NULL,
        is_alive    BOOLEAN      NOT NULL DEFAULT FALSE,
        hostname    VARCHAR(255),
        note        TEXT,
        last_seen   TIMESTAMPTZ,
        updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
      )
    `)
    console.log('[migrate] devices table ready')
  } catch (err) {
    console.error('[migrate] failed to create devices table:', err)
  } finally {
    await pool.end()
  }
})
