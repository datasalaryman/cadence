import { z } from 'zod'

export const TokenSchema = z.object({
  address: z.string(),
  symbol: z.string(),
  name: z.string(),
  decimals: z.number().int().min(0).max(255),
  icon: z.url().nullable(),
  price: z.number().nullable(),
  isVerified: z.boolean(),
  organicScore: z.number().nullable(),
})

export type Token = z.infer<typeof TokenSchema>

export const PlanSchema = z.object({
  id: z.uuid(),
  inputTokenAddress: z.string(),
  inputTokenSymbol: z.string(),
  outputTokenAddress: z.string(),
  outputTokenSymbol: z.string(),
  frequency: z.string(),
  inputAmountBaseUnits: z.string().regex(/^\d+$/),
  inputTokenDecimals: z.number().int().min(0).max(255),
  expiresAt: z.date(),
  status: z.string(),
  createdAt: z.date(),
})
