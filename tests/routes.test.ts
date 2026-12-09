import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Activity } from '../src/activity.ts'
import { fitRoute, plotRoutes } from '../src/routes.ts'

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

test('a distant activity does not affect the fitted fingerprint', () => {
  const local = activity(8, -135)
  const first = plotRoutes([local])[0].plot
  const second = plotRoutes([activity(47, 9), local])[1].plot
  assert.deepEqual(fitRoute(first, 390, 334), fitRoute(second, 390, 334))
})

test('dateline crossings preserve a short trace, and stationary GPS is omitted', () => {
  const crossing = activity(8, 179.999)
  crossing.segments[0][2].lon = -179.998
  const plots = plotRoutes([crossing, activity(8, 5, 0)])
  assert.equal(plots.length, 1)
  assert.ok(plots[0].plot.bounds.right - plots[0].plot.bounds.left < 0.01)
})
