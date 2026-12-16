import fs from 'fs'
import path from 'path'
import chalk from 'chalk'

const c = {
  cyan:    chalk.hex('#00D9FF'),
  green:   chalk.hex('#00FF9F'),
  yellow:  chalk.hex('#FFD93D'),
  red:     chalk.hex('#FF5C5C'),
  magenta: chalk.hex('#FF6BFF'),
  blue:    chalk.hex('#5CA8FF'),
  white:   chalk.hex('#E5E7EB'),
  gray:    chalk.hex('#8B95A5'),
  dim:     chalk.gray
}

const filesDir = path.resolve('./files')

let isCleaningInProgress = false

if (!fs.existsSync(filesDir)) {
  fs.mkdirSync(filesDir, { recursive: true })
  console.log(c.green('  ✓ ') + c.white('[Cleaner] ') + c.dim('Carpeta ./files creada'))
}

console.log(c.magenta('\n  ╭─ ') + c.white('Cleaner') + c.magenta(' ───────────────────────────╮'))
console.log(c.magenta('  │ ') + c.cyan('Limpieza activa') + c.dim('  →  cada 5 minutos') + c.magenta('       │'))
console.log(c.magenta('  │ ') + c.cyan('Ruta real') + c.dim('       →  ') + c.white(filesDir))
console.log(c.magenta('  ╰─────────────────────────────────────╯\n'))

async function showFiles() {
  try {
    const files = await fs.promises.readdir(filesDir)
    if (files.length === 0) {
      console.log(c.yellow('  ⚠ ') + c.white('[Cleaner] ') + c.dim('No hay archivos en ./files\n'))
      return
    }

    console.log(c.magenta('\n  📁 ') + c.white('Archivos en ') + c.cyan('./files') + c.dim(` (${files.length})`))
    console.log(c.gray('  ┌─────────────────────┬────────────┬─────────────┐'))
    console.log(c.gray('  │ ') + c.white('Nombre'.padEnd(19)) + c.gray(' │ ') + c.white('Tipo'.padEnd(10)) + c.gray(' │ ') + c.white('Tamaño'.padEnd(11)) + c.gray(' │'))
    console.log(c.gray('  ├─────────────────────┼────────────┼─────────────┤'))

    let totalSize = 0
    for (const file of files) {
      const filePath = path.join(filesDir, file)

      if (!fs.existsSync(filePath)) continue

      try {
        const stats = await fs.promises.stat(filePath)
        const ext = path.extname(file).slice(1) || 'none'
        const sizeKB = (stats.size / 1024).toFixed(2)
        totalSize += stats.size

        const displayName = file.length > 17 ? file.substring(0, 14) + '...' : file
        console.log(
          c.gray('  │ ') +
          c.cyan(displayName.padEnd(19)) +
          c.gray(' │ ') +
          c.magenta(ext.padEnd(10)) +
          c.gray(' │ ') +
          c.yellow((sizeKB + ' KB').padEnd(11)) +
          c.gray(' │')
        )
      } catch (statErr) {
        console.error(c.red(`  ✗ [Cleaner] Error al stat ${file}: `) + c.dim(statErr.message))
      }
    }

    console.log(c.gray('  ├─────────────────────┼────────────┼─────────────┤'))
    console.log(
      c.gray('  │ ') +
      c.green('Total'.padEnd(19)) +
      c.gray(' │ ') +
      c.dim(' '.padEnd(10)) +
      c.gray(' │ ') +
      c.green(((totalSize / 1024).toFixed(2) + ' KB').padEnd(11)) +
      c.gray(' │')
    )
    console.log(c.gray('  └─────────────────────┴────────────┴─────────────┘\n'))
  } catch (err) {
    console.error(c.red('  ✗ [Cleaner] Error al mostrar archivos: ') + c.dim(err.message))
  }
}

async function cleanFiles() {
  if (isCleaningInProgress) {
    console.log(c.yellow('  ⏳ [Cleaner] Limpieza ya en progreso, saltando...\n'))
    return
  }

  isCleaningInProgress = true

  try {
    const files = await fs.promises.readdir(filesDir)

    if (files.length === 0) {
      console.log(c.dim('  ∅ [Cleaner] No hay archivos para limpiar\n'))
      return
    }

    console.log(c.yellow(`  🧹 [Cleaner] Eliminando ${files.length} archivo(s)...`))

    const errors = []

    for (const file of files) {
      const filePath = path.join(filesDir, file)

      try {
        if (fs.existsSync(filePath)) {
          await fs.promises.unlink(filePath)
          console.log(c.dim(`    ✓ ${file} `) + c.dim('eliminado'))
        }
      } catch (deleteErr) {
        errors.push(`${file}: ${deleteErr.message}`)
        console.error(c.red(`    ✗ Error eliminando ${file}: `) + c.dim(deleteErr.message))
      }
    }

    if (errors.length === 0) {
      console.log(c.green(`  ✓ [Cleaner] ${files.length} archivo(s) eliminado(s) con éxito\n`))
    } else {
      console.log(c.yellow(`  ⚠ [Cleaner] ${errors.length} error(es) durante la limpieza\n`))
    }
  } catch (err) {
    console.error(c.red('  ✗ [Cleaner] Error crítico en limpieza: ') + c.dim(err.message))
  } finally {
    isCleaningInProgress = false
  }
}

showFiles()

const cleanupInterval = setInterval(async () => {
  console.log(c.blue('  ⟳ [Cleaner] Ejecutando limpieza programada...'))
  await showFiles()
  await cleanFiles()
}, 5 * 60 * 1000)

process.on('SIGINT', () => {
  console.log(c.yellow('\n  ⏹  [Cleaner] Deteniendo limpiador...'))
  clearInterval(cleanupInterval)
  process.exit(0)
})

export { showFiles, cleanFiles, filesDir }
export default { showFiles, cleanFiles, filesDir }