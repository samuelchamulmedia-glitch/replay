import { unzip } from 'fflate'
import { type Activity } from './activity.ts'
import { parseFit } from './fit.ts'
import { parseTcx } from './tcx.ts'

const mib = 1024 * 1024
const maxFile = 24 * mib
const maxArchive = 128 * mib
const maxExpanded = 256 * mib
const kind = (name: string) => name.split('.').at(-1)?.toLowerCase()
export type ImportError = {
  name: string
  reason: 'limit' | 'unsupported' | 'invalid'
}

export async function importFiles(
  files: File[],
  progress: (done: number, total: number) => void,
) {
  const activities: Activity[] = []
  let skipped = 0
  const errors: ImportError[] = []
  const parse = (name: string, bytes: Uint8Array) => {
    try {
      const result = kind(name) === 'fit' ? parseFit(bytes) : parseTcx(bytes)
      activities.push(...result.activities)
      skipped += result.skipped
    } catch (error) {
      errors.push({
        name,
        reason:
          error instanceof Error && error.message === 'limit'
            ? 'limit'
            : 'invalid',
      })
    }
  }
  const breathe = () => new Promise((resolve) => setTimeout(resolve, 0))
  progress(0, files.length)
  for (const [index, file] of files.entries()) {
    await breathe()
    try {
      const extension = kind(file.name)
      if (!['fit', 'tcx', 'zip'].includes(extension ?? ''))
        errors.push({ name: file.name, reason: 'unsupported' })
      else if (file.size > (extension === 'zip' ? maxArchive : maxFile))
        errors.push({ name: file.name, reason: 'limit' })
      else {
        const bytes = new Uint8Array(await file.arrayBuffer())
        if (extension !== 'zip') parse(file.name, bytes)
        else {
          let expanded = 0,
            accepted = 0,
            rejected = 0
          const archive = await new Promise<Record<string, Uint8Array>>(
            (resolve, reject) => {
              unzip(
                bytes,
                {
                  filter: (entry) => {
                    if (
                      !['fit', 'tcx'].includes(kind(entry.name) ?? '') ||
                      entry.name.startsWith('__MACOSX/')
                    )
                      return false
                    if (
                      entry.originalSize > maxFile ||
                      expanded + entry.originalSize > maxExpanded ||
                      accepted >= 2500
                    ) {
                      if (rejected < 20)
                        errors.push({ name: entry.name, reason: 'limit' })
                      rejected++
                      return false
                    }
                    expanded += entry.originalSize
                    accepted++
                    return true
                  },
                },
                (error, contents) =>
                  error ? reject(error) : resolve(contents),
              )
            },
          )
          if (!accepted && !rejected)
            errors.push({ name: file.name, reason: 'unsupported' })
          for (const [i, [name, data]] of Object.entries(archive).entries()) {
            if (i % 8 === 0) {
              progress(index + i / accepted, files.length)
              await breathe()
            }
            parse(name, data)
          }
        }
      }
    } catch {
      errors.push({ name: file.name, reason: 'invalid' })
    }
    progress(index + 1, files.length)
  }
  return { activities, skipped, errors }
}
