import { hasPosition, type Point } from './activity.ts'
import type { Art } from './story.ts'

const bounds = (values: number[]) =>
  values.reduce(
    ([min, max], value) => [Math.min(min, value), Math.max(max, value)],
    [Infinity, -Infinity],
  )
const sample = <T,>(values: T[], limit: number) =>
  values.length <= limit
    ? values
    : Array.from(
        { length: limit },
        (_, i) => values[Math.round((i * (values.length - 1)) / (limit - 1))],
      )
const pointAt = (angle: number, radius: number) => [
  250 + radius * Math.cos(angle),
  220 + radius * Math.sin(angle),
]

function mappedPaths(routes: Point[][][]) {
  const paths = sample(routes, 180).flatMap((route) =>
    sample(route, 80).flatMap((segment) => {
      const lines: (Point & { lat: number; lon: number })[][] = [[]]
      for (const point of segment) {
        const line = lines[lines.length - 1]
        if (hasPosition(point)) line.push(point)
        else if (line.length) lines.push([])
      }
      return lines
        .filter((line) => line.length > 1)
        .map((line) => sample(line, 800))
    }),
  )
  const first = paths[0]?.[0]
  if (!first) return []
  const xScale = Math.max(0.001, Math.cos((first.lat * Math.PI) / 180))
  const coords = paths.map((path) =>
    path.map((point) => [
      (((point.lon - first.lon + 540) % 360) - 180) * xScale,
      -point.lat,
    ]),
  )
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity
  for (const path of coords)
    for (const [x, y] of path) {
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  const scale = Math.min(
    390 / Math.max(x1 - x0, 0.000001),
    334 / Math.max(y1 - y0, 0.000001),
  )
  return coords.map((path) =>
    path
      .map(
        ([x, y]) =>
          `${(250 + (x - (x0 + x1) / 2) * scale).toFixed(1)},${(220 + (y - (y0 + y1) / 2) * scale).toFixed(1)}`,
      )
      .join(' '),
  )
}

export function Artwork({
  art,
  ink = 'currentColor',
}: {
  art: Art
  ink?: string
}) {
  if (art.kind === 'route' || art.kind === 'atlas') {
    return (
      <svg aria-hidden="true" viewBox="0 0 500 440" fill="none" stroke={ink}>
        <path d="M250 36v366M55 220h390" opacity=".25" strokeDasharray="3 7" />
        {mappedPaths(art.paths).map((points, i) => (
          <polyline
            key={i}
            points={points}
            opacity={art.kind === 'route' ? 1 : 0.58}
            strokeWidth={art.kind === 'route' ? 5 : 2.3}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </svg>
    )
  }
  if (!('values' in art)) return null
  const { kind, values } = art
  const [low, high] = bounds(values)
  const max = Math.max(1, high)
  let contents
  switch (kind) {
    case 'dots':
      contents = values.map((value, i) => {
        const r = 188 * Math.sqrt((i + 0.5) / values.length)
        const [cx, cy] = pointAt(i * 2.3999632297, r)
        const size =
          Math.min(20, 152 / Math.sqrt(values.length)) *
          (0.34 + (0.66 * value) / max)
        return (
          <circle
            key={i}
            cx={cx.toFixed(2)}
            cy={cy.toFixed(2)}
            r={size.toFixed(2)}
            fill={ink}
            opacity={0.33 + (0.67 * value) / max}
          />
        )
      })
      break
    case 'bars': {
      const bars =
        values.length <= 110
          ? values
          : Array.from({ length: 110 }, (_, i) => {
              const bin = values.slice(
                Math.floor((i * values.length) / 110),
                Math.floor(((i + 1) * values.length) / 110),
              )
              return Math.max(...bin)
            })
      const step = 406 / bars.length
      contents = (
        <>
          <path
            d="M47 352h406M47 220h406M47 88h406"
            stroke={ink}
            opacity=".24"
            strokeDasharray="5 7"
          />
          {bars.map((value, i) => (
            <rect
              key={i}
              x={47 + i * step}
              y={352 - (264 * value) / max}
              width={step * 0.73}
              height={Math.max(2, (264 * value) / max)}
              fill={ink}
              opacity={value === high ? 1 : 0.56}
            />
          ))}
        </>
      )
      break
    }
    case 'clock':
      contents = (
        <>
          <circle
            cx="250"
            cy="220"
            r="104"
            fill="none"
            stroke={ink}
            opacity=".4"
          />
          {values.map((value, i) => {
            const a = (i / 24) * 2 * Math.PI - Math.PI / 2
            const [x1, y1] = pointAt(a, 113)
            const [x2, y2] = pointAt(a, 124 + (65 * value) / max)
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={ink}
                strokeWidth={value === high ? 9 : 4}
                strokeLinecap="round"
              />
            )
          })}
          <text
            x="250"
            y="230"
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="32"
            fontWeight="700"
            fill={ink}
          >
            24H
          </text>
        </>
      )
      break
    case 'rings': {
      const rings =
        values.length > 1
          ? values
          : Array.from({ length: 10 }, (_, i) => (values[0] * (i + 1)) / 10)
      contents = rings.map((value, i) => (
        <ellipse
          key={i}
          cx={250 + i * 4}
          cy="220"
          rx={15 + (170 * value) / max}
          ry={10 + (115 * value) / max}
          transform="rotate(-32 250 220)"
          fill="none"
          stroke={ink}
          strokeWidth={i === rings.length - 1 ? 5 : 2}
        />
      ))
      break
    }
    case 'profile': {
      const profile = sample(values, 350)
      const line = profile
        .map(
          (value, i) =>
            `${44 + (412 * i) / (profile.length - 1)},${344 - (240 * (value - low)) / Math.max(1, high - low)}`,
        )
        .join(' ')
      contents = (
        <>
          <polygon points={`44,350 ${line} 456,350`} fill={ink} opacity=".3" />
          <polyline
            points={line}
            fill="none"
            stroke={ink}
            strokeWidth="4"
            strokeLinejoin="round"
          />
        </>
      )
      break
    }
    case 'dna':
      contents = values.map((value, i) => {
        const wave = Math.sin(i * 0.47) * (60 + (77 * value) / max)
        const x = 49 + i * 17.5
        return (
          <g key={i}>
            <line
              x1={x}
              x2={x}
              y1={220 - wave}
              y2={220 + wave}
              stroke={ink}
              opacity=".42"
              strokeWidth="2"
            />
            <circle
              cx={x}
              cy={220 - wave}
              r={5 + (6 * value) / max}
              fill={ink}
            />
            <circle cx={x} cy={220 + wave} r="5" fill={ink} />
          </g>
        )
      })
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 500 440">
      {contents}
    </svg>
  )
}

export function CoverArt() {
  return (
    <svg
      viewBox="0 0 620 540"
      preserveAspectRatio="xMidYMid slice"
      className="cover-svg"
      aria-hidden="true"
    >
      <defs>
        <pattern id="grid" width="33" height="33" patternUnits="userSpaceOnUse">
          <path
            d="M33 0H0V33"
            stroke="#171717"
            strokeOpacity=".11"
            fill="none"
          />
        </pattern>
        <path
          id="track-type"
          d="M140 333C118 276 175 189 271 146S467 92 492 156"
        />
      </defs>
      <path fill="#BCA7FF" d="M0 0h620v540H0z" />
      <path fill="url(#grid)" d="M0 0h620v540H0z" />
      <g transform="rotate(-29 310 270)">
        {Array.from({ length: 11 }, (_, i) => (
          <rect
            key={i}
            x={56 + i * 13}
            y={109 + i * 13}
            width={508 - i * 26}
            height={322 - i * 26}
            rx={161 - i * 12}
            fill={i === 7 ? '#2923BA' : 'none'}
            stroke={i === 7 ? '#2923BA' : '#171717'}
            strokeWidth={i === 0 ? 2.3 : 1.2}
          />
        ))}
        <path
          d="m271 270 35-22v44zm46 0 35-22v44z"
          fill="#D9FA38"
          transform="translate(623 540) rotate(180)"
        />
        <path d="M310 102v53m0 231v51" stroke="#171717" strokeWidth="2" />
      </g>
      <text
        fill="#171717"
        fontSize="10"
        fontFamily="monospace"
        fontWeight="bold"
        letterSpacing="3"
      >
        <textPath href="#track-type" startOffset="13%">
          R E P L A Y / R U N N I N G
        </textPath>
      </text>
      <circle
        cx="459"
        cy="143"
        r="11"
        fill="#FF7044"
        stroke="#171717"
        strokeWidth="2"
      />
      <circle
        cx="177"
        cy="395"
        r="8"
        fill="#D9FA38"
        stroke="#171717"
        strokeWidth="2"
      />
      <path
        d="M39 64h24m-12-12v24m510 406h24m-12-12v24M39 482h24m-12-12v24m510-418h24m-12-12v24"
        stroke="#171717"
        strokeWidth="1.5"
      />
    </svg>
  )
}
