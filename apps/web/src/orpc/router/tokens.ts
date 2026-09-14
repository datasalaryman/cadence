import { z } from 'zod'

import { cached } from '#/lib/cache.server'
import { base } from '#/orpc/base'
import { TokenSchema } from '#/orpc/schema'

const JupiterTokenSchema = z.object({
  id: z.string(),
  name: z.string(),
  symbol: z.string(),
  decimals: z.number().int().min(0).max(255),
  icon: z.url().nullable().optional(),
  usdPrice: z.number().nullable().optional(),
  isVerified: z.boolean().nullable().optional(),
  organicScore: z.number().nullable().optional(),
  audit: z
    .object({
      isSus: z.boolean().nullable().optional(),
    })
    .nullable()
    .optional(),
})

export const listTokens = base
  .route({ method: 'GET', path: '/tokens' })
  .input(z.object({ query: z.string().trim().min(1).max(500) }))
  .output(z.array(TokenSchema))
  .handler(async ({ input }) => {
    const query = input.query.toLowerCase()

    return cached(`cadence:tokens:v3:${query}`, 300, async () => {
      const apiKey = process.env.JUPITER_API_KEY
      if (!apiKey)
        throw new Error('JUPITER_API_KEY is required for token search')

      const url = new URL('https://api.jup.ag/tokens/v2/search')
      url.searchParams.set('query', input.query)

      const response = await fetch(url, {
        headers: { 'x-api-key': apiKey },
      })
      if (!response.ok) {
        throw new Error(
          `Jupiter token search failed with status ${response.status}`,
        )
      }

      const tokens = z.array(JupiterTokenSchema).parse(await response.json())
      return tokens
        .filter((token) => token.audit?.isSus !== true)
        .map((token) => ({
          address: token.id,
          symbol: token.symbol,
          name: token.name,
          decimals: token.decimals,
          icon: token.icon ?? null,
          price: token.usdPrice ?? null,
          isVerified: token.isVerified ?? false,
          organicScore: token.organicScore ?? null,
        }))
    })
  })
