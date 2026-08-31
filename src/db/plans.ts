import { desc } from 'drizzle-orm'

import { getDb } from './index'
import { plans } from './schema'

export type NewPlan = typeof plans.$inferInsert

export async function createPlan(values: NewPlan) {
  const [plan] = await getDb().insert(plans).values(values).returning()
  return plan
}

export async function listPlans() {
  return getDb().select().from(plans).orderBy(desc(plans.createdAt)).limit(25)
}
