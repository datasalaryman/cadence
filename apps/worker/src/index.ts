import { setTimeout as sleep } from 'node:timers/promises'
import { getDb } from '#db/index'
import { processNextJob } from './worker'

let stopping = false
const stop = () => {
  stopping = true
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)

async function main() {
  const db = getDb()
  db.$client.on('error', (error) =>
    console.error('[worker] Database error', error),
  )
  console.info('[worker] Started')
  try {
    while (!stopping) {
      try {
        if (await processNextJob(db)) continue
      } catch (error) {
        console.error(
          '[worker] Job processing failed; transaction rolled back',
          error,
        )
      }
      if (!stopping) await sleep(1_000)
    }
  } finally {
    await db.$client.end()
    console.info('[worker] Stopped')
  }
}

main().catch((error) => {
  console.error('[worker] Fatal error', error)
  process.exitCode = 1
})
