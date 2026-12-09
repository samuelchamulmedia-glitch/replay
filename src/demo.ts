import type { Activity } from './activity.ts'

export const demoYear = 2025
export const demo: Activity[] = Array.from({ length: 148 }, (_, index) => {
  const start = Date.UTC(
    demoYear,
    0,
    2 + Math.floor(index * 2.44),
    index % 4 ? 7 : 18,
  )
  const distance = Math.round(
    3400 + ((index * 1397) % 8800) + index * 28 + (index === 129 ? 10000 : 0),
  )
  const group = index % 5
  return {
    start,
    distance,
    seconds: Math.round((distance / 1000) * (285 + ((index * 23) % 111))),
    ascent: 0,
    segments: [
      Array.from({ length: 84 }, (_, i) => {
        const theta = (i / 83) * Math.PI * 2
        const radius =
          1 + 0.22 * Math.sin(theta * 3 + group) + 0.16 * Math.cos(theta * 5)
        return {
          lat: 8 + group * 0.013 + 0.013 * radius * Math.sin(theta),
          lon: -135 + group * 0.011 + 0.017 * radius * Math.cos(theta),
        }
      }),
    ],
  }
})
