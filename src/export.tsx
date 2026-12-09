import { renderToStaticMarkup } from 'react-dom/server.browser'
import { zip } from 'fflate'
import { Artwork } from './art.tsx'
import { inkFor, tr, type Language, type Story } from './story.ts'

export const sizes = { story: 1920, portrait: 1350, square: 1080 } as const
export type Format = keyof typeof sizes

function textBlock(
  ctx: CanvasRenderingContext2D,
  content: string,
  x: number,
  y: number,
  width: number,
  lineHeight: number,
) {
  const words = content.split(/\s+/)
  let line = ''
  for (const word of words) {
    const next = line ? line + ' ' + word : word
    if (line && ctx.measureText(next).width > width) {
      ctx.fillText(line, x, y, width)
      y += lineHeight
      line = word
    } else line = next
  }
  ctx.fillText(line, x, y, width)
  return y + lineHeight
}

async function png(
  story: Story,
  format: Format,
  transparent: boolean,
  routes: boolean,
  language: Language,
  period: string,
) {
  const height = sizes[format]
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('Canvas unavailable')
  const ink = transparent ? '#fff' : inkFor(story.color)
  if (!transparent) {
    ctx.fillStyle = story.color
    ctx.fillRect(0, 0, 1080, height)
  }
  ctx.fillStyle = ink
  ctx.textBaseline = 'top'
  ctx.font = '900 italic 62px system-ui'
  ctx.fillText('REPLAY', 72, 65)
  ctx.textAlign = 'right'
  ctx.font = '600 27px monospace'
  ctx.fillText(period, 1008, 85, 620)
  ctx.textAlign = 'left'
  ctx.fillRect(72, 153, 936, 3)
  ctx.font = '700 30px monospace'
  ctx.fillText(story.label.toLocaleUpperCase(language), 72, 200, 936)
  const size = story.headline.length > 21 ? 76 : 116
  ctx.font = `900 ${size}px system-ui`
  let y = textBlock(ctx, story.headline, 72, 253, 936, size * 1.03)
  ctx.font = '500 34px system-ui'
  y = textBlock(ctx, story.detail, 75, y + 25, 925, 45)
  const sensitive = story.art.kind === 'route' || story.art.kind === 'atlas'
  const available = height - y - 94
  if ((!sensitive || routes) && available > 72) {
    const svg = renderToStaticMarkup(
      <Artwork art={story.art} ink={ink} />,
    ).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    const url = URL.createObjectURL(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
    )
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      const artHeight = Math.min(available, 820)
      const width = (artHeight / 440) * 500
      ctx.drawImage(
        image,
        (1080 - width) / 2,
        y + (available - artHeight) / 2,
        width,
        artHeight,
      )
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  ctx.font = '700 25px monospace'
  ctx.fillText(
    tr(language, 'YOUR YEAR IN MOTION.', 'TU AÑO EN MOVIMIENTO.'),
    72,
    height - 55,
  )
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error('PNG unavailable'))),
      'image/png',
    ),
  )
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export async function exportStories(
  stories: Story[],
  format: Format,
  transparent: boolean,
  routes: boolean,
  language: Language,
  period: string,
) {
  if (stories.length === 1) {
    download(
      await png(stories[0], format, transparent, routes, language, period),
      `replay-${stories[0].id}-${format}.png`,
    )
    return
  }
  const files: Record<string, Uint8Array> = {}
  for (const [index, story] of stories.entries()) {
    const image = await png(
      story,
      format,
      transparent,
      routes,
      language,
      period,
    )
    files[`${String(index + 1).padStart(2, '0')}-replay-${story.id}.png`] =
      new Uint8Array(await image.arrayBuffer())
  }
  const archive = await new Promise<Uint8Array<ArrayBuffer>>(
    (resolve, reject) =>
      zip(files, { level: 0 }, (error, data) =>
        error ? reject(error) : resolve(new Uint8Array(data)),
      ),
  )
  download(
    new Blob([archive], { type: 'application/zip' }),
    `replay-carousel-${format}.zip`,
  )
}
