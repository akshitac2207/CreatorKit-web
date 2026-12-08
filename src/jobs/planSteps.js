// The plan crew's agents, in run order. Keys match jobs.progress written by agents/.
export const PLAN_STEPS = [
  { key: 'trend-scout', agent: 'Trend-scout', task: 'Finding 7 post ideas' },
  { key: 'script-writer', agent: 'Script-writer', task: 'Writing hooks and scripts' },
  { key: 'caption', agent: 'Caption agent', task: 'Writing captions and hashtags' },
]

/** Each step with state done | active | pending, from a job's progress (may be null). */
export function stepStates(progress) {
  const completed = new Set(progress?.completed ?? [])
  return PLAN_STEPS.map((step) => ({
    ...step,
    state: completed.has(step.key) ? 'done' : progress?.step === step.key ? 'active' : 'pending',
  }))
}

export const stepByKey = (key) => PLAN_STEPS.find((s) => s.key === key)
