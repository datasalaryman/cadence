import { createFileRoute } from '@tanstack/react-router'
import { handleOpenAPI } from '#/orpc/openapi'

export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      HEAD: handleOpenAPI,
      GET: handleOpenAPI,
      POST: handleOpenAPI,
      PUT: handleOpenAPI,
      PATCH: handleOpenAPI,
      DELETE: handleOpenAPI,
    },
  },
})
