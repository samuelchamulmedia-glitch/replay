import { estimateAscent, type Activity, type Point } from './activity.ts'
const children = (node: Element, name: string) =>
  Array.from(node.children).filter((child) => child.localName === name)
const child = (node: Element, name: string) => children(node, name)[0]
const number = (node: Element | undefined, name: string) => {
  const raw = node && child(node, name)?.textContent?.trim()
  const value = raw ? Number(raw) : NaN
  return Number.isFinite(value) ? value : undefined
}

export function parseTcx(bytes: Uint8Array) {
  const bigEndian = bytes[0] === 254 && bytes[1] === 255
  const littleEndian = bytes[0] === 255 && bytes[1] === 254
  const source = new TextDecoder(
    bigEndian ? 'utf-16be' : littleEndian ? 'utf-16le' : 'utf-8',
  ).decode(bytes)
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw Error('invalid')
  const xml = new DOMParser().parseFromString(source, 'application/xml')
  if (
    xml.documentElement.localName !== 'TrainingCenterDatabase' ||
    xml.getElementsByTagName('parsererror').length
  )
    throw Error('invalid')
  const list = Array.from(xml.getElementsByTagNameNS('*', 'Activity'))
  const activities: Activity[] = []
  let skipped = 0
  for (const entry of list) {
    if (entry.getAttribute('Sport')?.trim().toLowerCase() !== 'running') {
      skipped++
      continue
    }
    const laps = children(entry, 'Lap')
    const earliest = laps
      .map((lap) => Date.parse(lap.getAttribute('StartTime') ?? ''))
      .filter(Number.isFinite)
      .sort((a, b) => a - b)[0]
    const id = Date.parse(child(entry, 'Id')?.textContent ?? '')
    const start = Number.isFinite(id) ? id : earliest
    const seconds = laps.reduce(
      (total, lap) => total + Math.max(0, number(lap, 'TotalTimeSeconds') ?? 0),
      0,
    )
    const distance = laps.reduce(
      (total, lap) => total + Math.max(0, number(lap, 'DistanceMeters') ?? 0),
      0,
    )
    if (!Number.isFinite(start) || !seconds || !distance) {
      skipped++
      continue
    }
    const segments: Point[][] = laps.flatMap((lap) =>
      children(lap, 'Track').map((track) =>
        children(track, 'Trackpoint').map((point) => {
          const position = child(point, 'Position')
          return {
            lat: number(position, 'LatitudeDegrees'),
            lon: number(position, 'LongitudeDegrees'),
            elevation: number(point, 'AltitudeMeters'),
          }
        }),
      ),
    )
    activities.push({
      start,
      seconds,
      distance,
      ascent: estimateAscent(segments),
      segments,
    })
  }
  return { activities, skipped: skipped || (list.length === 0 ? 1 : 0) }
}
