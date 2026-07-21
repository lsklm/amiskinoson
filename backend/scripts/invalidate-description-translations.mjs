import { copyFile, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

const cachePath = path.join(process.cwd(), '.cache', 'movie-descriptions.json')
const backupPath = `${cachePath}.bak`

function invalidateValue(value) {
  if (!value?.translatedDescription && !value?.translationStatus && !value?.translationSource) {
    return { changed: false, value }
  }

  const originalDescription = value.originalDescription ?? value.description
  const originalSource = value.originalSource ?? value.source
  const nextValue = {
    ...value,
    description: originalDescription,
    source: originalSource,
    originalDescription,
    originalSource,
  }

  delete nextValue.translatedDescription
  delete nextValue.translationSource
  delete nextValue.translationStatus
  delete nextValue.translationVersion

  return { changed: true, value: nextValue }
}

async function main() {
  const contents = await readFile(cachePath, 'utf8').catch((error) => {
    if (error.code === 'ENOENT') {
      console.log(`${cachePath} does not exist; nothing to invalidate.`)
      return null
    }

    throw error
  })

  if (!contents) {
    return
  }

  const cache = JSON.parse(contents)
  let invalidated = 0

  for (const entry of Object.values(cache)) {
    if (!entry?.value) {
      continue
    }

    const result = invalidateValue(entry.value)

    if (result.changed) {
      entry.value = result.value
      invalidated += 1
    }
  }

  if (invalidated === 0) {
    console.log('No cached translations found.')
    return
  }

  await copyFile(cachePath, backupPath)

  const temporaryPath = `${cachePath}.tmp`
  await writeFile(temporaryPath, `${JSON.stringify(cache, null, 2)}\n`)
  await rename(temporaryPath, cachePath)

  console.log(`Invalidated ${invalidated} cached translation entries.`)
  console.log(`Backup written to ${backupPath}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
