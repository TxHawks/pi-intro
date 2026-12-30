import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import { ProjectTrustStore } from '@earendil-works/pi-coding-agent'
import { findScript } from '../src/script.ts'

let root: string
let agentDir: string
let project: string
let userScript: string
let projectScript: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pi-intro-'))
  agentDir = join(root, 'home', '.pi', 'agent')
  project = join(root, 'project')
  userScript = join(agentDir, 'intro.sh')
  projectScript = join(project, '.pi', 'agent', 'intro.sh')
  mkdirSync(agentDir, { recursive: true })
  mkdirSync(join(project, '.pi', 'agent'), { recursive: true })
  process.env.PI_CODING_AGENT_DIR = agentDir
  delete process.env.PI_INTRO_SCRIPT
})

afterEach(() => {
  rmSync(root, { recursive: true })
})

void test('the bundled animation is the fallback', () => {
  const { path, needsTrust } = findScript(project, true)
  assert.match(path, /animations\/pi\.sh$/)
  assert.equal(needsTrust, false)
})

void test("a trusted project's script comes before the user's", () => {
  writeFileSync(userScript, '')
  writeFileSync(projectScript, '')
  new ProjectTrustStore(agentDir).set(project, true)
  assert.deepEqual(findScript(project, true), { path: projectScript, needsTrust: false })
})

void test("the user's script is used when the project has none", () => {
  writeFileSync(userScript, '')
  assert.deepEqual(findScript(project, true), { path: userScript, needsTrust: false })
})

void test('a project that pi trusts only by default does not run its script', () => {
  writeFileSync(userScript, '')
  writeFileSync(projectScript, '')
  assert.deepEqual(findScript(project, true), { path: userScript, needsTrust: true })
})

void test('a project that pi asked about follows that answer', () => {
  writeFileSync(userScript, '')
  writeFileSync(projectScript, '')
  writeFileSync(join(project, '.pi', 'settings.json'), '{}')
  assert.deepEqual(findScript(project, true), { path: projectScript, needsTrust: false })
  assert.deepEqual(findScript(project, false), { path: userScript, needsTrust: false })
})

void test('the home directory needs no trust, since its script is the user script', () => {
  writeFileSync(userScript, '')
  assert.deepEqual(findScript(join(root, 'home'), true), { path: userScript, needsTrust: false })
})

void test('$PI_INTRO_SCRIPT comes first', () => {
  writeFileSync(projectScript, '')
  new ProjectTrustStore(agentDir).set(project, true)
  process.env.PI_INTRO_SCRIPT = '/custom.sh'
  assert.deepEqual(findScript(project, true), { path: '/custom.sh', needsTrust: false })
})
