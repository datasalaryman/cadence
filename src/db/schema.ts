import { sql } from 'drizzle-orm'
import {
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

export const plans = pgTable(
  'cadence_plans',
  {
    id: uuid().defaultRandom().primaryKey(),
    inputTokenAddress: text('input_token_address').notNull(),
    inputTokenSymbol: text('input_token_symbol').notNull(),
    outputTokenAddress: text('output_token_address').notNull(),
    outputTokenSymbol: text('output_token_symbol').notNull(),
    frequency: text().notNull(),
    inputAmountBaseUnits: text('input_amount_base_units').notNull(),
    inputTokenDecimals: integer('input_token_decimals').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    status: text().notNull().default('draft'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      'cadence_plans_distinct_tokens',
      sql`${table.inputTokenAddress} <> ${table.outputTokenAddress}`,
    ),
  ],
)
