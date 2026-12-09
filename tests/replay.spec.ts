import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync, zipSync } from 'fflate'
import { fit, tcx } from './fixtures.ts'

test('mixed import recovers from bad files, filters dates, and exports a PNG', async ({
  page,
}) => {
  await page.goto('/')
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  const archive = zipSync({
    'session.FIT': fit(),
    'nested/activities.tcx': tcx,
    'readme.txt': new Uint8Array([1]),
  })
  await page.locator('input[type=file]').setInputFiles([
    {
      name: 'history.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(archive),
    },
    { name: 'export.fit', mimeType: 'application/octet-stream', buffer: fit() },
    {
      name: 'broken.tcx',
      mimeType: 'application/xml',
      buffer: Buffer.from('<broken'),
    },
  ])
  await expect(
    page.getByText('2 added · 2 duplicates · 2 skipped'),
  ).toBeVisible()
  await page.getByText('1 file issues').click()
  await expect(
    page.getByText('broken.tcx — Unreadable or damaged file'),
  ).toBeVisible()
  await expect(page.getByLabel('Recap period')).toHaveValue('2025')
  await page.getByLabel('Recap period').selectOption('custom')
  await page.getByLabel('Start date').fill('2025-05-12')
  await page.getByLabel('End date').fill('2025-05-10')
  await expect(page.getByText('Choose valid dates in order.')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Play my recap' }),
  ).toBeDisabled()
  await page.getByLabel('Start date').fill('2025-05-11')
  await page.getByLabel('End date').fill('2025-05-11')
  await expect(page.getByText('1 of 2 runs in this period')).toBeVisible()
  await page.getByRole('button', { name: 'Play my recap' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('6 km')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(
    page.locator('.scene-copy').getByText('The long run'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Share' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Format').selectOption('square')
  await dialog.getByLabel('Transparent background').check()
  const downloadReady = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download PNG' }).click()
  const download = await downloadReady
  const png = await readFile((await download.path())!)
  expect(png.toString('ascii', 1, 4)).toEqual('PNG')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080])
  expect(png[25]).toBe(6)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(
    page.getByRole('button', { name: 'Play my recap' }),
  ).toBeFocused()
  await page.getByRole('button', { name: 'Clear session' }).click()
  await expect(page.getByLabel('Recap period')).toHaveCount(0)
  expect(
    requests.every(
      (url) =>
        url.startsWith('blob:') ||
        new URL(url).origin === new URL(page.url()).origin,
    ),
  ).toBeTruthy()
})

test('Spanish responsive demo, playback, gestures and ZIP export work offline', async ({
  page,
  context,
  isMobile,
}) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  await context.setOffline(true)
  await page.reload()
  await page.getByLabel('Language').selectOption('es')
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
    'Tu año en movimiento.',
  )
  await page.getByRole('button', { name: 'Ver la demo' }).click()
  await expect(
    page.locator('.scene-copy').getByText('Constelación de carreras'),
  ).toBeVisible()
  if (isMobile) {
    const client = await context.newCDPSession(page)
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: 300, y: 265 }],
    })
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 220, y: 265 }],
    })
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 100, y: 265 }],
    })
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(
      page.locator('.scene-copy').getByText('La carrera más larga'),
    ).toBeVisible()
  }
  await page.getByRole('button', { name: 'Reproducir' }).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.keyboard.press('End')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Tu año en movimiento.',
  )
  await page.getByRole('button', { name: 'Repetir' }).click()
  await expect(
    page.locator('.scene-copy').getByText('Constelación de carreras'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Compartir' }).click()
  await page.getByLabel('Imagen').selectOption('carousel')
  const routes = page.getByRole('checkbox', {
    name: 'Incluir formas de rutas GPS',
  })
  await expect(routes).not.toBeChecked()
  await page.getByLabel('Formato').selectOption('portrait')
  const downloadReady = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar ZIP' }).click()
  const archive = unzipSync(
    new Uint8Array(await readFile((await (await downloadReady).path())!)),
  )
  expect(Object.keys(archive)).toContain('01-replay-distance.png')
  expect(Object.keys(archive).some((name) => name.includes('atlas'))).toBe(
    false,
  )
  const png = Buffer.from(archive['01-replay-distance.png'])
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350])
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy()
})

test('the fingerprint shows only the longest mapped run and exports GPS by opt-in', async ({
  page,
}) => {
  const runs = [
    [8, -135],
    [8.001, -135],
    [47, 9],
  ].map(([latitude, longitude], index) => {
    const time = new Date(Date.UTC(2025, 0, index + 1, 7)).toISOString()
    const points = [
      [latitude, longitude],
      [latitude + 0.003, longitude],
      [latitude, longitude + 0.003],
    ]
    return `<Activity Sport="Running"><Id>${time}</Id><Lap StartTime="${time}"><TotalTimeSeconds>1200</TotalTimeSeconds><DistanceMeters>${4000 - index * 100}</DistanceMeters><Track>${points
      .map(
        ([lat, lon]) =>
          `<Trackpoint><Position><LatitudeDegrees>${lat}</LatitudeDegrees><LongitudeDegrees>${lon}</LongitudeDegrees></Position></Trackpoint>`,
      )
      .join('')}</Track></Lap></Activity>`
  })
  await page.goto('/')
  await page.locator('input[type=file]').setInputFiles({
    name: 'synthetic-fingerprint.tcx',
    mimeType: 'application/xml',
    buffer: Buffer.from(
      `<TrainingCenterDatabase><Activities>${runs.join('')}</Activities></TrainingCenterDatabase>`,
    ),
  })
  await page.getByRole('button', { name: 'Play my recap' }).click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await expect(
    page.locator('.scene-copy').getByText('Running fingerprint'),
  ).toBeVisible()
  const lines = page.locator('.scene-art polyline')
  await expect(lines).toHaveCount(1)
  expect(
    await lines.evaluateAll((polylines) =>
      polylines.every((line) => {
        const size = line.getBoundingClientRect()
        return Math.max(size.width, size.height) >= 30
      }),
    ),
  ).toBeTruthy()
  await page.getByRole('button', { name: 'Share' }).click()
  await page.getByLabel('Format').selectOption('square')
  const save = async () => {
    const ready = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download PNG' }).click()
    return readFile((await (await ready).path())!)
  }
  const privatePng = await save()
  await page.getByRole('checkbox', { name: 'Include GPS route shapes' }).check()
  const publicPng = await save()
  expect(publicPng.equals(privatePng)).toBe(false)
})
