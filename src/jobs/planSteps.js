// Each crew's agents, in run order. Keys match jobs.progress written by agents/.
export const PLAN_STEPS = [
  { key: 'trend-scout', agent: 'Trend-scout', task: 'Finding 7 post ideas' },
  { key: 'script-writer', agent: 'Script-writer', task: 'Writing hooks and scripts' },
  { key: 'caption', agent: 'Caption agent', task: 'Writing captions and hashtags' },
]

export const REPURPOSE_STEPS = [
  { key: 'repurposer', agent: 'Repurposer', task: 'Cutting posts from your source' },
  { key: 'caption', agent: 'Caption agent', task: 'Writing captions and hashtags' },
]

/** Each step with state done | active | pending, from a job's progress (may be null). */
export function stepStates(progress, steps = PLAN_STEPS) {
  const completed = new Set(progress?.completed ?? [])
  return steps.map((step) => ({
    ...step,
    state: completed.has(step.key) ? 'done' : progress?.step === step.key ? 'active' : 'pending',
  }))
}

export const stepByKey = (key, steps = PLAN_STEPS) => steps.find((s) => s.key === key)

export const REVIEW_STEPS = [{ key: 'reviewer', agent: 'Reviewer', task: 'Reading your logged results' }]

export const REEL_STEPS = [
  { key: 'watcher', agent: 'Reel watcher', task: 'Sending your video to the model' },
  { key: 'scorer', agent: 'Reach scorer', task: 'Scoring watch time, sends and likes' },
]

export const EDIT_STEPS = [
  { key: 'watcher', agent: 'Reel watcher', task: 'Sending your video to the model' },
  { key: 'editor', agent: 'Edit planner', task: 'Timing cuts, effects and text' },
]

// Reach recovery, on the analytics page.
export const RECOVER_STEPS = [{ key: 'coach', agent: 'Reach coach', task: 'Comparing your posts' }]
