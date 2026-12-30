/**
 * Loops a bash animation above pi's startup header (version and key hints).
 *
 * pi owns the terminal, so the script draws into a small in-memory screen instead, and the header
 * renders that screen. Model scope, skills, extensions etc. are separate pi components below the
 * header. They are hidden until the user expands them.
 */

import { existsSync } from 'node:fs'
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'
import { IntroHeader } from './header.ts'
import { findScript } from './script.ts'

export default function piIntro(pi: ExtensionAPI): void {
  let header: IntroHeader | undefined

  pi.on('session_start', (_event, ctx) => {
    if (ctx.mode !== 'tui') {
      return
    }
    const { path: script, needsTrust } = findScript(ctx.cwd, ctx.isProjectTrusted())
    if (needsTrust) {
      ctx.ui.notify(
        'This project has its own intro animation. To allow it, run /trust and then /reload.',
        'info',
      )
    }
    if (!existsSync(script)) {
      ctx.ui.notify(`Intro animation: ${script} not found`, 'warning')
      return
    }
    ctx.ui.setHeader((tui, theme) => {
      header = new IntroHeader(tui, theme, script, (message) => ctx.ui.notify(message, 'warning'))
      return header
    })
    header?.collapseDetails()
  })

  pi.on('session_shutdown', () => header?.stop())
}
