import { spawn } from 'node:child_process'
import type { ChildProcessByStdio } from 'node:child_process'
import type { Readable, Writable } from 'node:stream'
import { keyHint, keyText, rawKeyHint, VERSION } from '@earendil-works/pi-coding-agent'
import type { Theme } from '@earendil-works/pi-coding-agent'
import { Text, truncateToWidth } from '@earendil-works/pi-tui'
import type { Component, TUI } from '@earendil-works/pi-tui'
import { collapseDetails } from './details.ts'
import { Screen } from './screen.ts'

/** Height of the screen the script sees ($LINES). Taller output scrolls. */
const SCREEN_ROWS = 40
/** A frame is shown once output has been quiet this long, so `clear; cat frame` does not flicker. */
const FRAME_SETTLE_MS = 12
/** Scripts that never go quiet still get a frame this often. */
const FRAME_MAX_WAIT_MS = 60
/** Keeps a script that exits immediately from being restarted in a tight loop. */
const MIN_LOOP_MS = 500
const PAUSED_POLL_MS = 500

/** Not in pi's types: each mode's TUI has one of these, and regular mode's is private. */
interface ScrollPosition {
  /** Fullscreen mode */
  viewportTop?: number
  /** Regular mode */
  previousViewportTop?: number
}

/** The animation, with a copy of pi's built-in header below it. */
export class IntroHeader implements Component {
  private readonly tui: TUI
  private readonly theme: Theme
  private readonly script: string
  private readonly onError: (message: string) => void
  private child: ChildProcessByStdio<Writable, Readable, null> | undefined
  private screen = new Screen(80, SCREEN_ROWS)
  private latest: Array<string> = []
  private displayed: Array<string> = []
  private frameTimer: NodeJS.Timeout | undefined
  private frameStartedAt = 0
  private resumeTimer: NodeJS.Timeout | undefined
  private expanded = false
  private info: { width: number; lines: ReadonlyArray<string> } | undefined
  private stopped = false
  private restoreDetails = (): void => {}

  constructor(tui: TUI, theme: Theme, script: string, onError: (message: string) => void) {
    this.tui = tui
    this.theme = theme
    this.script = script
    this.onError = onError
    process.once('exit', this.stop)
    this.play()
  }

  /** Call this once the header is part of pi's UI. */
  collapseDetails(): void {
    this.restoreDetails = collapseDetails(this.tui, this, () => this.expanded)
  }

  render(width: number): Array<string> {
    if (this.isOnScreen()) {
      // Regular mode clears and redraws the whole terminal when a line above the viewport
      // changes, so rows that are scrolled away keep the frame they were last drawn with.
      const { top, fullscreen } = this.viewport()
      const frozenRows = fullscreen ? 0 : top
      this.displayed = this.latest.map((line, row) =>
        row < frozenRows ? (this.displayed[row] ?? line) : line,
      )
    }
    const art = this.displayed.map((line) => truncateToWidth(line, width, ''))
    return [...art, ...(art.length > 0 ? [''] : []), ...this.renderInfo(width)]
  }

  /** Called by pi when tool output is expanded or collapsed. */
  setExpanded(expanded: boolean): void {
    this.expanded = expanded
    this.info = undefined
  }

  invalidate(): void {
    this.info = undefined
  }

  /** Called by pi when the header is replaced. */
  dispose(): void {
    this.stop()
    this.restoreDetails()
  }

  /** Stops the animation, but leaves the header as it is. */
  readonly stop = (): void => {
    if (this.stopped) {
      return
    }
    this.stopped = true
    process.removeListener('exit', this.stop)
    clearTimeout(this.frameTimer)
    clearTimeout(this.resumeTimer)
    this.child?.kill('SIGKILL')
  }

  private play(): void {
    const startedAt = Date.now()
    const columns = this.tui.terminal.columns
    let hasOutput = false
    this.screen = new Screen(columns, SCREEN_ROWS)
    // stdin stays open but silent, so scripts can use `read -t` as a sleep.
    const child = spawn('bash', [this.script], {
      stdio: ['pipe', 'pipe', 'ignore'],
      env: { ...process.env, COLUMNS: String(columns), LINES: String(SCREEN_ROWS) },
    })
    this.child = child
    child.stdin.on('error', () => {})
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      if (this.stopped) {
        return
      }
      hasOutput = true
      this.screen.write(chunk)
      this.scheduleFrame()
      if (!this.isOnScreen()) {
        // The pipe fills up and blocks the script until the header is visible again.
        child.stdout.pause()
        this.resumeWhenVisible(() => child.stdout.resume())
      }
    })
    child.on('error', (error) => {
      if (!this.stopped) {
        this.onError(`Intro animation failed to start: ${error.message}`)
      }
    })
    child.on('close', (code) => {
      this.child = undefined
      if (this.stopped) {
        return
      }
      if (!hasOutput) {
        this.onError(`Intro animation stopped: ${this.script} printed nothing (exit code ${code})`)
        return
      }
      this.resumeWhenVisible(() => this.play(), Math.max(0, MIN_LOOP_MS - (Date.now() - startedAt)))
    })
  }

  private resumeWhenVisible(resume: () => void, delay = PAUSED_POLL_MS): void {
    clearTimeout(this.resumeTimer)
    this.resumeTimer = setTimeout(() => {
      if (this.isOnScreen()) {
        resume()
      } else {
        this.resumeWhenVisible(resume)
      }
    }, delay)
    this.resumeTimer.unref()
  }

  private scheduleFrame(): void {
    const now = Date.now()
    if (this.frameTimer) {
      clearTimeout(this.frameTimer)
    } else {
      this.frameStartedAt = now
    }
    const remaining = this.frameStartedAt + FRAME_MAX_WAIT_MS - now
    this.frameTimer = setTimeout(
      () => this.showFrame(),
      Math.max(0, Math.min(FRAME_SETTLE_MS, remaining)),
    )
  }

  private showFrame(): void {
    this.frameTimer = undefined
    const lines = this.screen.lines()
    // Never shrink, so the content below does not jump between frames.
    while (lines.length < this.latest.length) {
      lines.push('')
    }
    if (
      lines.length === this.latest.length &&
      lines.every((line, row) => line === this.latest[row])
    ) {
      return
    }
    this.latest = lines
    if (this.isOnScreen()) {
      this.tui.requestRender()
    }
  }

  private isOnScreen(): boolean {
    return this.viewport().top < Math.max(1, this.displayed.length)
  }

  /** The first visible line, and whether pi runs in fullscreen mode. */
  private viewport(): { top: number; fullscreen: boolean } {
    const { viewportTop, previousViewportTop = 0 }: TUI & ScrollPosition = this.tui
    if (viewportTop !== undefined) {
      return { top: viewportTop, fullscreen: true }
    }
    return { top: previousViewportTop, fullscreen: false }
  }

  /** Mirrors pi's built-in header, which setHeader() replaces. */
  private renderInfo(width: number): ReadonlyArray<string> {
    if (this.info?.width === width) {
      return this.info.lines
    }
    const { theme } = this
    const title = `${theme.bold(theme.fg('accent', 'pi'))} ${theme.fg('dim', `v${VERSION}`)}`
    const body = this.expanded ? this.expandedHints() : this.compactHints()
    const lines = new Text(`${title}\n${body}`, 1, 0).render(width)
    this.info = { width, lines }
    return lines
  }

  private compactHints(): string {
    const hints = [
      keyHint('app.interrupt', 'interrupt'),
      rawKeyHint(`${keyText('app.clear')}/${keyText('app.exit')}`, 'clear/exit'),
      rawKeyHint('/', 'commands'),
      rawKeyHint('!', 'bash'),
      keyHint('app.tools.expand', 'more'),
    ].join(this.theme.fg('muted', ' · '))
    const more = `Press ${keyText('app.tools.expand')} to show full startup help and loaded resources.`
    return `${hints}\n${this.theme.fg('dim', more)}`
  }

  private expandedHints(): string {
    return [
      keyHint('app.interrupt', 'to interrupt'),
      keyHint('app.clear', 'to clear'),
      rawKeyHint(`${keyText('app.clear')} twice`, 'to exit'),
      keyHint('app.exit', 'to exit (empty)'),
      keyHint('app.suspend', 'to suspend'),
      keyHint('tui.editor.deleteToLineEnd', 'to delete to end'),
      keyHint('app.thinking.cycle', 'to cycle thinking level'),
      rawKeyHint(
        `${keyText('app.model.cycleForward')}/${keyText('app.model.cycleBackward')}`,
        'to cycle models',
      ),
      keyHint('app.model.select', 'to select model'),
      keyHint('app.tools.expand', 'to expand tools'),
      keyHint('app.thinking.toggle', 'to expand thinking'),
      keyHint('app.editor.external', 'for external editor'),
      rawKeyHint('/', 'for commands'),
      rawKeyHint('!', 'to run bash'),
      rawKeyHint('!!', 'to run bash (no context)'),
      keyHint('app.message.followUp', 'to queue follow-up'),
      keyHint('app.message.dequeue', 'to edit all queued messages'),
      keyHint('app.clipboard.pasteImage', 'to paste files on macOS, images, or text'),
      rawKeyHint('drop files', 'to attach'),
    ].join('\n')
  }
}
