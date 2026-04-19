import { Pool } from 'pg'

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event)
  const pool = new Pool({
    connectionString: config.databaseUrl as string,
    connectionTimeoutMillis: 3000
  })
  try {
    const res = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables
        WHERE table_name = 'devices'
      ) AS table_exists
    `)
    const tableExists = res.rows[0]?.table_exists === true
    return {
      db: 'connected',
      tableReady: tableExists,
      message: tableExists ? '資料庫連線正常，資料表就緒' : '已連線，資料表初始化中…'
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return {
      db: 'error',
      tableReady: false,
      message: `資料庫連線失敗：${msg}`
    }
  } finally {
    await pool.end()
  }
})
