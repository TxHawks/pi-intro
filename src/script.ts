import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CONFIG_DIR_NAME,
  getAgentDir,
  hasTrustRequiringProjectResources,
  ProjectTrustStore,
} from '@earendil-works/pi-coding-agent'

interface IntroScript {
  path: string
  /** The project has a script too, but the user has not been asked whether to trust it. */
  needsTrust: boolean
}

/** Looks for `$PI_INTRO_SCRIPT`, then the project's script, the user's, and the bundled one. */
export function findScript(cwd: string, isProjectTrusted: boolean): IntroScript {
  if (process.env.PI_INTRO_SCRIPT) {
    return { path: process.env.PI_INTRO_SCRIPT, needsTrust: false }
  }

  const userScript = join(getAgentDir(), 'intro.sh')
  const projectScript = join(cwd, CONFIG_DIR_NAME, 'agent', 'intro.sh')
  // They are the same file when pi runs in the home directory
  const hasProjectScript = projectScript !== userScript && existsSync(projectScript)
  const isTrustDecided = hasProjectScript && hasTrustDecision(cwd)
  if (hasProjectScript && isProjectTrusted && isTrustDecided) {
    return { path: projectScript, needsTrust: false }
  }

  return {
    path: existsSync(userScript)
      ? userScript
      : fileURLToPath(new URL('../animations/pi.sh', import.meta.url)),
    needsTrust: hasProjectScript && !isTrustDecided,
  }
}

/**
 * pi also reports a project as trusted when it contains nothing that pi asks about, and pi does not
 * ask about intro.sh. Without this check, a freshly cloned repo could run its script right away.
 */
function hasTrustDecision(cwd: string): boolean {
  return (
    hasTrustRequiringProjectResources(cwd) || new ProjectTrustStore(getAgentDir()).get(cwd) !== null
  )
}
