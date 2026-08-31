import { z } from 'zod'

import { createPlan, listPlans } from '#/db/plans'
import { cached, invalidateCache } from '#/lib/cache.server'
import { parseTokenAmount } from '#/lib/token-amount'
import { base } from '#/orpc/base'
import { PlanSchema } from '#/orpc/schema'

const plansCacheKey = 'cadence:plans:v1'

export const getPlans = base
  .route({ method: 'GET', path: '/plans' })
  .input(z.object({}))
  .output(z.array(PlanSchema))
  .handler(() => cached(plansCacheKey, 30, listPlans))

export const savePlan = base
  .route({ method: 'POST', path: '/plans' })
  .input(
    z
      .object({
        inputTokenAddress: z.string().min(32),
        inputTokenSymbol: z.string().min(1).max(12),
        outputTokenAddress: z.string().min(32),
        outputTokenSymbol: z.string().min(1).max(12),
        inputAmount: z.string().max(300),
        inputTokenDecimals: z.number().int().min(0).max(255),
        frequency: z.enum(['daily', 'weekly', 'biweekly', 'monthly']),
        expiresAt: z.coerce.date(),
      })
      .superRefine((input, context) => {
        if (input.inputTokenAddress === input.outputTokenAddress) {
          context.addIssue({
            code: 'custom',
            message: 'Input and output tokens must be different',
            path: ['outputTokenAddress'],
          })
        }

        const amount = parseTokenAmount(
          input.inputAmount,
          input.inputTokenDecimals,
        )
        if (amount.error) {
          context.addIssue({
            code: 'custom',
            message: amount.error,
            path: ['inputAmount'],
          })
        }
      }),
  )
  .output(PlanSchema)
  .handler(async ({ input }) => {
    const { inputAmount, ...values } = input
    const amount = parseTokenAmount(inputAmount, input.inputTokenDecimals)
    if ('error' in amount) throw new Error(amount.error)

    const plan = await createPlan({
      ...values,
      inputAmountBaseUnits: amount.baseUnits.toString(),
      status: 'draft',
    })
    await invalidateCache(plansCacheKey)
    return plan
  })
