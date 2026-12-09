import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fit, fixtureTime } from './fixtures.ts'
import { parseFit } from '../src/fit.ts'
import { mergeActivities, type Activity } from '../src/activity.ts'
import { makeStories } from '../src/story.ts'
import { demo } from '../src/demo.ts'

test('FIT reads big and little endian definitions, compressed records, ascent and timer duration', () => {
  for (const littleEndian of [true, false]) {
    const { activities, skipped } = parseFit(fit({ littleEndian }))
    const [run] = activities
    assert.equal(skipped, 0)
    assert.equal(run.start, fixtureTime)
    assert.equal(run.distance, 6000)
    assert.equal(run.seconds, 1800)
    assert.equal(run.ascent, 50)
    assert.equal(run.segments[0].length, 2)
    assert.ok(Math.abs(run.segments[0][1].lat! - 8.001) < 0.000001)
  }
})

test('FIT rejects bad integrity and excludes non-running sessions', () => {
  const broken = fit()
  broken[20] ^= 1
  assert.throws(() => parseFit(broken))
  assert.throws(() => parseFit(fit().subarray(0, -1)))
  for (const sport of [2, 17, 26])
    assert.deepEqual(parseFit(fit({ sport })), { activities: [], skipped: 1 })
  for (const subSport of [7, 15, 27, 30, 31, 43, 124])
    assert.equal(parseFit(fit({ subSport })).skipped, 1)
  for (const subSport of [1, 3, 4, 45, 67])
    assert.equal(parseFit(fit({ subSport })).activities.length, 1)
})

test('duplicate exports coalesce while preserving route geometry and leaving nearby distinct runs', () => {
  const [reference] = parseFit(fit()).activities
  const first = { ...reference, segments: [], ascent: undefined }
  const duplicate = {
    ...reference,
    start: reference.start + 20_000,
    distance: 6010,
  }
  const distinct = {
    ...reference,
    start: reference.start + 55_000,
    distance: 5000,
  }
  const { activities, duplicates } = mergeActivities(
    [first],
    [distinct, duplicate],
  )
  assert.equal(duplicates, 1)
  assert.equal(activities.length, 2)
  assert.equal(activities[0].ascent, 50)
  assert.deepEqual(activities[0].segments, reference.segments)
})

test('sparse, filtered and Spanish stories remain grounded in selected activities', () => {
  const sparse: Activity = {
    start: fixtureTime,
    distance: 800,
    seconds: 300,
    segments: [],
  }
  assert.deepEqual(
    makeStories([sparse], '2026-01-01', '2026-12-31', 'en', true),
    [],
  )
  const stories = makeStories([sparse], '2025-05-10', '2025-05-10', 'es', true)
  assert.deepEqual(
    stories.map((story) => story.id),
    ['distance', 'longest', 'summary'],
  )
  assert.match(stories[0].headline, /0,8 km/)
})

test('synthetic year produces real counts, routes, and a transparent identity explanation', () => {
  const stories = makeStories(demo, '2025-01-01', '2025-12-31', 'en', true)
  assert.match(stories[0].detail, /148 times/)
  assert.ok(stories.some((story) => story.id === 'pulse'))
  assert.deepEqual(
    stories
      .filter((story) => story.art.kind === 'route')
      .map((story) => story.id),
    ['fingerprint'],
  )
  assert.ok(stories.every((story) => !story.id.startsWith('atlas')))
  assert.match(
    stories.find((story) => story.id === 'identity')!.detail,
    /4 or more geographic grid cells/,
  )
})
