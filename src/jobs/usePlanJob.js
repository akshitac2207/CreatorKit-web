import * as api from '../api/client.js'
import { useAgentJob } from './useAgentJob.js'

export { timing } from './useAgentJob.js'

const createPlan = (token) => api.createPlanJob(token)

/** The idea board's weekly plan job. */
export const usePlanJob = () => useAgentJob('plan', createPlan)
