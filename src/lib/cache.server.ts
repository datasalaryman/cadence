import { createClient } from 'redis'

let client: ReturnType<typeof createClient> | undefined

async function getRedis() {
  if (!process.env.REDIS_URL) return undefined

  client ??= createClient({ url: process.env.REDIS_URL })
  if (!client.isOpen) {
    client.on('error', (error) => console.error('Redis error', error))
    await client.connect()
  }

  return client
}

export async function cached<T>(
  key: string,
  ttlSeconds: number,
  load: () => Promise<T> | T,
): Promise<T> {
  const redis = await getRedis()

  if (redis) {
    const hit = await redis.get(key)
    if (hit) return JSON.parse(hit) as T
  }

  const value = await load()
  await redis?.set(key, JSON.stringify(value), { EX: ttlSeconds })
  return value
}

export async function invalidateCache(key: string) {
  await (await getRedis())?.del(key)
}
