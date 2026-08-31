import { createFileRoute } from '@tanstack/react-router'

import { DcaPlanner } from '#/components/groups/dca-planner'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return <DcaPlanner />
}
