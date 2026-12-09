export const fixtureTime = Date.UTC(2025, 4, 10, 7)
const timestamp = (fixtureTime - Date.UTC(1989, 11, 31)) / 1000

function checksum(bytes: Uint8Array) {
  const table = [
    0, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00,
    0x7800, 0xb401, 0x5000, 0x9c01, 0x8801, 0x4400,
  ]
  let crc = 0
  for (const byte of bytes) {
    crc = (crc >>> 4) ^ table[(crc ^ byte) & 15]
    crc = (crc >>> 4) ^ table[(crc ^ (byte >>> 4)) & 15]
  }
  return crc
}
export function fit({ sport = 1, subSport = 0, littleEndian = true } = {}) {
  const order = littleEndian ? 'LE' : 'BE'
  const def = (local: number, message: number, fields: number[]) =>
    Buffer.from([
      64 + local,
      0,
      littleEndian ? 0 : 1,
      ...(littleEndian ? [message, 0] : [0, message]),
      fields.length / 3,
      ...fields,
    ])
  const record = def(0, 20, [253, 4, 134, 0, 4, 133, 1, 4, 133, 2, 2, 132])
  const point = (time: number, compressed: boolean, delta: number) => {
    const data = Buffer.alloc(compressed ? 11 : 15)
    const offset = compressed ? 1 : 5
    data[0] = compressed ? 128 + (time & 31) : 0
    if (!compressed) data[`writeUInt32${order}`](time, 1)
    data[`writeInt32${order}`](
      Math.round(((8 + delta) / 180) * 2 ** 31),
      offset,
    )
    data[`writeInt32${order}`](Math.round((-135 / 180) * 2 ** 31), offset + 4)
    data[`writeUInt16${order}`](2700, offset + 8)
    return data
  }
  const session = def(
    1,
    18,
    [
      253, 4, 134, 2, 4, 134, 5, 1, 0, 6, 1, 0, 8, 4, 134, 9, 4, 134, 22, 2,
      132,
    ],
  )
  const summary = Buffer.alloc(21)
  summary[0] = 1
  summary[`writeUInt32${order}`](timestamp + 1850, 1)
  summary[`writeUInt32${order}`](timestamp, 5)
  summary[9] = sport
  summary[10] = subSport
  summary[`writeUInt32${order}`](1800000, 11)
  summary[`writeUInt32${order}`](600000, 15)
  summary[`writeUInt16${order}`](50, 19)
  const body = Buffer.concat([
    record,
    point(timestamp, false, 0),
    point(timestamp + 23, true, 0.001),
    session,
    summary,
  ])
  const head = Buffer.alloc(14)
  head[0] = 14
  head[1] = 16
  head.writeUInt32LE(body.length, 4)
  head.write('.FIT', 8)
  head.writeUInt16LE(checksum(head.subarray(0, 12)), 12)
  const fileCrc = Buffer.alloc(2)
  fileCrc.writeUInt16LE(checksum(Buffer.concat([head, body])))
  return Buffer.concat([head, body, fileCrc])
}

const tcxActivity = (sport: string, time: number) => {
  const start = new Date(time).toISOString()
  return `<Activity Sport="${sport}"><Id>${start}</Id><Lap StartTime="${start}"><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>6000</DistanceMeters><Track><Trackpoint><Position><LatitudeDegrees>8</LatitudeDegrees><LongitudeDegrees>-135</LongitudeDegrees></Position></Trackpoint><Trackpoint><Position><LatitudeDegrees>8.001</LatitudeDegrees><LongitudeDegrees>-135</LongitudeDegrees></Position></Trackpoint></Track></Lap></Activity>`
}
export const tcx = Buffer.from(
  `<?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities>${tcxActivity('Running', fixtureTime)}${tcxActivity('Running', fixtureTime + 86_400_000)}${tcxActivity('Biking', fixtureTime)}${tcxActivity('Other', fixtureTime)}</Activities></TrainingCenterDatabase>`,
)
