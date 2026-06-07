import chalk from 'chalk'

const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
const interval = 80

// Truncate `text` so the full rendered line (prefix + text + suffix) fits in
// the terminal width. Without this, long text wraps to a second visual row and
// `\r` only returns to the start of the LAST row, leaving stale frames behind.
function fitToWidth(text: string, prefixWidth: number, suffixWidth: number): string {
  const cols = process.stdout.columns ?? 80
  const budget = Math.max(10, cols - prefixWidth - suffixWidth - 1)
  if (text.length <= budget) return text
  return text.slice(0, Math.max(1, budget - 1)) + '…'
}

export interface Spinner {
  update(text: string): void
  stop(finalText?: string): void
  succeed(text: string): void
  fail(text: string): void
}

export interface ProgressSpinner extends Spinner {
  setProgress(current: number, total: number): void
}

function renderProgressBar(current: number, total: number, width = 15): string {
  const percent = total > 0 ? Math.min(current / total, 1) : 0
  const filled = Math.round(percent * width)
  const empty = width - filled
  const bar = chalk.cyan('█'.repeat(filled)) + chalk.dim('░'.repeat(empty))
  const percentStr = `${Math.round(percent * 100)}%`.padStart(4)

  return `[${bar}] ${chalk.dim(percentStr)}`
}

export function createSpinner(initialText: string): Spinner {
  let frameIndex = 0
  let text = initialText
  let timer: ReturnType<typeof setInterval> | null = null

  const render = () => {
    const frame = chalk.cyan(frames[frameIndex])
    const fitted = fitToWidth(text, 2, 0) // "⠋ " prefix
    process.stdout.write(`\r${frame} ${chalk.dim(fitted)}\x1b[K`)
    frameIndex = (frameIndex + 1) % frames.length
  }

  // Start the spinner
  timer = setInterval(render, interval)
  render()

  return {
    update(newText: string) {
      text = newText
    },

    stop(finalText?: string) {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
      if (finalText) {
        process.stdout.write(`\r${chalk.dim(finalText)}\x1b[K\n`)
      } else {
        process.stdout.write(`\r\x1b[K`)
      }
    },

    succeed(successText: string) {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
      process.stdout.write(`\r${chalk.green('✓')} ${chalk.dim(successText)}\x1b[K\n`)
    },

    fail(failText: string) {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
      process.stdout.write(`\r${chalk.red('✗')} ${chalk.dim(failText)}\x1b[K\n`)
    },
  }
}

export function createProgressSpinner(initialText: string): ProgressSpinner {
  let frameIndex = 0
  let text = initialText
  let current = 0
  let total = 0
  let timer: ReturnType<typeof setInterval> | null = null

  const render = () => {
    const frame = chalk.cyan(frames[frameIndex])
    const progressBar = total > 0 ? ` ${renderProgressBar(current, total)}` : ''
    // Visible width of the progress bar segment: " [" + 15 chars + "] " + "100%" = 23
    const suffixWidth = total > 0 ? 23 : 0
    const fitted = fitToWidth(text, 2, suffixWidth)
    process.stdout.write(`\r${frame} ${chalk.dim(fitted)}${progressBar}\x1b[K`)
    frameIndex = (frameIndex + 1) % frames.length
  }

  // Start the spinner
  timer = setInterval(render, interval)
  render()

  return {
    update(newText: string) {
      text = newText
    },

    setProgress(newCurrent: number, newTotal: number) {
      current = newCurrent
      total = newTotal
    },

    stop(finalText?: string) {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
      if (finalText) {
        process.stdout.write(`\r${chalk.dim(finalText)}\x1b[K\n`)
      } else {
        process.stdout.write(`\r\x1b[K`)
      }
    },

    succeed(successText: string) {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
      process.stdout.write(`\r${chalk.green('✓')} ${chalk.dim(successText)}\x1b[K\n`)
    },

    fail(failText: string) {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
      process.stdout.write(`\r${chalk.red('✗')} ${chalk.dim(failText)}\x1b[K\n`)
    },
  }
}
