import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { eq } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { getDb } from '#db/index'
import { jobs } from '#db/schema'
import { processNextJob } from './worker'

before(async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL,
    'Set TEST_DATABASE_URL to an empty, disposable PostgreSQL database',
  )
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
  await migrate(getDb(), { migrationsFolder: './drizzle' })
})

after(async () => {
  if (process.env.TEST_DATABASE_URL) await getDb().$client.end()
})

const base = {
  type: 'example',
  payload: { nested: { amount: '42' } },
  payloadVersion: '1',
}

test('oldest due job runs once, waits two seconds, and atomically creates its successor', async () => {
  const db = getDb()
  const [future, oldest, newer] = await db
    .insert(jobs)
    .values([
      {
        ...base,
        createdAt: new Date('2000-01-01'),
        runAt: new Date('2099-01-01'),
      },
      { ...base, createdAt: new Date('2001-01-01'), recurrence: 'daily' },
      { ...base, createdAt: new Date('2002-01-01'), priority: 100 },
    ])
    .returning()
  try {
    const started = Date.now()
    assert.equal(await processNextJob(db), true)
    assert.ok(Date.now() - started >= 2_000)
    const rows = await db.select().from(jobs)
    const completed = rows.find((row) => row.id === oldest.id)
    assert.equal(completed?.status, 'succeeded')
    assert.equal(completed?.attempts, 1)
    assert.ok(completed?.completedAt)
    assert.equal(completed.lockedBy, null)
    assert.equal(rows.find((row) => row.id === newer.id)?.status, 'queued')
    assert.equal(rows.find((row) => row.id === future.id)?.status, 'queued')
    const successor = rows.find(
      (row) => ![future.id, oldest.id, newer.id].includes(row.id),
    )
    assert.ok(successor)
    assert.equal(successor.status, 'queued')
    assert.equal(successor.attempts, 0)
    assert.deepEqual(successor.payload, oldest.payload)
    assert.equal(
      successor.runAt.getTime() - completed.completedAt.getTime(),
      86_400_000,
    )
    await db.delete(jobs).where(eq(jobs.id, newer.id))
    assert.equal(await processNextJob(db), false)
  } finally {
    await db.delete(jobs)
  }
})

test('concurrent workers cannot process the same job twice', async () => {
  const db = getDb()
  await db.insert(jobs).values(base)
  try {
    const results = await Promise.all([processNextJob(db), processNextJob(db)])
    assert.deepEqual(results.sort(), [false, true])
    const rows = await db.select().from(jobs)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].status, 'succeeded')
    assert.equal(rows[0].attempts, 1)
  } finally {
    await db.delete(jobs)
  }
})

test('expired jobs are cancelled and recurrence stops before expiry', async () => {
  const db = getDb()
  const [expired, last] = await db
    .insert(jobs)
    .values([
      {
        ...base,
        runAt: new Date('2000-01-01'),
        expiresAt: new Date('2000-01-02'),
        createdAt: new Date('2000-01-01'),
      },
      {
        ...base,
        recurrence: 'weekly',
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    ])
    .returning()
  try {
    assert.equal(await processNextJob(db), true)
    assert.equal(await processNextJob(db), true)
    const rows = await db.select().from(jobs)
    assert.equal(rows.length, 2)
    assert.equal(rows.find((row) => row.id === expired.id)?.status, 'cancelled')
    assert.equal(rows.find((row) => row.id === last.id)?.status, 'succeeded')
    assert.equal(await processNextJob(db), false)
  } finally {
    await db.delete(jobs)
  }
})
