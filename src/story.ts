import { dateKey, day, type Activity } from './activity.ts'
import {
  groupAtlas,
  plotRoutes,
  type AtlasPanel,
  type RoutePlot,
} from './routes.ts'

export type Language = 'en' | 'es'
export const tr = (language: Language, en: string, es: string) =>
  language === 'es' ? es : en
export type Art =
  | {
      kind: 'dots' | 'bars' | 'clock' | 'rings' | 'dna' | 'profile'
      values: number[]
    }
  | { kind: 'route'; plot: RoutePlot }
  | { kind: 'atlas'; panels: AtlasPanel[] }
export type Story = {
  id: string
  label: string
  headline: string
  detail: string
  color: string
  art: Art
}
export const palette = {
  acid: '#D9FA38',
  blue: '#2923BA',
  orange: '#FF7044',
  crimson: '#C6284E',
  lavender: '#BCA7FF',
  cream: '#EDE9DC',
  black: '#171717',
}
export const inkFor = (color: string) =>
  color === palette.blue || color === palette.crimson ? '#fff' : palette.black
const total = (values: number[]) => values.reduce((a, b) => a + b, 0)
const peak = (values: number[]) => values.indexOf(Math.max(...values))
const monthsBetween = (start: string, end: string) => {
  const months: string[] = []
  const [year, month] = start.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, 1))
  while (date.toISOString().slice(0, 7) <= end.slice(0, 7)) {
    months.push(date.toISOString().slice(0, 7))
    date.setUTCMonth(date.getUTCMonth() + 1)
  }
  return months
}

export function makeStories(
  input: Activity[],
  start: string,
  end: string,
  language: Language,
  utc = false,
) {
  const runs = input
    .filter(
      (run) =>
        dateKey(run.start, utc) >= start && dateKey(run.start, utc) <= end,
    )
    .sort((a, b) => a.start - b.start)
  if (!runs.length) return []
  const t = (en: string, es: string) => tr(language, en, es)
  const n = (value: number, digits = 0) =>
    new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(
      value,
    )
  const km = (meters: number) => n(meters / 1000, 1) + ' km'
  const fmtDate = (
    date: number,
    options: Intl.DateTimeFormatOptions,
    forceUtc = utc,
  ) =>
    new Intl.DateTimeFormat(language, {
      ...options,
      timeZone: forceUtc ? 'UTC' : undefined,
    }).format(date)
  const distance = total(runs.map((run) => run.distance))
  const minutes = Math.round(total(runs.map((run) => run.seconds)) / 60)
  const duration =
    minutes >= 60
      ? n(Math.floor(minutes / 60)) + ' h ' + n(minutes % 60) + ' min'
      : n(minutes) + ' min'
  const longest = runs.reduce((a, b) => (a.distance >= b.distance ? a : b))
  const pace = (run: Activity) => run.seconds / (run.distance / 1000)
  const paceRuns = runs.filter((run) => run.distance >= 1000)
  const fastest = paceRuns.reduce<Activity | undefined>(
    (a, b) => (!a || pace(b) < pace(a) ? b : a),
    undefined,
  )
  const months = monthsBetween(start, end)
  const monthIndices = new Map(months.map((month, index) => [month, index]))
  const monthly = months.map(() => 0)
  const hours = Array<number>(24).fill(0)
  const weekdays = Array<number>(7).fill(0)
  const dates = [...new Set(runs.map((run) => dateKey(run.start, utc)))]
  for (const run of runs) {
    monthly[monthIndices.get(dateKey(run.start, utc).slice(0, 7))!] +=
      run.distance
    const date = new Date(run.start)
    hours[utc ? date.getUTCHours() : date.getHours()]++
    weekdays[utc ? date.getUTCDay() : date.getDay()]++
  }
  const stories: Story[] = []
  const add = (
    id: string,
    label: string,
    headline: string,
    detail: string,
    color: string,
    art: Art,
  ) => stories.push({ id, label, headline, detail, color, art })
  add(
    'distance',
    t('Activity constellation', 'Constelación de carreras'),
    km(distance),
    t(
      `You ran ${n(runs.length)} ${runs.length === 1 ? 'time' : 'times'} and spent ${duration} in motion. Each dot is one run.`,
      `Corriste ${n(runs.length)} ${runs.length === 1 ? 'vez' : 'veces'} y pasaste ${duration} en movimiento. Cada punto es una carrera.`,
    ),
    palette.acid,
    { kind: 'dots', values: runs.map((run) => run.distance) },
  )
  add(
    'longest',
    t('The long run', 'La carrera más larga'),
    km(longest.distance),
    t('Your longest run started on ', 'Tu carrera más larga empezó el ') +
      fmtDate(longest.start, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }) +
      '.',
    palette.lavender,
    { kind: 'rings', values: [longest.distance / 1000] },
  )
  if (fastest) {
    const seconds = Math.round(pace(fastest))
    add(
      'pace',
      t('Fastest average pace', 'Mejor ritmo promedio'),
      `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} /km`,
      t(
        `Your quickest recorded average over a run of at least 1 km. You held it over ${km(fastest.distance)}.`,
        `Tu mejor promedio en una carrera de al menos 1 km. Lo mantuviste durante ${km(fastest.distance)}.`,
      ),
      palette.orange,
      { kind: 'bars', values: paceRuns.map((run) => 3600 / pace(run)) },
    )
  }
  if (monthly.filter(Boolean).length > 1) {
    const index = peak(monthly)
    const month = fmtDate(
      Date.parse(months[index] + '-01'),
      { month: 'long', ...(months.length > 12 && { year: 'numeric' }) },
      true,
    )
    add(
      'pulse',
      t('Annual pulse', 'Pulso anual'),
      month,
      t(
        `Your highest-distance month logged ${km(monthly[index])}.`,
        `En tu mes con mayor distancia registraste ${km(monthly[index])}.`,
      ),
      palette.blue,
      { kind: 'bars', values: monthly },
    )
  }
  const hour = peak(hours),
    weekday = peak(weekdays)
  const favoriteHour =
    hours[hour] >= 2 &&
    hours.filter((value) => value === hours[hour]).length === 1
  const favoriteDay =
    weekdays[weekday] >= 2 &&
    weekdays.filter((value) => value === weekdays[weekday]).length === 1
  const hourName = fmtDate(
    Date.UTC(2025, 0, 1, hour),
    { hour: 'numeric', minute: '2-digit' },
    true,
  )
  const weekdayName = fmtDate(
    Date.UTC(2025, 0, 5 + weekday),
    { weekday: 'long' },
    true,
  )
  if (runs.length >= 4 && (favoriteHour || favoriteDay)) {
    const details = [
      favoriteHour &&
        t(
          `${n(hours[hour])} runs started in this hour.`,
          `${n(hours[hour])} carreras comenzaron a esta hora.`,
        ),
      favoriteDay &&
        t(
          `${weekdayName} was your most frequent running day (${n(weekdays[weekday])} runs).`,
          `${weekdayName} fue tu día más frecuente (${n(weekdays[weekday])} carreras).`,
        ),
    ].filter(Boolean)
    add(
      'rhythm',
      t('Circadian signature', 'Firma circadiana'),
      favoriteHour ? hourName : weekdayName,
      details.join(' '),
      palette.cream,
      { kind: 'clock', values: hours },
    )
  }
  const milestones = [
    5, 10, 15, 21.0975, 30, 42.195, 50, 80, 100, 160.934,
  ].filter((m) => m * 1000 <= longest.distance)
  if (milestones.length) {
    const top = milestones.at(-1)!
    const first = runs.find((run) => run.distance >= top * 1000)!
    add(
      'milestones',
      t('Distance milestones', 'Hitos de distancia'),
      km(top * 1000),
      t(
        'Your first run at or above this milestone was on ',
        'Tu primera carrera que alcanzó este hito fue el ',
      ) +
        fmtDate(first.start, { day: 'numeric', month: 'long' }) +
        '.',
      palette.orange,
      { kind: 'rings', values: milestones },
    )
  }
  const weekOf = (key: string) => {
    const date = new Date(key)
    return Date.parse(key) - ((date.getUTCDay() + 6) % 7) * day
  }
  const weeks = new Set(dates.map(weekOf))
  const weeksInRange = (weekOf(end) - weekOf(start)) / (day * 7) + 1
  if (weeks.size >= 3)
    add(
      'consistency',
      t('Showing up', 'Seguiste volviendo'),
      t(`${n(weeks.size)} active weeks`, `${n(weeks.size)} semanas activas`),
      t(
        `You logged runs on ${n(dates.length)} days across the ${n(weeksInRange)} calendar weeks in this recap.`,
        `Registraste carreras en ${n(dates.length)} días de las ${n(weeksInRange)} semanas del período.`,
      ),
      palette.cream,
      { kind: 'dots', values: dates.map(() => 1) },
    )
  if (runs.length >= 6) {
    const count = Math.floor(runs.length / 3)
    const early = Math.max(...runs.slice(0, count).map((run) => run.distance))
    const late = Math.max(...runs.slice(-count).map((run) => run.distance))
    if (late >= early * 1.15)
      add(
        'growth',
        t('Endurance progression', 'Progresión de distancia'),
        '+' + km(late - early),
        t(
          `Your longest run in the final third grew from ${km(early)} to ${km(late)} compared with the first third of runs.`,
          `Tu mayor distancia pasó de ${km(early)} a ${km(late)} al comparar el primer y el último tercio de tus carreras.`,
        ),
        palette.lavender,
        { kind: 'rings', values: [early, late] },
      )
  }
  const gaps = dates
    .slice(1)
    .map((key, i) => (Date.parse(key) - Date.parse(dates[i])) / day - 1)
  if (gaps.length && Math.max(...gaps) >= 14) {
    const max = peak(gaps)
    add(
      'comeback',
      t('Back in motion', 'De vuelta en movimiento'),
      t(`${n(gaps[max])} days`, `${n(gaps[max])} días`),
      t(
        'After that many days without a recorded run, you ran again on ',
        'Tras ese número de días sin carreras registradas, volviste a correr el ',
      ) +
        fmtDate(
          Date.parse(dates[max + 1]),
          { day: 'numeric', month: 'long' },
          true,
        ) +
        '.',
      palette.blue,
      { kind: 'bars', values: gaps },
    )
  }
  const altitude = runs.filter((run) => (run.ascent ?? 0) > 0)
  const ascent = total(altitude.map((run) => run.ascent!))
  const mostAscent = altitude.reduce<Activity | undefined>(
    (a, b) => (!a || b.ascent! > a.ascent! ? b : a),
    undefined,
  )
  if (mostAscent) {
    const profile = mostAscent.segments
      .flat()
      .flatMap((point) => (point.elevation == null ? [] : [point.elevation]))
    add(
      'elevation',
      t('Climbing season', 'Temporada de ascensos'),
      n(ascent) + ' m',
      t(
        `Recorded or estimated ascent across ${n(altitude.length)} runs with positive elevation gain.`,
        `Ascenso registrado o estimado en ${n(altitude.length)} carreras con desnivel positivo.`,
      ),
      palette.crimson,
      profile.length > 1
        ? { kind: 'profile', values: profile }
        : { kind: 'bars', values: altitude.map((run) => run.ascent!) },
    )
  }
  const mapped = plotRoutes(runs)
  const route = mapped.reduce<(typeof mapped)[number] | undefined>(
    (a, b) => (!a || b.run.distance > a.run.distance ? b : a),
    undefined,
  )
  if (route)
    add(
      'fingerprint',
      t('Running fingerprint', 'Huella de carrera'),
      km(route.run.distance),
      t(
        'GPS traced this shape on your longest mapped run.',
        'El GPS trazó esta forma en tu carrera más larga con ruta.',
      ),
      palette.lavender,
      { kind: 'route', plot: route.plot },
    )
  const tiles = new Set(
    mapped.map(
      ({
        plot: {
          start: [lon, lat],
        },
      }) => `${Math.floor(lat * 100)}:${Math.floor(lon * 100)}`,
    ),
  )
  if (mapped.length >= 2) {
    const panels = groupAtlas(mapped.map(({ plot }) => plot))
    const perPage = 6
    const pageCount = Math.ceil(panels.length / perPage)
    for (let page = 0; page < pageCount; page++) {
      const shown = panels.slice(page * perPage, (page + 1) * perPage)
      const count = total(shown.map((panel) => panel.routes.length))
      const section = pageCount > 1 ? ` · ${n(page + 1)}/${n(pageCount)}` : ''
      add(
        page === 0 ? 'atlas' : `atlas-${page + 1}`,
        t('Route atlas', 'Atlas de rutas') + section,
        t(
          count === 1 ? '1 mapped run' : `${n(count)} mapped runs`,
          count === 1 ? '1 carrera con GPS' : `${n(count)} carreras con GPS`,
        ),
        t(
          shown.length === 1
            ? 'Nearby routes share this view at a local scale.'
            : 'Each panel uses its own scale to keep distant runs readable.',
          shown.length === 1
            ? 'Las rutas cercanas comparten esta vista a escala local.'
            : 'Cada panel tiene su propia escala para que las rutas lejanas sigan siendo visibles.',
        ),
        palette.blue,
        { kind: 'atlas', panels: shown },
      )
    }
  }
  if (runs.length >= 4) {
    const routes = mapped.length / runs.length
    const typicalPace = [...paceRuns].map(pace).sort((a, b) => a - b)[
      Math.floor(paceRuns.length / 2)
    ]
    const identity =
      altitude.length >= 3 &&
      ascent >= 1000 &&
      altitude.length >= runs.length / 2
        ? [
            t('The Gravity Defier', 'Quien reta a la gravedad'),
            t(
              'At least half your runs had positive gain, with 3 or more climbs and at least 1,000 m of ascent in total.',
              'Al menos la mitad de tus carreras tuvo ascenso, con 3 o más subidas y al menos 1.000 m acumulados.',
            ),
          ]
        : tiles.size >= 4 && routes >= 0.5
          ? [
              t('The Explorer', 'Quien explora'),
              t(
                'At least half your runs had GPS routes, with starts in 4 or more geographic grid cells.',
                'Al menos la mitad de tus carreras tuvo GPS, con salidas en 4 o más celdas geográficas.',
              ),
            ]
          : weeks.size >= 4 && weeks.size / weeksInRange >= 0.5
            ? [
                t('The Ritualist', 'Quien cultiva el ritual'),
                t(
                  'You ran in at least 4 weeks and in at least half the calendar weeks in this recap.',
                  'Corriste en al menos 4 semanas y en la mitad o más de las semanas del período.',
                ),
              ]
            : fastest &&
                paceRuns.length >= 4 &&
                pace(fastest) <= typicalPace * 0.85 &&
                fastest.distance >= 3000
              ? [
                  t('The Speed Seeker', 'Quien busca velocidad'),
                  t(
                    'Across at least 4 eligible runs, your fastest average was at least 15% lower in seconds per km than your middle recorded pace, over at least 3 km.',
                    'Entre al menos 4 carreras aptas, tu mejor promedio fue al menos un 15 % menor en segundos por km que tu ritmo central, en al menos 3 km.',
                  ),
                ]
              : longest.distance >= 10000
                ? [
                    t('The Endurance Builder', 'Quien construye resistencia'),
                    t(
                      'You logged at least 4 runs and completed a run of 10 km or more.',
                      'Registraste al menos 4 carreras y completaste una de 10 km o más.',
                    ),
                  ]
                : undefined
    if (identity)
      add(
        'identity',
        t('Running DNA', 'ADN de tus carreras'),
        identity[0],
        identity[1],
        palette.acid,
        { kind: 'dna', values: hours },
      )
  }
  add(
    'summary',
    t('Your recap', 'Tu resumen'),
    t('Your year in motion.', 'Tu año en movimiento.'),
    t(
      `${km(distance)} · ${n(runs.length)} ${runs.length === 1 ? 'run' : 'runs'} · ${duration} · Longest ${km(longest.distance)}`,
      `${km(distance)} · ${n(runs.length)} ${runs.length === 1 ? 'carrera' : 'carreras'} · ${duration} · Mayor distancia ${km(longest.distance)}`,
    ),
    palette.cream,
    { kind: 'dna', values: hours },
  )
  return stories
}
