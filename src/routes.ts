import { hasPosition, type Activity } from './activity.ts'

type Coordinate = [number, number]
type Bounds = { left: number; right: number; top: number; bottom: number }
export type RoutePlot = {
  lines: Coordinate[][]
  bounds: Bounds
  start: Coordinate
}
// Keep endpoints while bounding the size of each drawable trace.
function sample<T>(items: T[], limit: number) {
  if (items.length <= limit) return items
  return Array.from(
    { length: limit },
    (_, index) => items[Math.round((index * (items.length - 1)) / (limit - 1))],
  )
}
function union(a: Bounds, b: Bounds): Bounds {
  return {
    left: Math.min(a.left, b.left),
    right: Math.max(a.right, b.right),
    top: Math.min(a.top, b.top),
    bottom: Math.max(a.bottom, b.bottom),
  }
}
const lonScale = (bounds: Bounds) =>
  Math.max(0.001, Math.cos(((bounds.top + bounds.bottom) * Math.PI) / 360))
const wrap = (degrees: number) => (((degrees % 360) + 540) % 360) - 180

export function plotRoutes(runs: Activity[]) {
  return runs.flatMap((run) => {
    const lines: Coordinate[][] = []
    let origin: number | undefined
    let start: Coordinate | undefined
    let bounds: Bounds | undefined
    for (const segment of run.segments) {
      let line: Coordinate[] = []
      const finishLine = () => {
        if (line.length > 1) lines.push(sample(line, 400))
        line = []
      }
      for (const point of segment) {
        if (!hasPosition(point)) {
          finishLine()
          continue
        }
        origin ??= point.lon
        start ??= [point.lon, point.lat]
        const x = wrap(point.lon - origin)
        const y = -point.lat
        const last = line.at(-1)
        if (last?.[0] !== x || last[1] !== y) line.push([x, y])
      }
      finishLine()
    }
    if (!start || !lines.length) return []
    for (const line of lines)
      for (const [x, y] of line) {
        const point = { left: x, right: x, top: y, bottom: y }
        bounds = bounds ? union(bounds, point) : point
      }
    return [{ run, plot: { lines, bounds: bounds!, start } }]
  })
}

export function fitRoute(route: RoutePlot, width: number, height: number) {
  const { bounds } = route
  const xScale = lonScale(bounds)
  const scale = Math.min(
    width / ((bounds.right - bounds.left) * xScale || Number.MIN_VALUE),
    height / (bounds.bottom - bounds.top || Number.MIN_VALUE),
  )
  const centerX = (bounds.left + bounds.right) / 2
  const centerY = (bounds.top + bounds.bottom) / 2
  return route.lines.map((line) =>
    line
      .map(([x, y]) =>
        [
          (width / 2 + (x - centerX) * xScale * scale).toFixed(2),
          (height / 2 + (y - centerY) * scale).toFixed(2),
        ].join(','),
      )
      .join(' '),
  )
}
