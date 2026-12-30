/**
 * Loops a bash animation above pi's startup header (version and key hints).
 *
 * pi owns the terminal, so the script draws into a small in-memory screen instead, and the header
 * renders that screen. Model scope, skills, extensions etc. are separate pi components below the
 * header and are not touched.
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getAgentDir } from '@earendil-works/pi-coding-agent'
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'
import { IntroHeader } from './header.ts'

function findScript(): string {
  if (process.env.PI_INTRO_SCRIPT) {
    return process.env.PI_INTRO_SCRIPT
  }
  const userScript = join(getAgentDir(), 'intro.sh')
  if (existsSync(userScript)) {
    return userScript
  }
  return fileURLToPath(new URL('../animations/pi.sh', import.meta.url))
}

export default function piIntro(pi: ExtensionAPI): void {
  let header: IntroHeader | undefined

  pi.on('session_start', (_event, ctx) => {
    if (ctx.mode !== 'tui') {
      return
    }
    const script = findScript()
    if (!existsSync(script)) {
      ctx.ui.notify(`Intro animation: ${script} not found`, 'warning')
      return
    }
    ctx.ui.setHeader((tui, theme) => {
      header = new IntroHeader(tui, theme, script, (message) => ctx.ui.notify(message, 'warning'))
      return header
    })
  })

  pi.on('session_shutdown', () => header?.dispose())
}
