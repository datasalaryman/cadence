import { ORPCError } from '@orpc/server'
import { and, desc, eq } from 'drizzle-orm'
import type { z } from 'zod'

import type {
  CreateJobSchema,
  ListJobsSchema,
  UpdateJobSchema,
} from '#/orpc/jobs.schema'
import { getDb } from './index'
import { jobs } from './schema'

type JobRow = typeof jobs.$inferSelect

function serializeJob(job: JobRow) {
  return {
    ...job,
    runAt: job.runAt.toISOString(),
    expiresAt: job.expiresAt?.toISOString() ?? null,
    lockedAt: job.lockedAt?.toISOString() ?? null,
    startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  }
}

export async function createJob(input: z.infer<typeof CreateJobSchema>) {
  const [job] = await getDb()
    .insert(jobs)
    .values({
      ...input,
      runAt: input.runAt ? new Date(input.runAt) : new Date(),
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    })
    .returning()
  return serializeJob(job)
}

export async function getJob(id: string) {
  const [job] = await getDb().select().from(jobs).where(eq(jobs.id, id))
  if (!job) throw new ORPCError('NOT_FOUND', { message: 'Job not found' })
  return serializeJob(job)
}

export async function listJobs(input: z.infer<typeof ListJobsSchema>) {
  const rows = await getDb()
    .select()
    .from(jobs)
    .where(
      and(
        input.status ? eq(jobs.status, input.status) : undefined,
        input.queue ? eq(jobs.queue, input.queue) : undefined,
        input.type ? eq(jobs.type, input.type) : undefined,
      ),
    )
    .orderBy(desc(jobs.createdAt), desc(jobs.id))
    .limit(input.limit + 1)
    .offset(input.offset)
  return {
    items: rows.slice(0, input.limit).map(serializeJob),
    nextOffset: rows.length > input.limit ? input.offset + input.limit : null,
  }
}

// Lock the row so a worker cannot claim a job while it is being edited/deleted.
export async function updateJob(input: z.infer<typeof UpdateJobSchema>) {
  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(jobs)
      .where(eq(jobs.id, input.id))
      .for('update')
    assertQueued(current)
    const { id, runAt, expiresAt, ...fields } = input
    const nextRunAt = runAt === undefined ? current.runAt : new Date(runAt)
    const nextExpiresAt =
      expiresAt === undefined
        ? current.expiresAt
        : expiresAt === null
          ? null
          : new Date(expiresAt)
    if (nextExpiresAt && nextExpiresAt <= nextRunAt) {
      throw new ORPCError('BAD_REQUEST', {
        message: 'expiresAt must be after runAt',
      })
    }
    const [job] = await tx
      .update(jobs)
      .set({
        ...fields,
        runAt: nextRunAt,
        expiresAt: nextExpiresAt,
        updatedAt: new Date(),
      })
      .where(eq(jobs.id, id))
      .returning()
    return serializeJob(job)
  })
}

export async function deleteJob(id: string) {
  return getDb().transaction(async (tx) => {
    const [job] = await tx
      .select()
      .from(jobs)
      .where(eq(jobs.id, id))
      .for('update')
    assertQueued(job)
    await tx.delete(jobs).where(eq(jobs.id, id))
    return { id }
  })
}

function assertQueued(job: JobRow | undefined): asserts job is JobRow {
  if (!job) throw new ORPCError('NOT_FOUND', { message: 'Job not found' })
  if (job.status !== 'queued') {
    throw new ORPCError('CONFLICT', {
      message: 'Only queued jobs can be edited or deleted',
    })
  }
}
