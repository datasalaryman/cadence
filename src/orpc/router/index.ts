import { getPlans, savePlan } from './plans'
import { listTokens } from './tokens'

export default {
  tokens: { list: listTokens },
  plans: { list: getPlans, create: savePlan },
}
