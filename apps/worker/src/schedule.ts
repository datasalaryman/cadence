import type { Job } from '#db/jobs.schema'

// Schedule from completion so overdue jobs don't create a catch-up backlog.
export function nextRunAt(recurrence: Job['recurrence'], completedAt: Date) {
  if (!recurrence) return null

  const next = new Date(completedAt)
  if (recurrence === 'monthly') {
    const day = next.getUTCDate()
    next.setUTCDate(1)
    next.setUTCMonth(next.getUTCMonth() + 1)
    const lastDay = new Date(next)
    lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0)
    next.setUTCDate(Math.min(day, lastDay.getUTCDate()))
  } else {
    const days = { daily: 1, weekly: 7, biweekly: 14 }[recurrence]
    next.setUTCDate(next.getUTCDate() + days)
  }
  return next
}
