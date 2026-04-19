import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

let _db: ReturnType<typeof drizzle<typeof schema>> | null = null
let _connStr: string | null = null

export function useDb(connectionString?: string) {
  const cs = connectionString ?? process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/ipscanner'
  // 若連線字串有變（第一次傳入真實值），重建 pool
  if (!_db || cs !== _connStr) {
    _connStr = cs
    _db = drizzle(new Pool({ connectionString: cs, max: 10 }), { schema })
  }
  return _db
}
