import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { RouterClient } from '@orpc/server'
import { RPCHandler } from '@orpc/server/fetch'
import { eq } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'

import { getDb } from '#/db/index'
import { jobs } from '#/db/schema'
import { handleOpenAPI } from '#/orpc/openapi'
import router from '#/orpc/router'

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

async function request(path: string, method = 'GET', body?: unknown) {
  return handleOpenAPI({
    request: new Request(`http://localhost/api${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  })
}

test('Swagger and OpenAPI expose all job operations at the API prefix', async () => {
  const docs = await request('/docs')
  assert.equal(docs.status, 200)
  assert.match(await docs.text(), /swagger-ui/i)
  const response = await request('/openapi.json')
  assert.equal(response.status, 200)
  const spec = await response.json()
  assert.equal(spec.servers[0].url, 'http://localhost/api')
  assert.ok(spec.paths['/jobs'].post)
  assert.ok(spec.paths['/jobs'].get)
  for (const method of ['get', 'patch', 'delete'])
    assert.ok(spec.paths['/jobs/{id}'][method])
})

test('REST CRUD persists nested JSON, preserves omitted fields, filters and paginates', async () => {
  const queue = `test-${crypto.randomUUID()}`
  const payload = {
    nested: { items: [1, true, null, 'value'] },
    amount: '1000000000000000000',
  }
  const response = await request('/jobs', 'POST', {
    type: 'test',
    queue,
    payload,
    payloadVersion: 'v1',
    priority: 42,
    maxAttempts: 7,
    runAt: '2030-01-01T00:00:00Z',
    expiresAt: '2030-02-01T00:00:00Z',
  })
  assert.equal(response.status, 201)
  const job = await response.json()
  try {
    assert.equal(job.status, 'queued')
    assert.equal(job.attempts, 0)
    assert.equal(job.lockedAt, null)
    assert.deepEqual(job.payload, payload)
    const [stored] = await getDb()
      .select()
      .from(jobs)
      .where(eq(jobs.id, job.id))
    assert.deepEqual(stored.payload, payload)
    assert.equal((await request(`/jobs/${job.id}`)).status, 200)

    const patched = await request(`/jobs/${job.id}`, 'PATCH', {
      payloadVersion: 'v2',
      payload: { replaced: true },
    })
    assert.equal(patched.status, 200)
    const updated = await patched.json()
    assert.deepEqual(updated.payload, { replaced: true })
    assert.equal(updated.payloadVersion, 'v2')
    assert.equal(updated.queue, queue)
    assert.equal(updated.priority, 42)
    assert.equal(updated.maxAttempts, 7)
    assert.equal(updated.runAt, job.runAt)

    const second = await request('/jobs', 'POST', {
      type: 'test',
      queue,
      payload: {},
      payloadVersion: '1',
    })
    assert.equal(second.status, 201)
    const secondJob = await second.json()
    const firstPage = await (
      await request(`/jobs?queue=${queue}&status=queued&type=test&limit=1`)
    ).json()
    assert.equal(firstPage.items.length, 1)
    assert.equal(firstPage.nextOffset, 1)
    const lastPage = await (
      await request(`/jobs?queue=${queue}&limit=1&offset=1`)
    ).json()
    assert.equal(lastPage.items.length, 1)
    assert.equal(lastPage.nextOffset, null)
    assert.notEqual(firstPage.items[0].id, lastPage.items[0].id)
    assert.equal((await request(`/jobs/${secondJob.id}`, 'DELETE')).status, 200)
    assert.equal((await request(`/jobs/${secondJob.id}`)).status, 404)

    assert.equal(
      (
        await request(`/jobs/${job.id}`, 'PATCH', {
          runAt: '2030-03-01T00:00:00Z',
        })
      ).status,
      400,
    )
    assert.equal(
      (await request(`/jobs/${job.id}`, 'PATCH', { expiresAt: null })).status,
      200,
    )
    await getDb()
      .update(jobs)
      .set({ status: 'running' })
      .where(eq(jobs.id, job.id))
    assert.equal(
      (await request(`/jobs/${job.id}`, 'PATCH', { priority: 1 })).status,
      409,
    )
    assert.equal((await request(`/jobs/${job.id}`, 'DELETE')).status, 409)
  } finally {
    await getDb().delete(jobs).where(eq(jobs.queue, queue))
  }
})

test('invalid inputs and attempts to set worker state are rejected', async () => {
  const valid = { type: 'test', payload: {}, payloadVersion: '1' }
  for (const fields of [
    { payloadVersion: '' },
    { payload: [] },
    { payload: null },
    { type: ' ' },
    { status: 'running' },
    { attempts: 5 },
    { lockedBy: 'worker' },
    { maxAttempts: 0 },
    { priority: 101 },
    { runAt: 'not a date' },
    { runAt: '2030-02-01T00:00:00Z', expiresAt: '2030-01-01T00:00:00Z' },
  ])
    assert.equal(
      (await request('/jobs', 'POST', { ...valid, ...fields })).status,
      400,
    )
  assert.equal((await request('/jobs?limit=101')).status, 400)
  assert.equal((await request('/jobs?status=unknown')).status, 400)
  assert.equal((await request('/jobs/not-a-uuid')).status, 400)
  const missing = crypto.randomUUID()
  assert.equal((await request(`/jobs/${missing}`, 'PATCH', {})).status, 400)
  assert.equal(
    (await request(`/jobs/${missing}`, 'PATCH', { status: 'queued' })).status,
    400,
  )
  assert.equal(
    (await request(`/jobs/${missing}`, 'PATCH', { priority: 1 })).status,
    404,
  )
  assert.equal((await request(`/jobs/${missing}`, 'DELETE')).status, 404)
})

test('the frontend RPC transport uses the same job CRUD procedures', async () => {
  const handler = new RPCHandler(router)
  const client: RouterClient<typeof router> = createORPCClient(
    new RPCLink({
      url: 'http://localhost/api/rpc',
      fetch: async (request) => {
        const { response } = await handler.handle(request, {
          prefix: '/api/rpc',
          context: {},
        })
        return response ?? new Response(null, { status: 404 })
      },
    }),
  )
  const job = await client.jobs.create({
    type: 'rpc-test',
    payload: { hello: 'world' },
    payloadVersion: '1',
  })
  try {
    assert.equal((await client.jobs.get({ id: job.id })).id, job.id)
    assert.equal(
      (await client.jobs.update({ id: job.id, priority: 9 })).priority,
      9,
    )
    assert.equal(
      (await client.jobs.list({ type: 'rpc-test' })).items[0].id,
      job.id,
    )
    assert.deepEqual(await client.jobs.delete({ id: job.id }), { id: job.id })
  } finally {
    await getDb().delete(jobs).where(eq(jobs.id, job.id))
  }
})
