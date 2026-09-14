import { jobsRouter } from './jobs'
import { getPlans, savePlan } from './plans'
import { listTokens } from './tokens'

export default {
  jobs: jobsRouter,
  tokens: { list: listTokens },
  plans: { list: getPlans, create: savePlan },
}
