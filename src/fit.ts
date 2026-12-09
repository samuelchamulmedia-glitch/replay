import { type Activity, type Point, estimateAscent } from './activity.ts'

type Field = { number: number; size: number; type: number }
type Definition = {
  message: number
  littleEndian: boolean
  fields: Field[]
  developerBytes: number
}
const runningSubSports = new Set([0, 1, 2, 3, 4, 45, 58, 59, 67, 254])
const epoch = Date.UTC(1989, 11, 31)
function crc(bytes: Uint8Array) {
  let value = 0
  for (const byte of bytes) {
    value ^= byte
    for (let bit = 0; bit < 8; bit++)
      value = value & 1 ? (value >>> 1) ^ 0xa001 : value >>> 1
  }
  return value
}

export function parseFit(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const activities: Activity[] = []
  let skipped = 0
  let offset = 0
  while (offset < bytes.length) {
    const base = offset
    const header = bytes[offset]
    if (
      bytes.length - offset < 14 ||
      (header !== 12 && header !== 14) ||
      String.fromCharCode(...bytes.subarray(offset + 8, offset + 12)) !== '.FIT'
    )
      throw Error('invalid')
    const end = base + header + view.getUint32(base + 4, true)
    if (end + 2 > bytes.length) throw Error('invalid')
    if (
      header === 14 &&
      view.getUint16(base + 12, true) &&
      crc(bytes.subarray(base, base + 14))
    )
      throw Error('invalid')
    if (crc(bytes.subarray(base, end + 2))) throw Error('invalid')
    offset += header
    const definitions = new Map<number, Definition>()
    const sessions: Map<number, number>[] = []
    const records: { time: number; point: Point }[] = []
    let timestamp: number | undefined
    const u8 = () => {
      if (offset >= end) throw Error('invalid')
      return view.getUint8(offset++)
    }
    const skip = (size: number) => {
      offset += size
      if (offset > end) throw Error('invalid')
    }
    while (offset < end) {
      const flags = u8()
      const compressed = Boolean(flags & 128)
      const local = compressed ? (flags >> 5) & 3 : flags & 15
      if (!compressed && flags & 64) {
        u8()
        const architecture = u8()
        if (architecture > 1) throw Error('invalid')
        const littleEndian = architecture === 0
        skip(2)
        const message = view.getUint16(offset - 2, littleEndian)
        const count = u8()
        const fields = Array.from({ length: count }, () => ({
          number: u8(),
          size: u8(),
          type: u8() & 31,
        }))
        let developerBytes = 0
        if (flags & 32) {
          const count = u8()
          for (let i = 0; i < count; i++) {
            u8()
            developerBytes += u8()
            u8()
          }
        }
        definitions.set(local, {
          message,
          littleEndian,
          fields,
          developerBytes,
        })
        continue
      }
      const definition = definitions.get(local)
      if (!definition) throw Error('invalid')
      const data = new Map<number, number>()
      if (compressed) {
        if (
          timestamp == null ||
          definition.fields[0]?.number !== 253 ||
          definition.fields[0].size !== 4
        )
          throw Error('invalid')
        timestamp += ((flags & 31) - (timestamp & 31) + 32) & 31
        data.set(253, timestamp)
      }
      for (const field of compressed
        ? definition.fields.slice(1)
        : definition.fields) {
        const position = offset
        skip(field.size)
        let value: number | undefined
        switch (field.type) {
          case 0:
          case 2:
            if (field.size && bytes[position] !== 255) value = bytes[position]
            break
          case 4:
            if (field.size >= 2) {
              const n = view.getUint16(position, definition.littleEndian)
              if (n !== 65535) value = n
            }
            break
          case 5:
            if (field.size >= 4) {
              const n = view.getInt32(position, definition.littleEndian)
              if (n !== 2147483647) value = n
            }
            break
          case 6:
            if (field.size >= 4) {
              const n = view.getUint32(position, definition.littleEndian)
              if (n !== 4294967295) value = n
            }
            break
        }
        if (value != null) data.set(field.number, value)
      }
      skip(definition.developerBytes)
      timestamp = data.get(253) ?? timestamp
      if (definition.message === 18) sessions.push(data)
      if (definition.message === 20 && data.has(253)) {
        if (records.length >= 1_000_000) throw Error('limit')
        const lat = data.get(0),
          lon = data.get(1),
          alt = data.get(78) ?? data.get(2)
        records.push({
          time: data.get(253)!,
          point: {
            lat: lat == null ? undefined : (lat * 180) / 2 ** 31,
            lon: lon == null ? undefined : (lon * 180) / 2 ** 31,
            elevation: alt == null ? undefined : alt / 5 - 500,
          },
        })
      }
    }
    records.sort((a, b) => a.time - b.time)
    for (const session of sessions) {
      // FIT sport 1 is running. Allow its recorded variants and missing sub-sports.
      if (session.get(5) !== 1 || !runningSubSports.has(session.get(6) ?? 0)) {
        skipped++
        continue
      }
      const start = session.get(2),
        finish = session.get(253)
      const seconds = (session.get(8) ?? session.get(7) ?? 0) / 1000
      const distance = (session.get(9) ?? 0) / 100
      if (start == null || !seconds || !distance) {
        skipped++
        continue
      }
      const segments: Point[][] = []
      let last = -Infinity
      for (const record of records) {
        if (record.time < start) continue
        if (
          record.time >
          (finish ?? start + (session.get(7) ?? seconds * 1000) / 1000)
        )
          break
        if (record.time - last > 120) segments.push([])
        segments[segments.length - 1].push(record.point)
        last = record.time
      }
      activities.push({
        start: epoch + start * 1000,
        seconds,
        distance,
        segments,
        ascent: session.get(22) ?? estimateAscent(segments),
      })
    }
    if (!sessions.length) skipped++
    offset = end + 2
  }
  return { activities, skipped }
}
