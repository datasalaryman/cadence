import { z } from 'zod'

export const JobStatusSchema = z.enum([
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled',
])
const recurrence = z.enum(['daily', 'weekly', 'biweekly', 'monthly'])
const timestamp = z.iso.datetime({ offset: true })

export const JobFieldsSchema = z.object({
  type: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe('Job handler name, e.g. dca'),
  queue: z.string().trim().min(1).max(100),
  payload: z
    .record(z.string(), z.json())
    .describe('Versioned, job-specific JSON object'),
  payloadVersion: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .describe('Payload format version, e.g. 1'),
  priority: z
    .number()
    .int()
    .min(0)
    .max(100)
    .describe('Higher values run first among eligible jobs'),
  runAt: timestamp
    .optional()
    .describe('Earliest execution time; defaults to now'),
  expiresAt: timestamp.nullable().optional(),
  recurrence: recurrence
    .nullable()
    .optional()
    .describe('Optional calendar cadence for a future worker'),
  maxAttempts: z.number().int().min(1).max(100),
})

export const CreateJobSchema = JobFieldsSchema.extend({
  queue: JobFieldsSchema.shape.queue.default('default'),
  priority: JobFieldsSchema.shape.priority.default(0),
  maxAttempts: JobFieldsSchema.shape.maxAttempts.default(3),
})
  .strict()
  .refine(
    (input) =>
      !input.expiresAt ||
      new Date(input.expiresAt) > new Date(input.runAt ?? Date.now()),
    { message: 'expiresAt must be after runAt (or now)', path: ['expiresAt'] },
  )

export const UpdateJobSchema = JobFieldsSchema.partial()
  .extend({ id: z.uuid() })
  .strict()
  .refine(
    (input) =>
      Object.entries(input).some(
        ([key, value]) => key !== 'id' && value !== undefined,
      ),
    {
      message: 'Provide at least one field to update',
    },
  )

export const JobSchema = JobFieldsSchema.extend({
  id: z.uuid(),
  status: JobStatusSchema,
  runAt: timestamp,
  expiresAt: timestamp.nullable(),
  recurrence: recurrence.nullable(),
  attempts: z.number().int().nonnegative(),
  lockedBy: z.string().nullable(),
  lockedAt: timestamp.nullable(),
  startedAt: timestamp.nullable(),
  completedAt: timestamp.nullable(),
  lastError: z.string().nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
})

// Only query pagination needs coercion. JSON bodies, especially payloads, stay intact.
const queryNumber = z.union([
  z.number(),
  z.string().regex(/^\d+$/).transform(Number),
])

export const ListJobsSchema = z.object({
  limit: queryNumber.pipe(z.number().int().min(1).max(100)).default(25),
  offset: queryNumber.pipe(z.number().int().min(0).max(2147483647)).default(0),
  status: JobStatusSchema.optional(),
  queue: z.string().min(1).max(100).optional(),
  type: z.string().min(1).max(100).optional(),
})

export type Job = z.infer<typeof JobSchema>
