import { z } from 'zod'

import { createJob, deleteJob, getJob, listJobs, updateJob } from '#/db/jobs'
import { base } from '#/orpc/base'
import {
  CreateJobSchema,
  JobSchema,
  ListJobsSchema,
  UpdateJobSchema,
} from '#/orpc/jobs.schema'

const job = base.errors({ NOT_FOUND: { message: 'Job not found' } })
const mutableJob = job.errors({
  CONFLICT: { message: 'Only queued jobs can be edited or deleted' },
  BAD_REQUEST: { message: 'Invalid job fields' },
})

export const jobsRouter = {
  create: base
    .route({
      method: 'POST',
      path: '/jobs',
      tags: ['Jobs'],
      summary: 'Enqueue a job',
      successStatus: 201,
    })
    .input(CreateJobSchema)
    .output(JobSchema)
    .handler(({ input }) => createJob(input)),
  list: base
    .route({
      method: 'GET',
      path: '/jobs',
      tags: ['Jobs'],
      summary: 'List jobs, newest first',
    })
    .input(ListJobsSchema)
    .output(
      z.object({
        items: z.array(JobSchema),
        nextOffset: z.number().nullable(),
      }),
    )
    .handler(({ input }) => listJobs(input)),
  get: job
    .route({
      method: 'GET',
      path: '/jobs/{id}',
      tags: ['Jobs'],
      summary: 'Get a job',
    })
    .input(z.object({ id: z.uuid() }))
    .output(JobSchema)
    .handler(({ input }) => getJob(input.id)),
  update: mutableJob
    .route({
      method: 'PATCH',
      path: '/jobs/{id}',
      tags: ['Jobs'],
      summary: 'Update a queued job',
      description:
        'Partial update. Payload is replaced in full when supplied. Worker-owned state is read-only.',
    })
    .input(UpdateJobSchema)
    .output(JobSchema)
    .handler(({ input }) => updateJob(input)),
  delete: mutableJob
    .route({
      method: 'DELETE',
      path: '/jobs/{id}',
      tags: ['Jobs'],
      summary: 'Delete a queued job',
    })
    .input(z.object({ id: z.uuid() }))
    .output(z.object({ id: z.uuid() }))
    .handler(({ input }) => deleteJob(input.id)),
}
