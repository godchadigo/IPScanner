import { pgTable, varchar, text, timestamp, boolean, integer } from 'drizzle-orm/pg-core'

export const devices = pgTable('devices', {
  ip:         varchar('ip', { length: 15 }).primaryKey(),
  lastOctet:  integer('last_octet').notNull(),
  isAlive:    boolean('is_alive').default(false).notNull(),
  hostname:   varchar('hostname', { length: 255 }),
  note:       text('note'),
  lastSeen:   timestamp('last_seen', { withTimezone: true }),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).defaultNow().notNull()
})

export type Device = typeof devices.$inferSelect
export type InsertDevice = typeof devices.$inferInsert
