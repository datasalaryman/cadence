import { OpenAPIHandler } from '@orpc/openapi/fetch'
import { OpenAPIReferencePlugin } from '@orpc/openapi/plugins'
import { onError } from '@orpc/server'
import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4'
import { JobSchema } from '#/orpc/jobs.schema'
import router from '#/orpc/router'
import { PlanSchema, TokenSchema } from '#/orpc/schema'

export const openAPIHandler = new OpenAPIHandler(router, {
  interceptors: [
    onError((error) => {
      console.error(error)
    }),
  ],
  plugins: [
    new OpenAPIReferencePlugin({
      schemaConverters: [new ZodToJsonSchemaConverter()],
      specGenerateOptions: {
        info: {
          title: 'Cadence API',
          description:
            'Typesafe API for jobs, token discovery, and draft DCA plans.',
          version: '1.0.0',
        },
        commonSchemas: {
          Job: { schema: JobSchema },
          Plan: { schema: PlanSchema },
          Token: { schema: TokenSchema },
        },
      },
      docsPath: '/docs',
      specPath: '/openapi.json',
      docsProvider: 'swagger',
      docsTitle: 'Cadence API documentation',
    }),
  ],
})

export async function handleOpenAPI({ request }: { request: Request }) {
  const { response } = await openAPIHandler.handle(request, {
    prefix: '/api',
    context: {},
  })

  return response ?? new Response('Not Found', { status: 404 })
}
