import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import type { Job } from '#/orpc/jobs.schema'

export const jobs = pgTable(
  'cadence_jobs',
  {
    id: uuid().defaultRandom().primaryKey(),
    type: text().notNull(),
    queue: text().notNull().default('default'),
    payload: jsonb().$type<Job['payload']>().notNull(),
    payloadVersion: text('payload_version').notNull(),
    status: text({
      enum: ['queued', 'running', 'succeeded', 'failed', 'cancelled'],
    })
      .notNull()
      .default('queued'),
    priority: integer().notNull().default(0),
    runAt: timestamp('run_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    recurrence: text({ enum: ['daily', 'weekly', 'biweekly', 'monthly'] }),
    attempts: integer().notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    lockedBy: text('locked_by'),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('cadence_jobs_poll_idx').on(
      table.queue,
      table.status,
      table.runAt,
      table.priority,
    ),
    index('cadence_jobs_created_idx').on(table.createdAt, table.id),
    check(
      'cadence_jobs_status',
      sql`${table.status} in ('queued', 'running', 'succeeded', 'failed', 'cancelled')`,
    ),
    check(
      'cadence_jobs_recurrence',
      sql`${table.recurrence} in ('daily', 'weekly', 'biweekly', 'monthly')`,
    ),
    check(
      'cadence_jobs_attempts',
      sql`${table.attempts} >= 0 and ${table.maxAttempts} between 1 and 100`,
    ),
    check('cadence_jobs_priority', sql`${table.priority} between 0 and 100`),
    check(
      'cadence_jobs_expiry',
      sql`${table.expiresAt} is null or ${table.expiresAt} > ${table.runAt}`,
    ),
    check(
      'cadence_jobs_payload_object',
      sql`jsonb_typeof(${table.payload}) = 'object'`,
    ),
  ],
)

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
