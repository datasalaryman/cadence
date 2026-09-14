import { setTimeout as sleep } from 'node:timers/promises'
import { and, asc, eq, lte } from 'drizzle-orm'
import type { getDb } from '#db/index'
import { jobs } from '#db/schema'
import { nextRunAt } from './schedule'

const workerId = `worker-${process.pid}-${crypto.randomUUID()}`

export async function processNextJob(db: ReturnType<typeof getDb>) {
  // Keep the lock through the simulated work. A crash rolls back the entire
  // operation, including the successor, rather than stranding a running job.
  const result = await db.transaction(async (tx) => {
    const now = new Date()
    const [job] = await tx
      .select()
      .from(jobs)
      .where(and(eq(jobs.status, 'queued'), lte(jobs.runAt, now)))
      .orderBy(asc(jobs.createdAt), asc(jobs.id))
      .limit(1)
      .for('update', { skipLocked: true })

    if (!job) return null
    if (job.expiresAt && job.expiresAt <= now) {
      await tx
        .update(jobs)
        .set({ status: 'cancelled', completedAt: now, updatedAt: now })
        .where(eq(jobs.id, job.id))
      return { id: job.id, status: 'cancelled' as const }
    }

    const [running] = await tx
      .update(jobs)
      .set({
        status: 'running',
        attempts: job.attempts + 1,
        lockedBy: workerId,
        lockedAt: now,
        startedAt: now,
        updatedAt: now,
      })
      .where(eq(jobs.id, job.id))
      .returning()

    console.info('[worker] Processing job', running)
    await sleep(2_000)

    const completedAt = new Date()
    const runAt = nextRunAt(job.recurrence, completedAt)
    if (runAt && (!job.expiresAt || runAt < job.expiresAt)) {
      await tx.insert(jobs).values({
        type: job.type,
        queue: job.queue,
        payload: job.payload,
        payloadVersion: job.payloadVersion,
        priority: job.priority,
        runAt,
        expiresAt: job.expiresAt,
        recurrence: job.recurrence,
        maxAttempts: job.maxAttempts,
      })
    }

    await tx
      .update(jobs)
      .set({
        status: 'succeeded',
        completedAt,
        updatedAt: completedAt,
        lockedAt: null,
        lockedBy: null,
        lastError: null,
      })
      .where(eq(jobs.id, job.id))
    return { id: job.id, status: 'succeeded' as const }
  })

  if (!result) return false
  if (result.status === 'succeeded') {
    console.info(`[worker] Job ${result.id} completed`)
  } else {
    console.info(`[worker] Job ${result.id} cancelled: expired`)
  }
  return true
}
