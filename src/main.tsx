import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { animate } from 'motion/mini'
import { dateKey, mergeActivities, type Activity } from './activity.ts'
import { importFiles, type ImportError } from './import.ts'
import { demo, demoYear } from './demo.ts'
import { makeStories, tr, type Language, type Story } from './story.ts'
import { Artwork, CoverArt } from './art.tsx'
import type { Format } from './export.tsx'
import { inkFor } from './story.ts'
import './style.css'

const currentYear = new Date().getFullYear()
const annual = (year: number) => [`${year}-01-01`, `${year}-12-31`] as const
const stepTime = 11000
const mark = '▶▶'
type T = (en: string, es: string) => string
function Brand() {
  return (
    <span className="brand">
      <span aria-hidden="true">{mark}</span> REPLAY
    </span>
  )
}

function Dialog({
  label,
  onClose,
  children,
}: {
  label: string
  onClose: () => void
  children: React.ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    if (!element.open) element.showModal()
    return () => {
      if (element.open) element.close()
    }
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className="dialog-head">
        <h2 id="dialog-title">{label}</h2>
        <button
          className="icon-button"
          aria-label={
            document.documentElement.lang === 'es' ? 'Cerrar' : 'Close'
          }
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  )
}

function Studio({
  stories,
  index,
  language,
  period,
  onClose,
}: {
  stories: Story[]
  index: number
  language: Language
  period: string
  onClose: () => void
}) {
  const t: T = (en, es) => tr(language, en, es)
  const [format, setFormat] = useState<Format>('story')
  const [selection, setSelection] = useState('current')
  const [transparent, setTransparent] = useState(false)
  const [routes, setRoutes] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const selected =
    selection === 'carousel'
      ? stories
      : [selection === 'summary' ? stories.at(-1)! : stories[index]]
  const hasRoutes = selected.some((story) =>
    ['route', 'atlas'].includes(story.art.kind),
  )
  return (
    <Dialog
      label={t('Share Studio', 'Estudio para compartir')}
      onClose={onClose}
    >
      <form
        className="fields"
        onSubmit={async (event) => {
          event.preventDefault()
          if (busy) return
          setBusy(true)
          setStatus(t('Preparing your artwork…', 'Preparando tus imágenes…'))
          try {
            const { exportStories } = await import('./export.tsx')
            await exportStories(
              selected,
              format,
              transparent,
              routes,
              language,
              period,
            )
            setStatus(t('Download started.', 'La descarga ha comenzado.'))
          } catch {
            setStatus(
              t(
                'Export failed. Try again, or choose a single story.',
                'No se pudo exportar. Intenta de nuevo o elige una historia.',
              ),
            )
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          {t('Artwork', 'Imagen')}
          <select
            value={selection}
            disabled={busy}
            onChange={(event) => setSelection(event.target.value)}
          >
            <option value="current">
              {t('Current story', 'Historia actual')}
            </option>
            <option value="summary">{t('Recap summary', 'Resumen')}</option>
            <option value="carousel">
              {t(
                'All stories (ZIP carousel)',
                'Todas las historias (carrusel ZIP)',
              )}
            </option>
          </select>
        </label>
        <label>
          {t('Format', 'Formato')}
          <select
            value={format}
            disabled={busy}
            onChange={(event) => setFormat(event.target.value as Format)}
          >
            <option value="story">
              {t('Instagram Story', 'Historia de Instagram')} · 1080 × 1920
            </option>
            <option value="portrait">
              {t('Portrait post', 'Publicación vertical')} · 1080 × 1350
            </option>
            <option value="square">
              {t('Square post', 'Publicación cuadrada')} · 1080 × 1080
            </option>
          </select>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={transparent}
            disabled={busy}
            onChange={(event) => setTransparent(event.target.checked)}
          />
          {t(
            'Transparent background (white artwork)',
            'Fondo transparente (diseño blanco)',
          )}
        </label>
        {hasRoutes && (
          <>
            <label className="check">
              <input
                type="checkbox"
                checked={routes}
                disabled={busy}
                onChange={(event) => setRoutes(event.target.checked)}
              />
              {t('Include GPS route shapes', 'Incluir formas de rutas GPS')}
            </label>
            <p className="muted">
              {t(
                'Recognizable route shapes can reveal familiar places.',
                'Las formas de rutas reconocibles pueden revelar lugares habituales.',
              )}
            </p>
          </>
        )}
        <button className="primary" disabled={busy}>
          {selection === 'carousel'
            ? t('Download ZIP', 'Descargar ZIP')
            : t('Download PNG', 'Descargar PNG')}{' '}
          <span aria-hidden="true">↓</span>
        </button>
        <div role="status">{status}</div>
      </form>
    </Dialog>
  )
}

function Recap({
  stories,
  language,
  period,
  example,
  onExit,
}: {
  stories: Story[]
  language: Language
  period: string
  example: boolean
  onExit: () => void
}) {
  const t: T = (en, es) => tr(language, en, es)
  const [index, setIndex] = useState(0)
  const [running, setRunning] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [studio, setStudio] = useState(false)
  const [visible, setVisible] = useState(!document.hidden)
  const pageTitle = useRef<HTMLHeadingElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const art = useRef<HTMLDivElement>(null)
  const pointer = useRef<{ x: number; y: number } | undefined>(undefined)
  const story = stories[index]
  const last = index === stories.length - 1
  const go = (next: number) => {
    setElapsed(0)
    setIndex(Math.max(0, Math.min(stories.length - 1, next)))
  }

  useEffect(() => {
    pageTitle.current?.focus()
  }, [])
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const titleAnimation = animate(
      copy.current!,
      { opacity: [0, 1], transform: ['translateY(18px)', 'translateY(0)'] },
      { duration: 0.32 },
    )
    const artAnimation = animate(
      art.current!,
      { opacity: [0, 1], transform: ['scale(.94)', 'scale(1)'] },
      { duration: 0.42 },
    )
    return () => {
      titleAnimation.cancel()
      artAnimation.cancel()
    }
  }, [story.id])
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  useEffect(() => {
    if (!running || studio || last || !visible) return
    let lastFrame = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const delta = now - lastFrame
      lastFrame = now
      setElapsed((value) => Math.min(stepTime, value + delta))
    }, 80)
    return () => clearInterval(timer)
  }, [running, studio, index, last, visible])
  useEffect(() => {
    if (elapsed === stepTime && !last) {
      setElapsed(0)
      setIndex((i) => i + 1)
    }
  }, [elapsed, last])
  useEffect(() => {
    const control = (event: KeyboardEvent) => {
      if (
        studio ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return
      if (event.key === 'Escape') onExit()
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        event.preventDefault()
        const next = {
          ArrowLeft: index - 1,
          ArrowRight: index + 1,
          Home: 0,
          End: stories.length - 1,
        }[event.key]!
        setElapsed(0)
        setIndex(Math.max(0, Math.min(stories.length - 1, next)))
      }
    }
    window.addEventListener('keydown', control)
    return () => window.removeEventListener('keydown', control)
  }, [studio, index, stories.length, onExit])

  return (
    <main
      className="recap"
      style={
        {
          '--scene': story.color,
          '--ink': inkFor(story.color),
        } as React.CSSProperties
      }
    >
      <div className="recap-top">
        <button className="line-button" onClick={onExit}>
          <span aria-hidden="true">←</span> {t('Back', 'Volver')}
        </button>
        <Brand />
        <button
          className="line-button"
          onClick={() => {
            setStudio(true)
            setRunning(false)
          }}
        >
          {t('Share', 'Compartir')} <span aria-hidden="true">↗</span>
        </button>
      </div>
      <div
        className="progress"
        aria-hidden="true"
        style={{ gap: `min(4px, ${80 / stories.length}%)` }}
      >
        {stories.map((item, i) => (
          <span key={item.id}>
            <i
              style={{
                width:
                  i < index || (i === index && (!running || last))
                    ? '100%'
                    : i === index
                      ? (elapsed / stepTime) * 100 + '%'
                      : '0%',
              }}
            />
          </span>
        ))}
      </div>
      <div
        className="scene"
        onPointerDown={(event) => {
          if (event.pointerType === 'touch')
            pointer.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerCancel={() => {
          pointer.current = undefined
        }}
        onPointerUp={(event) => {
          if (!pointer.current) return
          const offset = event.clientX - pointer.current.x
          const vertical = event.clientY - pointer.current.y
          pointer.current = undefined
          if (
            Math.abs(offset) > 52 &&
            Math.abs(offset) > Math.abs(vertical) * 1.35
          )
            go(index + (offset < 0 ? 1 : -1))
        }}
      >
        <div className="scene-copy" ref={copy}>
          <div className="eyebrow">
            {story.label} <span aria-hidden="true">/</span> {period}
            {example && (
              <>
                {' '}
                <span aria-hidden="true">/</span> {t('Demo', 'Demo')}
              </>
            )}
          </div>
          <h1 tabIndex={-1} ref={pageTitle}>
            {story.headline}
          </h1>
          <p>{story.detail}</p>
        </div>
        <div className="scene-art" ref={art}>
          <Artwork art={story.art} />
        </div>
      </div>
      <div className="recap-bottom">
        <button
          className="line-button"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          <span aria-hidden="true">←</span> {t('Previous', 'Anterior')}
        </button>
        <div className="playback">
          <button
            className="line-button"
            onClick={() => {
              if (last) {
                go(0)
                setRunning(false)
              } else setRunning((value) => !value)
            }}
          >
            <span aria-hidden="true">{last ? '↻' : running ? 'Ⅱ' : '▶'}</span>{' '}
            {last
              ? t('Replay', 'Repetir')
              : running
                ? t('Pause', 'Pausar')
                : t('Play', 'Reproducir')}
          </button>
          <span className="count" role="status">
            {t(
              `Story ${index + 1} of ${stories.length}`,
              `Historia ${index + 1} de ${stories.length}`,
            )}
            <span className="sr-only">
              . {story.label}. {story.headline}
            </span>
          </span>
        </div>
        {last ? (
          <button
            className="line-button"
            onClick={() => {
              setStudio(true)
              setRunning(false)
            }}
          >
            {t('Export', 'Exportar')} <span aria-hidden="true">↗</span>
          </button>
        ) : (
          <button className="line-button" onClick={() => go(index + 1)}>
            {t('Next', 'Siguiente')} <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
      {studio && (
        <Studio
          stories={stories}
          index={index}
          language={language}
          period={period}
          onClose={() => setStudio(false)}
        />
      )}
    </main>
  )
}

function App() {
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('replay-language')
      if (saved === 'en' || saved === 'es') return saved
    } catch {
      /* storage can be unavailable */
    }
    return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en'
  })
  const t: T = (en, es) => tr(language, en, es)
  const [activities, setActivities] = useState<Activity[]>([])
  const [year, setYear] = useState(currentYear)
  const [custom, setCustom] = useState(false)
  const [from, setFrom] = useState<string>(annual(currentYear)[0])
  const [to, setTo] = useState<string>(annual(currentYear)[1])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [report, setReport] = useState<{
    added: number
    skipped: number
    duplicates: number
    errors: ImportError[]
  } | null>(null)
  const [recap, setRecap] = useState<{
    stories: Story[]
    period: string
    example: boolean
  } | null>(null)
  const [drop, setDrop] = useState(false)
  const [help, setHelp] = useState(false)
  const filePicker = useRef<HTMLInputElement>(null)
  const launchControl = useRef<HTMLElement | null>(null)
  const busyRef = useRef(false)
  const dateFormatter = new Intl.DateTimeFormat(language, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
  useEffect(() => {
    document.documentElement.lang = language
    document.title =
      'REPLAY — ' +
      tr(language, 'Your year in motion.', 'Tu año en movimiento.')
  }, [language])
  const years = [
    ...new Set([
      currentYear,
      ...activities.map((run) => Number(dateKey(run.start).slice(0, 4))),
    ]),
  ].sort((a, b) => b - a)
  const [start, end] = custom ? [from, to] : annual(year)
  const valid = Boolean(
    start &&
      end &&
      start <= end &&
      start >= '1900-01-01' &&
      end <= '2100-12-31',
  )
  const available = valid
    ? activities.filter((run) => {
        const key = dateKey(run.start)
        return key >= start && key <= end
      }).length
    : 0

  async function load(files: FileList | File[]) {
    if (busyRef.current || !files.length) return
    busyRef.current = true
    setBusy(true)
    setProgress(0)
    setReport(null)
    try {
      const imported = await importFiles(Array.from(files), (done, total) =>
        setProgress(done / total),
      )
      const joined = mergeActivities(activities, imported.activities)
      setActivities(joined.activities)
      if (!activities.length && joined.activities.length)
        setYear(Number(dateKey(joined.activities.at(-1)!.start).slice(0, 4)))
      setReport({
        added: joined.activities.length - activities.length,
        skipped: imported.skipped,
        duplicates: joined.duplicates,
        errors: imported.errors,
      })
    } catch {
      setReport({
        added: 0,
        skipped: 0,
        duplicates: 0,
        errors: [{ name: t('Import', 'Importación'), reason: 'invalid' }],
      })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function open(example: boolean, trigger: HTMLElement) {
    const [begin, finish] = example ? annual(demoYear) : [start, end]
    const stories = makeStories(
      example ? demo : activities,
      begin,
      finish,
      language,
      example,
    )
    if (!stories.length) return
    launchControl.current = trigger
    setRecap({
      stories,
      example,
      period: example
        ? String(demoYear)
        : custom
          ? dateFormatter.formatRange(new Date(begin), new Date(finish))
          : String(year),
    })
    window.scrollTo(0, 0)
  }

  if (recap)
    return (
      <Recap
        {...recap}
        language={language}
        onExit={() => {
          setRecap(null)
          requestAnimationFrame(() => {
            const action = launchControl.current?.getAttribute('data-action')
            document
              .querySelector<HTMLButtonElement>(`[data-action="${action}"]`)
              ?.focus()
          })
        }}
      />
    )

  return (
    <div className="site">
      <header className="site-header">
        <a
          href="./"
          aria-label={t('REPLAY home', 'Inicio de REPLAY')}
          onClick={(event) => {
            event.preventDefault()
            window.scrollTo(0, 0)
          }}
        >
          <Brand />
        </a>
        <nav aria-label={t('Preferences and help', 'Preferencias y ayuda')}>
          <button className="quiet" onClick={() => setHelp(true)}>
            {t('How it works', 'Cómo funciona')}
          </button>
          <label className="language">
            <span className="sr-only">{t('Language', 'Idioma')}</span>
            <select
              value={language}
              onChange={(event) => {
                const value = event.target.value as Language
                setLanguage(value)
                try {
                  localStorage.setItem('replay-language', value)
                } catch {
                  /* optional preference */
                }
              }}
            >
              <option value="en">EN</option>
              <option value="es">ES</option>
            </select>
          </label>
        </nav>
      </header>
      <main className="home">
        <section className="hero" aria-labelledby="home-title">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="signal" aria-hidden="true" />{' '}
              {t('THE RUNNING RECAP', 'EL RESUMEN PARA CORREDORES')}
            </div>
            <h1 id="home-title">
              {t('Your year', 'Tu año')}
              <br /> <em>{t('in motion.', 'en movimiento.')}</em>
            </h1>
            <p>
              {t(
                'Turn the miles, early starts and long runs you logged into a recap worth replaying.',
                'Convierte los kilómetros, los madrugones y las tiradas largas que registraste en un resumen que querrás volver a ver.',
              )}
            </p>
            <div className="hero-actions">
              <a className="primary" href="#import">
                {t('Create my recap', 'Crear mi resumen')}{' '}
                <span aria-hidden="true">↘</span>
              </a>
              <button
                className="quiet demo"
                data-action="demo"
                onClick={(event) => open(true, event.currentTarget)}
              >
                <span aria-hidden="true">▷</span>{' '}
                {t('Play the demo', 'Ver la demo')}
              </button>
            </div>
          </div>
          <div className="cover">
            <CoverArt />
          </div>
        </section>
        <section
          id="import"
          className="import-panel"
          aria-labelledby="import-title"
        >
          <div className="import-copy">
            <div className="eyebrow">
              <span className="signal" aria-hidden="true" />{' '}
              {t('ACTIVITY IMPORT', 'IMPORTAR ACTIVIDADES')}
            </div>
            <h2 id="import-title">
              {t('Bring your runs.', 'Trae tus carreras.')}
            </h2>
            <p>
              {t(
                'Choose files from your watch or training app. REPLAY finds the runs and skips duplicates.',
                'Elige archivos de tu reloj o aplicación. REPLAY encuentra las carreras y omite los duplicados.',
              )}
            </p>
            <span className="privacy">
              <span aria-hidden="true">◇</span>{' '}
              {t(
                'Your files stay on this device.',
                'Tus archivos se quedan en este dispositivo.',
              )}
            </span>
          </div>
          <div className="import-controls" aria-busy={busy}>
            <div
              className={`drop ${drop ? 'drop-active' : ''}`}
              onDragOver={(event) => {
                event.preventDefault()
                if (!busy) setDrop(true)
              }}
              onDragLeave={() => setDrop(false)}
              onDrop={(event) => {
                event.preventDefault()
                setDrop(false)
                void load(event.dataTransfer.files)
              }}
            >
              <span className="upload-icon" aria-hidden="true">
                ↑
              </span>
              <div>
                <strong>
                  {t(
                    'Drop your activity files here',
                    'Suelta aquí tus archivos',
                  )}
                </strong>
                <small>FIT, TCX, ZIP</small>
              </div>
              <button
                className="outline"
                disabled={busy}
                onClick={() => filePicker.current?.click()}
              >
                {t('Browse', 'Explorar')}
              </button>
              <input
                hidden
                ref={filePicker}
                type="file"
                accept=".fit,.tcx,.zip"
                multiple
                aria-label={t(
                  'Choose activity files',
                  'Elegir archivos de actividad',
                )}
                onChange={(event) => {
                  if (event.target.files)
                    void load(Array.from(event.target.files))
                  event.target.value = ''
                }}
              />
            </div>
            {busy && (
              <label className="progress-label">
                {t('Reading activities…', 'Leyendo actividades…')}{' '}
                <progress value={progress} max={1} />
              </label>
            )}
            {report && (
              <div className="report" role="status">
                <p>
                  {t(
                    `${report.added} added · ${report.duplicates} duplicates · ${report.skipped} skipped`,
                    `${report.added} añadidas · ${report.duplicates} duplicadas · ${report.skipped} omitidas`,
                  )}
                </p>
                {report.added === 0 && !activities.length && (
                  <p>
                    {t(
                      'No usable running activities found. Try another export.',
                      'No se encontraron carreras válidas. Prueba con otra exportación.',
                    )}
                  </p>
                )}
                {report.errors.length > 0 && (
                  <details>
                    <summary>
                      {t(
                        `${report.errors.length} file issues`,
                        `${report.errors.length} incidencias de archivo`,
                      )}
                    </summary>
                    <ul>
                      {report.errors.map((error, i) => (
                        <li key={i}>
                          {error.name} —{' '}
                          {error.reason === 'limit'
                            ? t(
                                'Import size limit reached',
                                'Límite de tamaño superado',
                              )
                            : error.reason === 'unsupported'
                              ? t(
                                  'No supported activity file',
                                  'Archivo de actividad no compatible',
                                )
                              : t(
                                  'Unreadable or damaged file',
                                  'Archivo ilegible o dañado',
                                )}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
            {activities.length > 0 && (
              <div className="fields period">
                <div className="range">
                  <label>
                    {t('Recap period', 'Período del resumen')}
                    <select
                      value={custom ? 'custom' : year}
                      onChange={(event) => {
                        const value = event.target.value
                        setCustom(value === 'custom')
                        if (value !== 'custom') {
                          setYear(Number(value))
                          setFrom(annual(Number(value))[0])
                          setTo(annual(Number(value))[1])
                        }
                      }}
                    >
                      {years.map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                      <option value="custom">
                        {t('Custom range', 'Intervalo personalizado')}
                      </option>
                    </select>
                  </label>
                  {custom && (
                    <>
                      <label>
                        {t('Start date', 'Desde')}
                        <input
                          type="date"
                          value={from}
                          min="1900-01-01"
                          max="2100-12-31"
                          onChange={(event) => setFrom(event.target.value)}
                        />
                      </label>
                      <label>
                        {t('End date', 'Hasta')}
                        <input
                          type="date"
                          value={to}
                          min="1900-01-01"
                          max="2100-12-31"
                          onChange={(event) => setTo(event.target.value)}
                        />
                      </label>
                    </>
                  )}
                </div>
                <span role="status">
                  {!valid
                    ? t(
                        'Choose valid dates in order.',
                        'Elige fechas válidas en orden.',
                      )
                    : t(
                        `${available} of ${activities.length} runs in this period`,
                        `${available} de ${activities.length} carreras en este período`,
                      )}
                </span>
                <div className="import-actions">
                  <button
                    className="primary"
                    data-action="personal"
                    disabled={!available || busy}
                    onClick={(event) => open(false, event.currentTarget)}
                  >
                    {t('Play my recap', 'Ver mi resumen')}{' '}
                    <span aria-hidden="true">→</span>
                  </button>
                  <button
                    className="quiet"
                    disabled={busy}
                    onClick={() => {
                      setActivities([])
                      setReport(null)
                      setYear(currentYear)
                      setCustom(false)
                      setFrom(annual(currentYear)[0])
                      setTo(annual(currentYear)[1])
                      requestAnimationFrame(() =>
                        document
                          .querySelector<HTMLButtonElement>('.drop button')
                          ?.focus(),
                      )
                    }}
                  >
                    {t('Clear session', 'Borrar sesión')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
      <footer className="site-footer">
        <Brand />
        <span>{t('Your year in motion.', 'Tu año en movimiento.')}</span>
      </footer>
      {help && (
        <Dialog
          label={t('How it works', 'Cómo funciona')}
          onClose={() => setHelp(false)}
        >
          <ol className="help-steps">
            <li>
              {t(
                'Add FIT and TCX files together, or choose a ZIP that contains them.',
                'Añade archivos FIT y TCX juntos o elige un ZIP que los contenga.',
              )}
            </li>
            <li>
              {t(
                'Choose a year or date range, then play your recap. Swipe, use the arrow keys or choose Previous and Next.',
                'Elige un año o intervalo y abre tu resumen. Desliza, usa las flechas o elige Anterior y Siguiente.',
              )}
            </li>
            <li>
              {t(
                'Open Share Studio to download your artwork. GPS shapes are optional.',
                'Abre el estudio para descargar tus imágenes. Las formas GPS son opcionales.',
              )}
            </li>
          </ol>
          <p>
            {t(
              'Imported runs live in this tab until you clear the session or reload. Dates and start times use this device’s time zone.',
              'Las carreras importadas permanecen en esta pestaña hasta que borres la sesión o recargues. Las fechas y horas usan la zona horaria del dispositivo.',
            )}
          </p>
        </Dialog>
      )}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => {})
