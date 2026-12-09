import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Activity } from '../src/activity.ts'
import { fitRoutes, groupAtlas, plotRoutes } from '../src/routes.ts'
import { makeStories } from '../src/story.ts'

const activity = (lat: number, lon: number, size = 0.003): Activity => ({
  start: Date.UTC(2025, 1, 1),
  distance: 5000,
  seconds: 1800,
  segments: [
    [
      { lat, lon },
      { lat: lat + size, lon },
      { lat: lat + size, lon: lon + size },
      { lat, lon },
    ],
  ],
})

test('a faraway run and a locally longer run do not turn shorter routes into points', () => {
  const plots = plotRoutes([
    activity(8, -135),
    activity(8.001, -135),
    activity(8, -135, 0.07),
    activity(47, 9),
  ]).map((x) => x.plot)
  const panels = groupAtlas(plots)
  assert.deepEqual(panels.map((panel) => panel.routes.length).sort(), [1, 1, 2])
  for (const panel of panels) {
    const drawn = fitRoutes(panel.routes, panel.bounds, 206, 104)
    assert.equal(drawn.length, panel.routes.length)
    for (const line of drawn) {
      const points = line
        .split(' ')
        .map((point) => point.split(',').map(Number))
      const xs = points.map(([x]) => x)
      const ys = points.map(([, y]) => y)
      assert.ok(
        Math.max(
          Math.max(...xs) - Math.min(...xs),
          Math.max(...ys) - Math.min(...ys),
        ) >= 20,
      )
    }
  }
})

test('atlas gives extra panels their own stories and includes every drawable route', () => {
  const runs = Array.from({ length: 8 }, (_, i) => activity(8, -135 + i * 2))
  const atlas = makeStories(
    runs,
    '2025-01-01',
    '2025-12-31',
    'en',
    true,
  ).filter((story) => story.art.kind === 'atlas')
  assert.deepEqual(
    atlas.map((story) => story.label),
    ['Route atlas · 1/2', 'Route atlas · 2/2'],
  )
  assert.deepEqual(
    atlas.map((story) => story.headline),
    ['6 mapped runs', '2 mapped runs'],
  )
})

test('dateline crossings preserve a short trace, and stationary GPS is omitted', () => {
  const crossing = activity(8, 179.999)
  crossing.segments[0][2].lon = -179.998
  const plots = plotRoutes([crossing, activity(8, 5, 0)])
  assert.equal(plots.length, 1)
  assert.ok(plots[0].plot.bounds.right - plots[0].plot.bounds.left < 0.01)
})
