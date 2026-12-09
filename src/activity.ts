export type Point = { lat?: number; lon?: number; elevation?: number }
export type Activity = {
  start: number
  distance: number
  seconds: number
  ascent?: number
  segments: Point[][]
}

export const day = 86_400_000
export function dateKey(start: number, utc = false) {
  const date = new Date(start)
  if (utc) return date.toISOString().slice(0, 10)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value) => String(value).padStart(2, '0'))
    .join('-')
}

export function mergeActivities(existing: Activity[], incoming: Activity[]) {
  const activities = [...existing, ...incoming].sort(
    (a, b) => a.start - b.start,
  )
  const merged: Activity[] = []
  let duplicates = 0
  for (const activity of activities) {
    let match = -1
    for (
      let i = merged.length - 1;
      i >= 0 && activity.start - merged[i].start <= 90_000;
      i--
    ) {
      const candidate = merged[i]
      if (
        Math.abs(candidate.distance - activity.distance) <=
          Math.max(50, activity.distance * 0.025) &&
        Math.abs(candidate.seconds - activity.seconds) <=
          Math.max(30, activity.seconds * 0.08)
      ) {
        match = i
        break
      }
    }
    if (match < 0) merged.push(activity)
    else {
      duplicates++
      const candidate = merged[match]
      const coverage = (run: Activity) =>
        run.segments.reduce(
          (count, points) => count + points.filter(hasPosition).length,
          0,
        )
      merged[match] = {
        ...candidate,
        ascent: candidate.ascent ?? activity.ascent,
        segments:
          coverage(activity) > coverage(candidate)
            ? activity.segments
            : candidate.segments.length
              ? candidate.segments
              : activity.segments,
      }
    }
  }
  return { activities: merged, duplicates }
}

export const hasPosition = (
  p: Point,
): p is Point & { lat: number; lon: number } =>
  p.lat != null &&
  p.lon != null &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lon) <= 180

export function estimateAscent(segments: Point[][]) {
  let ascent = 0
  let samples = 0
  for (const segment of segments) {
    let baseline: number | undefined
    for (const point of segment) {
      if (point.elevation == null) {
        baseline = undefined
        continue
      }
      if (baseline != null) {
        samples++
        if (Math.abs(point.elevation - baseline) < 3) continue
        ascent += Math.max(0, point.elevation - baseline)
      }
      baseline = point.elevation
    }
  }
  return samples >= 8 ? ascent : undefined
}
