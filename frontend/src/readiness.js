// Readiness states and helpers shared by the dashboard views

// Readiness states in display order, each mapped to one meaningful colour
export const READINESS_META = [
  { value: 'Currently Performing Well', short: 'Performing well', tone: 'well' },
  { value: 'Improving', short: 'Improving', tone: 'improving' },
  { value: 'Needs Practice', short: 'Needs practice', tone: 'practice' },
  { value: 'Needs Revision', short: 'Needs revision', tone: 'revision' },
  { value: 'Not Yet Assessed', short: 'Not assessed', tone: 'none' },
]

export const readinessMeta = (status) =>
  READINESS_META.find((m) => m.value === status) || READINESS_META[READINESS_META.length - 1]

export function readinessCounts(topics) {
  return READINESS_META.map((m) => ({
    ...m,
    count: topics.filter((t) => readinessMeta(t.readinessStatus).value === m.value).length,
  }))
}
