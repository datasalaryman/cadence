import { drizzle } from 'drizzle-orm/node-postgres'

import * as schema from './schema.ts'

let database: ReturnType<typeof drizzle<typeof schema>> | undefined

export function getDb() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for database operations')
  }

  database ??= drizzle(process.env.DATABASE_URL, { schema })
  return database
}
